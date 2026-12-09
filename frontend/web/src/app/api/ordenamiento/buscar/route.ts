import { NextRequest, NextResponse } from "next/server";
import { buscar } from "@/lib/ordenamiento";

export const dynamic = "force-dynamic";

/** GET /api/ordenamiento/buscar?q=texto&carpeta=id — búsqueda en nombres y contenido. */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").slice(0, 200);
  const carpeta = Number(searchParams.get("carpeta")) || null;
  try {
    return NextResponse.json(await buscar(q, { carpetaId: carpeta, limite: Number(searchParams.get("limite")) || 40 }));
  } catch (err) {
    console.error("[ordenamiento buscar]", err);
    return NextResponse.json({ error: "Error en la búsqueda." }, { status: 500 });
  }
}
