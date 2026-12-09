import { NextResponse } from "next/server";
import { unidadesPanel } from "@/lib/dosimeter-returns";

export const dynamic = "force-dynamic";

/** Un renglón por dosímetro y trimestre con su estado consolidado (el filtrado se hace en el navegador). */
export async function GET() {
  try {
    const unidades = await unidadesPanel();
    return NextResponse.json({ ok: true, unidades });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
