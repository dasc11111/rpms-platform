import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { asegurarEsquema, obtenerDocumento } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

/**
 * POST /api/ordenamiento/documentos — registra un PDF ya subido a Blob.
 * Campos: titulo, archivo_nombre, carpeta_id, blob_url, blob_pathname, size_bytes, paginas, notas, subido_por
 *   reemplaza_id  → nueva versión: el anterior queda como "reemplazado" (historial)
 *   completa_id   → agrega el archivo a un documento que estaba pendiente
 */
export async function POST(req: Request) {
  await asegurarEsquema();
  const b = await req.json().catch(() => ({}));
  const blobUrl = String(b.blob_url ?? "");
  const blobPath = String(b.blob_pathname ?? "");
  if (!blobUrl || !blobPath.startsWith("ordenamiento/")) return NextResponse.json({ error: "Falta el archivo subido." }, { status: 400 });
  const archivo = String(b.archivo_nombre ?? "documento.pdf").slice(0, 300);
  const titulo = (String(b.titulo ?? "").trim() || archivo.replace(/\.pdf$/i, "")).slice(0, 300);
  const size = Number(b.size_bytes) || null;
  const paginas = Number(b.paginas) || null;
  const notas = String(b.notas ?? "").trim() || null;
  const por = String(b.subido_por ?? "").trim() || "Usuario RPMS";

  const completa = Number(b.completa_id) || null;
  if (completa) {
    const { rows } = await sql.query(
      `UPDATE ord_documentos SET blob_url = $2, blob_pathname = $3, size_bytes = $4, paginas = $5, archivo_pendiente = FALSE,
              indexado = FALSE, subido_por = $6, actualizado_en = NOW()
       WHERE id = $1 RETURNING id`,
      [completa, blobUrl, blobPath, size, paginas, por],
    );
    if (!rows[0]) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
    await sql.query(`DELETE FROM ord_paginas WHERE doc_id = $1`, [completa]);
    return NextResponse.json({ documento: await obtenerDocumento(completa) });
  }

  const reemplaza = Number(b.reemplaza_id) || null;
  if (reemplaza) {
    const anterior = await obtenerDocumento(reemplaza);
    if (!anterior) return NextResponse.json({ error: "Documento a reemplazar no encontrado." }, { status: 404 });
    const { rows } = await sql.query<{ id: number }>(
      `INSERT INTO ord_documentos (carpeta_id, titulo, archivo_nombre, orden, size_bytes, paginas, blob_url, blob_pathname, origen,
                                   version, reemplaza_id, notas, subido_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'subido', $9, $10, $11, $12) RETURNING id`,
      [anterior.carpeta_id, titulo, archivo, anterior.orden, size, paginas, blobUrl, blobPath, anterior.version + 1, reemplaza, notas, por],
    );
    const nuevo = rows[0]!.id;
    await sql.query(
      `UPDATE ord_documentos SET estado = 'reemplazado', reemplazado_por_id = $2, actualizado_en = NOW() WHERE id = $1`,
      [reemplaza, nuevo],
    );
    return NextResponse.json({ documento: await obtenerDocumento(nuevo) });
  }

  const carpeta = Number(b.carpeta_id) || null;
  const { rows } = await sql.query<{ id: number }>(
    `INSERT INTO ord_documentos (carpeta_id, titulo, archivo_nombre, orden, size_bytes, paginas, blob_url, blob_pathname, origen, notas, subido_por)
     VALUES ($1, $2, $3,
       (SELECT coalesce(max(orden), -1) + 1 FROM (
          SELECT orden FROM ord_carpetas WHERE parent_id IS NOT DISTINCT FROM $1
          UNION ALL SELECT orden FROM ord_documentos WHERE carpeta_id IS NOT DISTINCT FROM $1 AND estado = 'vigente') x),
       $4, $5, $6, $7, 'subido', $8, $9) RETURNING id`,
    [carpeta, titulo, archivo, size, paginas, blobUrl, blobPath, notas, por],
  );
  return NextResponse.json({ documento: await obtenerDocumento(rows[0]!.id) });
}
