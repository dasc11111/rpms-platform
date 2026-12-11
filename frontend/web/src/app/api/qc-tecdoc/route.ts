/**
 * Control de calidad TECDOC‑602.
 * GET  ?equipo=&prueba=&desde=  → { hoy, equipos, ultimos, registros }
 * POST { equipo_id, prueba, fecha, valores, ... } → registra un control (evaluado en el servidor)
 */
import { NextRequest, NextResponse } from "next/server";
import { verifySession, SESSION_COOKIE_NAME } from "@/lib/auth-token";
import { ensureQcTecdocTables, listarEquipos, listarRegistros, ultimosControles, registrar } from "@/lib/qc-tecdoc-db";
import { hoyChile } from "@/lib/qc-tecdoc";

export const dynamic = "force-dynamic";

async function usuario(req: NextRequest): Promise<string | null> {
  const p = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  return p?.email ?? null;
}

export async function GET(req: NextRequest) {
  try {
    await ensureQcTecdocTables();
    const sp = req.nextUrl.searchParams;
    const equipos = await listarEquipos(sp.get("baja") === "1");
    const [ultimos, registros] = await Promise.all([
      ultimosControles(equipos),
      listarRegistros({ equipo: sp.get("equipo") ? Number(sp.get("equipo")) : null, prueba: sp.get("prueba"), desde: sp.get("desde"), limite: Number(sp.get("limite") ?? 2000) }),
    ]);
    return NextResponse.json({ hoy: hoyChile(), equipos, ultimos, registros });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo leer el control de calidad: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureQcTecdocTables();
    const body = (await req.json()) as Record<string, unknown>;
    const reg = await registrar(body, await usuario(req));
    return NextResponse.json({ ok: true, registro: reg });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
