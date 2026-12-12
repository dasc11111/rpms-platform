import { NextResponse } from "next/server";
import { estadoNs06, guardarRequisito, historialRequisito } from "@/lib/mn-ns06-db";

export const dynamic = "force-dynamic";
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
const FECHA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Estado de cumplimiento NS‑06.0 del servicio, o historial de un requisito (?historial=id). */
export async function GET(request: Request) {
  const h = new URL(request.url).searchParams.get("historial");
  try {
    if (h) return NextResponse.json({ ok: true, historial: await historialRequisito(h) });
    return NextResponse.json({ ok: true, ...(await estadoNs06()) });
  } catch (e) { return err(e); }
}

/** Evaluación manual de un requisito por el OPR. */
export async function PUT(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b.id !== "string") return err("Cuerpo inválido.", 400);
  if (!["cumple", "parcial", "no_cumple", "no_aplica"].includes(b.estado)) return err("Estado inválido.", 400);
  if (b.fechaRevision && !FECHA.test(b.fechaRevision)) return err("Fecha de revisión inválida.", 400);
  if (b.estado !== "no_aplica" && !String(b.evidencia ?? "").trim()) return err("Describa la evidencia (documento, resolución, registro).", 400);
  try {
    await guardarRequisito({ id: b.id, estado: b.estado, evidencia: String(b.evidencia ?? "").trim() || null, fechaRevision: b.fechaRevision || null,
      responsable: String(b.responsable ?? "").trim() || null, actor: b.actorEmail || null });
    return NextResponse.json({ ok: true });
  } catch (e) { return err(e, 400); }
}
