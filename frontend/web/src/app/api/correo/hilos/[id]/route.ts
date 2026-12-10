/**
 * GET  /api/correo/hilos/:id — conversación completa.
 * POST /api/correo/hilos/:id { action } — leído/no leído, destacar, archivar, papelera.
 */
import { NextRequest, NextResponse } from "next/server";
import { getThread, invalidateSummary, modifyThread, type ThreadAction } from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";

export const dynamic = "force-dynamic";

const ACTIONS: ThreadAction[] = ["read", "unread", "star", "unstar", "archive", "inbox", "trash", "untrash"];

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await getThread(id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return mailError(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const action = body?.action as ThreadAction;
  if (!ACTIONS.includes(action)) return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  try {
    await modifyThread(id, action);
    invalidateSummary();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return mailError(err);
  }
}
