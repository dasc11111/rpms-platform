import { NextResponse } from "next/server";
import { panelRadioterapia } from "@/lib/rt-panel";

export const dynamic = "force-dynamic";

/** Panel de Radioterapia (solo lectura). */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, panel: await panelRadioterapia() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
