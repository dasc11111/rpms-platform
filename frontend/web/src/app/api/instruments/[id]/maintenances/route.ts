import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { sql } from "@/lib/db";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const instrumentId = Number(idParam);
  if (!instrumentId) return NextResponse.json({ error: "invalid_id" }, { status: 400 });

const { rows } = await sql`
SELECT * FROM instrument_maintenances WHERE instrument_id = ${instrumentId} ORDER BY maintenance_date DESC, id DESC
`;
  return NextResponse.json({ maintenances: rows });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const instrumentId = Number(idParam);
  if (!instrumentId) return NextResponse.json({ error: "invalid_id" }, { status: 400 });

const { rows: instrumentRows } = await sql`SELECT id FROM instruments WHERE id = ${instrumentId}`;
  if (instrumentRows.length === 0) return NextResponse.json({ error: "instrument_not_found" }, { status: 404 });

const form = await request.formData();
  const maintenanceDate = String(form.get("maintenanceDate") || "").trim();
  if (!maintenanceDate) return NextResponse.json({ error: "maintenance_date_required" }, { status: 400 });

const maintenanceType = (form.get("maintenanceType") as string) || "preventivo";
  const company = (form.get("company") as string) || null;
  const responsible = (form.get("responsible") as string) || null;
  const notes = (form.get("notes") as string) || null;
  const costRaw = form.get("cost") as string | null;
  const cost = costRaw ? Number(costRaw) : null;
  const createdBy = (form.get("createdBy") as string) || "Usuario RPMS";
  const nextMaintenanceDate = (form.get("nextMaintenanceDate") as string) || null;

await sql`ALTER TABLE instrument_maintenances ADD COLUMN IF NOT EXISTS next_maintenance_date DATE`;
const { rows: maintRows } = await sql`
INSERT INTO instrument_maintenances (
instrument_id, maintenance_type, maintenance_date, company, responsible, notes, cost, next_maintenance_date
) VALUES (
${instrumentId}, ${maintenanceType}, ${maintenanceDate}, ${company}, ${responsible}, ${notes}, ${cost}, ${nextMaintenanceDate}
)
RETURNING *
`;
  const maintenance = maintRows[0] as { id: number };

const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const uploadedDocs: Record<string, unknown>[] = [];
  for (const file of files) {
    const pathname = `instruments/maintenances/${maintenance.id}/${Date.now()}-${file.name}`;
    const blob = await put(pathname, file, { access: "private" });
    const { rows: docRows } = await sql`
    INSERT INTO instrument_documents (
    owner_type, owner_id, category, original_name, blob_url, blob_pathname, size_bytes, mime_type, uploaded_by
    ) VALUES (
    'maintenance', ${maintenance.id}, 'informe_tecnico', ${file.name}, ${blob.url}, ${blob.pathname}, ${file.size}, ${file.type || null}, ${createdBy}
    )
    RETURNING *
    `;
    uploadedDocs.push(docRows[0] as Record<string, unknown>);
  }

await sql`
INSERT INTO instrument_history (instrument_id, changed_by, field_name, old_value, new_value)
VALUES (${instrumentId}, ${createdBy}, 'mantenimiento', NULL, ${"Mantenimiento " + maintenanceType + " registrado: " + maintenanceDate})
`;

return NextResponse.json({ maintenance, documents: uploadedDocs });
}


export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const instrumentId = Number(idParam);
  const body = await request.json();
  const maintId = Number(body.id);
  if (!instrumentId || !maintId) return NextResponse.json({ ok: false, error: "ids son obligatorios." }, { status: 400 });
  const { rows } = await sql`
    UPDATE instrument_maintenances SET
      maintenance_date = COALESCE(${body.maintenanceDate ?? null}::date, maintenance_date),
      maintenance_type = COALESCE(${body.maintenanceType ?? null}, maintenance_type),
      description = COALESCE(${body.description ?? null}, description),
      performed_by = COALESCE(${body.performedBy ?? null}, performed_by),
      next_maintenance_date = COALESCE(${body.nextMaintenanceDate ?? null}::date, next_maintenance_date),
      notes = COALESCE(${body.notes ?? null}, notes)
    WHERE id = ${maintId} AND instrument_id = ${instrumentId} RETURNING *
  `;
  if (!rows[0]) return NextResponse.json({ ok: false, error: "Mantenimiento no encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, maintenance: rows[0] });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const instrumentId = Number(idParam);
  const { searchParams } = new URL(request.url);
  const maintId = Number(searchParams.get("maintId"));
  if (!instrumentId || !maintId) return NextResponse.json({ ok: false, error: "ids son obligatorios." }, { status: 400 });
  const { rows } = await sql`DELETE FROM instrument_maintenances WHERE id = ${maintId} AND instrument_id = ${instrumentId} RETURNING id`;
  if (!rows[0]) return NextResponse.json({ ok: false, error: "Mantenimiento no encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true, deleted: rows[0] });
}
