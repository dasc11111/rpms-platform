import { NextRequest, NextResponse } from "next/server";
import { crearServicio, listarServicios } from "@/lib/entrega-dosimetros-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ servicios: await listarServicios() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const nombre = await crearServicio(String(body?.nombre ?? ""));
    return NextResponse.json({ ok: true, nombre, servicios: await listarServicios() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
