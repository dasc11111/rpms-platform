import { NextResponse } from "next/server";
import { computePrPerformance } from "@/lib/pr-kpis";

export const dynamic = "force-dynamic";

/** Indicadores de desempeño del programa PR (solo lectura). */
export async function GET() {
  try {
    return NextResponse.json(await computePrPerformance());
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
