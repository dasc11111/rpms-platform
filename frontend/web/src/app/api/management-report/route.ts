import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const year = parseInt(searchParams.get("year") || "") || new Date().getFullYear();

  // Cada bloque es independiente: si una tabla falta o cambia, ese bloque
  // queda en cero y el informe se sigue mostrando.
  const safe = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try { return await fn(); } catch (err) { console.error("[management-report]", err); return fallback; }
  };

  // ── 1. Dosimetría (dosimetry_quarterly: una dosis por trabajador-trimestre) ──
  const dosimetry = await safe(async () => {
    const { rows } = await sql.query(
      `WITH wq AS (${WORKER_QUARTER_CTE}),
            w AS (SELECT worker_rut, SUM(dose) AS dose FROM wq WHERE year = $1 GROUP BY worker_rut)
       SELECT COUNT(*)::int AS workers_monitored,
              ROUND(COALESCE(SUM(dose), 0)::numeric, 2)::float AS collective_dose,
              ROUND(COALESCE(AVG(dose), 0)::numeric, 3)::float AS avg_dose,
              ROUND(COALESCE(MAX(dose), 0)::numeric, 3)::float AS max_dose,
              COUNT(*) FILTER (WHERE dose > 20)::int AS above_limit,
              COUNT(*) FILTER (WHERE dose > 6)::int AS above_constraint,
              COUNT(*) FILTER (WHERE dose = 0)::int AS zero_dose
         FROM w`,
      [year],
    );
    return rows[0] ?? {};
  }, {} as Record<string, unknown>);

  // ── 2. Incidentes (radiológicos generales + radioterapia + medicina nuclear) ──
  const incidents = await safe(async () => {
    const { rows } = await sql.query(
      `WITH i AS (
         SELECT severity, COALESCE(investigation_status, '') AS st, ines_level FROM radiological_incidents
          WHERE EXTRACT(YEAR FROM incident_date) = $1 AND COALESCE(active, true)
         UNION ALL
         SELECT severity, COALESCE(status, ''), NULL FROM rt_incidents WHERE EXTRACT(YEAR FROM incident_date) = $1
         UNION ALL
         SELECT severity, COALESCE(status, ''), NULL FROM nm_incidents WHERE EXTRACT(YEAR FROM event_date) = $1
       )
       SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE LOWER(severity) IN ('critico','crítico','alto','alta','grave','severe','high') OR ines_level >= 2)::int AS high_severity,
              COUNT(*) FILTER (WHERE LOWER(st) IN ('cerrado','closed','cerrada'))::int AS closed,
              COUNT(*) FILTER (WHERE LOWER(st) NOT IN ('cerrado','closed','cerrada','cancelado'))::int AS open
         FROM i`,
      [year],
    );
    return rows[0] ?? { total: 0, high_severity: 0, closed: 0, open: 0 };
  }, { total: 0, high_severity: 0, closed: 0, open: 0 });

  // ── 3. Capacitación (training_sessions + training_participants) ──────────
  const training = await safe(async () => {
    const { rows } = await sql.query(
      `SELECT COUNT(DISTINCT s.id)::int AS sessions,
              COALESCE(SUM(COALESCE(p.n, s.attendees_count, 0)), 0)::int AS total_registered,
              COALESCE(SUM(COALESCE(p.attended, s.attendees_count, 0)), 0)::int AS total_attended,
              COALESCE(SUM(COALESCE(p.passed, 0)), 0)::int AS total_passed
         FROM training_sessions s
         LEFT JOIN (
           SELECT session_id, COUNT(*) AS n,
                  COUNT(*) FILTER (WHERE attended) AS attended,
                  COUNT(*) FILTER (WHERE passed) AS passed
             FROM training_participants GROUP BY session_id
         ) p ON p.session_id = s.id
        WHERE EXTRACT(YEAR FROM s.session_date) = $1 AND COALESCE(s.active, true)`,
      [year],
    );
    return rows[0] ?? {};
  }, { sessions: 0, total_registered: 0, total_attended: 0, total_passed: 0 } as Record<string, unknown>);

  // ── 4. Calibraciones ─────────────────────────────────────────────────────
  const calibrations = await safe(async () => {
    const { rows } = await sql`
      SELECT
        COUNT(DISTINCT i.id)::int AS total_instruments,
        COUNT(DISTINCT CASE WHEN c.expiry_date >= CURRENT_DATE THEN i.id END)::int AS vigente,
        COUNT(DISTINCT CASE WHEN c.expiry_date < CURRENT_DATE THEN i.id END)::int AS vencida,
        COUNT(DISTINCT CASE WHEN c.expiry_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '30 days') THEN i.id END)::int AS por_vencer
      FROM instruments i
      LEFT JOIN LATERAL (
        SELECT expiry_date FROM calibrations WHERE instrument_id = i.id ORDER BY calibration_date DESC LIMIT 1
      ) c ON true
      WHERE i.requires_calibration = true OR i.calibration_frequency_months IS NOT NULL
    `;
    return rows[0] ?? {};
  }, { total_instruments: 0, vigente: 0, vencida: 0, por_vencer: 0 } as Record<string, unknown>);

  // ── 5. ALARA (objetivos y medidas del año) ───────────────────────────────
  const alara = await safe(async () => {
    const { rows } = await sql.query(
      `SELECT COUNT(m.id)::int AS total,
              COUNT(m.id) FILTER (WHERE LOWER(m.status) IN ('completado','completada','implementada','cerrada','done'))::int AS completed,
              COUNT(m.id) FILTER (WHERE LOWER(m.status) IN ('en_progreso','en progreso','en_curso','in_progress'))::int AS in_progress,
              ROUND(AVG(m.actual_reduction_pct) FILTER (WHERE m.actual_reduction_pct IS NOT NULL)::numeric, 1)::float AS avg_reduction_pct
         FROM alara_measures m
         JOIN alara_objectives o ON o.id = m.objective_id
        WHERE o.year = $1`,
      [year],
    );
    return rows[0] ?? {};
  }, { total: 0, completed: 0, in_progress: 0, avg_reduction_pct: null } as Record<string, unknown>);

  // ── 6. Residuos (módulo /residuos: residuos_decaimiento) ─────────────────
  const waste = await safe(async () => {
    const { rows } = await sql.query(
      `SELECT COUNT(*)::int AS total_records,
              COUNT(*) FILTER (WHERE NOT COALESCE(eliminado, false))::int AS in_storage,
              COUNT(*) FILTER (WHERE COALESCE(eliminado, false) AND EXTRACT(YEAR FROM fecha_eliminacion) = $1)::int AS released_this_year
         FROM residuos_decaimiento
        WHERE COALESCE(activo, true)`,
      [year],
    );
    return rows[0] ?? { total_records: 0, in_storage: 0, released_this_year: 0 };
  }, { total_records: 0, in_storage: 0, released_this_year: 0 });

  // ── 7. Cumplimiento normativo ────────────────────────────────────────────
  const compliance = await safe(async () => {
    const { rows } = await sql`
      SELECT COUNT(*)::int AS total_items,
             COUNT(*) FILTER (WHERE LOWER(status) IN ('cumple','compliant','cumplido'))::int AS compliant,
             COUNT(*) FILTER (WHERE LOWER(status) IN ('no_cumple','no cumple','alerta','non_compliant','incumple'))::int AS non_compliant
        FROM compliance_requirements
       WHERE COALESCE(active, true)
    `;
    return rows[0] ?? { total_items: 0, compliant: 0, non_compliant: 0 };
  }, { total_items: 0, compliant: 0, non_compliant: 0 });

  // ── 8. Dosis por servicio ────────────────────────────────────────────────
  const byService = await safe(async () => {
    const { rows } = await sql.query(
      `WITH wq AS (${WORKER_QUARTER_CTE}),
            w AS (SELECT worker_rut, SUM(dose) AS dose, MAX(departamento) AS dep FROM wq WHERE year = $1 GROUP BY worker_rut)
       SELECT COALESCE(NULLIF(TRIM(wk.service), ''), w.dep, 'Sin servicio') AS service,
              COUNT(*)::int AS workers,
              ROUND(SUM(w.dose)::numeric, 2)::float AS collective_dose,
              ROUND(MAX(w.dose)::numeric, 3)::float AS max_dose
         FROM w
         LEFT JOIN workers wk ON regexp_replace(UPPER(wk.rut), '[^0-9K]', '', 'g') = regexp_replace(UPPER(w.worker_rut), '[^0-9K]', '', 'g')
        GROUP BY 1
        ORDER BY collective_dose DESC NULLS LAST
        LIMIT 10`,
      [year],
    );
    return rows;
  }, [] as Record<string, unknown>[]);

  // ── 9. Emergencias (procedimientos y simulacros) ─────────────────────────
  const emergency = await safe(async () => {
    const { rows } = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM emergency_procedures) AS total_plans,
        (SELECT COUNT(*)::int FROM emergency_procedures WHERE COALESCE(active, true)) AS active_plans,
        (SELECT COUNT(*)::int FROM emergency_drills WHERE next_drill_date < CURRENT_DATE AND COALESCE(active, true)) AS overdue_drills
    `;
    return rows[0] ?? { total_plans: 0, active_plans: 0, overdue_drills: 0 };
  }, { total_plans: 0, active_plans: 0, overdue_drills: 0 });

  return NextResponse.json({
    year,
    dosimetry,
    incidents,
    training,
    calibrations,
    alara,
    waste,
    compliance,
    by_service: byService,
    emergency,
    generated_at: new Date().toISOString(),
  });
}
