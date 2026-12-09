import { sql } from "@/lib/db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface ExpiryItem {
  id: string;
  module: string;
  category: string;
  title: string;
  detail: string;
  expiry_date: string;
  days_remaining: number;
  urgency: "overdue" | "critical" | "warning" | "upcoming";
  action_url: string;
  regulation?: string;
}

export async function GET() {
  const items: ExpiryItem[] = [];

  // Helper
  const addItems = (
    rows: { title: string; detail: string; expiry_date: string; days_remaining: number }[],
    module: string,
    category: string,
    action_url: string,
    regulation?: string
  ) => {
    for (const r of rows) {
      const days = Number(r.days_remaining);
      items.push({
        id: `${module}-${r.title}-${r.expiry_date}`,
        module,
        category,
        title: r.title,
        detail: r.detail,
        expiry_date: r.expiry_date,
        days_remaining: days,
        urgency:
          days < 0 ? "overdue" : days <= 7 ? "critical" : days <= 30 ? "warning" : "upcoming",
        action_url,
        regulation,
      });
    }
  };

  // Fecha TEXT en workers.authorization_expiry_date: castear sólo si es ISO.
  // 1. Autorizaciones de desempeño de trabajadores
  try {
    const { rows } = await sql`
      WITH w AS (
        SELECT name, authorization_number, service,
               CASE WHEN authorization_expiry_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                    THEN substring(authorization_expiry_date from 1 for 10)::date END AS exp
        FROM workers
        WHERE COALESCE(status, 'active') NOT IN ('inactive', 'inactivo')
      )
      SELECT
        name AS title,
        COALESCE('Nº ' || authorization_number, 'Sin número') || ' · ' || COALESCE(service, 'Sin servicio') AS detail,
        exp::text AS expiry_date,
        (exp - CURRENT_DATE)::int AS days_remaining
      FROM w
      WHERE exp IS NOT NULL AND exp <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY exp ASC
      LIMIT 20
    `;
    addItems(rows as any[], "Trabajadores", "Autorización desempeño", "/workers", "DS 3/1985 Art. 3 — CCHEN");
  } catch (e) { console.error("[expiries] workers", e); }

  // 2. Calibraciones de instrumentos (última calibración registrada de cada uno)
  try {
    const { rows } = await sql`
      WITH last_cal AS (
        SELECT DISTINCT ON (instrument_id) instrument_id, expiry_date
        FROM calibrations
        WHERE expiry_date IS NOT NULL
        ORDER BY instrument_id, calibration_date DESC NULLS LAST, expiry_date DESC
      )
      SELECT
        i.name AS title,
        COALESCE(NULLIF(TRIM(COALESCE(i.brand, '') || ' ' || COALESCE(i.model, '')), ''), i.code, 'Código no registrado') AS detail,
        lc.expiry_date::text AS expiry_date,
        (lc.expiry_date - CURRENT_DATE)::int AS days_remaining
      FROM instruments i
      JOIN last_cal lc ON lc.instrument_id = i.id
      WHERE lc.expiry_date <= CURRENT_DATE + INTERVAL '90 days'
        AND COALESCE(i.status, '') NOT IN ('baja', 'dado_de_baja', 'fuera_servicio', 'decommissioned')
      ORDER BY lc.expiry_date ASC
      LIMIT 20
    `;
    addItems(rows as any[], "Instrumentos", "Calibración", "/instruments/calibrations", "NS-06.0 §9");
  } catch (e) { console.error("[expiries] calibrations", e); }

  // 3. Mantenimientos y control de calidad de equipos
  try {
    const { rows } = await sql`
      SELECT
        name || COALESCE(' (' || equipment_code || ')', '') AS title,
        COALESCE(clinical_service, 'Sin servicio') AS detail,
        next_maintenance::text AS expiry_date,
        (next_maintenance - CURRENT_DATE)::int AS days_remaining
      FROM equipment
      WHERE COALESCE(active, TRUE) = TRUE
        AND COALESCE(status, '') <> 'retired'
        AND next_maintenance IS NOT NULL
        AND next_maintenance <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY next_maintenance ASC
      LIMIT 15
    `;
    addItems(rows as any[], "Equipos radiológicos", "Mantenimiento", "/equipment", "NS-06.0 §9");
  } catch (e) { console.error("[expiries] maintenance", e); }

  // 3b. Autorizaciones sanitarias de operación de equipos radiológicos
  //     (las resoluciones SEREMI con renovación automática no vencen)
  try {
    const { rows } = await sql`
      SELECT
        name || COALESCE(' (' || equipment_code || ')', '') AS title,
        COALESCE(clinical_service, 'Sin servicio') || ' · ' || COALESCE('Aut. N° ' || authorization_number, 'Sin N° de autorización') AS detail,
        authorization_expiry::text AS expiry_date,
        (authorization_expiry - CURRENT_DATE)::int AS days_remaining
      FROM equipment
      WHERE COALESCE(active, TRUE) = TRUE
        AND COALESCE(status, '') <> 'retired'
        AND COALESCE(auto_renewal, FALSE) = FALSE
        AND authorization_expiry IS NOT NULL
        AND authorization_expiry <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY authorization_expiry ASC
      LIMIT 30
    `;
    addItems(rows as any[], "Equipos radiológicos", "Autorización de operación", "/equipment", "DS 3/1985 — SEREMI de Salud");
  } catch (e) { console.error("[expiries] equipment auth", e); }

  // 3c. Autorizaciones de operación CCHEN (instalaciones de MN / RT)
  try {
    const { rows } = await sql`
      SELECT
        COALESCE(installation_type, 'Instalación CCHEN') AS title,
        'Aut. N° ' || authorization_number || COALESCE(' · ' || CASE practice WHEN 'mn' THEN 'Medicina Nuclear' WHEN 'rt' THEN 'Radioterapia' END, '') AS detail,
        expiry_date::text AS expiry_date,
        (expiry_date - CURRENT_DATE)::int AS days_remaining
      FROM cchen_installations
      WHERE active = TRUE AND status = 'active'
        AND expiry_date IS NOT NULL
        AND expiry_date <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY expiry_date ASC
      LIMIT 20
    `;
    addItems(rows as any[], "Instalaciones CCHEN", "Autorización de operación", "/equipment?tab=cchen", "Ley 18.302 · DS 133/1984 — CCHEN");
  } catch { /* tabla aún no creada */ }

  // 4. Pruebas de fuga de fuentes selladas
  try {
    const { rows } = await sql`
      SELECT
        COALESCE(source_id_cchen, serial_number, 'Fuente') || ' (' || COALESCE(radionuclide, '?') || ')' AS title,
        COALESCE(location, '') || COALESCE(' · ' || equipment_associated, '') AS detail,
        next_leak_test_date::text AS expiry_date,
        (next_leak_test_date - CURRENT_DATE)::int AS days_remaining
      FROM sealed_sources
      WHERE COALESCE(status, 'active') NOT IN ('retired', 'disposed', 'baja', 'returned')
        AND next_leak_test_date IS NOT NULL
        AND next_leak_test_date <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY next_leak_test_date ASC
      LIMIT 15
    `;
    addItems(rows as any[], "Fuentes", "Prueba de fuga", "/sources", "NS-06.0 §6 — IAEA");
  } catch (e) { console.error("[expiries] sources", e); }

  // 5. Próximos simulacros de emergencia (último simulacro registrado)
  try {
    const { rows } = await sql`
      SELECT
        'Simulacro: ' || COALESCE(scenario, drill_type, drill_code, '') AS title,
        COALESCE(drill_type, '') || COALESCE(' · ' || coordinator, '') AS detail,
        next_drill_date::text AS expiry_date,
        (next_drill_date - CURRENT_DATE)::int AS days_remaining
      FROM emergency_drills
      WHERE COALESCE(active, TRUE) = TRUE
        AND next_drill_date IS NOT NULL
        AND next_drill_date <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY next_drill_date ASC
      LIMIT 10
    `;
    addItems(rows as any[], "Emergencia", "Simulacro", "/emergency", "DS 3/1985 Art. 25 · NS-06.0");
  } catch (e) { console.error("[expiries] drills", e); }

  // 6. Requisitos de cumplimiento
  try {
    const { rows } = await sql`
      SELECT
        requirement AS title,
        COALESCE(regulation, '') || COALESCE(' ' || article, '') AS detail,
        next_review::text AS expiry_date,
        (next_review - CURRENT_DATE)::int AS days_remaining
      FROM compliance_requirements
      WHERE COALESCE(active, TRUE) = TRUE
        AND COALESCE(status, '') NOT IN ('compliant', 'exempt', 'cumple', 'no_aplica')
        AND next_review IS NOT NULL
        AND next_review <= CURRENT_DATE + INTERVAL '90 days'
      ORDER BY next_review ASC
      LIMIT 15
    `;
    addItems(rows as any[], "Cumplimiento", "Revisión requerida", "/compliance", "NS-06.0 CCHEN");
  } catch (e) { console.error("[expiries] compliance", e); }

  // 7. Monitoreos de zona clasificada
  try {
    const { rows } = await sql`
      SELECT
        name AS title,
        COALESCE(zone_type, '') || ' · ' || COALESCE(location, '') AS detail,
        next_survey_date::text AS expiry_date,
        (next_survey_date - CURRENT_DATE)::int AS days_remaining
      FROM classified_zones
      WHERE COALESCE(status, 'active') = 'active'
        AND next_survey_date IS NOT NULL
        AND next_survey_date <= CURRENT_DATE + INTERVAL '60 days'
      ORDER BY next_survey_date ASC
      LIMIT 10
    `;
    addItems(rows as any[], "Zonas Clasificadas", "Monitoreo", "/classified-zones", "DS 3/1985 Art. 15");
  } catch (e) { console.error("[expiries] zones", e); }

  // 8. Certificaciones de capacitación de trabajadores
  try {
    const { rows } = await sql`
      SELECT
        p.worker_name || ' — ' || s.title AS title,
        COALESCE(s.category, '') || COALESCE(' · ' || p.area, '') AS detail,
        p.cert_expiry::text AS expiry_date,
        (p.cert_expiry - CURRENT_DATE)::int AS days_remaining
      FROM training_participants p
      JOIN training_sessions s ON s.id = p.session_id
      WHERE p.cert_expiry IS NOT NULL
        AND p.cert_expiry <= CURRENT_DATE + INTERVAL '60 days'
      ORDER BY p.cert_expiry ASC
      LIMIT 15
    `;
    addItems(rows as any[], "Capacitación", "Certificación", "/training", "NS-04 CCHEN Art. 15");
  } catch (e) { console.error("[expiries] training", e); }

  // Sort: overdue first, then by days_remaining ascending
  const urgencyOrder = { overdue: 0, critical: 1, warning: 2, upcoming: 3 };
  items.sort((a, b) => {
    const o = urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    if (o !== 0) return o;
    return a.days_remaining - b.days_remaining;
  });

  const stats = {
    overdue: items.filter((i) => i.urgency === "overdue").length,
    critical: items.filter((i) => i.urgency === "critical").length,
    warning: items.filter((i) => i.urgency === "warning").length,
    upcoming: items.filter((i) => i.urgency === "upcoming").length,
    total: items.length,
  };

  return NextResponse.json({
    stats,
    items,
    generated_at: new Date().toISOString(),
  });
}
