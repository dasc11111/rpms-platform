import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { asegurarEsquema } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

/** POST /api/ordenamiento/carpetas { nombre, parent_id } — crea una carpeta al final de su nivel. */
export async function POST(req: Request) {
  await asegurarEsquema();
  const body = await req.json().catch(() => ({}));
  const nombre = String(body.nombre ?? "").trim();
  const parent = Number(body.parent_id) || null;
  if (!nombre) return NextResponse.json({ error: "Indique el nombre de la carpeta." }, { status: 400 });
  const { rows } = await sql.query(
    `INSERT INTO ord_carpetas (parent_id, nombre, orden)
     VALUES ($1, $2, (SELECT coalesce(max(orden), -1) + 1 FROM (
        SELECT orden FROM ord_carpetas WHERE parent_id IS NOT DISTINCT FROM $1
        UNION ALL SELECT orden FROM ord_documentos WHERE carpeta_id IS NOT DISTINCT FROM $1 AND estado = 'vigente') x))
     RETURNING id, parent_id, nombre, orden`,
    [parent, nombre],
  );
  return NextResponse.json({ carpeta: rows[0] });
}
