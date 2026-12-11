/** Fichas de equipos del programa TECDOC‑602. POST crea; POST con id actualiza. */
import { NextRequest, NextResponse } from "next/server";
import { ensureQcTecdocTables, guardarEquipo } from "@/lib/qc-tecdoc-db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await ensureQcTecdocTables();
    const b = (await req.json()) as Record<string, unknown>;
    const id = Number(b.id) || null;
    const equipo = await guardarEquipo(id, b);
    return NextResponse.json({ ok: true, equipo });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
