/**
 * GET /api/correo/oauth/callback — Google vuelve aquí después de autorizar.
 * Cambia el código por un permiso permanente (refresh token), comprueba que
 * sea la cuenta de Protección Radiológica y lo guarda cifrado.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireMailAccess } from "@/lib/correo-auth";
import { invalidateSummary, MAILBOX_ADDRESS, resetAccessToken } from "@/lib/gmail";
import { saveGmailToken } from "@/lib/gmail-token-store";

export const dynamic = "force-dynamic";

function back(req: NextRequest, estado: string) {
  const res = NextResponse.redirect(new URL(`/correo?conexion=${estado}`, req.url));
  res.cookies.set("rpms_gmail_oauth", "", { path: "/api/correo/oauth", maxAge: 0 });
  return res;
}

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back(req, sp.get("error") === "access_denied" ? "cancelada" : "error");
  const code = sp.get("code");
  const state = sp.get("state");
  if (!code || !state || state !== req.cookies.get("rpms_gmail_oauth")?.value) return back(req, "vencida");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GMAIL_CLIENT_ID ?? "",
      client_secret: process.env.GMAIL_CLIENT_SECRET ?? "",
      redirect_uri: `${req.nextUrl.origin}/api/correo/oauth/callback`,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  const tok = (await tokenRes.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!tokenRes.ok || !tok.access_token) return back(req, "error");
  if (!tok.refresh_token) return back(req, "sin_refresh");
  if (!(tok.scope ?? "").includes("https://mail.google.com/")) return back(req, "sin_permiso");

  // Solo se acepta la cuenta del buzón de Protección Radiológica.
  const prof = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${tok.access_token}` },
    cache: "no-store",
  });
  const profile = (await prof.json().catch(() => ({}))) as { emailAddress?: string };
  if ((profile.emailAddress ?? "").toLowerCase() !== MAILBOX_ADDRESS) return back(req, "otra_cuenta");

  await saveGmailToken({ email: MAILBOX_ADDRESS, refreshToken: tok.refresh_token, scope: tok.scope ?? "", connectedBy: auth.email });
  resetAccessToken();
  invalidateSummary();
  return back(req, "ok");
}
