import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { asegurarTablasEntrega } from "@/lib/entrega-dosimetros-db";
import { datosDesdeCuerpo } from "@/lib/entrega-dosimetros-api";

export const dynamic = "force-dynamic";

// GET            lista (sin filas) o ?id=N con filas
// POST           guarda una entrega nueva
// PUT ?id=N      reemplaza servicio/período/filas
// DELETE ?id=N   elimina
export async function GET(req: NextRequest) {
  try {
    await asegurarTablasEntrega();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (id) {
      const { rows } = await sql`SELECT * FROM dosimetry_deliveries WHERE id = ${id}`;
      if (!rows[0]) return NextResponse.json({ error: "Entrega no encontrada" }, { status: 404 });
      return NextResponse.json({ entrega: rows[0] });
    }
    const { rows } = await sql`
      SELECT id, servicio, year, quarter, mes, cliente, archivo_origen, n_filas,
             (SELECT COUNT(DISTINCT f->>'run') FROM jsonb_array_elements(filas) f)::int AS n_personas,
             created_at, updated_at
      FROM dosimetry_deliveries ORDER BY year DESC, quarter DESC, servicio, id DESC LIMIT 500
    `;
    return NextResponse.json({ entregas: rows });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await asegurarTablasEntrega();
    const b = (await req.json().catch(() => ({}))) ?? {};
    const d = datosDesdeCuerpo(b);
    if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
    if (!d.filas.length) return NextResponse.json({ error: "La lista no tiene dosímetros." }, { status: 400 });
    const archivo = b.archivo_origen ? String(b.archivo_origen).slice(0, 200) : null;
    const codigo = b.codigo_cliente ? String(b.codigo_cliente).slice(0, 12) : null;
    const { rows } = await sql`
      INSERT INTO dosimetry_deliveries (servicio, year, quarter, mes, cliente, codigo_cliente, archivo_origen, filas, n_filas)
      VALUES (${d.servicio}, ${d.year}, ${d.quarter}, ${d.mes ?? null}, ${d.cliente ?? null}, ${codigo}, ${archivo},
              ${JSON.stringify(d.filas)}::jsonb, ${d.filas.length})
      RETURNING id
    `;
    return NextResponse.json({ ok: true, id: rows[0]!.id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await asegurarTablasEntrega();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    const d = datosDesdeCuerpo((await req.json().catch(() => ({}))) ?? {});
    if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
    if (!d.filas.length) return NextResponse.json({ error: "La lista no tiene dosímetros." }, { status: 400 });
    const { rows } = await sql`
      UPDATE dosimetry_deliveries SET servicio = ${d.servicio}, year = ${d.year}, quarter = ${d.quarter}, mes = ${d.mes ?? null},
        cliente = ${d.cliente ?? null}, filas = ${JSON.stringify(d.filas)}::jsonb, n_filas = ${d.filas.length}, updated_at = now()
      WHERE id = ${id} RETURNING id
    `;
    if (!rows[0]) return NextResponse.json({ error: "Entrega no encontrada" }, { status: 404 });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await asegurarTablasEntrega();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    await sql`DELETE FROM dosimetry_deliveries WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
