/**
 * GET /api/email/verify
 * Verifica si la conexión SMTP con Gmail está funcionando
 */
import { NextResponse } from "next/server";
import { verifyEmailConnection } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = !!(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET);

  if (!configured) {
    return NextResponse.json({
      ok: false,
      configured: false,
      error: "Variables GMAIL_CLIENT_ID y/o GMAIL_CLIENT_SECRET no están configuradas",
      gmailUser: null,
    });
  }

  const result = await verifyEmailConnection();

  return NextResponse.json({
    ok: result.ok,
    configured: true,
    gmailUser: "proteccionradiologica.hhha@gmail.com",
    error: result.error ?? null,
  });
}
