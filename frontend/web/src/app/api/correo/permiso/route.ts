/**
 * GET /api/correo/permiso — diagnóstico público y sin datos personales:
 * indica si el permiso de Gmail configurado permite enviar y leer.
 * No devuelve tokens, correos ni direcciones.
 */
import { NextResponse } from "next/server";
import { GmailError, tokenDiagnostics } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const d = await tokenDiagnostics();
    return NextResponse.json({ ok: true, source: d.source, canSend: d.canSend, canRead: d.canRead, scopes: d.scopes });
  } catch (err) {
    const code = err instanceof GmailError ? err.code : "api";
    return NextResponse.json({ ok: false, code }, { status: 200 });
  }
}
