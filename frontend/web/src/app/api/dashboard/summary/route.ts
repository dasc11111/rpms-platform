/**
 * API — Dashboard Summary (Resumen Ejecutivo en Tiempo Real)
 * GET /api/dashboard/summary
 *
 * Retorna KPIs clave de todos los módulos para el panel ejecutivo.
 * Cada módulo tiene try/catch independiente para resiliencia.
 */
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const year = new Date().getFullYear();
  const summary: Record<string, unknown> = {
    generated_at: new Date().toISOString(),
    year,
  };

  // ── 1. Trabajadores (POE) ────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'active')       AS active,
        COUNT(*) FILTER (WHERE status = 'suspended')    AS suspended,
        COUNT(*) FILTER (WHERE status = 'inactive')     AS inactive,
        COUNT(*) FILTER (
          WHERE status = 'active'
          AND authorization_expiry_date IS NOT NULL
          AND authorization_expiry_date < CURRENT_DATE
        ) AS expired_auth,
        COUNT(*) FILTER (
          WHERE status = 'active'
          AND authorization_expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
        ) AS expiring_soon
      FROM workers
    `;
    summary.workers = rows[0];
  } catch { summary.workers = null; }

  // ── 2. Dosimetría (mes actual) ───────────────────────────────────────────
  try {
    const currentPeriod = new Date().toISOString().slice(0, 7); // YYYY-MM
    const { rows } = await sql`
      SELECT
        COUNT(DISTINCT worker_name)                     AS workers_this_month,
        ROUND(SUM(dose)::numeric, 2)                    AS collective_dose,
        ROUND(AVG(dose)::numeric, 3)                    AS avg_dose,
        ROUND(MAX(dose)::numeric, 3)                    AS max_dose,
        COUNT(*) FILTER (WHERE dose > 20)               AS above_annual_limit
      FROM dosimetry_readings
      WHERE (period LIKE ${currentPeriod + '%'})
        AND (body_region = 'whole_body' OR body_region IS NULL)
        AND status NOT IN ('lost', 'not_worn', 'damaged')
    `;
    summary.dosimetry = rows[0];
  } catch { summary.dosimetry = null; }

  // ── 3. Instrumentos ──────────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                                AS total,
        COUNT(*) FILTER (WHERE calibration_status = 'vigente') AS calibrated,
        COUNT(*) FILTER (WHERE calibration_status = 'vencida') AS expired,
        COUNT(*) FILTER (
          WHERE next_calibration_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
        ) AS expiring_soon
      FROM instruments
    `;
    summary.instruments = rows[0];
  } catch { summary.instruments = null; }

  // ── 4. Incidentes (últimos 30 días) ─────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE incident_date >= CURRENT_DATE - 30) AS last_30_days,
        COUNT(*) FILTER (WHERE ines_level >= 2)                     AS high_severity,
        COUNT(*) FILTER (WHERE status <> 'closed')                  AS open,
        COUNT(*) FILTER (
          WHERE incident_date >= CURRENT_DATE - 30 AND ines_level >= 2
        ) AS high_severity_30d
      FROM incidents
    `;
    summary.incidents = rows[0];
  } catch { summary.incidents = null; }

  // ── 5. Cumplimiento NS-06.0 ──────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                              AS total,
        COUNT(*) FILTER (WHERE status = 'compliant')         AS compliant,
        COUNT(*) FILTER (WHERE status = 'overdue')           AS overdue,
        COUNT(*) FILTER (WHERE status = 'pending')           AS pending,
        COUNT(*) FILTER (WHERE priority IN ('critica','alta') AND status <> 'compliant') AS critical_pending,
        ROUND(
          (COUNT(*) FILTER (WHERE status = 'compliant')::float / NULLIF(COUNT(*), 0) * 100)::numeric, 1
        ) AS pct
      FROM compliance_requirements
    `;
    summary.compliance = rows[0];
  } catch { summary.compliance = null; }

  // ── 6. Capacitación ──────────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'pending')       AS pending_renewals,
        COUNT(*) FILTER (WHERE status = 'completed'
          AND training_date >= CURRENT_DATE - 365)       AS completed_this_year,
        COUNT(DISTINCT worker_id) FILTER (
          WHERE status = 'pending'
        ) AS workers_with_pending
      FROM training_records
    `;
    summary.training = rows[0];
  } catch { summary.training = null; }

  // ── 7. Fuentes radiactivas ───────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                         AS total,
        COUNT(*) FILTER (WHERE status = 'in_use')       AS in_use,
        COUNT(*) FILTER (WHERE status = 'stored')       AS stored,
        COUNT(*) FILTER (WHERE status = 'decommissioned') AS decommissioned,
        COUNT(DISTINCT isotope)                          AS isotopes
      FROM radioactive_sources
    `;
    summary.sources = rows[0];
  } catch { summary.sources = null; }

  // ── 8. Residuos ──────────────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                              AS total,
        COUNT(*) FILTER (WHERE status = 'pending')           AS pending_auth,
        COUNT(*) FILTER (WHERE status = 'in_storage')        AS in_storage,
        COUNT(*) FILTER (WHERE category NOT IN ('exempt'))   AS regulated
      FROM waste_items
    `;
    summary.waste = rows[0];
  } catch { summary.waste = null; }

  // ── 9. Alertas activas ───────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) AS unread,
        COUNT(*) FILTER (WHERE type = 'danger')  AS danger,
        COUNT(*) FILTER (WHERE type = 'warning') AS warning
      FROM notifications
      WHERE is_read = false
    `;
    summary.notifications = rows[0];
  } catch { summary.notifications = null; }

  // ── 10. Medicina Nuclear / I-131 ─────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE administration_date >= NOW() - INTERVAL '24 hours') AS last_24h,
        COUNT(*) FILTER (WHERE administration_date >= CURRENT_DATE - 30)           AS last_30_days,
        COUNT(*) FILTER (WHERE patient_status = 'hospitalized')                    AS hospitalized_now
      FROM i131_administrations
    `;
    summary.i131 = rows[0];
  } catch { summary.i131 = null; }

  // ── 11. Plan de emergencia ───────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE is_active = true)                   AS active_plans,
        COUNT(*) FILTER (
          WHERE next_drill_date < CURRENT_DATE AND is_active = true
        ) AS overdue_drills
      FROM emergency_plans
    `;
    summary.emergency = rows[0];
  } catch { summary.emergency = null; }

  // ── 12. Equipos (Radiodiagnóstico + Medicina Nuclear) ───────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                                   AS total,
        COUNT(*) FILTER (WHERE equipment_type = 'radiodiagnostico') AS radiodiagnostico,
        COUNT(*) FILTER (WHERE equipment_type = 'medicina_nuclear') AS medicina_nuclear,
        COUNT(*) FILTER (WHERE operation_auth_status = 'vigente') AS auth_vigente,
        COUNT(*) FILTER (WHERE operation_auth_status = 'vencida') AS auth_vencida,
        COUNT(*) FILTER (
          WHERE operation_auth_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '60 days'
        ) AS auth_expiring_soon,
        COUNT(*) FILTER (WHERE operational_status = 'fuera_servicio') AS out_of_service
      FROM equipment
    `;
    summary.equipment = rows[0];
  } catch { summary.equipment = null; }

  // ── 13. ALARA ────────────────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                                AS total_evaluations,
        COUNT(*) FILTER (WHERE status = 'completed')           AS completed,
        COUNT(*) FILTER (WHERE status = 'in_progress')         AS in_progress,
        COUNT(*) FILTER (WHERE status = 'pending')             AS pending,
        COUNT(*) FILTER (WHERE optimization_level = 'high' AND status <> 'completed') AS high_priority_pending,
        ROUND(AVG(dose_reduction_pct)::numeric, 1)             AS avg_dose_reduction_pct
      FROM alara_evaluations
    `;
    summary.alara = rows[0];
  } catch { summary.alara = null; }

  // ── 14. Contaminación ────────────────────────────────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)                                                 AS total_checks,
        COUNT(*) FILTER (WHERE result = 'contaminated')         AS contaminated,
        COUNT(*) FILTER (WHERE result = 'clean')                AS clean,
        COUNT(*) FILTER (WHERE measurement_date >= CURRENT_DATE - 30) AS last_30_days,
        COUNT(*) FILTER (
          WHERE result = 'contaminated' AND measurement_date >= CURRENT_DATE - 7
        ) AS contaminated_last_7d,
        MAX(measurement_date)                                    AS last_check_date
      FROM contamination_checks
    `;
    summary.contamination = rows[0];
  } catch { summary.contamination = null; }

  // ── 15. Tendencias dosimetría (últimos 6 meses) ──────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        TO_CHAR(DATE_TRUNC('month', TO_DATE(period, 'YYYY-MM')), 'Mon YYYY') AS month,
        ROUND(AVG(dose)::numeric, 3) AS avg_dose,
        ROUND(MAX(dose)::numeric, 3) AS max_dose,
        COUNT(*) AS records
      FROM dosimetry_readings
      WHERE TO_DATE(SUBSTRING(period, 1, 7), 'YYYY-MM') >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
        AND (body_region = 'whole_body' OR body_region IS NULL)
        AND status NOT IN ('lost', 'not_worn', 'damaged')
      GROUP BY DATE_TRUNC('month', TO_DATE(period, 'YYYY-MM'))
      ORDER BY DATE_TRUNC('month', TO_DATE(period, 'YYYY-MM'))
    `;
    summary.dose_history = rows;
  } catch { summary.dose_history = []; }

  // ── 16. Tendencias incidentes (últimos 6 meses) ──────────────────────────
  try {
    const { rows } = await sql`
      SELECT
        TO_CHAR(DATE_TRUNC('month', incident_date), 'Mon YYYY') AS month,
        COUNT(*) AS count,
        COUNT(*) FILTER (WHERE ines_level >= 2) AS ines_1_plus
      FROM incidents
      WHERE incident_date >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
      GROUP BY DATE_TRUNC('month', incident_date)
      ORDER BY DATE_TRUNC('month', incident_date)
    `;
    summary.incident_history = rows;
  } catch { summary.incident_history = []; }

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
