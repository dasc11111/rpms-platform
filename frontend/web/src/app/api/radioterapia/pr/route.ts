import { NextResponse } from "next/server";
import { estadoPrograma, guardarRequisito } from "@/lib/rt-pr-db";

export const dynamic = "force-dynamic";

const fechaOk = (v: unknown) => v == null || v === "" || (typeof v === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v));
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET() {
  try { return NextResponse.json({ ok: true, programa: await estadoPrograma() }); } catch (e) { return err(e); }
}

/** Actualiza el estado de un requisito documental del programa. */
export async function PUT(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b.id !== "string") return err("id es obligatorio.", 400);
  if (!["cumple", "parcial", "no_cumple", "no_aplica"].includes(b.estado)) return err("Estado inválido.", 400);
  if (!fechaOk(b.fechaRevision)) return err("Fecha de revisión inválida.", 400);
  try {
    await guardarRequisito({ id: b.id, estado: b.estado, evidencia: b.evidencia?.trim() || null, fechaRevision: b.fechaRevision || null, responsable: b.responsable?.trim() || null, actor: b.actorEmail || null });
    return NextResponse.json({ ok: true });
  } catch (e) { return err(e, 400); }
}
