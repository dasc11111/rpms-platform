import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { sql } from "@/lib/db";
import { ensureTransportTables, logTransportAudit } from "@/lib/transport";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureTransportTables();
  const { rows } = await sql`
    SELECT id, number, issued_date, expiry_date, file_name, mime_type, size_bytes, version, is_current, uploaded_by, uploaded_at
    FROM transport_authorization_documents
    ORDER BY version DESC;
  `;
  const current = rows.find((r: Record<string, unknown>) => r.is_current) || null;
  return NextResponse.json({ ok: true, current, history: rows });
}

/**
 * POST — nueva versión de la autorización. Acepta JSON (archivo ya subido directo
 * a Vercel Blob desde el navegador, sin límite de 4,5 MB) o multipart con "file".
 * La versión anterior deja de ser vigente solo después de guardar la nueva.
 */
export async function POST(request: Request) {
  await ensureTransportTables();
  let number: string | null = null;
  let issuedDate: string | null = null;
  let expiryDate: string | null = null;
  let uploadedBy: string | null = null;
  let fileName = "";
  let blobUrl = "";
  let mimeType: string | null = null;
  let sizeBytes: number | null = null;

  try {
    if ((request.headers.get("content-type") || "").includes("application/json")) {
      const b = await request.json();
      number = b.number ? String(b.number) : null;
      issuedDate = b.issuedDate ? String(b.issuedDate) : null;
      expiryDate = b.expiryDate ? String(b.expiryDate) : null;
      uploadedBy = b.uploadedBy ? String(b.uploadedBy) : null;
      fileName = String(b.fileName || "").trim();
      blobUrl = String(b.blobUrl || "").trim();
      mimeType = b.mimeType ? String(b.mimeType) : null;
      sizeBytes = Number.isFinite(Number(b.sizeBytes)) ? Number(b.sizeBytes) : null;
      if (!/^https:\/\/[^/]+\.blob\.vercel-storage\.com\/transport\/authorization\//.test(blobUrl)) {
        return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
      }
    } else {
      const form = await request.formData();
      const file = form.get("file");
      number = (form.get("number") as string) || null;
      issuedDate = (form.get("issuedDate") as string) || null;
      expiryDate = (form.get("expiryDate") as string) || null;
      uploadedBy = (form.get("uploadedBy") as string) || null;
      if (!(file instanceof File)) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 });
      const blob = await put(`transport/authorization/${Date.now()}-${file.name}`, file, { access: "private" });
      fileName = file.name;
      blobUrl = blob.url;
      mimeType = file.type || null;
      sizeBytes = file.size || null;
    }
  } catch (e) {
    return NextResponse.json({ error: "No se pudo guardar el archivo: " + (e as Error).message }, { status: 500 });
  }
  if (!fileName) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 });

  const { rows: maxRows } = await sql`SELECT COALESCE(MAX(version), 0) AS max_version FROM transport_authorization_documents;`;
  const nextVersion = Number(maxRows[0]?.max_version ?? 0) + 1;

  const { rows } = await sql`
    INSERT INTO transport_authorization_documents (number, issued_date, expiry_date, file_name, blob_url, mime_type, size_bytes, version, is_current, uploaded_by)
    VALUES (${number}, ${issuedDate}, ${expiryDate}, ${fileName}, ${blobUrl}, ${mimeType}, ${sizeBytes}, ${nextVersion}, true, ${uploadedBy})
    RETURNING id;
  `;
  const id = rows[0]!.id;
  await sql`UPDATE transport_authorization_documents SET is_current = false WHERE id <> ${id};`;

  await logTransportAudit("upload_transport_authorization", uploadedBy, { number, issuedDate, expiryDate, version: nextVersion });

  return NextResponse.json({ ok: true, id, version: nextVersion });
}
