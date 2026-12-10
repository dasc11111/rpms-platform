/**
 * Curvas de decaimiento medidas (Medicina Nuclear).
 * GET                                   → { series } (cada una con sus mediciones)
 * POST { serie: {...}, id? }            → crea o actualiza una serie semanal
 * POST { medicion: {...}, serie_id }    → agrega una medición diaria
 * DELETE ?medicion=ID | ?serie=ID       → eliminación lógica
 */
import { NextRequest, NextResponse } from "next/server";
import { verifySession, SESSION_COOKIE_NAME } from "@/lib/auth-token";
import {
  ensureDecaimientoTables, listarSeries, guardarSerie, agregarMedicion, eliminarMedicion, eliminarSerie,
} from "@/lib/decaimiento-db";

export const dynamic = "force-dynamic";

async function usuario(req: NextRequest): Promise<string | null> {
  const p = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  return p?.email ?? null;
}

const id = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export async function GET() {
  try {
    await ensureDecaimientoTables();
    return NextResponse.json({ series: await listarSeries() });
  } catch (e) {
    return NextResponse.json({ error: `No se pudieron leer las curvas: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDecaimientoTables();
    const body = (await req.json()) as Record<string, unknown>;
    const quien = await usuario(req);
    if (body.medicion && typeof body.medicion === "object") {
      const serieId = id(body.serie_id);
      if (!serieId) return NextResponse.json({ error: "Falta la serie." }, { status: 400 });
      const r = await agregarMedicion(serieId, body.medicion as Record<string, unknown>, quien);
      if (typeof r === "string") return NextResponse.json({ error: r }, { status: 400 });
      return NextResponse.json({ ok: true, id: r });
    }
    if (body.serie && typeof body.serie === "object") {
      const r = await guardarSerie(id(body.id), body.serie as Record<string, unknown>, quien);
      if (typeof r === "string") return NextResponse.json({ error: r }, { status: 400 });
      return NextResponse.json({ ok: true, id: r });
    }
    return NextResponse.json({ error: "Solicitud no reconocida." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo guardar: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureDecaimientoTables();
    const sp = req.nextUrl.searchParams;
    const m = id(sp.get("medicion")), s = id(sp.get("serie"));
    if (m) await eliminarMedicion(m);
    else if (s) await eliminarSerie(s);
    else return NextResponse.json({ error: "Indique qué eliminar." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo eliminar: ${(e as Error).message}` }, { status: 500 });
  }
}
