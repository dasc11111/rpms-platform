import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { actualizarVocabulario, asegurarEsquema, guardarPaginas } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

/**
 * POST /api/ordenamiento/documentos/:id/paginas
 * { paginas: [{ n, texto }], final?: boolean } — texto extraído en el navegador.
 * Con final=true el documento queda indexado y se actualiza el vocabulario.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await asegurarEsquema();
  const id = Number((await params).id);
  const b = await req.json().catch(() => ({}));
  const paginas = Array.isArray(b.paginas)
    ? b.paginas.map((p: { n: unknown; texto: unknown }) => ({ n: Number(p.n), texto: String(p.texto ?? "") })).filter((p: { n: number }) => p.n > 0)
    : [];
  await guardarPaginas(id, paginas);
  if (b.final) {
    await actualizarVocabulario(id);
    await sql.query(`UPDATE ord_documentos SET indexado = TRUE, actualizado_en = NOW() WHERE id = $1`, [id]);
  }
  return NextResponse.json({ ok: true, guardadas: paginas.length });
}
