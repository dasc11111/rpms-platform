/**
 * Devolución de dosímetros (servidor).
 *
 * Fuentes reales:
 *  - dosimeters: asignación vigente (código XA, persona, servicio, año y trimestre).
 *  - dosimetry_quarterly: informe del laboratorio (código, persona, departamento,
 *    trimestre y códigos NR = no recepcionado, NU = no usado, DD = dañado).
 *  - workers: servicio de la ficha, como respaldo cuando el informe no lo trae.
 *  - dosimetry_returns: lo que se registra en la lista de devolución.
 *
 * Estado consolidado de cada dosímetro y trimestre (prioridad):
 *  1. Registro en la lista de devolución.
 *  2. Informe del laboratorio: NR → No devuelto, NU → No usado, DD → Dañado,
 *     lectura → Usado (el laboratorio solo lee lo que recibió).
 *  3. Solo asignación: Pendiente; pasados 45 días del cierre del trimestre, No devuelto.
 */
import { sql } from "@/lib/db";
import { ensureDosimetryTables } from "@/lib/dosimetry";
import {
  ETIQUETA_ESTADO, SIN_SERVICIO, claveRut, etiquetaPeriodo, normalizarCodigo, servicioClinico,
  type CandidatoCodigo, type EstadoPanel, type EstadoSeguimiento, type PersonaNoDevuelve,
  type RegistroDevolucion, type UnidadPanel,
} from "@/lib/dosimeter-returns-shared";

let listo: Promise<void> | null = null;

export function ensureReturnTables(): Promise<void> {
  if (!listo) {
    listo = (async () => {
      await ensureDosimetryTables();
      await sql`ALTER TABLE dosimetry_returns ADD COLUMN IF NOT EXISTS year INT`;
      await sql`ALTER TABLE dosimetry_returns ADD COLUMN IF NOT EXISTS quarter INT`;
      await sql`ALTER TABLE dosimetry_returns ADD COLUMN IF NOT EXISTS servicio TEXT`;
      await sql`ALTER TABLE dosimetry_returns ADD COLUMN IF NOT EXISTS tipo TEXT`;
      await sql`ALTER TABLE dosimetry_returns ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`;
      // Registros antiguos: año y trimestre desde "T2-2026".
      await sql`
        UPDATE dosimetry_returns
           SET quarter = substring(period_label from '^T([1-4])-')::int,
               year = substring(period_label from '-([0-9]{4})$')::int
         WHERE year IS NULL AND period_label ~ '^T[1-4]-[0-9]{4}$'
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_dosimetry_returns_period ON dosimetry_returns(year, quarter)`;
      await sql`
        CREATE TABLE IF NOT EXISTS dosimetry_nr_followups (
          rut_key TEXT NOT NULL,
          year INT NOT NULL,
          worker_rut TEXT,
          worker_name TEXT,
          estado TEXT NOT NULL DEFAULT 'Pendiente',
          fecha_entrevista DATE,
          notas TEXT,
          responsable TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (rut_key, year)
        )
      `;
    })().catch((e) => {
      listo = null;
      throw e;
    });
  }
  return listo;
}

const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Mapa RUT → servicio desde la ficha de trabajadores. */
async function serviciosDeTrabajadores(): Promise<Map<string, string>> {
  const { rows } = await sql`SELECT rut, service, unit FROM workers WHERE coalesce(service, unit, '') <> ''`;
  const m = new Map<string, string>();
  for (const r of rows) {
    const s = servicioClinico(r.service) ?? servicioClinico(r.unit);
    const k = claveRut(r.rut);
    if (s && k) m.set(k, s);
  }
  return m;
}

/** Busca un código en la asignación y en el informe del laboratorio. */
export async function buscarCodigo(codigoRaw: string): Promise<CandidatoCodigo[]> {
  await ensureReturnTables();
  const codigo = normalizarCodigo(codigoRaw);
  if (!codigo) return [];

  const asign = await sql`
    SELECT code, worker_name, worker_rut, service, unit, type, period_year,
           substring(coalesce(quarter, '') from '[1-4]')::int AS q, created_at
      FROM dosimeters
     WHERE upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')) = ${codigo}
     ORDER BY period_year DESC NULLS LAST, created_at DESC
  `;
  const lab = await sql`
    SELECT dosimetro, worker_name, worker_rut, departamento, tipo, year, quarter, id
      FROM dosimetry_quarterly
     WHERE upper(regexp_replace(dosimetro, '[^0-9A-Za-z]', '', 'g')) = ${codigo}
     ORDER BY year DESC, quarter DESC, (tipo = 'C.E.'), id DESC
  `;

  const necesitaFicha = [...asign.rows, ...lab.rows].some((r) => !servicioClinico(r.service ?? r.unit ?? r.departamento));
  const ficha = necesitaFicha ? await serviciosDeTrabajadores() : new Map<string, string>();
  // Departamento informado para la misma persona en otros trimestres.
  const depPorRut = new Map<string, string>();
  for (const r of lab.rows) {
    const s = servicioClinico(r.departamento);
    if (s && !depPorRut.has(claveRut(r.worker_rut))) depPorRut.set(claveRut(r.worker_rut), s);
  }

  const out: CandidatoCodigo[] = [];
  const vistos = new Set<string>();
  const agregar = (c: CandidatoCodigo) => {
    const k = `${claveRut(c.worker_rut)}|${c.year ?? ""}|${c.quarter ?? ""}`;
    if (vistos.has(k)) return;
    vistos.add(k);
    out.push(c);
  };

  for (const r of asign.rows) {
    const k = claveRut(r.worker_rut);
    const propio = servicioClinico(r.service) ?? servicioClinico(r.unit);
    agregar({
      codigo,
      worker_name: r.worker_name ?? null,
      worker_rut: r.worker_rut ?? null,
      servicio: propio ?? depPorRut.get(k) ?? ficha.get(k) ?? null,
      servicio_origen: propio ? "asignación" : depPorRut.has(k) ? "informe del laboratorio" : ficha.has(k) ? "ficha del trabajador" : null,
      unidad: r.unit ?? r.service ?? null,
      tipo: r.type === "extremidad" ? "Extremidad" : "Cuerpo entero",
      year: num(r.period_year),
      quarter: num(r.q),
      fuente: "asignacion",
    });
  }
  for (const r of lab.rows) {
    const k = claveRut(r.worker_rut);
    const propio = servicioClinico(r.departamento);
    agregar({
      codigo,
      worker_name: r.worker_name ?? null,
      worker_rut: r.worker_rut ?? null,
      servicio: propio ?? depPorRut.get(k) ?? ficha.get(k) ?? null,
      servicio_origen: propio ? "informe del laboratorio" : depPorRut.has(k) ? "informe del laboratorio" : ficha.has(k) ? "ficha del trabajador" : null,
      unidad: r.departamento ?? null,
      tipo: r.tipo === "I5" ? "Extremidad" : "Cuerpo entero",
      year: num(r.year),
      quarter: num(r.quarter),
      fuente: "laboratorio",
    });
  }
  // Más reciente primero.
  out.sort((a, b) => (b.year ?? 0) * 10 + (b.quarter ?? 0) - ((a.year ?? 0) * 10 + (a.quarter ?? 0)));
  return out;
}

const COLS_REGISTRO = `id, dosimeter_code, worker_name, worker_rut, servicio, unidad, tipo, year, quarter,
  period_label, estado, observaciones, registered_by, registered_at`;

export async function listarDevoluciones(f: { year?: number | null; quarter?: number | null; estado?: string | null }): Promise<RegistroDevolucion[]> {
  await ensureReturnTables();
  const cond: string[] = [];
  const params: unknown[] = [];
  if (f.year) { params.push(f.year); cond.push(`year = $${params.length}`); }
  if (f.quarter) { params.push(f.quarter); cond.push(`quarter = $${params.length}`); }
  if (f.estado) { params.push(f.estado); cond.push(`estado = $${params.length}`); }
  const where = cond.length ? `WHERE ${cond.join(" AND ")}` : "";
  const res = await sql.query(`SELECT ${COLS_REGISTRO} FROM dosimetry_returns ${where} ORDER BY registered_at DESC, id DESC LIMIT 5000`, params);
  return res.rows.map((r) => ({ ...r, servicio: r.servicio ?? servicioClinico(r.unidad) })) as RegistroDevolucion[];
}

export class ErrorDuplicado extends Error {
  constructor(public existente: RegistroDevolucion) {
    super("Este dosímetro ya está registrado para ese trimestre.");
  }
}

export async function registrarDevolucion(input: {
  codigo: string;
  estado: string;
  year: number | null;
  quarter: number | null;
  worker_rut?: string | null;
  observaciones?: string | null;
  registered_by?: string | null;
  servicio?: string | null;
}): Promise<RegistroDevolucion> {
  await ensureReturnTables();
  const codigo = normalizarCodigo(input.codigo);
  const candidatos = await buscarCodigo(codigo);
  const rutK = input.worker_rut ? claveRut(input.worker_rut) : null;
  const elegido =
    candidatos.find((c) => (!rutK || claveRut(c.worker_rut) === rutK) && c.year === input.year && c.quarter === input.quarter) ??
    candidatos.find((c) => !rutK || claveRut(c.worker_rut) === rutK) ??
    candidatos[0] ??
    null;
  const year = input.year ?? elegido?.year ?? null;
  const quarter = input.quarter ?? elegido?.quarter ?? null;
  const periodo = etiquetaPeriodo(year, quarter);

  if (year && quarter) {
    const dup = await sql`
      SELECT id FROM dosimetry_returns
       WHERE upper(regexp_replace(dosimeter_code, '[^0-9A-Za-z]', '', 'g')) = ${codigo}
         AND year = ${year} AND quarter = ${quarter}
       LIMIT 1
    `;
    if (dup.rows[0]) {
      const res = await sql.query(`SELECT ${COLS_REGISTRO} FROM dosimetry_returns WHERE id = $1`, [dup.rows[0].id]);
      throw new ErrorDuplicado(res.rows[0] as RegistroDevolucion);
    }
  }

  const servicio = servicioClinico(input.servicio) ?? elegido?.servicio ?? null;
  const { rows } = await sql`
    INSERT INTO dosimetry_returns (
      dosimeter_code, unidad, worker_rut, worker_name, period_label, estado, observaciones, registered_by,
      year, quarter, servicio, tipo
    ) VALUES (
      ${codigo}, ${elegido?.unidad ?? null}, ${elegido?.worker_rut ?? null}, ${elegido?.worker_name ?? null}, ${periodo},
      ${input.estado}, ${input.observaciones || null}, ${input.registered_by || null},
      ${year}, ${quarter}, ${servicio}, ${elegido?.tipo ?? null}
    )
    RETURNING id
  `;
  const res = await sql.query(`SELECT ${COLS_REGISTRO} FROM dosimetry_returns WHERE id = $1`, [rows[0]!.id]);
  return res.rows[0] as RegistroDevolucion;
}

export async function actualizarDevolucion(id: number, cambios: { estado?: string; observaciones?: string | null }): Promise<RegistroDevolucion | null> {
  await ensureReturnTables();
  await sql`
    UPDATE dosimetry_returns
       SET estado = COALESCE(${cambios.estado ?? null}, estado),
           observaciones = CASE WHEN ${cambios.observaciones !== undefined} THEN ${cambios.observaciones ?? null} ELSE observaciones END,
           updated_at = now()
     WHERE id = ${id}
  `;
  const res = await sql.query(`SELECT ${COLS_REGISTRO} FROM dosimetry_returns WHERE id = $1`, [id]);
  return (res.rows[0] as RegistroDevolucion) ?? null;
}

export async function eliminarDevolucion(id: number): Promise<boolean> {
  await ensureReturnTables();
  const r = await sql`DELETE FROM dosimetry_returns WHERE id = ${id}`;
  return (r.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Panel: un renglón por dosímetro y trimestre con su estado consolidado.

const FIN_TRIMESTRE: Record<number, [number, number]> = { 1: [2, 31], 2: [5, 30], 3: [8, 30], 4: [11, 31] };
const GRACIA_MS = 45 * 24 * 3600 * 1000;

export function plazoVencido(year: number, quarter: number, hoy = new Date()): boolean {
  const fin = FIN_TRIMESTRE[quarter];
  if (!fin) return false;
  return hoy.getTime() > new Date(year, fin[0], fin[1]).getTime() + GRACIA_MS;
}

export async function unidadesPanel(): Promise<UnidadPanel[]> {
  await ensureReturnTables();
  const [lab, asign, ret, perdidos, ficha] = await Promise.all([
    sql`
      SELECT upper(regexp_replace(dosimetro, '[^0-9A-Za-z]', '', 'g')) AS codigo, year, quarter,
             (array_agg(worker_rut ORDER BY (tipo = 'C.E.'), id DESC))[1] AS worker_rut,
             (array_agg(worker_name ORDER BY (tipo = 'C.E.'), id DESC))[1] AS worker_name,
             (array_agg(departamento ORDER BY (coalesce(departamento, '') = ''), id DESC))[1] AS departamento,
             bool_or(tipo = 'I5') AS extremidad,
             bool_or(dose_body_code = 'NR') AS nr,
             bool_or(dose_body_code = 'NU') AS nu,
             bool_or(dose_body_code = 'DD') AS dd
        FROM dosimetry_quarterly
       WHERE coalesce(dosimetro, '') <> '' AND year IS NOT NULL AND quarter BETWEEN 1 AND 4
       GROUP BY 1, 2, 3
    `,
    sql`
      SELECT upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')) AS codigo, period_year AS year,
             substring(coalesce(quarter, '') from '[1-4]')::int AS quarter,
             worker_rut, worker_name, coalesce(nullif(service, ''), unit) AS servicio, type
        FROM dosimeters
       WHERE period_year IS NOT NULL AND coalesce(quarter, '') ~ '[1-4]'
    `,
    sql`
      SELECT DISTINCT ON (upper(regexp_replace(dosimeter_code, '[^0-9A-Za-z]', '', 'g')), year, quarter)
             upper(regexp_replace(dosimeter_code, '[^0-9A-Za-z]', '', 'g')) AS codigo, year, quarter,
             worker_rut, worker_name, servicio, unidad, tipo, estado
        FROM dosimetry_returns
       WHERE year IS NOT NULL AND quarter IS NOT NULL
       ORDER BY 1, 2, 3, registered_at DESC
    `,
    sql`SELECT upper(regexp_replace(dosimeter_code, '[^0-9A-Za-z]', '', 'g')) AS codigo, period_label FROM dosimetry_lost_flags WHERE extraviado`,
    serviciosDeTrabajadores(),
  ]);

  const extraviados = new Set(perdidos.rows.map((r) => `${r.codigo}|${r.period_label}`));
  const depPorRut = new Map<string, string>();
  for (const r of lab.rows) {
    const s = servicioClinico(r.departamento);
    const k = claveRut(r.worker_rut);
    if (s && k && !depPorRut.has(k)) depPorRut.set(k, s);
  }

  const mapa = new Map<string, UnidadPanel>();
  const servicioPara = (propio: unknown, rut: unknown) => {
    const k = claveRut(rut);
    return servicioClinico(propio) ?? depPorRut.get(k) ?? ficha.get(k) ?? SIN_SERVICIO;
  };
  const base = (codigo: string, year: number, quarter: number, rut: unknown, nombre: unknown, servicio: string, tipo: string | null): UnidadPanel => ({
    codigo, year, quarter,
    worker_rut: (rut as string) ?? null,
    worker_name: (nombre as string) ?? null,
    rut_key: claveRut(rut),
    servicio,
    tipo,
    estado: "Pendiente",
    fuente: "asignacion",
    extraviado: extraviados.has(`${codigo}|T${quarter}-${year}`),
  });
  const hoy = new Date();

  for (const r of asign.rows) {
    const y = Number(r.year), q = Number(r.quarter);
    if (!r.codigo || !y || !q) continue;
    const u = base(r.codigo, y, q, r.worker_rut, r.worker_name, servicioPara(r.servicio, r.worker_rut), r.type === "extremidad" ? "Extremidad" : "Cuerpo entero");
    u.estado = plazoVencido(y, q, hoy) ? "No devuelto" : "Pendiente";
    mapa.set(`${r.codigo}|${y}|${q}`, u);
  }
  for (const r of lab.rows) {
    const y = Number(r.year), q = Number(r.quarter);
    const k = `${r.codigo}|${y}|${q}`;
    const u = base(r.codigo, y, q, r.worker_rut, r.worker_name, servicioPara(r.departamento, r.worker_rut), r.extremidad ? "Extremidad" : "Cuerpo entero");
    const previo = mapa.get(k);
    if (previo && previo.servicio !== SIN_SERVICIO && u.servicio === SIN_SERVICIO) u.servicio = previo.servicio;
    u.fuente = "laboratorio";
    u.estado = r.nr ? "No devuelto" : r.nu ? "No usado" : r.dd ? "Dañado" : "Usado";
    mapa.set(k, u);
  }
  for (const r of ret.rows) {
    const y = Number(r.year), q = Number(r.quarter);
    const k = `${r.codigo}|${y}|${q}`;
    const previo = mapa.get(k);
    const u = previo ?? base(r.codigo, y, q, r.worker_rut, r.worker_name, servicioPara(r.servicio ?? r.unidad, r.worker_rut), r.tipo ?? null);
    if (previo && r.servicio) u.servicio = servicioClinico(r.servicio) ?? u.servicio;
    u.fuente = "lista";
    u.estado = (ETIQUETA_ESTADO[r.estado] ?? "Usado") as EstadoPanel;
    mapa.set(k, u);
  }
  return [...mapa.values()].sort((a, b) => b.year - a.year || b.quarter - a.quarter || a.servicio.localeCompare(b.servicio) || (a.worker_name ?? "").localeCompare(b.worker_name ?? ""));
}

// ---------------------------------------------------------------------------
// No devueltos: personas que más se repiten en el año, con seguimiento.

export async function personasNoDevuelven(year: number, unidades?: UnidadPanel[]): Promise<PersonaNoDevuelve[]> {
  await ensureReturnTables();
  const lista = (unidades ?? (await unidadesPanel())).filter((u) => u.year === year && u.estado === "No devuelto" && u.rut_key);
  const porPersona = new Map<string, UnidadPanel[]>();
  for (const u of lista) {
    const arr = porPersona.get(u.rut_key) ?? [];
    arr.push(u);
    porPersona.set(u.rut_key, arr);
  }
  const [seg, docs] = await Promise.all([
    sql`SELECT rut_key, estado, to_char(fecha_entrevista, 'YYYY-MM-DD') AS fecha_entrevista, notas, responsable, updated_at FROM dosimetry_nr_followups WHERE year = ${year}`,
    sql`SELECT owner_id, count(*)::int AS n FROM module_pdfs WHERE module = 'dosimetry' AND owner_type = 'entrevista_no_devuelto' AND owner_id LIKE ${"%-" + year} GROUP BY owner_id`.catch(() => ({ rows: [] as Record<string, unknown>[] })),
  ]);
  const segPor = new Map(seg.rows.map((r) => [r.rut_key as string, r]));
  const docsPor = new Map((docs.rows as Record<string, unknown>[]).map((r) => [String(r.owner_id), Number(r.n)]));

  const out: PersonaNoDevuelve[] = [];
  for (const [k, us] of porPersona) {
    const trimestres = [...new Set(us.map((u) => u.quarter))].sort();
    const ultimo = us.slice().sort((a, b) => b.quarter - a.quarter)[0]!;
    const s = segPor.get(k);
    out.push({
      rut_key: k,
      worker_rut: us.find((u) => u.worker_rut?.includes("-") && !u.worker_rut.endsWith("-"))?.worker_rut ?? ultimo.worker_rut,
      worker_name: ultimo.worker_name,
      servicio: ultimo.servicio,
      year,
      veces: trimestres.length,
      trimestres: trimestres.map((q) => `T${q}`),
      codigos: [...new Set(us.map((u) => u.codigo))],
      seguimiento: {
        estado: ((s?.estado as EstadoSeguimiento) ?? "Pendiente"),
        fecha_entrevista: (s?.fecha_entrevista as string) ?? null,
        notas: (s?.notas as string) ?? null,
        responsable: (s?.responsable as string) ?? null,
        updated_at: s?.updated_at ? String(s.updated_at) : null,
      },
      documentos: docsPor.get(`${k}-${year}`) ?? 0,
    });
  }
  return out.sort((a, b) => b.veces - a.veces || (a.worker_name ?? "").localeCompare(b.worker_name ?? ""));
}

export async function guardarSeguimiento(input: {
  rut_key: string;
  year: number;
  worker_rut?: string | null;
  worker_name?: string | null;
  estado: EstadoSeguimiento;
  fecha_entrevista?: string | null;
  notas?: string | null;
  responsable?: string | null;
}) {
  await ensureReturnTables();
  const fecha = input.fecha_entrevista && /^\d{4}-\d{2}-\d{2}$/.test(input.fecha_entrevista) ? input.fecha_entrevista : null;
  await sql`
    INSERT INTO dosimetry_nr_followups (rut_key, year, worker_rut, worker_name, estado, fecha_entrevista, notas, responsable, updated_at)
    VALUES (${input.rut_key}, ${input.year}, ${input.worker_rut ?? null}, ${input.worker_name ?? null}, ${input.estado},
            ${fecha}, ${input.notas || null}, ${input.responsable || null}, now())
    ON CONFLICT (rut_key, year) DO UPDATE SET
      estado = EXCLUDED.estado, fecha_entrevista = EXCLUDED.fecha_entrevista, notas = EXCLUDED.notas,
      responsable = EXCLUDED.responsable, worker_rut = COALESCE(EXCLUDED.worker_rut, dosimetry_nr_followups.worker_rut),
      worker_name = COALESCE(EXCLUDED.worker_name, dosimetry_nr_followups.worker_name), updated_at = now()
  `;
}
