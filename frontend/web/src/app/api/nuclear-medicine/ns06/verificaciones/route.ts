import { NextResponse } from "next/server";
import { guardarVerificacion, listarVerificaciones } from "@/lib/mn-ns06-db";
import type { EstadoItem, Medicion30 } from "@/lib/mn-ns06";

export const dynamic = "force-dynamic";
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET() {
  try { return NextResponse.json({ ok: true, verificaciones: await listarVerificaciones() }); } catch (e) { return err(e); }
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return err("Cuerpo inválido.", 400);
  if (!["diaria", "mensual", "anual"].includes(b.frecuencia)) return err("Frecuencia inválida.", 400);
  if (typeof b.fecha !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.fecha)) return err("Fecha inválida.", 400);
  if (!String(b.responsable ?? "").trim()) return err("Indique quién realizó la verificación.", 400);
  const resultados: Record<string, { estado: EstadoItem; nota?: string | null }> = {};
  for (const [k, v] of Object.entries(b.resultados ?? {})) {
    const r = v as { estado?: string; nota?: string };
    if (r && (r.estado === "conforme" || r.estado === "no_conforme" || r.estado === "no_aplica")) resultados[k] = { estado: r.estado, nota: r.nota?.trim() || null };
  }
  const mediciones: Medicion30[] = Array.isArray(b.mediciones) ? b.mediciones.map((m: Record<string, unknown>) => ({
    dependencia: String(m.dependencia ?? ""), punto: String(m.punto ?? "").trim(), poblacion: m.poblacion === "publico" ? "publico" : "poe",
    tasaUsvH: Number(m.tasaUsvH), fondoUsvH: Number(m.fondoUsvH) || 0, ocupacion: Number(m.ocupacion), horasSemana: Number(m.horasSemana),
  })).filter((m: Medicion30) => m.punto && Number.isFinite(m.tasaUsvH) && m.tasaUsvH >= 0 && Number.isFinite(m.ocupacion) && Number.isFinite(m.horasSemana)) : [];
  try {
    const r = await guardarVerificacion({ fecha: b.fecha, frecuencia: b.frecuencia, responsable: String(b.responsable).trim(), instrumento: String(b.instrumento ?? "").trim() || null,
      observaciones: String(b.observaciones ?? "").trim() || null, resultados, mediciones, actor: b.actorEmail || null });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return err(e, 400); }
}
