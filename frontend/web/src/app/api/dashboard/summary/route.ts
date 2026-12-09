/**
 * API — Dashboard Summary (Resumen Ejecutivo en Tiempo Real)
 * GET /api/dashboard/summary
 *
 * Retorna KPIs clave de todos los módulos para el panel ejecutivo.
 * Cada módulo tiene try/catch independiente para resiliencia.
 */
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";

export const dynamic = "force-dynamic";

export async function GET() {
  const year = new Date().getFullYear();
  const summary: Record<string, unknown> = {
    generated_at: new Date().toISOString(),
    year,
  };

  // Fechas guardadas como texto (workers.authorization_expiry_date) → date seguro
  const AUTH_EXP = `CASE WHEN authorization_expiry_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN LEFT(authorization_expiry_date, 10)::date END`;

  // ── 1. Trabajadores (POE) ────────────────────────────────────────────────
  try {
    const { rows } = await sql.query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'active')::int       AS active,
        COUNT(*) FILTER (WHERE status = 'suspended')::int    AS suspended,
        COUNT(*) FILTER (WHERE status = 'inactive')::int     AS inactive,
        COUNT(*) FILTER (WHERE status = 'active' AND ${AUTH_EXP} < CURRENT_DATE)::int AS expired_auth,
        COUNT(*) FILTER (WHERE status = 'active' AND ${AUTH_EXP} BETWEEN CURRENT_DATE AND CURRENT_DATE + 30)::int AS expiring_soon
      FROM workers`);
    summary.workers = rows[0];
  } catch (e) { console.error("[dashboard/summary] workers", e); summary.workers = null; }

  // ── 2. Dosimetría (último trimestre con lecturas, dosimetry_quarterly) ──
  try {
    const { rows } = await sql.query(`
      WITH wq AS (${WORKER_QUARTER_CTE}),
           last AS (SELECT year, quarter FROM wq ORDER BY year DESC, quarter DESC LIMIT 1),
           yr AS (SELECT worker_rut, SUM(dose) AS dose FROM wq WHERE year = (SELECT year FROM last) GROUP BY worker_rut)
      SELECT
        (SELECT 'T' || quarter || '-' || year FROM last)                           AS period_label,
        COUNT(*)::int                                                              AS workers_this_month,
        ROUND(COALESCE(SUM(wq.dose), 0)::numeric, 2)::float                        AS collective_dose,
        ROUND(COALESCE(AVG(wq.dose), 0)::numeric, 3)::float                        AS avg_dose,
        ROUND(COALESCE(MAX(wq.dose), 0)::numeric, 3)::float                        AS max_dose,
        (SELECT COUNT(*)::int FROM yr WHERE dose > 20)                              AS above_annual_limit
      FROM wq JOIN last ON last.year = wq.year AND last.quarter = wq.quarter`);
    summary.dosimetry = rows[0];
  } catch (e) { console.error("[dashboard/summary] dosimetry", e); summary.dosimetry = null; }

  // ── 3. Instrumentos (calibración vigente según última calibración) ──────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total,
        COUNT(*) FILTER (WHERE c.expiry_date >= CURRENT_DATE)::int            AS calibrated,
        COUNT(*) FILTER (WHERE c.expiry_date < CURRENT_DATE OR c.expiry_date IS NULL)::int AS expired,
        COUNT(*) FILTER (WHERE c.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 30)::int AS expiring_soon
      FROM instruments i
      LEFT JOIN LATERAL (
        SELECT expiry_date FROM calibrations WHERE instrument_id = i.id ORDER BY calibration_date DESC LIMIT 1
      ) c ON true
      WHERE COALESCE(i.status, 'operativo') NOT IN ('baja', 'dado_de_baja')
    `;
    summary.instruments = rows[0];
  } catch (e) { console.error("[dashboard/summary] instruments", e); summary.instruments = null; }

  // ── 4. Incidentes (radiológicos + radioterapia + medicina nuclear) ──────
  const INCIDENTS = `
    SELECT incident_date::date AS d, ines_level, COALESCE(investigation_status, '') AS st FROM radiological_incidents WHERE COALESCE(active, true)
    UNION ALL SELECT incident_date::date, NULL, COALESCE(status, '') FROM rt_incidents
    UNION ALL SELECT event_date::date, NULL, COALESCE(status, '') FROM nm_incidents`;
  try {
    const { rows } = await sql.query(`
      WITH i AS (${INCIDENTS})
      SELECT
        COUNT(*) FILTER (WHERE d >= CURRENT_DATE - 30)::int                     AS last_30_days,
        COUNT(*) FILTER (WHERE ines_level >= 2)::int                            AS high_severity,
        COUNT(*) FILTER (WHERE LOWER(st) NOT IN ('closed','cerrado','cerrada'))::int AS open,
        COUNT(*) FILTER (WHERE d >= CURRENT_DATE - 30 AND ines_level >= 2)::int AS high_severity_30d
      FROM i`);
    summary.incidents = rows[0];
  } catch (e) { console.error("[dashboard/summary] incidents", e); summary.incidents = null; }

  // ── 5. Cumplimiento normativo ────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total,
        COUNT(*) FILTER (WHERE LOWER(status) IN ('compliant','cumple','cumplido'))::int AS compliant,
        COUNT(*) FILTER (WHERE next_review < CURRENT_DATE AND LOWER(COALESCE(status,'')) NOT IN ('compliant','cumple','cumplido'))::int AS overdue,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(status,'pending')) IN ('pending','pendiente'))::int AS pending,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(priority,'')) IN ('critica','crítica','alta') AND LOWER(COALESCE(status,'')) NOT IN ('compliant','cumple','cumplido'))::int AS critical_pending,
        ROUND((COUNT(*) FILTER (WHERE LOWER(status) IN ('compliant','cumple','cumplido'))::float / NULLIF(COUNT(*), 0) * 100)::numeric, 1)::float AS pct
      FROM compliance_requirements
      WHERE COALESCE(active, true)
    `;
    summary.compliance = rows[0];
  } catch (e) { console.error("[dashboard/summary] compliance", e); summary.compliance = null; }

  // ── 6. Capacitación (sesiones y participantes) ───────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE p.cert_expiry IS NOT NULL AND p.cert_expiry < CURRENT_DATE + 60)::int AS pending_renewals,
        COUNT(DISTINCT s.id) FILTER (WHERE s.session_date >= CURRENT_DATE - 365 AND s.session_date <= CURRENT_DATE)::int AS completed_this_year,
        COUNT(DISTINCT p.rut) FILTER (WHERE p.cert_expiry IS NOT NULL AND p.cert_expiry < CURRENT_DATE + 60)::int AS workers_with_pending
      FROM training_sessions s
      LEFT JOIN training_participants p ON p.session_id = s.id
      WHERE COALESCE(s.active, true)
    `;
    summary.training = rows[0];
  } catch (e) { console.error("[dashboard/summary] training", e); summary.training = null; }

  // ── 7. Fuentes radiactivas selladas ──────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                   AS total,
        COUNT(*) FILTER (WHERE status IN ('active','in_use','en_uso'))::int AS in_use,
        COUNT(*) FILTER (WHERE status IN ('stored','almacenada'))::int   AS stored,
        COUNT(*) FILTER (WHERE status IN ('decommissioned','retirada','baja'))::int AS decommissioned,
        COUNT(DISTINCT radionuclide)::int                                AS isotopes
      FROM sealed_sources
    `;
    summary.sources = rows[0];
  } catch (e) { console.error("[dashboard/summary] sources", e); summary.sources = null; }

  // ── 8. Residuos (módulo /residuos) ───────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total,
        COUNT(*) FILTER (WHERE NOT COALESCE(eliminado, false) AND fecha_eliminacion <= CURRENT_DATE)::int AS pending_auth,
        COUNT(*) FILTER (WHERE NOT COALESCE(eliminado, false))::int           AS in_storage,
        COUNT(*)::int                                                         AS regulated
      FROM residuos_decaimiento
      WHERE COALESCE(activo, true)
    `;
    summary.waste = rows[0];
  } catch (e) { console.error("[dashboard/summary] waste", e); summary.waste = null; }

  // ── 9. Alertas activas ───────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int AS unread,
        COUNT(*) FILTER (WHERE type = 'danger')::int  AS danger,
        COUNT(*) FILTER (WHERE type = 'warning')::int AS warning
      FROM notifications
      WHERE is_read = false
    `;
    summary.notifications = rows[0];
  } catch (e) { console.error("[dashboard/summary] notifications", e); summary.notifications = null; }

  // ── 10. Medicina Nuclear / I-131 ─────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE admin_date >= CURRENT_DATE - 1)::int  AS last_24h,
        COUNT(*) FILTER (WHERE admin_date >= CURRENT_DATE - 30)::int AS last_30_days,
        0                                                           AS hospitalized_now
      FROM i131_administrations
    `;
    summary.i131 = rows[0];
  } catch (e) { console.error("[dashboard/summary] i131", e); summary.i131 = null; }

  // ── 11. Emergencias (procedimientos y simulacros) ───────────────────────
  try {
    const { rows } = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM emergency_procedures WHERE COALESCE(active, true)) AS active_plans,
        (SELECT COUNT(*)::int FROM emergency_drills WHERE next_drill_date < CURRENT_DATE AND COALESCE(active, true)) AS overdue_drills
    `;
    summary.emergency = rows[0];
  } catch (e) { console.error("[dashboard/summary] emergency", e); summary.emergency = null; }

  // ── 12. Equipos (autorizaciones SEREMI/CCHEN) ───────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total,
        COUNT(*) FILTER (WHERE authorization_expiry >= CURRENT_DATE OR COALESCE(auto_renewal, false))::int AS auth_vigente,
        COUNT(*) FILTER (WHERE authorization_expiry < CURRENT_DATE AND NOT COALESCE(auto_renewal, false))::int AS auth_vencida,
        COUNT(*) FILTER (WHERE authorization_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + 60)::int AS auth_expiring_soon,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(status, '')) IN ('fuera_servicio','fuera de servicio','out_of_service'))::int AS out_of_service
      FROM equipment
      WHERE COALESCE(active, true)
    `;
    summary.equipment = rows[0];
  } catch (e) { console.error("[dashboard/summary] equipment", e); summary.equipment = null; }

  // ── 13. ALARA (objetivos del programa) ───────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total_evaluations,
        COUNT(*) FILTER (WHERE LOWER(status) IN ('completed','completado','cumplido','achieved'))::int AS completed,
        COUNT(*) FILTER (WHERE LOWER(status) IN ('in_progress','en_progreso','en_curso','active'))::int AS in_progress,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(status,'pending')) IN ('pending','pendiente','planned'))::int AS pending,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(priority,'')) IN ('high','alta') AND LOWER(COALESCE(status,'')) NOT IN ('completed','completado','cumplido','achieved'))::int AS high_priority_pending,
        (SELECT ROUND(AVG(actual_reduction_pct)::numeric, 1)::float FROM alara_measures WHERE actual_reduction_pct IS NOT NULL) AS avg_dose_reduction_pct
      FROM alara_objectives
    `;
    summary.alara = rows[0];
  } catch (e) { console.error("[dashboard/summary] alara", e); summary.alara = null; }

  // ── 14. Contaminación superficial (registros del módulo /contamination) ─
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int                                                         AS total_checks,
        COUNT(*) FILTER (WHERE COALESCE(clasificacion, '') NOT IN ('', 'sin_contaminacion'))::int AS contaminated,
        COUNT(*) FILTER (WHERE clasificacion = 'sin_contaminacion')::int     AS clean,
        COUNT(*) FILTER (WHERE monitor_date >= CURRENT_DATE - 30)::int       AS last_30_days,
        COUNT(*) FILTER (WHERE COALESCE(clasificacion, '') NOT IN ('', 'sin_contaminacion') AND monitor_date >= CURRENT_DATE - 7)::int AS contaminated_last_7d,
        MAX(monitor_date)                                                    AS last_check_date
      FROM contamination_records
    `;
    summary.contamination = rows[0];
  } catch (e) { console.error("[dashboard/summary] contamination", e); summary.contamination = null; }

  // ── 15. Tendencia de dosis (últimos 6 trimestres con lecturas) ───────────
  try {
    const { rows } = await sql.query(`
      WITH wq AS (${WORKER_QUARTER_CTE})
      SELECT * FROM (
        SELECT 'T' || quarter || '-' || year AS month, year, quarter,
               ROUND(AVG(dose)::numeric, 3)::float AS avg_dose,
               ROUND(MAX(dose)::numeric, 3)::float AS max_dose,
               COUNT(*)::int AS records
          FROM wq GROUP BY year, quarter
         ORDER BY year DESC, quarter DESC
         LIMIT 6
      ) t ORDER BY year, quarter`);
    summary.dose_history = rows;
  } catch (e) { console.error("[dashboard/summary] dose_history", e); summary.dose_history = []; }

  // ── 16. Tendencia de incidentes (últimos 6 meses) ────────────────────────
  try {
    const { rows } = await sql.query(`
      WITH i AS (${INCIDENTS})
      SELECT TO_CHAR(DATE_TRUNC('month', d), 'MM/YYYY') AS month,
             COUNT(*)::int AS count,
             COUNT(*) FILTER (WHERE ines_level >= 2)::int AS ines_1_plus
        FROM i
       WHERE d >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
       GROUP BY DATE_TRUNC('month', d)
       ORDER BY DATE_TRUNC('month', d)`);
    summary.incident_history = rows;
  } catch (e) { console.error("[dashboard/summary] incident_history", e); summary.incident_history = []; }

  // ── 17. Alertas críticas para el resumen ────────────────────────────────
  const critical_alerts: Array<{ type: string; message: string; severity: string }> = [];

  const w = summary.workers as any;
  const ins = summary.instruments as any;
  const comp = summary.compliance as any;
  const inc = summary.incidents as any;
  const eq = summary.equipment as any;
  const em = summary.emergency as any;
  const src = summary.sources as any;

  if (w?.expired_auth > 0)
    critical_alerts.push({ type: "workers", message: `${w.expired_auth} trabajador(es) con autorización CCHEN vencida`, severity: "danger" });
  if (ins?.expired > 0)
    critical_alerts.push({ type: "instruments", message: `${ins.expired} instrumento(s) con calibración vencida`, severity: "danger" });
  if (comp?.overdue > 0)
    critical_alerts.push({ type: "compliance", message: `${comp.overdue} requisito(s) NS-06 vencido(s)`, severity: "danger" });
  if (inc?.high_severity_30d > 0)
    critical_alerts.push({ type: "incidents", message: `${inc.high_severity_30d} incidente(s) INES ≥2 en últimos 30 días`, severity: "danger" });
  if (eq?.auth_vencida > 0)
    critical_alerts.push({ type: "equipment", message: `${eq.auth_vencida} equipo(s) con autorización de operación vencida`, severity: "danger" });
  if (em?.overdue_drills > 0)
    critical_alerts.push({ type: "emergency", message: `${em.overdue_drills} simulacro(s) de emergencia vencido(s)`, severity: "warning" });
  if (w?.expiring_soon > 0)
    critical_alerts.push({ type: "workers", message: `${w.expiring_soon} trabajador(es) con autorización próxima a vencer`, severity: "warning" });
  if (ins?.expiring_soon > 0)
    critical_alerts.push({ type: "instruments", message: `${ins.expiring_soon} instrumento(s) con calibración próxima a vencer`, severity: "warning" });
  if (eq?.auth_expiring_soon > 0)
    critical_alerts.push({ type: "equipment", message: `${eq.auth_expiring_soon} equipo(s) con autorización próxima a vencer`, severity: "warning" });

  summary.critical_alerts = critical_alerts;

  // ── 18. Puntaje general del programa ────────────────────────────────────
  const danger_signals = [
    w?.expired_auth > 0,
    ins?.expired > 0,
    comp?.overdue > 0,
    inc?.high_severity_30d > 0,
    eq?.auth_vencida > 0,
  ].filter(Boolean).length;

  const warning_signals = [
    w?.expiring_soon > 0,
    ins?.expiring_soon > 0,
    (summary.training as any)?.pending_renewals > 0,
    inc?.open > 0,
    (summary.waste as any)?.pending_auth > 0,
    em?.overdue_drills > 0,
    eq?.auth_expiring_soon > 0,
  ].filter(Boolean).length;

  // Score: 100 - (20 * danger) - (7 * warning), capped 0-100
  const program_score = Math.max(0, Math.min(100, 100 - danger_signals * 20 - warning_signals * 7));
  const program_status =
    danger_signals > 0 ? "critical" :
    warning_signals > 2 ? "warning" :
    warning_signals > 0 ? "attention" : "good";

  summary.program_score = program_score;
  summary.program_status = program_status;
  summary.health = {
    status: danger_signals > 0 ? "danger" : warning_signals > 2 ? "warning" : "ok",
    danger_signals,
    warning_signals,
  };

  return NextResponse.json(summary);
}
