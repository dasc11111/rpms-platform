/**
 * Reparación de esquema (columnas faltantes).
 *
 * Varias rutas agregaban columnas con ALTER TABLE ... ADD COLUMN IF NOT EXISTS
 * solo al guardar, o desde rutas /api/init que nunca se ejecutaron. En
 * producción esas columnas no existen y las pantallas que las leen fallaban
 * con "column ... does not exist" (p. ej. i131_administrations.sala,
 * radioactive_sources.name).
 *
 * Esta lista se revisó contra el esquema real de Neon (dic. 2026). Se aplica
 * una sola vez por instancia, en un único viaje a la base y solo para las
 * columnas que realmente faltan (consulta information_schema antes de
 * alterar). Solo AGREGA columnas vacías (NULL): no modifica ni borra datos.
 */
type ColumnSpec = readonly [table: string, column: string, type: string];

export const MISSING_COLUMNS: readonly ColumnSpec[] = [
  ["calibrations", "status", "TEXT"], // app/api/calibrations-overview/route.ts
  ["calibration_companies", "accreditation", "TEXT"], // app/api/calibrations-overview/route.ts
  ["calibration_companies", "contact", "TEXT"], // app/api/calibrations-overview/route.ts
  ["calibration_companies", "notes", "TEXT"], // app/api/calibrations-overview/route.ts
  ["cchen_licenses", "holder_name", "TEXT"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "holder_rut", "VARCHAR"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "facility_name", "TEXT"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "renewal_lead_days", "INTEGER"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "cchen_contact", "TEXT"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "renewal_submitted_date", "DATE"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "renewal_code", "VARCHAR"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "last_inspection", "DATE"], // app/api/cchen-licenses/route.ts
  ["cchen_licenses", "next_inspection", "DATE"], // app/api/cchen-licenses/route.ts
  ["compliance_requirements", "reference_code", "VARCHAR"], // app/api/compliance/auto-update/route.ts
  ["compliance_requirements", "priority", "VARCHAR"], // app/api/compliance/auto-update/route.ts
  ["compliance_requirements", "owner", "VARCHAR"], // app/api/compliance/auto-update/route.ts
  ["compliance_requirements", "service", "VARCHAR"], // app/api/compliance/auto-update/route.ts
  ["compliance_requirements", "next_review_date", "DATE"], // app/api/compliance/auto-update/route.ts
  ["compliance_requirements", "last_auto_update", "TIMESTAMPTZ"], // app/api/compliance/auto-update/route.ts
  ["dosimetry_readings", "updated_at", "TIMESTAMPTZ"], // app/api/dosimetry/route.ts
  ["emergency_drills", "procedure_id", "INTEGER"], // app/api/emergency/route.ts
  ["emergency_drills", "participants_count", "INTEGER"], // app/api/emergency/route.ts
  ["emergency_drills", "duration_min", "INTEGER"], // app/api/emergency/route.ts
  ["emergency_drills", "strengths", "TEXT"], // app/api/emergency/route.ts
  ["emergency_drills", "improvement_areas", "TEXT"], // app/api/emergency/route.ts
  ["emergency_drills", "report_doc_ref", "TEXT"], // app/api/emergency/route.ts
  ["contamination_records", "hora_medicion", "TEXT"], // app/api/init/contamination-hora-opr/route.ts
  ["contamination_records", "opr", "TEXT"], // app/api/init/contamination-hora-opr/route.ts
  ["i131_administrations", "sala", "TEXT"], // app/api/init/i131-sala/route.ts
  ["audit_findings", "category", "VARCHAR"], // app/api/internal-audits/route.ts
  ["audit_findings", "reference_norm", "TEXT"], // app/api/internal-audits/route.ts
  ["audit_findings", "completion_date", "DATE"], // app/api/internal-audits/route.ts
  ["audit_findings", "verification_date", "DATE"], // app/api/internal-audits/route.ts
  ["audit_findings", "notes", "TEXT"], // app/api/internal-audits/route.ts
  ["license_renewals", "previous_expiry", "DATE"], // app/api/operating-licenses/route.ts
  ["license_renewals", "cchen_reference", "TEXT"], // app/api/operating-licenses/route.ts
  ["license_renewals", "documents", "TEXT"], // app/api/operating-licenses/route.ts
  ["radioactive_sources", "source_code", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "name", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "physical_form", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "activity_bq", "NUMERIC(20,4)"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "activity_unit", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "activity_date", "DATE"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "use_category", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "storage_location", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "custodian", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "cchen_registration_expiry", "DATE"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "license_number", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "condition_status", "TEXT"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "last_inventory_date", "DATE"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "next_inventory_date", "DATE"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "last_leak_test_date", "DATE"], // app/api/radioactive-sources/route.ts
  ["radioactive_sources", "next_leak_test_date", "DATE"], // app/api/radioactive-sources/route.ts
  ["source_movements", "source_name", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "isotope", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "serial_number", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "origin_location", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "destination_location", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "responsible", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "document_ref", "TEXT"], // app/api/sources/movements/route.ts
  ["source_movements", "expected_return_date", "DATE"], // app/api/sources/movements/route.ts
  ["source_movements", "actual_return_date", "DATE"], // app/api/sources/movements/route.ts
  ["source_movements", "activity_gbq", "NUMERIC(12,4)"], // app/api/sources/movements/route.ts
  ["zone_access_log", "updated_at", "TIMESTAMPTZ"], // app/api/zone-access/route.ts
  ["compliance_requirements", "code", "TEXT"], // lib/compliance.ts
  ["compliance_requirements", "article_ref", "TEXT"], // lib/compliance.ts
  ["compliance_requirements", "review_frequency", "TEXT"], // lib/compliance.ts
  ["compliance_requirements", "last_review_date", "TIMESTAMPTZ"], // lib/compliance.ts
  ["compliance_requirements", "evidence_description", "TEXT"], // lib/compliance.ts
  ["room_release_records", "detector", "JSONB"], // lib/room-release-db.ts
  ["workers", "authorization_categories", "TEXT"], // app/api/workers/authorization/route.ts
  ["workers", "authorization_kind", "TEXT"], // app/api/workers/authorization/route.ts
  ["workers", "authorization_entity", "TEXT"], // app/api/workers/authorization/route.ts
  ["workers", "authorization_validation", "TEXT"], // app/api/workers/authorization/route.ts
];

const SAFE_IDENT = /^[a-z_][a-z0-9_]*$/;
const SAFE_TYPE = /^[A-Z ]+(\(\d+(,\d+)?\))?(\[\])?$/;

/** Bloque DO que agrega, solo si faltan, las columnas de MISSING_COLUMNS. */
export function schemaRepairSql(cols: readonly ColumnSpec[] = MISSING_COLUMNS): string {
  const valid = cols.filter(([t, c, ty]) => SAFE_IDENT.test(t) && SAFE_IDENT.test(c) && SAFE_TYPE.test(ty));
  const values = valid.map(([t, c, ty]) => `('${t}','${c}','${ty}')`).join(",\n      ");
  return `DO $repair$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT v.t, v.c, v.ty FROM (VALUES
      ${values}
    ) AS v(t, c, ty)
    WHERE EXISTS (SELECT 1 FROM information_schema.tables it WHERE it.table_schema = 'public' AND it.table_name = v.t)
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns ic WHERE ic.table_schema = 'public' AND ic.table_name = v.t AND ic.column_name = v.c)
  LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS %I %s', r.t, r.c, r.ty);
  END LOOP;
END
$repair$`;
}
