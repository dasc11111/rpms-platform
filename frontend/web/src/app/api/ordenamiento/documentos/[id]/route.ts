import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { sql } from "@/lib/db";
import { asegurarEsquema, obtenerDocumento } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET — detalle + historial de versiones + envíos por correo. */
export async function GET(_req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const doc = await obtenerDocumento(id);
  if (!doc) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
  // Cadena de versiones anteriores
  const { rows: versiones } = await sql.query(
    `WITH RECURSIVE v AS (
       SELECT id, reemplaza_id, titulo, version, creado_en, subido_por, estado FROM ord_documentos WHERE id = $1
       UNION ALL
       SELECT d.id, d.reemplaza_id, d.titulo, d.version, d.creado_en, d.subido_por, d.estado
       FROM ord_documentos d JOIN v ON d.id = v.reemplaza_id)
     SELECT id, titulo, version, creado_en, subido_por, estado FROM v ORDER BY version DESC`,
    [id],
  );
  const { rows: envios } = await sql.query(
    `SELECT destinatario, nombre, enviado_por, ok, enviado_en FROM ord_envios WHERE doc_id = $1 ORDER BY enviado_en DESC LIMIT 20`,
    [id],
  );
  const { blob_url: _u, blob_pathname: _p, ...publico } = doc;
  return NextResponse.json({ documento: publico, versiones, envios });
}

/** PATCH — renombrar, mover de carpeta, notas, restaurar desde la papelera. */
export async function PATCH(req: Request, { params }: Ctx) {
  await asegurarEsquema();
  const id = Number((await params).id);
  const b = await req.json().catch(() => ({}));
  const doc = await obtenerDocumento(id);
  if (!doc) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
  const titulo = b.titulo !== undefined ? String(b.titulo).trim().slice(0, 300) || doc.titulo : doc.titulo;
  const notas = b.notas !== undefined ? String(b.notas).trim() || null : doc.notas;
  const carpeta = b.carpeta_id !== undefined ? Number(b.carpeta_id) || null : doc.carpeta_id;
  let estado = doc.estado;
  if (b.restaurar && doc.estado === "eliminado") estado = "vigente";
  await sql.query(
    `UPDATE ord_documentos SET titulo = $2, notas = $3, carpeta_id = $4, estado = $5,
       eliminado_en = CASE WHEN $5 = 'eliminado' THEN eliminado_en ELSE NULL END, actualizado_en = NOW()
     WHERE id = $1`,
    [id, titulo, notas, carpeta, estado],
  );
  return NextResponse.json({ documento: await obtenerDocumento(id) });
}

/**
 * DELETE — por defecto envía el documento a la papelera (se puede restaurar).
 * ?definitivo=1 lo borra junto con su archivo (solo desde la papelera).
 */
export async function DELETE(req: Request, { params }: Ctx) {
  await asegurarEsquema();
  const id = Number((await params).id);
  const definitivo = new URL(req.url).searchParams.get("definitivo") === "1";
  const doc = await obtenerDocumento(id);
  if (!doc) return NextResponse.json({ error: "Documento no encontrado." }, { status: 404 });
  if (!definitivo) {
    await sql.query(`UPDATE ord_documentos SET estado = 'eliminado', eliminado_en = NOW(), actualizado_en = NOW() WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true, papelera: true });
  }
  if (doc.estado === "vigente") return NextResponse.json({ error: "Primero envíe el documento a la papelera." }, { status: 400 });
  if (doc.blob_url) {
    try { await del(doc.blob_url); } catch (e) { console.warn("[ordenamiento] no se pudo borrar el blob", e); }
  }
  await sql.query(`UPDATE ord_documentos SET reemplaza_id = NULL WHERE reemplaza_id = $1`, [id]);
  await sql.query(`DELETE FROM ord_documentos WHERE id = $1`, [id]);
  return NextResponse.json({ ok: true, borrado: true });
}
