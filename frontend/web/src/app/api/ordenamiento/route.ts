import { NextResponse } from "next/server";
import { listarArbol } from "@/lib/ordenamiento";
import { estadoImportacion } from "@/lib/ordenamiento-importacion";

export const dynamic = "force-dynamic";

/** GET /api/ordenamiento — árbol de carpetas y documentos + estado de la importación inicial. */
export async function GET() {
  try {
    const [arbol, importacion] = await Promise.all([listarArbol(), estadoImportacion()]);
    return NextResponse.json({ ...arbol, importacion });
  } catch (err) {
    console.error("[ordenamiento GET]", err);
    return NextResponse.json({ error: "No se pudo cargar la biblioteca." }, { status: 500 });
  }
}
