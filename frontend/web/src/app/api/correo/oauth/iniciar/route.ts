/**
 * GET /api/correo/oauth/iniciar — abre la pantalla de Google para autorizar
 * que RPMS lea y envíe correo de la cuenta de Protección Radiológica.
 */
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireMailAccess } from "@/lib/correo-auth";
import { MAILBOX_ADDRESS } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const clientId = process.env.GMAIL_CLIENT_ID;
  if (!clientId) return NextResponse.redirect(new URL("/correo?conexion=sin_config", req.url));

  const state = crypto.randomBytes(24).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${req.nextUrl.origin}/api/correo/oauth/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://mail.google.com/");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("login_hint", MAILBOX_ADDRESS);
  url.searchParams.set("state", state);

  const res = NextResponse.redirect(url);
  res.cookies.set("rpms_gmail_oauth", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/correo/oauth", maxAge: 600 });
  return res;
}
