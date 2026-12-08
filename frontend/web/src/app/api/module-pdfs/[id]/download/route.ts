import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Sirve un documento de module_pdfs. Los blobs son privados: se leen con el
 * token del servidor y se entregan inline (vista previa) o como descarga (?dl).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!id) return NextResponse.json({ error: "ID inválido." }, { status: 400 });

  const { rows } = await sql`
    SELECT original_name, blob_url, mime_type, size_bytes FROM module_pdfs WHERE id = ${id}
  `;
  if (!rows[0]) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });

  const doc = rows[0] as { original_name: string; blob_url: string; mime_type: string; size_bytes: number | null };
  const download = new URL(request.url).searchParams.has("dl");

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const blobRes = await fetch(doc.blob_url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!blobRes.ok || !blobRes.body) return NextResponse.json({ error: "Error al obtener el archivo." }, { status: 502 });

  const filename = doc.original_name || "documento.pdf";
  const safe = filename.replace(/["\\\r\n]/g, "_");
  const headers = new Headers({
    "Content-Type": doc.mime_type || "application/pdf",
    "Cache-Control": "private, max-age=60",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  });
  return new NextResponse(blobRes.body, { headers });
}
