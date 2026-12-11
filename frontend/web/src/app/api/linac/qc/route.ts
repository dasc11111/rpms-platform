import { NextResponse, NextRequest } from "next/server";
import { put } from "@vercel/blob";
import { sql } from "@/lib/db";
import { ensureLinacTables, logLinacAudit } from "@/lib/linac";
import { evaluarPrueba, evaluarFila } from "@/lib/rt-qc";
import {
ensureQcExtendedTables,
findCurrentBaseline,
generateQcAlert,
logQcAudit,
} from "@/lib/linac-qc";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
await ensureLinacTables();
await ensureQcExtendedTables();
const { searchParams } = new URL(request.url);
const linacId = searchParams.get("linacId");
const periodicity = searchParams.get("periodicity");
const modality = searchParams.get("modality");
const energy = searchParams.get("energy");
const measurementType = searchParams.get("measurementType");
const semaphore = searchParams.get("semaphore");
const { rows } = await sql`
SELECT * FROM linac_qc_tests
WHERE (${linacId}::int IS NULL OR linac_id = ${linacId}::int)
AND (${periodicity}::text IS NULL OR periodicity = ${periodicity}::text)
AND (${modality}::text IS NULL OR modality = ${modality}::text)
AND (${energy}::text IS NULL OR energy = ${energy}::text)
AND (${measurementType}::text IS NULL OR measurement_type = ${measurementType}::text)
AND (${semaphore}::text IS NULL OR semaphore = ${semaphore}::text)
ORDER BY test_date DESC, id DESC
LIMIT 1000;
`;
// Re‑evalúa cada fila con la regla física correcta (relativa / absoluta /
// funcional): filas antiguas guardaron "cumple" y semáforo verde aunque
// estuvieran fuera de tolerancia (p. ej. láser 3,5 mm con tolerancia 2 mm).
const tests = rows.map((r) => {
  const ev = evaluarFila(r);
  return { ...r, semaphore: ev.semaforo === "sin_dato" ? r.semaphore : ev.semaforo, evaluation: ev };
});
return NextResponse.json({ ok: true, tests });
}

export async function POST(request: Request) {
await ensureLinacTables();
await ensureQcExtendedTables();
const form = await request.formData();
const file = form.get("file");
const linacId = Number(form.get("linacId"));
const periodicity = String(form.get("periodicity") || "").trim();
const testName = String(form.get("testName") || "").trim();
const testDate = String(form.get("testDate") || "").trim();
const testTime = (form.get("testTime") as string) || null;
const expectedValue = (form.get("expectedValue") as string) || null;
const obtainedValue = (form.get("obtainedValue") as string) || null;
const tolerance = (form.get("tolerance") as string) || null;
const unit = (form.get("unit") as string) || null;
const statusFuncional = (form.get("status") as string) || "cumple";
const observations = (form.get("observations") as string) || null;
const responsible = (form.get("responsible") as string) || null;
const procedureText = (form.get("procedure") as string) || null;
const applicableRegulation = (form.get("applicableRegulation") as string) || null;
const instrumentUsed = (form.get("instrumentUsed") as string) || null;
const modality = (form.get("modality") as string) || null;
const energy = (form.get("energy") as string) || null;
const measurementType = (form.get("measurementType") as string) || null;

if (!linacId || !periodicity || !testName || !testDate) {
return NextResponse.json({ error: "invalid_request" }, { status: 400 });
}

let blobUrl = null;
let fileName = null;
let mimeType = null;
if (file instanceof File && file.size > 0) {
const pathname = `linac/qc/${linacId}/${periodicity}/${Date.now()}-${file.name}`;
const blob = await put(pathname, file, { access: "private" });
blobUrl = blob.url;
fileName = file.name;
mimeType = file.type || null;
}

const baseline = await findCurrentBaseline(linacId, measurementType ?? "", modality, energy);
const effectiveExpected = expectedValue || (baseline && baseline.referenceValue != null ? String(baseline.referenceValue) : null);
const ev = evaluarPrueba({ esperado: effectiveExpected, obtenido: obtainedValue, tolerancia: tolerance, unidad: unit, estadoFuncional: statusFuncional });
const deviationPct = ev.modo === "relativa" ? ev.desviacionPct : ev.desviacion;
const semaphore = ev.semaforo === "sin_dato" ? "verde" : ev.semaforo;
// El estado ya no lo elige el usuario: se deriva de la evaluación.
const status = ev.cumple === false ? "no_cumple" : "cumple";
const baselineVersion = baseline ? baseline.version : null;
const baselineId = baseline ? baseline.id : null;
const baselineValue = baseline && baseline.referenceValue != null ? String(baseline.referenceValue) : null;

const { rows } = await sql`
INSERT INTO linac_qc_tests (
linac_id, periodicity, test_name, test_date, test_time, expected_value, obtained_value,
tolerance, unit, status, observations, responsible, file_name, blob_url, mime_type,
procedure_text, applicable_regulation, instrument_used, modality, energy, measurement_type,
baseline_id, baseline_version, baseline_value, deviation_pct, semaphore, updated_at
) VALUES (
${linacId}, ${periodicity}, ${testName}, ${testDate}, ${testTime}, ${expectedValue}, ${obtainedValue},
${tolerance}, ${unit}, ${status}, ${observations}, ${responsible}, ${fileName}, ${blobUrl}, ${mimeType},
${procedureText}, ${applicableRegulation}, ${instrumentUsed}, ${modality}, ${energy}, ${measurementType},
${baselineId}, ${baselineVersion}, ${baselineValue}, ${deviationPct}, ${semaphore}, now()
)
RETURNING id;
`;

const testId = rows[0]!.id;

if (semaphore !== "verde") {
const msg = `Prueba "${testName}" (${periodicity}): ${ev.texto}`;
await generateQcAlert(linacId, testId, periodicity, testName, semaphore, msg);
}

await logLinacAudit("create_linac_qc_test", responsible, { linacId, periodicity, testName, status, semaphore, deviationPct });
await logQcAudit("create_linac_qc_test", responsible, { linacId, periodicity, testName, status, semaphore, deviationPct, baselineId });

return NextResponse.json({ ok: true, id: testId, semaphore, deviationPct, baseline, evaluation: ev });
}


export async function PATCH(request: NextRequest) {
  await ensureLinacTables();
  await ensureQcExtendedTables();
  const body = await request.json();
  const id = Number(body.id);
  if (!id) return NextResponse.json({ ok: false, error: "id es obligatorio." }, { status: 400 });
  // Antes escribía columnas inexistentes (measured_value, notes). Ahora usa
  // obtained_value / observations y recalcula desviación y semáforo.
  const { rows: prev } = await sql`SELECT * FROM linac_qc_tests WHERE id = ${id}`;
  if (!prev[0]) return NextResponse.json({ ok: false, error: "Registro CQ no encontrado." }, { status: 404 });
  const p0 = prev[0];
  const obtenido = body.obtainedValue ?? body.measuredValue ?? p0.obtained_value;
  const ev = evaluarPrueba({
    esperado: body.expectedValue ?? p0.expected_value ?? p0.baseline_value, obtenido,
    tolerancia: body.tolerance ?? p0.tolerance, unidad: body.unit ?? p0.unit, estadoFuncional: body.status ?? p0.status,
  });
  const dev = ev.modo === "relativa" ? ev.desviacionPct : ev.desviacion;
  const { rows } = await sql`
    UPDATE linac_qc_tests SET
      test_date = COALESCE(${body.testDate ?? null}::date, test_date),
      expected_value = COALESCE(${body.expectedValue ?? null}, expected_value),
      obtained_value = ${obtenido == null ? null : String(obtenido)},
      tolerance = COALESCE(${body.tolerance ?? null}, tolerance),
      unit = COALESCE(${body.unit ?? null}, unit),
      observations = COALESCE(${body.observations ?? body.notes ?? null}, observations),
      status = ${ev.cumple === false ? "no_cumple" : "cumple"},
      deviation_pct = ${dev},
      semaphore = ${ev.semaforo === "sin_dato" ? "verde" : ev.semaforo},
      responsible = COALESCE(${body.responsible ?? null}, responsible),
      updated_at = now()
    WHERE id = ${id} RETURNING *
  `;
  if (!rows[0]) return NextResponse.json({ ok: false, error: "Registro CQ no encontrado." }, { status: 404 });
  await logLinacAudit("update_linac_qc_test", body.responsible || null, { id });
  return NextResponse.json({ ok: true, test: rows[0] });
}

export async function DELETE(request: NextRequest) {
  await ensureLinacTables();
  await ensureQcExtendedTables();
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ ok: false, error: "id es obligatorio." }, { status: 400 });
  const { rows } = await sql`DELETE FROM linac_qc_tests WHERE id = ${id} RETURNING id`;
  if (!rows[0]) return NextResponse.json({ ok: false, error: "Registro CQ no encontrado." }, { status: 404 });
  await logLinacAudit("delete_linac_qc_test", null, { id });
  return NextResponse.json({ ok: true, deleted: rows[0] });
}
