/**
 * Motor de Indicadores de Desempeño del Programa de Protección Radiológica.
 *
 * Calcula, en tiempo real y solo con consultas de LECTURA, los KPIs que se
 * muestran en el Panel de Desempeño PR (pantalla de inicio). Cada indicador
 * se calcula desde la tabla donde realmente están los datos del hospital
 * (p. ej. dosimetry_quarterly para dosis) y nunca escribe ni altera tablas.
 *
 * Marco de referencia:
 *  - OIEA GSR Part 3 (2014), Anexo III: límites de dosis ocupacional
 *    (20 mSv/año efectiva promediada en 5 años, 20 mSv/año cristalino,
 *    500 mSv/año piel y extremidades).
 *  - OIEA GSG-7 (2018): vigilancia radiológica ocupacional y niveles de
 *    registro / investigación.
 *  - OIEA GSR Part 2 / GS-G-3.1: sistema de gestión y mejora continua.
 *  - DS 3/1985 y DS 133/1984 (Chile) y exigencias de la CCHEN / SEREMI.
 *
 * Si una tabla no existe o una consulta falla, el indicador queda en estado
 * "sin datos" en lugar de romper el panel.
 */
import { sql } from "@/lib/db";
import { daysRemaining } from "@/lib/authorization";

export type KpiStatus = "green" | "yellow" | "red" | "none";

export type KpiCategory =
  | "Exposición ocupacional"
  | "Vigilancia radiológica"
  | "Equipos e instrumentación"
  | "Cumplimiento y gestión"
  | "Seguridad y eventos";

export const KPI_CATEGORIES: KpiCategory[] = [
  "Exposición ocupacional",
  "Vigilancia radiológica",
  "Equipos e instrumentación",
  "Cumplimiento y gestión",
  "Seguridad y eventos",
];

export interface Kpi {
  id: string;
  category: KpiCategory;
  name: string;
  /** Valor numérico principal (null = sin datos). */
  value: number | null;
  unit: string;
  /** Texto corto bajo el valor, p. ej. "331 POE · 3T 2026". */
  detail: string;
  /** Meta o criterio de aceptación legible. */
  target: string;
  status: KpiStatus;
  reference: string;
  href: string;
  /** Valor del período anterior comparable, para la flecha de tendencia. */
  previous?: number | null;
  /** true si un valor menor es mejor (define el color de la tendencia). */
  lowerIsBetter?: boolean;
}

export interface DoseQuarterPoint {
  label: string;
  year: number;
  quarter: number;
  workers: number;
  mean: number;
  max: number;
  collective: number;
}

export interface CriticalWorker {
  rut: string;
  name: string;
  service: string;
  body12m: number;
  lens12m: number;
  skin12m: number;
}

export interface PrPerformance {
  computedAt: string;
  period: { year: number; quarter: number; label: string } | null;
  score: number | null;
  counts: Record<KpiStatus, number>;
  kpis: Kpi[];
  doseSeries: DoseQuarterPoint[];
  criticalWorkers: CriticalWorker[];
}

// ── utilidades ────────────────────────────────────────────────────────────

const n = (v: unknown): number => {
  const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
};

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

async function rows<T = Record<string, unknown>>(q: PromiseLike<unknown>): Promise<T[] | null> {
  try {
    const r = (await q) as unknown as T[];
    return Array.isArray(r) ? r : null;
  } catch {
    return null;
  }
}

/** Semáforo para indicadores donde mayor es mejor (porcentajes de cumplimiento). */
const higherBetter = (v: number, green: number, yellow: number): KpiStatus =>
  v >= green ? "green" : v >= yellow ? "yellow" : "red";

/** Semáforo para indicadores donde menor es mejor (dosis, vencidos, eventos). */
const lowerBetter = (v: number, green: number, yellow: number): KpiStatus =>
  v <= green ? "green" : v <= yellow ? "yellow" : "red";

const pct = (a: number, b: number) => (b > 0 ? round((a / b) * 100, 1) : 0);

const STATUS_POINTS: Record<KpiStatus, number> = { green: 100, yellow: 60, red: 0, none: 0 };

// ── cálculo ───────────────────────────────────────────────────────────────

export async function computePrPerformance(): Promise<PrPerformance> {
  const kpis: Kpi[] = [];
  const today = new Date();

  // ═════════ 1. EXPOSICIÓN OCUPACIONAL (dosimetry_quarterly) ═════════
  const periodRows = await rows<{ year: number; quarter: number }>(sql`
    SELECT year, quarter FROM dosimetry_quarterly
    WHERE year IS NOT NULL AND quarter IS NOT NULL
    GROUP BY year, quarter ORDER BY year DESC, quarter DESC LIMIT 8`);
  const periods = (periodRows ?? []).map((r) => ({ year: n(r.year), quarter: n(r.quarter) }));
  const cur = periods[0] ?? null;
  const prevYear = cur ? periods.find((p) => p.year === cur.year - 1 && p.quarter === cur.quarter) ?? null : null;
  const period = cur ? { ...cur, label: `${cur.quarter}T ${cur.year}` } : null;

  // Serie trimestral (máximo por trabajador, para no duplicar dosímetros)
  const seriesRows = await rows<Record<string, unknown>>(sql`
    WITH w AS (
      SELECT year, quarter, worker_rut,
             MAX(COALESCE(dose_body,0)) AS dose,
             MAX(COALESCE(accum_12m_body,0)) AS b12
      FROM dosimetry_quarterly
      WHERE year IS NOT NULL AND quarter IS NOT NULL AND worker_rut IS NOT NULL
      GROUP BY year, quarter, worker_rut
    )
    SELECT year, quarter, COUNT(*)::int AS workers,
           AVG(dose) AS mean, MAX(dose) AS max, SUM(dose) AS collective
    FROM w GROUP BY year, quarter ORDER BY year DESC, quarter DESC LIMIT 8`);
  const doseSeries: DoseQuarterPoint[] = (seriesRows ?? [])
    .map((r) => ({
      year: n(r.year),
      quarter: n(r.quarter),
      label: `${n(r.quarter)}T ${String(n(r.year)).slice(2)}`,
      workers: n(r.workers),
      mean: round(n(r.mean), 3),
      max: round(n(r.max), 2),
      collective: round(n(r.collective), 2),
    }))
    .reverse();

  type Agg = { workers: number; mean12: number; max12: number; coll12: number; lens12: number; skin12: number; inv: number; interv: number };
  const aggFor = async (p: { year: number; quarter: number } | null): Promise<Agg | null> => {
    if (!p) return null;
    const r = await rows<Record<string, unknown>>(sql`
      WITH w AS (
        SELECT worker_rut,
               MAX(COALESCE(accum_12m_body,0)) AS b12,
               MAX(COALESCE(accum_12m_lens,0)) AS l12,
               MAX(COALESCE(accum_12m_skin,0)) AS s12,
               BOOL_OR(level = 'investigacion') AS inv,
               BOOL_OR(level = 'intervencion') AS interv
        FROM dosimetry_quarterly
        WHERE year = ${p.year} AND quarter = ${p.quarter} AND worker_rut IS NOT NULL
        GROUP BY worker_rut
      )
      SELECT COUNT(*)::int AS workers, AVG(b12) AS mean12, MAX(b12) AS max12, SUM(b12) AS coll12,
             MAX(l12) AS lens12, MAX(s12) AS skin12,
             COUNT(*) FILTER (WHERE inv AND NOT interv)::int AS inv,
             COUNT(*) FILTER (WHERE interv)::int AS interv
      FROM w`);
    if (!r || !r[0]) return null;
    const x = r[0];
    return {
      workers: n(x.workers), mean12: n(x.mean12), max12: n(x.max12), coll12: n(x.coll12),
      lens12: n(x.lens12), skin12: n(x.skin12), inv: n(x.inv), interv: n(x.interv),
    };
  };
  const a = await aggFor(cur);
  const aPrev = await aggFor(prevYear);
  const perLabel = period ? period.label : "sin período";

  kpis.push({
    id: "dose_max_12m",
    category: "Exposición ocupacional",
    name: "Dosis efectiva máxima POE (12 meses)",
    value: a ? round(a.max12, 2) : null,
    unit: "mSv",
    detail: a ? `${a.workers} POE monitoreados · ${perLabel}` : "Sin registros de dosimetría",
    target: "≤ 6 mSv (categoría B) · límite 20 mSv/año",
    status: a ? lowerBetter(a.max12, 6, 20) : "none",
    reference: "OIEA GSR Part 3, Anexo III · DS 3/1985",
    href: "/dosimetry/stats",
    previous: aPrev ? round(aPrev.max12, 2) : null,
    lowerIsBetter: true,
  });
  kpis.push({
    id: "dose_mean_12m",
    category: "Exposición ocupacional",
    name: "Dosis efectiva media POE (12 meses)",
    value: a ? round(a.mean12, 3) : null,
    unit: "mSv",
    detail: a ? `Promedio de ${a.workers} POE · ${perLabel}` : "Sin registros",
    target: "≤ 1 mSv/año (meta ALARA)",
    status: a ? lowerBetter(a.mean12, 1, 6) : "none",
    reference: "Optimización ALARA · OIEA GSR Part 3 §3.76",
    href: "/alara",
    previous: aPrev ? round(aPrev.mean12, 3) : null,
    lowerIsBetter: true,
  });
  kpis.push({
    id: "investigation_levels",
    category: "Exposición ocupacional",
    name: "POE sobre nivel de investigación / intervención",
    value: a ? a.inv + a.interv : null,
    unit: "POE",
    detail: a ? `${a.inv} investigación · ${a.interv} intervención · ${perLabel}` : "Sin registros",
    target: "0 (investigación ≥ 1,6 mSv/trim · intervención ≥ 5 mSv/trim)",
    status: a ? (a.interv > 0 ? "red" : a.inv > 0 ? "yellow" : "green") : "none",
    reference: "OIEA GSG-7 §3.113 (niveles de referencia)",
    href: "/dosimetry/stats",
    lowerIsBetter: true,
  });
  kpis.push({
    id: "dose_lens_12m",
    category: "Exposición ocupacional",
    name: "Dosis máxima a cristalino Hp(3) (12 meses)",
    value: a ? round(a.lens12, 2) : null,
    unit: "mSv",
    detail: a ? `Máximo individual · ${perLabel}` : "Sin registros",
    target: "≤ 6 mSv · límite 20 mSv/año",
    status: a ? lowerBetter(a.lens12, 6, 20) : "none",
    reference: "OIEA GSR Part 3, Anexo III (cristalino)",
    href: "/dosimetry/stats",
    previous: aPrev ? round(aPrev.lens12, 2) : null,
    lowerIsBetter: true,
  });
  kpis.push({
    id: "dose_skin_12m",
    category: "Exposición ocupacional",
    name: "Dosis máxima piel / extremidades Hp(0,07) (12 meses)",
    value: a ? round(a.skin12, 2) : null,
    unit: "mSv",
    detail: a ? `Máximo individual · ${perLabel}` : "Sin registros",
    target: "≤ 150 mSv · límite 500 mSv/año",
    status: a ? lowerBetter(a.skin12, 150, 500) : "none",
    reference: "OIEA GSR Part 3, Anexo III (piel y extremidades)",
    href: "/dosimetry/stats",
    previous: aPrev ? round(aPrev.skin12, 2) : null,
    lowerIsBetter: true,
  });
  kpis.push({
    id: "dose_collective_12m",
    category: "Exposición ocupacional",
    name: "Dosis colectiva ocupacional (12 meses)",
    value: a ? round(a.coll12, 1) : null,
    unit: "mSv·persona",
    detail: a && aPrev ? `Hace un año: ${round(aPrev.coll12, 1)} mSv·persona` : a ? perLabel : "Sin registros",
    target: "Igual o menor que el año anterior",
    status: a && aPrev && aPrev.coll12 > 0
      ? lowerBetter(a.coll12 / aPrev.coll12, 1, 1.2)
      : a ? "green" : "none",
    reference: "Optimización ALARA · ICRP 103 §5.9",
    href: "/alara",
    previous: aPrev ? round(aPrev.coll12, 1) : null,
    lowerIsBetter: true,
  });

  // Devolución oportuna de dosímetros en el último período con lecturas
  if (cur) {
    const ret = await rows<Record<string, unknown>>(sql`
      SELECT
        (SELECT COUNT(DISTINCT worker_rut)::int FROM dosimetry_quarterly WHERE year=${cur.year} AND quarter=${cur.quarter}) AS read,
        (SELECT COUNT(*)::int FROM dosimetria_no_devueltos WHERE anio=${cur.year} AND trimestre=${cur.quarter}) AS not_returned,
        (SELECT COUNT(*)::int FROM dosimetria_devueltos_fuera_plazo WHERE anio=${cur.year} AND trimestre=${cur.quarter}) AS late`);
    const r = ret?.[0];
    if (r) {
      const read = n(r.read), nr = n(r.not_returned), late = n(r.late);
      const total = read + nr;
      const onTime = Math.max(0, read - late);
      const v = pct(onTime, total);
      kpis.push({
        id: "dosimeter_return",
        category: "Exposición ocupacional",
        name: "Dosímetros devueltos a tiempo",
        value: total ? v : null,
        unit: "%",
        detail: `${nr} no devueltos · ${late} fuera de plazo · ${perLabel}`,
        target: "≥ 95 %",
        status: total ? higherBetter(v, 95, 90) : "none",
        reference: "OIEA GSG-7 §5 (continuidad de la vigilancia individual)",
        href: "/dosimetry/not-returned",
      });
    }
  }

  // ═════════ 2. VIGILANCIA RADIOLÓGICA ═════════
  const contam = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE semaforo = 'verde' OR clasificacion = 'sin_contaminacion')::int AS ok,
           MAX(monitor_date) AS last
    FROM contamination_records WHERE monitor_date >= CURRENT_DATE - INTERVAL '12 months'`);
  if (contam) {
    const t = n(contam[0]?.total), ok = n(contam[0]?.ok);
    const v = pct(ok, t);
    kpis.push({
      id: "contamination_ok",
      category: "Vigilancia radiológica",
      name: "Superficies bajo nivel de registro",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${t} mediciones en 12 meses` : "Sin mediciones en 12 meses",
      target: "≥ 98 %",
      status: t ? higherBetter(v, 98, 90) : "none",
      reference: "OIEA GSG-7 §7 · Criterios de contaminación superficial",
      href: "/contamination",
    });
  }

  const rc = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE estado_general_sala = 'liberado' AND COALESCE(estado_general_laboratorio,'liberado') = 'liberado')::int AS ok
    FROM room_clearance_evaluations WHERE eval_date >= CURRENT_DATE - INTERVAL '12 months'`);
  if (rc) {
    const t = n(rc[0]?.total), ok = n(rc[0]?.ok);
    const v = pct(ok, t);
    kpis.push({
      id: "room_clearance",
      category: "Vigilancia radiológica",
      name: "Salas y laboratorio MN liberados conformes",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${ok} de ${t} evaluaciones en 12 meses` : "Sin evaluaciones en 12 meses",
      target: "≥ 95 %",
      status: t ? higherBetter(v, 95, 85) : "none",
      reference: "OIEA SSG-46 §4 · Liberación de áreas en Medicina Nuclear",
      href: "/room-clearance",
    });
  }

  const env = await rows<Record<string, unknown>>(sql`
    SELECT GREATEST(
      (SELECT MAX(reading_date) FROM environmental_readings),
      (SELECT MAX(measurement_date) FROM env_monitoring_records)
    ) AS last`);
  if (env) {
    const last = env[0]?.last ? new Date(String(env[0].last)) : null;
    const days = last ? Math.floor((today.getTime() - last.getTime()) / 86400000) : null;
    kpis.push({
      id: "env_monitoring",
      category: "Vigilancia radiológica",
      name: "Días desde el último monitoreo de área",
      value: days,
      unit: "días",
      detail: last ? `Última medición: ${last.toLocaleDateString("es-CL")}` : "Sin monitoreos registrados",
      target: "≤ 31 días (mensual)",
      status: days === null ? "none" : lowerBetter(days, 31, 62),
      reference: "OIEA GSG-7 §7.2 · Vigilancia del lugar de trabajo",
      href: "/environmental-monitoring",
      lowerIsBetter: true,
    });
  }

  const i131 = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE identidad_confirmada = true AND embarazo_descartado IS NOT NULL)::int AS ok
    FROM i131_administrations WHERE admin_date >= CURRENT_DATE - INTERVAL '90 days'`);
  if (i131) {
    const t = n(i131[0]?.total), ok = n(i131[0]?.ok);
    const v = pct(ok, t);
    kpis.push({
      id: "i131_checklist",
      category: "Vigilancia radiológica",
      name: "Terapias I‑131 con verificación de seguridad completa",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${ok} de ${t} administraciones (90 días)` : "Sin administraciones en 90 días",
      target: "100 % (identidad + embarazo/lactancia)",
      status: t ? higherBetter(v, 100, 90) : "none",
      reference: "OIEA SSG-46 §4.183 · Prevención de exposiciones médicas no intencionadas",
      href: "/i131",
    });
  }

  // ═════════ 3. EQUIPOS E INSTRUMENTACIÓN ═════════
  const instr = await rows<Record<string, unknown>>(sql`
    SELECT i.id, MAX(c.expiry_date) AS exp
    FROM instruments i LEFT JOIN calibrations c ON c.instrument_id = i.id
    WHERE COALESCE(i.status,'') NOT IN ('fuera_servicio','baja','dado_de_baja','inactivo')
    GROUP BY i.id`);
  if (instr) {
    const t = instr.length;
    const ok = instr.filter((r) => r.exp && new Date(String(r.exp)) >= today).length;
    const v = pct(ok, t);
    kpis.push({
      id: "instrument_calibration",
      category: "Equipos e instrumentación",
      name: "Instrumentos operativos con calibración vigente",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${ok} de ${t} instrumentos operativos` : "Sin instrumentos registrados",
      target: "100 %",
      status: t ? higherBetter(v, 100, 80) : "none",
      reference: "OIEA GSG-7 §7.120 · Calibración trazable de monitores",
      href: "/instruments/calibrations",
    });
  }

  const eq = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE next_maintenance < CURRENT_DATE OR next_calibration < CURRENT_DATE OR next_qa < CURRENT_DATE)::int AS overdue
    FROM equipment WHERE active = true`);
  if (eq) {
    const t = n(eq[0]?.total), o = n(eq[0]?.overdue);
    kpis.push({
      id: "equipment_overdue",
      category: "Equipos e instrumentación",
      name: "Equipos con mantención, calibración o CC vencidos",
      value: t ? o : null,
      unit: "equipos",
      detail: t ? `de ${t} equipos radiológicos activos` : "Sin equipos registrados",
      target: "0",
      status: t ? lowerBetter(o, 0, 1) : "none",
      reference: "OIEA SSG-46 §3.37 · Programa de garantía de calidad",
      href: "/equipment",
      lowerIsBetter: true,
    });
  }

  // Autorización sanitaria de operación de equipos generadores (SEREMI / CCHEN)
  // Equipos SEREMI: vigencia de su resolución (con prórroga automática si la tiene).
  // Equipos de MN / RT: vigencia de la autorización CCHEN de su instalación.
  const eqAuth = (await rows<Record<string, unknown>>(sql`
    WITH x AS (
      SELECT CASE WHEN (to_jsonb(e)->>'regulator') = 'cchen' THEN i.expiry_date ELSE e.authorization_expiry END AS exp,
             COALESCE((to_jsonb(e)->>'auto_renewal')::boolean, false) AND (to_jsonb(e)->>'regulator') IS DISTINCT FROM 'cchen' AS auto
      FROM equipment e
      LEFT JOIN cchen_installations i ON i.id = (to_jsonb(e)->>'cchen_installation_id')::int AND i.active
      WHERE e.active = true AND COALESCE(e.status,'') <> 'retired')
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE exp < CURRENT_DATE AND NOT auto)::int AS expired,
           COUNT(*) FILTER (WHERE exp >= CURRENT_DATE AND exp <= CURRENT_DATE + INTERVAL '90 days')::int AS soon,
           COUNT(*) FILTER (WHERE exp IS NULL)::int AS missing
    FROM x`)) ?? (await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE authorization_expiry < CURRENT_DATE)::int AS expired,
           COUNT(*) FILTER (WHERE authorization_expiry >= CURRENT_DATE AND authorization_expiry <= CURRENT_DATE + INTERVAL '90 days')::int AS soon,
           COUNT(*) FILTER (WHERE authorization_expiry IS NULL)::int AS missing
    FROM equipment WHERE active = true AND COALESCE(status,'') <> 'retired'`));
  if (eqAuth) {
    const t = n(eqAuth[0]?.total), ex = n(eqAuth[0]?.expired), so = n(eqAuth[0]?.soon), mi = n(eqAuth[0]?.missing);
    const ok = t - ex - mi;
    const v = pct(ok, t);
    kpis.push({
      id: "equipment_authorization",
      category: "Equipos e instrumentación",
      name: "Equipos con autorización sanitaria de operación vigente",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${ex} vencidas · ${so} por vencer (90 d) · ${mi} sin vigencia registrada · ${t} equipos` : "Sin equipos registrados",
      target: "100 %",
      status: !t ? "none" : ex > 0 ? "red" : mi > 0 || so > 0 ? "yellow" : "green",
      reference: "DS 3/1985 · DS 133/1984 · Autorización SEREMI de Salud / CCHEN",
      href: "/equipment",
    });
  }

  const qcLinac = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'no_cumple')::int AS fail
    FROM linac_qc_tests WHERE test_date >= CURRENT_DATE - INTERVAL '12 months'`);
  const qcActiv = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE result_status IN ('no_cumple','falla','fuera_tolerancia'))::int AS fail
    FROM qc_activimetro_tests WHERE test_date >= CURRENT_DATE - INTERVAL '12 months'`);
  if (qcLinac || qcActiv) {
    const t = n(qcLinac?.[0]?.total) + n(qcActiv?.[0]?.total);
    const f = n(qcLinac?.[0]?.fail) + n(qcActiv?.[0]?.fail);
    const v = pct(t - f, t);
    kpis.push({
      id: "qc_conformity",
      category: "Equipos e instrumentación",
      name: "Pruebas de control de calidad dentro de tolerancia",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${f} fuera de tolerancia de ${t} pruebas (12 meses)` : "Sin pruebas en 12 meses",
      target: "≥ 95 %",
      status: t ? higherBetter(v, 95, 85) : "none",
      reference: "AAPM TG‑142 · OIEA HHS 6 / TECDOC‑602",
      href: "/quality-control",
    });
  }

  // ═════════ 4. CUMPLIMIENTO Y GESTIÓN ═════════
  const lic = await rows<Record<string, unknown>>(sql`
    SELECT expiry_date FROM cchen_licenses
    WHERE COALESCE(indefinite,false) = false AND expiry_date IS NOT NULL AND COALESCE(status,'') NOT IN ('revoked','cancelled','superseded','reemplazada')`);
  const opl = await rows<Record<string, unknown>>(sql`
    SELECT expiry_date FROM operating_licenses WHERE active = true AND expiry_date IS NOT NULL`);
  if (lic || opl) {
    const all = [...(lic ?? []), ...(opl ?? [])].map((r) => daysRemaining(String(r.expiry_date).slice(0, 10)));
    const expired = all.filter((d) => d !== null && d < 0).length;
    const soon = all.filter((d) => d !== null && d >= 0 && d <= 90).length;
    kpis.push({
      id: "licenses",
      category: "Cumplimiento y gestión",
      name: "Licencias CCHEN vencidas o por vencer (90 días)",
      value: all.length ? expired + soon : null,
      unit: "licencias",
      detail: all.length ? `${expired} vencidas · ${soon} por vencer · ${all.length} con vencimiento` : "Sin licencias con vencimiento",
      target: "0 vencidas",
      status: !all.length ? "none" : expired > 0 ? "red" : soon > 0 ? "yellow" : "green",
      reference: "DS 133/1984 · Ley 18.302 (CCHEN)",
      href: "/cchen-licenses",
      lowerIsBetter: true,
    });
  }

  const auth = await rows<Record<string, unknown>>(sql`
    SELECT authorization_expiry_date, course_pr_completed FROM workers WHERE COALESCE(status,'active') <> 'inactive'`);
  if (auth && auth.length) {
    const t = auth.length;
    const vig = auth.filter((r) => {
      const d = daysRemaining(r.authorization_expiry_date ? String(r.authorization_expiry_date) : null);
      return d !== null && d >= 0;
    }).length;
    const course = auth.filter((r) => r.course_pr_completed === true).length;
    const v = pct(vig, t);
    const vc = pct(course, t);
    kpis.push({
      id: "poe_authorization",
      category: "Cumplimiento y gestión",
      name: "POE con autorización de desempeño vigente",
      value: v,
      unit: "%",
      detail: `${vig} de ${t} trabajadores activos`,
      target: "100 %",
      status: higherBetter(v, 100, 80),
      reference: "DS 133/1984 Art. 9 · Autorización de desempeño CCHEN/SEREMI",
      href: "/workers",
    });
    kpis.push({
      id: "poe_course",
      category: "Cumplimiento y gestión",
      name: "POE con curso de protección radiológica",
      value: vc,
      unit: "%",
      detail: `${course} de ${t} trabajadores activos`,
      target: "100 %",
      status: higherBetter(vc, 100, 80),
      reference: "OIEA GSR Part 3 §3.110 · Formación del personal",
      href: "/training",
    });
  }

  const med = await rows<Record<string, unknown>>(sql`
    WITH last AS (
      SELECT DISTINCT ON (COALESCE(worker_rut, worker_name)) next_exam_date
      FROM medical_exams WHERE COALESCE(active,true) = true
      ORDER BY COALESCE(worker_rut, worker_name), exam_date DESC NULLS LAST
    )
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE next_exam_date < CURRENT_DATE)::int AS overdue FROM last`);
  if (med) {
    const t = n(med[0]?.total), o = n(med[0]?.overdue);
    kpis.push({
      id: "medical_overdue",
      category: "Cumplimiento y gestión",
      name: "POE con examen médico vencido",
      value: t ? o : null,
      unit: "POE",
      detail: t ? `de ${t} trabajadores con ficha de salud` : "Sin exámenes registrados",
      target: "0",
      status: t ? lowerBetter(o, 0, 2) : "none",
      reference: "DS 3/1985 Art. 12 · Vigilancia de salud del POE",
      href: "/medical-exams",
      lowerIsBetter: true,
    });
  }

  const capa = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*) FILTER (WHERE status NOT IN ('closed','cerrada','cancelled'))::int AS open,
           COUNT(*) FILTER (WHERE status NOT IN ('closed','cerrada','cancelled') AND due_date < CURRENT_DATE)::int AS overdue
    FROM capa_records`);
  if (capa) {
    const o = n(capa[0]?.open), od = n(capa[0]?.overdue);
    kpis.push({
      id: "capa_overdue",
      category: "Cumplimiento y gestión",
      name: "Acciones CAPA vencidas",
      value: od,
      unit: "CAPA",
      detail: `${o} abiertas en total`,
      target: "0 vencidas",
      status: lowerBetter(od, 0, 2),
      reference: "OIEA GSR Part 2 §6 · Mejora continua",
      href: "/capa",
      lowerIsBetter: true,
    });
  }

  const docs = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*) FILTER (WHERE status NOT IN ('obsolete','draft'))::int AS total,
           COUNT(*) FILTER (WHERE status NOT IN ('obsolete','draft') AND next_review_date < CURRENT_DATE)::int AS overdue
    FROM pr_documents WHERE COALESCE(active,true) = true`);
  if (docs) {
    const t = n(docs[0]?.total), o = n(docs[0]?.overdue);
    kpis.push({
      id: "docs_overdue",
      category: "Cumplimiento y gestión",
      name: "Documentos del programa PR con revisión vencida",
      value: t ? o : null,
      unit: "documentos",
      detail: t ? `de ${t} documentos vigentes` : "Sin documentos controlados",
      target: "0",
      status: t ? lowerBetter(o, 0, 2) : "none",
      reference: "OIEA GSR Part 2 §4.21 · Control de documentos",
      href: "/radiation-program",
      lowerIsBetter: true,
    });
  }

  const training = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS sessions, COALESCE(SUM(attendees_count),0)::int AS att
    FROM training_sessions WHERE status = 'completed' AND session_date >= CURRENT_DATE - INTERVAL '12 months'`);
  if (training) {
    const s = n(training[0]?.sessions), at = n(training[0]?.att);
    kpis.push({
      id: "training_sessions",
      category: "Cumplimiento y gestión",
      name: "Capacitaciones PR realizadas (12 meses)",
      value: s,
      unit: "sesiones",
      detail: `${at} asistentes en total`,
      target: "≥ 4 sesiones/año",
      status: higherBetter(s, 4, 2),
      reference: "OIEA GSR Part 3 §3.110 · Plan anual de capacitación",
      href: "/training",
    });
  }

  const risks = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE LOWER(COALESCE(residual_level,risk_level)) IN ('high','very_high','critical','alto','muy_alto','critico'))::int AS high
    FROM radiological_risks WHERE COALESCE(active,true) = true AND COALESCE(status,'active') <> 'closed'`);
  if (risks) {
    const t = n(risks[0]?.total), h = n(risks[0]?.high);
    kpis.push({
      id: "risks_high",
      category: "Cumplimiento y gestión",
      name: "Riesgos radiológicos con nivel residual alto",
      value: t ? h : null,
      unit: "riesgos",
      detail: t ? `de ${t} riesgos evaluados` : "Sin matriz de riesgos",
      target: "0",
      status: t ? lowerBetter(h, 0, 1) : "none",
      reference: "OIEA GSR Part 3 §3.29 · Evaluación de la seguridad",
      href: "/risks",
      lowerIsBetter: true,
    });
  }

  // ═════════ 5. SEGURIDAD Y EVENTOS ═════════
  const ev = await Promise.all([
    rows<Record<string, unknown>>(sql`SELECT COUNT(*)::int AS c FROM incidents WHERE incident_date >= CURRENT_DATE - INTERVAL '12 months'`),
    rows<Record<string, unknown>>(sql`SELECT COUNT(*)::int AS c, COUNT(*) FILTER (WHERE is_near_miss)::int AS nm FROM rt_incidents WHERE incident_date >= CURRENT_DATE - INTERVAL '12 months'`),
    rows<Record<string, unknown>>(sql`SELECT COUNT(*)::int AS c FROM spill_events WHERE event_date >= CURRENT_DATE - INTERVAL '12 months'`),
    rows<Record<string, unknown>>(sql`SELECT COUNT(*)::int AS c FROM linac_incidents WHERE incident_date >= CURRENT_DATE - INTERVAL '12 months'`),
  ]);
  if (ev.some((r) => r)) {
    const general = n(ev[0]?.[0]?.c), rt = n(ev[1]?.[0]?.c), nm = n(ev[1]?.[0]?.nm), spills = n(ev[2]?.[0]?.c), linac = n(ev[3]?.[0]?.c);
    const events = general + rt - nm + spills + linac;
    kpis.push({
      id: "events_12m",
      category: "Seguridad y eventos",
      name: "Eventos radiológicos (12 meses)",
      value: events,
      unit: "eventos",
      detail: `${spills} derrames · ${rt - nm + linac} en radioterapia · ${general} generales · ${nm} cuasi‑incidentes`,
      target: "0 eventos con exposición",
      status: lowerBetter(events, 0, 2),
      reference: "OIEA GSR Part 3 §3.41 · Investigación de exposiciones",
      href: "/incidents",
      lowerIsBetter: true,
    });
  }

  const src = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE next_leak_test >= CURRENT_DATE)::int AS ok
    FROM radioactive_sources WHERE COALESCE(active,true) = true`);
  if (src) {
    const t = n(src[0]?.total), ok = n(src[0]?.ok);
    const v = pct(ok, t);
    kpis.push({
      id: "leak_tests",
      category: "Seguridad y eventos",
      name: "Fuentes selladas con prueba de fuga vigente",
      value: t ? v : null,
      unit: "%",
      detail: t ? `${ok} de ${t} fuentes` : "Sin fuentes selladas registradas",
      target: "100 %",
      status: t ? higherBetter(v, 100, 90) : "none",
      reference: "ISO 9978 · OIEA RS-G-1.9 (seguridad de fuentes)",
      href: "/sources",
    });
  }

  const drills = await rows<Record<string, unknown>>(sql`
    SELECT COUNT(*)::int AS c FROM emergency_drills WHERE drill_date >= CURRENT_DATE - INTERVAL '12 months'`);
  if (drills) {
    const c = n(drills[0]?.c);
    kpis.push({
      id: "drills",
      category: "Seguridad y eventos",
      name: "Simulacros de emergencia radiológica (12 meses)",
      value: c,
      unit: "simulacros",
      detail: c ? "Registrados en el último año" : "Ningún simulacro registrado",
      target: "≥ 1 por año",
      status: c >= 1 ? "green" : "red",
      reference: "OIEA GSR Part 7 §6.30 · Ejercicios de emergencia",
      href: "/emergency-drills",
    });
  }

  // ── Trabajadores sobre límites (alerta crítica) ──
  let criticalWorkers: CriticalWorker[] = [];
  if (cur) {
    const cw = await rows<Record<string, unknown>>(sql`
      SELECT worker_rut, MAX(worker_name) AS name, MAX(departamento) AS service,
             MAX(COALESCE(accum_12m_body,0)) AS b12, MAX(COALESCE(accum_12m_lens,0)) AS l12, MAX(COALESCE(accum_12m_skin,0)) AS s12
      FROM dosimetry_quarterly WHERE year=${cur.year} AND quarter=${cur.quarter}
      GROUP BY worker_rut
      HAVING MAX(COALESCE(accum_12m_body,0)) > 6 OR MAX(COALESCE(accum_12m_lens,0)) > 6 OR MAX(COALESCE(accum_12m_skin,0)) > 150
      ORDER BY MAX(COALESCE(accum_12m_body,0)) DESC LIMIT 10`);
    criticalWorkers = (cw ?? []).map((r) => ({
      rut: String(r.worker_rut ?? ""),
      name: String(r.name ?? ""),
      service: String(r.service ?? ""),
      body12m: round(n(r.b12), 2),
      lens12m: round(n(r.l12), 2),
      skin12m: round(n(r.s12), 2),
    }));
  }

  // ── Índice global ──
  const counts: Record<KpiStatus, number> = { green: 0, yellow: 0, red: 0, none: 0 };
  for (const k of kpis) counts[k.status]++;
  const scored = kpis.filter((k) => k.status !== "none");
  const score = scored.length
    ? Math.round(scored.reduce((s, k) => s + STATUS_POINTS[k.status], 0) / scored.length)
    : null;

  return {
    computedAt: new Date().toISOString(),
    period,
    score,
    counts,
    kpis,
    doseSeries,
    criticalWorkers,
  };
}
