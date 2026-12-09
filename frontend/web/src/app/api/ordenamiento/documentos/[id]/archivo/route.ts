import { NextRequest, NextResponse } from "next/server";
import { obtenerDocumento } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

/**
 * GET /api/ordenamiento/documentos/:id/archivo — entrega el PDF (blob privado).
 * Inline para la vista previa; ?dl=1 para descargar.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const doc = await obtenerDocumento(id);
  if (!doc || !doc.blob_url) return NextResponse.json({ error: "Archivo no disponible." }, { status: 404 });
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const res = await fetch(doc.blob_url, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
  if (!res.ok || !res.body) return NextResponse.json({ error: "No se pudo leer el archivo." }, { status: 502 });
  const dl = req.nextUrl.searchParams.has("dl");
  let nombre = doc.archivo_nombre || `${doc.titulo}.pdf`;
  if (!/\.pdf$/i.test(nombre)) nombre += ".pdf";
  const ascii = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": `${dl ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      ...(res.headers.get("content-length") ? { "Content-Length": res.headers.get("content-length")! } : {}),
    },
  });
}
