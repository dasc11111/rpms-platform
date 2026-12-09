import { NextResponse } from "next/server";
import { importarTanda } from "@/lib/ordenamiento-importacion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/ordenamiento/importar — procesa una tanda de la importación inicial (idempotente). */
export async function POST() {
  try {
    return NextResponse.json(await importarTanda(25000));
  } catch (err) {
    console.error("[ordenamiento importar]", err);
    return NextResponse.json({ error: "Error en la importación: " + String((err as Error)?.message ?? err) }, { status: 500 });
  }
}
