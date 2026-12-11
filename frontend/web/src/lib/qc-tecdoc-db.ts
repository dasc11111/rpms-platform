/**
 * Persistencia del programa de control de calidad TECDOC‑602.
 * Tablas nuevas (aditivas): qc_tecdoc_equipos y qc_tecdoc_registros.
 * Las tablas antiguas qc_gammacamara_*, qc_spect_*, qc_petct_* (vacías) no se tocan.
 * El activímetro sigue registrando precisión/linealidad/fondo/geometría en
 * qc_activimetro_tecdoc_controles (Anexo QA 08); aquí solo se lee su estado.
 */
import { sql } from "@/lib/db";
import { ensureActivimetroTecdocTables } from "@/lib/activimetro-tecdoc-db";
import {
  prueba, evaluar, tipoEquipo, FRECUENCIAS, n, hoyChile, REFS_CON_DECAIMIENTO, diaEpoch,
  type EquipoQC, type Estado, type Evaluacion, type Frecuencia, type TipoEquipo, type UltimoControl, type Valores,
} from "@/lib/qc-tecdoc";

let ready: Promise<void> | null = null;

export function ensureQcTecdocTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS qc_tecdoc_equipos (
          id             SERIAL PRIMARY KEY,
          tipo           TEXT NOT NULL,
          nombre         TEXT NOT NULL,
          marca          TEXT,
          modelo         TEXT,
          serie          TEXT,
          ubicacion      TEXT,
          estado         TEXT NOT NULL DEFAULT 'en_servicio',
          fuente         JSONB,
          referencias    JSONB NOT NULL DEFAULT '{}'::jsonb,
          tolerancias    JSONB NOT NULL DEFAULT '{}'::jsonb,
          frecuencias    JSONB NOT NULL DEFAULT '{}'::jsonb,
          notas          TEXT,
          activimetro_id INTEGER,
          activo         BOOLEAN NOT NULL DEFAULT TRUE,
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS qc_tecdoc_registros (
          id               SERIAL PRIMARY KEY,
          equipo_id        INTEGER NOT NULL REFERENCES qc_tecdoc_equipos(id),
          prueba           TEXT NOT NULL,
          fecha            DATE NOT NULL,
          hora             TEXT,
          operador         TEXT,
          valores          JSONB NOT NULL DEFAULT '{}'::jsonb,
          resultado        JSONB,
          estado           TEXT NOT NULL,
          valor_principal  DOUBLE PRECISION,
          observaciones    TEXT,
          accion           TEXT,
          creado_por       TEXT,
          activo           BOOLEAN NOT NULL DEFAULT TRUE,
          created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS qc_tecdoc_reg_idx ON qc_tecdoc_registros (equipo_id, prueba, fecha DESC) WHERE activo`;
      // El activímetro ya existe en su módulo: se refleja una vez aquí para que tenga ficha y controles diarios.
      await ensureActivimetroTecdocTables();
      await sql`
        INSERT INTO qc_tecdoc_equipos (tipo, nombre, marca, modelo, serie, activimetro_id, fuente)
        SELECT 'activimetro', 'Activímetro' || coalesce(' ' || nullif(trim(coalesce(a.marca,'') || ' ' || coalesce(a.modelo,'')), ''), ''),
               a.marca, a.modelo, a.serie, a.id, '{"nuclido":"Cs-137"}'::jsonb
        FROM qc_activimetro_tecdoc_equipos a
        WHERE a.activo AND NOT EXISTS (SELECT 1 FROM qc_tecdoc_equipos e WHERE e.activimetro_id = a.id)`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

const txt = (v: unknown, max = 500): string | null => {
  const s = v == null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
};
const iso = (v: unknown): string | null => {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(s) ? s.slice(0, 10) : null;
};
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function numMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(obj(v))) { const y = n(x); if (y != null) out[k.slice(0, 40)] = y; }
  return out;
}

export function filaEquipo(r: Record<string, unknown>): EquipoQC {
  const tol: Record<string, Record<string, number>> = {};
  for (const [k, v] of Object.entries(obj(r.tolerancias))) tol[k] = numMap(v);
  const fr: Record<string, Frecuencia> = {};
  for (const [k, v] of Object.entries(obj(r.frecuencias))) if (typeof v === "string" && v in FRECUENCIAS) fr[k] = v as Frecuencia;
  const f = obj(r.fuente);
  return {
    id: Number(r.id), tipo: String(r.tipo) as TipoEquipo, nombre: String(r.nombre ?? ""), marca: txt(r.marca), modelo: txt(r.modelo),
    serie: txt(r.serie), ubicacion: txt(r.ubicacion), estado: (["en_servicio", "fuera_servicio", "baja"].includes(String(r.estado)) ? r.estado : "en_servicio") as EquipoQC["estado"],
    fuente: Object.keys(f).length ? { nuclido: txt(f.nuclido) ?? undefined, actividad_mbq: n(f.actividad_mbq) ?? undefined, fecha: iso(f.fecha) ?? undefined } : null,
    referencias: numMap(r.referencias), tolerancias: tol, frecuencias: fr, notas: txt(r.notas, 2000),
    activimetro_id: r.activimetro_id == null ? null : Number(r.activimetro_id),
  };
}

export interface RegistroQC {
  id: number; equipo_id: number; prueba: string; fecha: string; hora: string | null; operador: string | null;
  valores: Valores; resultado: Evaluacion | null; estado: Estado; valor_principal: number | null;
  observaciones: string | null; accion: string | null; created_at: string;
}

function filaRegistro(r: Record<string, unknown>): RegistroQC {
  return {
    id: Number(r.id), equipo_id: Number(r.equipo_id), prueba: String(r.prueba), fecha: iso(r.fecha)!, hora: txt(r.hora),
    operador: txt(r.operador), valores: obj(r.valores), resultado: (r.resultado ?? null) as Evaluacion | null,
    estado: String(r.estado) as Estado, valor_principal: n(r.valor_principal), observaciones: txt(r.observaciones, 2000),
    accion: txt(r.accion, 2000), created_at: String(r.created_at ?? ""),
  };
}

export async function listarEquipos(incluirBaja = false): Promise<EquipoQC[]> {
  const { rows } = await sql`SELECT * FROM qc_tecdoc_equipos WHERE activo ORDER BY (tipo='activimetro') DESC, tipo, nombre`;
  return rows.map(filaEquipo).filter((e) => incluirBaja || e.estado !== "baja");
}

export async function obtenerEquipo(id: number): Promise<EquipoQC | null> {
  const { rows } = await sql`SELECT * FROM qc_tecdoc_equipos WHERE id=${id} AND activo`;
  return rows[0] ? filaEquipo(rows[0]) : null;
}

export function normalizarEquipo(b: Record<string, unknown>): Omit<EquipoQC, "id" | "activimetro_id"> | string {
  const tipo = String(b.tipo ?? "");
  if (!tipoEquipo(tipo)) return "Tipo de equipo no válido.";
  const nombre = txt(b.nombre, 120);
  if (!nombre) return "Falta el nombre del equipo.";
  const e = filaEquipo({ ...b, id: 0, tipo, nombre });
  return { tipo: e.tipo, nombre: e.nombre, marca: e.marca, modelo: e.modelo, serie: e.serie, ubicacion: e.ubicacion, estado: e.estado, fuente: e.fuente, referencias: e.referencias, tolerancias: e.tolerancias, frecuencias: e.frecuencias, notas: e.notas };
}

export async function guardarEquipo(id: number | null, b: Record<string, unknown>): Promise<EquipoQC> {
  const e = normalizarEquipo(b);
  if (typeof e === "string") throw new Error(e);
  const fuente = e.fuente ? JSON.stringify(e.fuente) : null;
  if (id) {
    const { rows } = await sql`
      UPDATE qc_tecdoc_equipos SET tipo=${e.tipo}, nombre=${e.nombre}, marca=${e.marca}, modelo=${e.modelo}, serie=${e.serie},
        ubicacion=${e.ubicacion}, estado=${e.estado}, fuente=${fuente}::jsonb, referencias=${JSON.stringify(e.referencias)}::jsonb,
        tolerancias=${JSON.stringify(e.tolerancias)}::jsonb, frecuencias=${JSON.stringify(e.frecuencias)}::jsonb, notas=${e.notas}, updated_at=now()
      WHERE id=${id} AND activo RETURNING *`;
    if (!rows[0]) throw new Error("Equipo no encontrado.");
    return filaEquipo(rows[0]!);
  }
  const { rows } = await sql`
    INSERT INTO qc_tecdoc_equipos (tipo, nombre, marca, modelo, serie, ubicacion, estado, fuente, referencias, tolerancias, frecuencias, notas)
    VALUES (${e.tipo}, ${e.nombre}, ${e.marca}, ${e.modelo}, ${e.serie}, ${e.ubicacion}, ${e.estado}, ${fuente}::jsonb,
      ${JSON.stringify(e.referencias)}::jsonb, ${JSON.stringify(e.tolerancias)}::jsonb, ${JSON.stringify(e.frecuencias)}::jsonb, ${e.notas})
    RETURNING *`;
  return filaEquipo(rows[0]!);
}

export async function listarRegistros(f: { equipo?: number | null; prueba?: string | null; desde?: string | null; limite?: number } = {}): Promise<RegistroQC[]> {
  const lim = Math.min(Math.max(f.limite ?? 2000, 1), 5000);
  const { rows } = await sql`
    SELECT * FROM qc_tecdoc_registros
    WHERE activo
      AND (${f.equipo ?? null}::int IS NULL OR equipo_id = ${f.equipo ?? null}::int)
      AND (${f.prueba ?? null}::text IS NULL OR prueba = ${f.prueba ?? null}::text)
      AND (${f.desde ?? null}::date IS NULL OR fecha >= ${f.desde ?? null}::date)
    ORDER BY fecha DESC, id DESC LIMIT ${lim}`;
  return rows.map(filaRegistro);
}

/** Último control por equipo y prueba (incluye los del activímetro registrados en su módulo). */
export async function ultimosControles(equipos: EquipoQC[]): Promise<Record<number, UltimoControl[]>> {
  const out: Record<number, UltimoControl[]> = {};
  for (const e of equipos) out[e.id] = [];
  const { rows } = await sql`
    SELECT DISTINCT ON (equipo_id, prueba) equipo_id, prueba, fecha::text AS fecha, estado
    FROM qc_tecdoc_registros WHERE activo ORDER BY equipo_id, prueba, fecha DESC, id DESC`;
  for (const r of rows) out[Number(r.equipo_id)]?.push({ prueba: String(r.prueba), fecha: String(r.fecha).slice(0, 10), estado: r.estado as Estado });

  const act = equipos.filter((e) => e.activimetro_id != null);
  if (act.length) {
    const { rows: ar } = await sql`
      SELECT DISTINCT ON (equipo_id, tipo) equipo_id, tipo, fecha::text AS fecha, estado
      FROM qc_activimetro_tecdoc_controles WHERE activo ORDER BY equipo_id, tipo, fecha DESC, id DESC`;
    const mapa: Record<string, Estado> = { PASO: "cumple", DENTRO: "cumple", "NO PASO": "no_cumple", INVESTIGAR: "advertencia", PENDIENTE: "incompleto" };
    for (const e of act) {
      for (const r of ar.filter((x) => Number(x.equipo_id) === e.activimetro_id || (x.equipo_id == null && act.length === 1))) {
        out[e.id]!.push({ prueba: `act_${r.tipo}`, fecha: String(r.fecha).slice(0, 10), estado: mapa[String(r.estado)] ?? "incompleto" });
      }
    }
  }
  return out;
}

export async function registrar(b: Record<string, unknown>, quien: string | null): Promise<RegistroQC> {
  const eqId = n(b.equipo_id);
  const eq = eqId ? await obtenerEquipo(eqId) : null;
  if (!eq) throw new Error("Equipo no encontrado.");
  const p = prueba(String(b.prueba ?? ""));
  if (!p || !p.tipos.includes(eq.tipo)) throw new Error("La prueba no corresponde a este equipo.");
  if (p.externo) throw new Error("Esta prueba se registra en el módulo del activímetro.");
  const fecha = iso(b.fecha) ?? hoyChile();
  if (fecha > hoyChile()) throw new Error("La fecha no puede ser futura.");
  const valores = obj(b.valores);
  // El resultado siempre se recalcula en el servidor.
  const r = evaluar(p, valores, eq, fecha);
  const { rows } = await sql`
    INSERT INTO qc_tecdoc_registros (equipo_id, prueba, fecha, hora, operador, valores, resultado, estado, valor_principal, observaciones, accion, creado_por)
    VALUES (${eq.id}, ${p.codigo}, ${fecha}, ${txt(b.hora, 5)}, ${txt(b.operador, 120) ?? quien}, ${JSON.stringify(valores)}::jsonb,
      ${JSON.stringify(r)}::jsonb, ${r.estado}, ${r.principal?.valor ?? null}, ${txt(b.observaciones, 2000)}, ${txt(b.accion, 2000)}, ${quien})
    RETURNING *`;
  // «Guardar como referencia»: actualiza la línea base del equipo con los campos marcados.
  const nuevas = numMap(b.nuevas_referencias);
  for (const k of REFS_CON_DECAIMIENTO) if (nuevas[k] != null) nuevas[`${k}_dia`] = diaEpoch(fecha);
  if (Object.keys(nuevas).length) {
    await sql`UPDATE qc_tecdoc_equipos SET referencias = referencias || ${JSON.stringify(nuevas)}::jsonb, updated_at=now() WHERE id=${eq.id}`;
  }
  return filaRegistro(rows[0]!);
}

export async function anularRegistro(id: number, motivo: string | null, quien: string | null): Promise<boolean> {
  const { rows } = await sql`
    UPDATE qc_tecdoc_registros SET activo=false,
      observaciones = coalesce(observaciones || E'\n', '') || ${`Anulado${quien ? " por " + quien : ""}: ${motivo ?? "sin motivo"}`}
    WHERE id=${id} AND activo RETURNING id`;
  return !!rows[0];
}
