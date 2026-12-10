/**
 * Acceso a la bandeja de correo de Protección Radiológica.
 * Es el buzón personal del OPR, así que solo lo ven los roles indicados en
 * CORREO_ROLES (por defecto super_admin y admin).
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { verifySession, SESSION_COOKIE_NAME, type SessionPayload } from "@/lib/auth-token";
import { GmailError } from "@/lib/gmail";

export function allowedMailRoles(): string[] {
  return (process.env.CORREO_ROLES || "super_admin,admin").split(",").map((r) => r.trim()).filter(Boolean);
}

export async function requireMailAccess(req: NextRequest): Promise<SessionPayload | NextResponse> {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!allowedMailRoles().includes(session.role)) {
    return NextResponse.json({ error: "Tu usuario no tiene acceso a la bandeja de Protección Radiológica.", code: "forbidden" }, { status: 403 });
  }
  return session;
}

export function mailError(err: unknown) {
  if (err instanceof GmailError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }
  return NextResponse.json({ error: String(err instanceof Error ? err.message : err), code: "api" }, { status: 500 });
}
