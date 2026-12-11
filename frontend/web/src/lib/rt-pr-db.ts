/**
 * Persistencia y estado del programa de protección radiológica de radioterapia.
 * Tablas propias (rt_pr_*) con restricciones en la base: lo que no puede ser
 * falso lo rechaza Postgres, no solo la interfaz. Las tablas antiguas
 * (rt_safety_devices, rt_radiation_surveys, linac_radiation_protection) quedan
 * intactas y sin uso: estaban vacías tras borrar los datos de prueba.
 */
import { sql } from "@/lib/db";
import {
  REQUISITOS, type EstadoRequisito, type Requisito, type Frecuencia, type EstadoItem, type PuntoMedicion,
  verificacionVigente, resumirLevantamiento, evaluarVerificacion, sumarMeses, diasEntre, porcentajeCumplimiento,
  ITEMS_VERIFICACION,
} from "@/lib/rt-pr";
import { hoyChile } from "@/lib/rt-qc";
import { personalRadioterapia } from "@/lib/rt-personal";

let listo: Promise<void> | null = null;

export function asegurarTablasPR(): Promise<void> {
  listo ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_verificaciones (
      id SERIAL PRIMARY KEY,
      linac_id INT REFERENCES linac_units(id) ON DELETE SET NULL,
      fecha DATE NOT NULL,
      frecuencia TEXT NOT NULL CHECK (frecuencia IN ('diaria','mensual','anual')),
      responsable TEXT NOT NULL CHECK (length(trim(responsable)) > 0),
      apto BOOLEAN NOT NULL,
      no_conformes INT NOT NULL CHECK (no_conformes >= 0),
      observaciones TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS rt_pr_verif_fecha_idx ON rt_pr_verificaciones (frecuencia, fecha DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS rt_pr_verif_linac_idx ON rt_pr_verificaciones (linac_id)`;
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_verificacion_items (
      verificacion_id INT NOT NULL REFERENCES rt_pr_verificaciones(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('conforme','no_conforme','no_aplica')),
      nota TEXT,
      PRIMARY KEY (verificacion_id, item_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_levantamientos (
      id SERIAL PRIMARY KEY,
      linac_id INT REFERENCES linac_units(id) ON DELETE SET NULL,
      fecha DATE NOT NULL,
      motivo TEXT NOT NULL CHECK (motivo IN ('inicial','modificacion','periodico','otro')),
      energia_mv NUMERIC(5,1) NOT NULL CHECK (energia_mv > 0),
      tasa_isocentro_gy_min NUMERIC(6,3) NOT NULL CHECK (tasa_isocentro_gy_min > 0),
      carga_gy_semana NUMERIC(8,1) NOT NULL CHECK (carga_gy_semana > 0),
      campo TEXT NOT NULL,
      instrumento_id INT REFERENCES instruments(id) ON DELETE SET NULL,
      instrumento TEXT NOT NULL CHECK (length(trim(instrumento)) > 0),
      calibracion_fecha DATE,
      opr TEXT NOT NULL CHECK (length(trim(opr)) > 0),
      aviso_cchen DATE,
      conclusion TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS rt_pr_lev_fecha_idx ON rt_pr_levantamientos (fecha DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS rt_pr_lev_instr_idx ON rt_pr_levantamientos (instrumento_id)`;
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_puntos (
      id SERIAL PRIMARY KEY,
      levantamiento_id INT NOT NULL REFERENCES rt_pr_levantamientos(id) ON DELETE CASCADE,
      orden INT NOT NULL,
      punto TEXT NOT NULL CHECK (length(trim(punto)) > 0),
      descripcion TEXT,
      barrera TEXT NOT NULL CHECK (barrera IN ('primaria','secundaria','puerta','techo','otra')),
      poblacion TEXT NOT NULL CHECK (poblacion IN ('ocupacional','publico')),
      ocupacion NUMERIC(6,4) NOT NULL CHECK (ocupacion > 0 AND ocupacion <= 1),
      uso NUMERIC(6,4) NOT NULL CHECK (uso > 0 AND uso <= 1),
      gantry_deg NUMERIC(5,1) CHECK (gantry_deg IS NULL OR (gantry_deg >= 0 AND gantry_deg < 360)),
      tasa_usv_h NUMERIC(12,3) NOT NULL CHECK (tasa_usv_h >= 0),
      fondo_usv_h NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (fondo_usv_h >= 0),
      UNIQUE (levantamiento_id, orden)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_requisitos (
      requisito_id TEXT PRIMARY KEY,
      estado TEXT NOT NULL CHECK (estado IN ('cumple','parcial','no_cumple','no_aplica')),
      evidencia TEXT,
      fecha_revision DATE,
      responsable TEXT,
      updated_by TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS rt_pr_requisitos_historial (
      id SERIAL PRIMARY KEY,
      requisito_id TEXT NOT NULL,
      estado TEXT NOT NULL,
      evidencia TEXT,
      fecha_revision DATE,
      responsable TEXT,
      updated_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS rt_pr_req_hist_idx ON rt_pr_requisitos_historial (requisito_id, created_at DESC)`;
  })().catch((e) => { listo = null; throw e; });
  return listo;
}

const d = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
async function intento<T>(f: () => Promise<T>): Promise<T | null> { try { return await f(); } catch { return null; } }

// ───────────────────────────── Verificaciones ─────────────────────────────

export interface VerificacionGuardar {
  linacId: number | null; fecha: string; frecuencia: Frecuencia; responsable: string; observaciones?: string | null;
  resultados: Record<string, { estado: EstadoItem; nota?: string | null }>; actor?: string | null;
}

export async function guardarVerificacion(v: VerificacionGuardar) {
  await asegurarTablasPR();
  const validos = new Set(ITEMS_VERIFICACION.map((i) => i.id));
  const entradas = Object.entries(v.resultados).filter(([k]) => validos.has(k));
  const ev = evaluarVerificacion(v.frecuencia, Object.fromEntries(entradas.map(([k, r]) => [k, r.estado])));
  if (ev.pendientes.length) throw new Error(`Faltan ${ev.pendientes.length} ítem(s) por verificar: ${ev.pendientes.map((p) => p.texto).slice(0, 3).join("; ")}…`);
  const { rows } = await sql`INSERT INTO rt_pr_verificaciones (linac_id, fecha, frecuencia, responsable, apto, no_conformes, observaciones, created_by)
    VALUES (${v.linacId}, ${v.fecha}, ${v.frecuencia}, ${v.responsable}, ${ev.aptoParaTratar}, ${ev.noConformes.length}, ${v.observaciones ?? null}, ${v.actor ?? null}) RETURNING id`;
  const id = Number(rows[0]!.id);
  await sql.query(
    `INSERT INTO rt_pr_verificacion_items (verificacion_id, item_id, estado, nota)
     SELECT $1, x.item_id, x.estado, x.nota FROM jsonb_to_recordset($2::jsonb) AS x(item_id text, estado text, nota text)`,
    [id, JSON.stringify(entradas.map(([k, r]) => ({ item_id: k, estado: r.estado, nota: r.nota || null })))],
  );
  return { id, apto: ev.aptoParaTratar, noConformes: ev.noConformes.map((i) => i.texto), bloqueantes: ev.bloqueantes.map((i) => i.texto) };
}

export async function listarVerificaciones(limite = 60) {
  await asegurarTablasPR();
  const { rows } = await sql`SELECT v.id, v.linac_id, v.fecha::text, v.frecuencia, v.responsable, v.apto, v.no_conformes, v.observaciones, v.created_by,
      COALESCE(json_agg(json_build_object('item', i.item_id, 'estado', i.estado, 'nota', i.nota)) FILTER (WHERE i.item_id IS NOT NULL), '[]') AS items
    FROM rt_pr_verificaciones v LEFT JOIN rt_pr_verificacion_items i ON i.verificacion_id = v.id
    GROUP BY v.id ORDER BY v.fecha DESC, v.id DESC LIMIT ${limite}`;
  return rows;
}

// ───────────────────────────── Levantamientos ─────────────────────────────

export interface LevantamientoGuardar {
  linacId: number | null; fecha: string; motivo: string; energiaMv: number; tasaIsocentroGyMin: number; cargaGySemana: number; campo: string;
  instrumentoId: number | null; instrumento: string; calibracionFecha: string | null; opr: string; avisoCchen: string | null; conclusion: string | null;
  puntos: (PuntoMedicion & { descripcion?: string | null; barrera: string; gantryDeg?: number | null })[]; actor?: string | null;
}

export async function guardarLevantamiento(l: LevantamientoGuardar) {
  await asegurarTablasPR();
  if (!l.puntos.length) throw new Error("Agregue al menos un punto de medición.");
  const { rows } = await sql`INSERT INTO rt_pr_levantamientos (linac_id, fecha, motivo, energia_mv, tasa_isocentro_gy_min, carga_gy_semana, campo,
      instrumento_id, instrumento, calibracion_fecha, opr, aviso_cchen, conclusion, created_by)
    VALUES (${l.linacId}, ${l.fecha}, ${l.motivo}, ${l.energiaMv}, ${l.tasaIsocentroGyMin}, ${l.cargaGySemana}, ${l.campo},
      ${l.instrumentoId}, ${l.instrumento}, ${l.calibracionFecha}, ${l.opr}, ${l.avisoCchen}, ${l.conclusion}, ${l.actor ?? null}) RETURNING id`;
  const id = Number(rows[0]!.id);
  try {
    await sql.query(
      `INSERT INTO rt_pr_puntos (levantamiento_id, orden, punto, descripcion, barrera, poblacion, ocupacion, uso, gantry_deg, tasa_usv_h, fondo_usv_h)
       SELECT $1, x.orden, x.punto, x.descripcion, x.barrera, x.poblacion, x.ocupacion, x.uso, x.gantry_deg, x.tasa_usv_h, x.fondo_usv_h
       FROM jsonb_to_recordset($2::jsonb) AS x(orden int, punto text, descripcion text, barrera text, poblacion text, ocupacion numeric, uso numeric, gantry_deg numeric, tasa_usv_h numeric, fondo_usv_h numeric)`,
      [id, JSON.stringify(l.puntos.map((p, i) => ({ orden: i + 1, punto: p.punto, descripcion: p.descripcion || null, barrera: p.barrera, poblacion: p.poblacion,
        ocupacion: p.ocupacion, uso: p.uso, gantry_deg: p.gantryDeg ?? null, tasa_usv_h: p.tasaUsvH, fondo_usv_h: p.fondoUsvH ?? 0 })))],
    );
  } catch (e) {
    await sql`DELETE FROM rt_pr_levantamientos WHERE id = ${id}`; // sin transacción en el driver HTTP: compensar
    throw e;
  }
  return { id };
}

export async function listarLevantamientos(limite = 30) {
  await asegurarTablasPR();
  const { rows } = await sql`SELECT l.*, l.fecha::text AS fecha, l.calibracion_fecha::text AS calibracion_fecha, l.aviso_cchen::text AS aviso_cchen,
      COALESCE(json_agg(json_build_object('punto', p.punto, 'descripcion', p.descripcion, 'barrera', p.barrera, 'poblacion', p.poblacion,
        'ocupacion', p.ocupacion::float, 'uso', p.uso::float, 'gantryDeg', p.gantry_deg::float, 'tasaUsvH', p.tasa_usv_h::float, 'fondoUsvH', p.fondo_usv_h::float) ORDER BY p.orden)
        FILTER (WHERE p.id IS NOT NULL), '[]') AS puntos
    FROM rt_pr_levantamientos l LEFT JOIN rt_pr_puntos p ON p.levantamiento_id = l.id
    GROUP BY l.id ORDER BY l.fecha DESC, l.id DESC LIMIT ${limite}`;
  return rows;
}

export async function eliminarLevantamiento(id: number) {
  await asegurarTablasPR();
  const { rows } = await sql`DELETE FROM rt_pr_levantamientos WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

// ───────────────────────────── Requisitos manuales ─────────────────────────────

export async function guardarRequisito(r: { id: string; estado: string; evidencia?: string | null; fechaRevision?: string | null; responsable?: string | null; actor?: string | null }) {
  await asegurarTablasPR();
  const req = REQUISITOS.find((x) => x.id === r.id);
  if (!req) throw new Error("Requisito desconocido.");
  if (req.auto) throw new Error("Este requisito se evalúa automáticamente con los datos del sistema.");
  await sql`INSERT INTO rt_pr_requisitos (requisito_id, estado, evidencia, fecha_revision, responsable, updated_by, updated_at)
    VALUES (${r.id}, ${r.estado}, ${r.evidencia ?? null}, ${r.fechaRevision ?? null}, ${r.responsable ?? null}, ${r.actor ?? null}, now())
    ON CONFLICT (requisito_id) DO UPDATE SET estado = EXCLUDED.estado, evidencia = EXCLUDED.evidencia, fecha_revision = EXCLUDED.fecha_revision,
      responsable = EXCLUDED.responsable, updated_by = EXCLUDED.updated_by, updated_at = now()`;
  await sql`INSERT INTO rt_pr_requisitos_historial (requisito_id, estado, evidencia, fecha_revision, responsable, updated_by)
    VALUES (${r.id}, ${r.estado}, ${r.evidencia ?? null}, ${r.fechaRevision ?? null}, ${r.responsable ?? null}, ${r.actor ?? null})`;
}

// ───────────────────────────── Estado del programa ─────────────────────────────

export interface EstadoReq {
  id: string; estado: EstadoRequisito; detalle: string; auto: boolean; href?: string;
  evidencia?: string | null; fechaRevision?: string | null; vence?: string | null; responsable?: string | null;
}

export interface EstadoPrograma {
  hoy: string;
  hayEquipo: boolean;
  energiaMaxMv: number | null;
  requisitos: EstadoReq[];
  porcentaje: number | null;
  verificacion: { diaria: string | null; mensual: string | null; anual: string | null; aptoUltima: boolean | null; bloqueantes: string[] };
  levantamiento: { fecha: string | null; veredicto: string | null; peor: string | null } | null;
}

const RANGO: Record<Frecuencia, number> = { diaria: 0, mensual: 1, anual: 2 };

export async function estadoPrograma(): Promise<EstadoPrograma> {
  await asegurarTablasPR();
  const hoy = hoyChile();
  const [unidades, instalaciones] = await Promise.all([
    intento(async () => (await sql`SELECT id, photon_energies, electron_energies FROM linac_units WHERE coalesce(operational_status,'activo') <> 'dado_de_baja'`).rows),
    intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM rt_facilities WHERE status IS DISTINCT FROM 'eliminado'`).rows[0]?.c ?? 0)),
  ]);
  const hayEquipo = (unidades?.length ?? 0) > 0;
  const hayServicio = hayEquipo || (instalaciones ?? 0) > 0;
  const energias = (unidades ?? []).flatMap((u) => `${u.photon_energies ?? ""} ${u.electron_energies ?? ""}`.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", ".")));
  const energiaMaxMv = energias.length ? Math.max(...energias) : null;

  // Verificaciones: una de mayor período también cubre las menores en su fecha.
  const verifs = (await intento(async () => (await sql`SELECT v.id, v.fecha::text AS fecha, v.frecuencia, v.apto,
      COALESCE(array_agg(i.item_id) FILTER (WHERE i.estado = 'no_conforme'), '{}') AS nc
    FROM rt_pr_verificaciones v LEFT JOIN rt_pr_verificacion_items i ON i.verificacion_id = v.id
    WHERE v.fecha >= CURRENT_DATE - INTERVAL '400 days' GROUP BY v.id ORDER BY v.fecha DESC, v.id DESC`).rows)) ?? [];
  const ultimaDe = (f: Frecuencia) => verifs.find((v) => RANGO[v.frecuencia as Frecuencia] >= RANGO[f])?.fecha ?? null;
  const ult = verifs[0];
  const bloqueantes = ult && !ult.apto ? (ult.nc as string[]).map((id) => ITEMS_VERIFICACION.find((i) => i.id === id)).filter((i) => i?.bloquea).map((i) => i!.texto) : [];
  const verificacion = { diaria: ultimaDe("diaria"), mensual: ultimaDe("mensual"), anual: ultimaDe("anual"), aptoUltima: ult ? Boolean(ult.apto) : null, bloqueantes };

  const lev = await intento(async () => {
    const { rows } = await sql`SELECT l.id, l.fecha::text AS fecha, l.carga_gy_semana::float AS w, l.tasa_isocentro_gy_min::float AS r,
        json_agg(json_build_object('punto', p.punto, 'poblacion', p.poblacion, 'ocupacion', p.ocupacion::float, 'uso', p.uso::float, 'tasaUsvH', p.tasa_usv_h::float, 'fondoUsvH', p.fondo_usv_h::float)) AS puntos
      FROM rt_pr_levantamientos l JOIN rt_pr_puntos p ON p.levantamiento_id = l.id GROUP BY l.id ORDER BY l.fecha DESC, l.id DESC LIMIT 1`;
    if (!rows[0]) return null;
    const r = resumirLevantamiento(rows[0].puntos, { cargaGySemana: rows[0].w, tasaIsocentroGyMin: rows[0].r });
    return { fecha: d(rows[0].fecha), veredicto: r.veredicto, peor: r.peor ? `${r.peor.punto} (${Math.round(r.peor.fraccion * 100)} % de la restricción)` : null };
  });

  const blindaje = await intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM blindaje_linac_designs WHERE coalesce(modality,'linac') = 'linac'`).rows[0]?.c ?? 0));
  const detector = await intento(async () => {
    const { rows } = await sql`SELECT i.name, (SELECT MAX(c.calibration_date) FROM calibrations c WHERE c.instrument_id = i.id)::text AS cal
      FROM instruments i WHERE coalesce(i.service,'') ILIKE '%radioter%' OR coalesce(i.location,'') ILIKE ANY (ARRAY['%radioter%','%bunker%','%búnker%','%linac%'])`;
    return rows;
  });
  const simulacro = await intento(async () => {
    const { rows } = await sql`SELECT MAX(drill_date)::text AS todos,
        MAX(drill_date) FILTER (WHERE concat_ws(' ', scenario, location, notes) ILIKE ANY (ARRAY['%radioter%','%acelerador%','%linac%','%búnker%','%bunker%']))::text AS rt
      FROM emergency_drills WHERE coalesce(active, true)`;
    return rows[0] ?? null;
  });
  const personal = await intento(personalRadioterapia);
  const qc = await intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM linac_qc_tests WHERE test_date >= CURRENT_DATE - INTERVAL '35 days'`).rows[0]?.c ?? 0));
  const manuales = (await intento(async () => (await sql`SELECT requisito_id, estado, evidencia, fecha_revision::text AS fecha_revision, responsable FROM rt_pr_requisitos`).rows)) ?? [];
  const manual = new Map(manuales.map((m) => [m.requisito_id as string, m]));

  const sinEquipo = (r: Requisito): EstadoReq => ({ id: r.id, auto: true, estado: "sin_evaluar", detalle: "Se evalúa cuando el acelerador esté registrado." });

  const evaluar = (r: Requisito): EstadoReq => {
    if (r.auto) {
      switch (r.auto) {
        case "verif_diaria": case "verif_mensual": case "verif_anual": {
          if (!hayEquipo) return sinEquipo(r);
          const f = r.auto.replace("verif_", "") as Frecuencia;
          const u = verificacion[f];
          const ok = verificacionVigente(f, u, hoy);
          return { id: r.id, auto: true, href: "/radioterapia/proteccion/verificacion", estado: ok ? (verificacion.aptoUltima === false ? "parcial" : "cumple") : "no_cumple",
            detalle: u ? `Última: ${u}${ok ? "" : " (vencida)"}${ok && verificacion.aptoUltima === false ? " · con no conformidades" : ""}` : "Sin registros." };
        }
        case "levantamiento": {
          if (!hayServicio) return sinEquipo(r);
          if (!lev) return { id: r.id, auto: true, href: "/radioterapia/proteccion/levantamiento", estado: "no_cumple", detalle: "Sin levantamiento registrado." };
          const vig = lev.fecha ? diasEntre(lev.fecha, hoy) <= 366 : false;
          return { id: r.id, auto: true, href: "/radioterapia/proteccion/levantamiento", vence: lev.fecha ? sumarMeses(lev.fecha, 12) : null,
            estado: !vig || lev.veredicto === "no_conforme" ? "no_cumple" : lev.veredicto === "observaciones" ? "parcial" : "cumple",
            detalle: `Último ${lev.fecha}: ${lev.veredicto?.replace("_", " ")}${lev.peor ? ` · peor punto ${lev.peor}` : ""}${vig ? "" : " · más de 12 meses"}` };
        }
        case "blindaje":
          return { id: r.id, auto: true, href: "/blindaje", estado: blindaje ? "parcial" : hayServicio ? "no_cumple" : "sin_evaluar",
            detalle: blindaje ? `${blindaje} diseño(s) LINAC en el módulo Blindaje. Falta la memoria aprobada por CCHEN.` : "Sin diseño de blindaje LINAC." };
        case "detector_cal": {
          if (!hayServicio) return sinEquipo(r);
          const ds = detector ?? [];
          if (!ds.length) return { id: r.id, auto: true, href: "/linac/instrument-validation", estado: "no_cumple", detalle: "No hay detectores asignados a Radioterapia en Instrumentos." };
          const vencidos = ds.filter((x) => !x.cal || diasEntre(String(x.cal), hoy) > 365);
          return { id: r.id, auto: true, href: "/linac/instrument-validation", estado: vencidos.length === 0 ? "cumple" : vencidos.length < ds.length ? "parcial" : "no_cumple",
            detalle: `${ds.length - vencidos.length} de ${ds.length} con calibración de menos de 1 año${vencidos.length ? ` · vencidos: ${vencidos.map((x) => x.name).slice(0, 3).join(", ")}` : ""}` };
        }
        case "simulacro": {
          if (!hayServicio) return sinEquipo(r);
          const rt = simulacro?.rt ? d(simulacro.rt) : null, todos = simulacro?.todos ? d(simulacro.todos) : null;
          if (rt && diasEntre(rt, hoy) <= 366) return { id: r.id, auto: true, href: "/emergency-drills", estado: "cumple", detalle: `Ejercicio en radioterapia: ${rt}`, vence: sumarMeses(rt, 12) };
          return { id: r.id, auto: true, href: "/emergency-drills", estado: todos && diasEntre(todos, hoy) <= 366 ? "parcial" : "no_cumple",
            detalle: todos ? `Último simulacro del hospital ${todos}; ninguno específico del búnker en 12 meses.` : "Sin simulacros registrados." };
        }
        case "capacitacion": case "poe_dosimetria": case "personal_minimo": {
          const poe = (personal?.poe ?? []).filter((p) => p.activo);
          if (!hayServicio) return sinEquipo(r);
          if (!poe.length) return { id: r.id, auto: true, href: "/radioterapia/personal", estado: "no_cumple", detalle: "No hay trabajadores activos con servicio Radioterapia." };
          if (r.auto === "personal_minimo") return { id: r.id, auto: true, href: "/radioterapia/personal", estado: poe.length >= 2 ? "parcial" : "no_cumple",
            detalle: `${poe.length} POE activo(s). Confirme que cada equipo tiene operador CCHEN, profesional con autorización de desempeño y OPR.` };
          if (r.auto === "poe_dosimetria") {
            const con = poe.filter((p) => p.ultimoTrimestre).length;
            return { id: r.id, auto: true, href: "/radioterapia/personal", estado: con === poe.length ? "cumple" : con ? "parcial" : "no_cumple", detalle: `${con} de ${poe.length} con lecturas en Dosimetría.` };
          }
          const vig = poe.filter((p) => p.capacitacionVence && p.capacitacionVence >= hoy).length;
          return { id: r.id, auto: true, href: "/radioterapia/capacitacion", estado: vig === poe.length ? "cumple" : vig ? "parcial" : "no_cumple", detalle: `${vig} de ${poe.length} con capacitación vigente.` };
        }
        case "qc_programa":
          if (!hayEquipo) return sinEquipo(r);
          return { id: r.id, auto: true, href: "/linac/qc", estado: qc ? "parcial" : "no_cumple", detalle: qc ? `${qc} control(es) en 35 días. El detalle por prueba está en Control de calidad.` : "Sin controles en 35 días." };
      }
    }
    const m = manual.get(r.id);
    if (!m) return { id: r.id, auto: false, estado: "sin_evaluar", detalle: "Sin evaluar." };
    const vence = r.revisionMeses && m.fecha_revision ? sumarMeses(m.fecha_revision, r.revisionMeses) : null;
    const vencido = vence != null && vence < hoy && m.estado !== "no_aplica";
    return { id: r.id, auto: false, estado: vencido ? "no_cumple" : (m.estado as EstadoRequisito), detalle: vencido ? `Revisión vencida el ${vence}.` : m.evidencia || "",
      evidencia: m.evidencia, fechaRevision: m.fecha_revision, vence, responsable: m.responsable };
  };

  // Neutrones: solo aplica sobre 10 MeV (NS‑04.0 §2.1.5)
  const requisitos = REQUISITOS.map((r) => {
    if (r.id === "neutrones" && energiaMaxMv != null && energiaMaxMv <= 10 && !manual.has(r.id)) return { id: r.id, auto: false, estado: "no_aplica" as const, detalle: `Energía máxima ${energiaMaxMv} MV ≤ 10 MV.` };
    return evaluar(r);
  });
  return { hoy, hayEquipo, energiaMaxMv, requisitos, porcentaje: porcentajeCumplimiento(requisitos.map((r) => r.estado)), verificacion, levantamiento: lev };
}
