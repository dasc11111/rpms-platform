import { NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { sql } from "@/lib/db";
import { ensureTransportTables, logTransportAudit } from "@/lib/transport";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureTransportTables();
  const { searchParams } = new URL(request.url);
  // ?resumen=1 → fechas que ya tienen una guía vigente (una sola consulta para toda la lista de envíos)
  if (searchParams.get("resumen") === "1") {
    const { rows } = await sql`
      SELECT DISTINCT to_char(transport_date, 'YYYY-MM-DD') AS fecha
      FROM transport_dispatch_documents
      WHERE is_current = true;
    `;
    return NextResponse.json({ ok: true, fechas: rows.map((r) => r.fecha as string) });
  }
  const date = searchParams.get("date") || "";
  if (!date) return NextResponse.json({ error: "date_required" }, { status: 400 });

  const { rows } = await sql`
    SELECT id, transport_date, file_name, mime_type, size_bytes, version, is_current, uploaded_by, uploaded_at
    FROM transport_dispatch_documents
    WHERE transport_date = ${date}
    ORDER BY version DESC;
  `;
  return NextResponse.json({ ok: true, documents: rows });
}

/**
 * POST — registra una guía. Acepta dos formas:
 *  - JSON { transportDate, fileName, blobUrl, mimeType, sizeBytes, uploadedBy }: el archivo ya
 *    se subió directo del navegador a Vercel Blob (sin el límite de 4,5 MB de las funciones).
 *  - multipart con "file": subida clásica, para archivos pequeños.
 * El archivo se guarda antes de cambiar la versión vigente, para que un error de subida no
 * deje el día sin guía vigente.
 */
export async function POST(request: Request) {
  await ensureTransportTables();
  let transportDate = "";
  let uploadedBy: string | null = null;
  let fileName = "";
  let blobUrl = "";
  let mimeType: string | null = null;
  let sizeBytes: number | null = null;

  try {
    if ((request.headers.get("content-type") || "").includes("application/json")) {
      const b = await request.json();
      transportDate = String(b.transportDate || "").trim();
      uploadedBy = b.uploadedBy ? String(b.uploadedBy) : null;
      fileName = String(b.fileName || "").trim();
      blobUrl = String(b.blobUrl || "").trim();
      mimeType = b.mimeType ? String(b.mimeType) : null;
      sizeBytes = Number.isFinite(Number(b.sizeBytes)) ? Number(b.sizeBytes) : null;
      if (!blobUrl.includes(".blob.vercel-storage.com/") || !blobUrl.includes("/transport/dispatch/")) {
        return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
      }
    } else {
      const form = await request.formData();
      const file = form.get("file");
      transportDate = String(form.get("transportDate") || "").trim();
      uploadedBy = (form.get("uploadedBy") as string) || null;
      if (!(file instanceof File)) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 });
      fileName = file.name;
      mimeType = file.type || null;
      sizeBytes = file.size || null;
      const pathname = `transport/dispatch/${transportDate}/${Date.now()}-${file.name}`;
      const blob = await put(pathname, file, { access: "private" });
      blobUrl = blob.url;
    }
  } catch (e) {
    return NextResponse.json({ error: "No se pudo guardar el archivo: " + (e as Error).message }, { status: 500 });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(transportDate) || !fileName) {
    return NextResponse.json({ error: "Indica la fecha de transporte y el archivo." }, { status: 400 });
  }

  const { rows: maxRows } = await sql`
    SELECT COALESCE(MAX(version), 0) AS max_version FROM transport_dispatch_documents WHERE transport_date = ${transportDate};
  `;
  const nextVersion = Number(maxRows[0]?.max_version ?? 0) + 1;

  const { rows } = await sql`
    INSERT INTO transport_dispatch_documents (transport_date, file_name, blob_url, mime_type, size_bytes, version, is_current, uploaded_by)
    VALUES (${transportDate}, ${fileName}, ${blobUrl}, ${mimeType}, ${sizeBytes}, ${nextVersion}, true, ${uploadedBy})
    RETURNING id;
  `;
  const id = rows[0]!.id;
  await sql`
    UPDATE transport_dispatch_documents SET is_current = false WHERE transport_date = ${transportDate} AND id <> ${id};
  `;

  await logTransportAudit("upload_dispatch_document", uploadedBy, { transportDate, version: nextVersion, fileName });

  return NextResponse.json({ ok: true, id, version: nextVersion });
}

export async function DELETE(request: NextRequest) {
  await ensureTransportTables();
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id es obligatorio." }, { status: 400 });
  const { rows } = await sql`SELECT id, blob_url FROM transport_dispatch_documents WHERE id = ${id}`;
  if (!rows[0]) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
  if (rows[0].blob_url) {
    try { await del(rows[0].blob_url); } catch { /* blob may not exist */ }
  }
  await sql`DELETE FROM transport_dispatch_documents WHERE id = ${id}`;
  await logTransportAudit("delete_dispatch_document", null, { id });
  return NextResponse.json({ ok: true, deleted: { id } });
}
