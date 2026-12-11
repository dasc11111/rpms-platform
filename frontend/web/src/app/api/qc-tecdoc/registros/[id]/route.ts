/** Anula (no borra) un control registrado, dejando el motivo en la observación. */
import { NextRequest, NextResponse } from "next/server";
import { verifySession, SESSION_COOKIE_NAME } from "@/lib/auth-token";
import { ensureQcTecdocTables, anularRegistro } from "@/lib/qc-tecdoc-db";

export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureQcTecdocTables();
    const { id } = await params;
    const s = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
    const motivo = req.nextUrl.searchParams.get("motivo");
    const ok = await anularRegistro(Number(id), motivo, s?.email ?? null);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
