/**
 * PATCH  → corrige un control (se recalcula en el servidor)
 * DELETE → baja lógica (el registro no se borra de la base de datos)
 */
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureActivimetroTecdocTables, normalizarControl, actualizarControl, lineaBaseFondo } from "@/lib/activimetro-tecdoc-db";
import { num } from "@/lib/activimetro-tecdoc";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureActivimetroTecdocTables();
    const id = Number((await params).id);
    const body = (await req.json()) as Record<string, unknown>;
    const { rows } = await sql`SELECT tipo, equipo_id FROM qc_activimetro_tecdoc_controles WHERE id=${id} AND activo`;
    if (!rows[0]) return NextResponse.json({ error: "Control no encontrado." }, { status: 404 });
    const tipo = String(rows[0].tipo);
    const base = tipo === "fondo" ? await lineaBaseFondo(rows[0].equipo_id == null ? null : Number(rows[0].equipo_id)) : null;
    const n = normalizarControl({ ...body, tipo }, base);
    if (typeof n === "string") return NextResponse.json({ error: n }, { status: 400 });
    const control = await actualizarControl(id, n);
    return NextResponse.json({ ok: true, control });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo actualizar: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureActivimetroTecdocTables();
    const id = num((await params).id);
    if (!id) return NextResponse.json({ error: "Id no válido." }, { status: 400 });
    await sql`UPDATE qc_activimetro_tecdoc_controles SET activo=false, updated_at=now() WHERE id=${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo dar de baja: ${(e as Error).message}` }, { status: 500 });
  }
}
