/**
 * Control de calidad del activímetro — TECDOC‑602 (Anexo QA 08).
 * GET  → { equipos, controles }
 * POST { equipo: {...}, equipo_id? }                → crea/actualiza la ficha del equipo
 * POST { tipo, fecha, equipo_id, entrada, ... }     → registra un control (se recalcula en el servidor)
 * POST { importar: { equipo, controles: [...] } }   → carga la planilla Excel (sin duplicar)
 */
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { verifySession, SESSION_COOKIE_NAME } from "@/lib/auth-token";
import {
  ensureActivimetroTecdocTables, listarEquipos, listarControles, guardarEquipo, normalizarControl,
  insertarControl, lineaBaseFondo, huella,
} from "@/lib/activimetro-tecdoc-db";
import { num } from "@/lib/activimetro-tecdoc";

export const dynamic = "force-dynamic";

async function usuario(req: NextRequest): Promise<string | null> {
  const p = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  return p?.email ?? null;
}

export async function GET() {
  try {
    await ensureActivimetroTecdocTables();
    const [equipos, controles] = await Promise.all([listarEquipos(), listarControles()]);
    return NextResponse.json({ equipos, controles });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo leer el control de calidad: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureActivimetroTecdocTables();
    const body = (await req.json()) as Record<string, unknown>;
    const quien = await usuario(req);

    if (body.importar && typeof body.importar === "object") {
      const imp = body.importar as { equipo?: Record<string, unknown>; controles?: Record<string, unknown>[] };
      const equipo = imp.equipo ? await guardarEquipo(null, imp.equipo) : (await listarEquipos())[0] ?? null;
      const equipoId = equipo?.id ?? null;
      const { rows: ex } = await sql`SELECT tipo, fecha::text AS fecha, entrada FROM qc_activimetro_tecdoc_controles WHERE activo AND equipo_id IS NOT DISTINCT FROM ${equipoId}`;
      const usadas = new Set(ex.map((r) => huella(String(r.tipo), String(r.fecha).slice(0, 10), r.entrada as Record<string, unknown>)));
      let creados = 0, duplicados = 0;
      const errores: string[] = [];
      // El fondo se importa en orden cronológico para que la línea base sea la de la planilla.
      const lista = [...(imp.controles ?? [])].slice(0, 500).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      for (const c of lista) {
        const base = c.tipo === "fondo" ? await lineaBaseFondo(equipoId, { fecha: String(c.fecha), lectura: num((c.entrada as Record<string, unknown>)?.lectura) ?? 0 }) : null;
        const n = normalizarControl(c, base);
        if (typeof n === "string") { errores.push(`${c.tipo} ${c.fecha ?? ""}: ${n}`); continue; }
        const h = huella(n.tipo, n.fecha, n.entrada);
        if (usadas.has(h)) { duplicados++; continue; }
        usadas.add(h);
        await insertarControl(equipoId, n, { creado_por: quien, origen: "excel" });
        creados++;
      }
      return NextResponse.json({ ok: true, equipo, creados, duplicados, errores });
    }

    if (body.equipo && typeof body.equipo === "object") {
      const equipo = await guardarEquipo(num(body.equipo_id), body.equipo as Record<string, unknown>);
      return NextResponse.json({ ok: true, equipo });
    }

    const equipoId = num(body.equipo_id);
    const e = (body.entrada ?? {}) as Record<string, unknown>;
    const base = body.tipo === "fondo" ? await lineaBaseFondo(equipoId, { fecha: String(body.fecha ?? ""), lectura: num(e.lectura) ?? 0 }) : null;
    const n = normalizarControl(body, base);
    if (typeof n === "string") return NextResponse.json({ error: n }, { status: 400 });
    const control = await insertarControl(equipoId, n, { creado_por: quien });
    return NextResponse.json({ ok: true, control });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo guardar: ${(e as Error).message}` }, { status: 500 });
  }
}
