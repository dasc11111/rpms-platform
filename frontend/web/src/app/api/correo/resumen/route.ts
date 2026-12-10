/** GET /api/correo/resumen — no leídos y últimos correos (campana de la barra superior). */
import { NextRequest, NextResponse } from "next/server";
import { getSummary } from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await getSummary(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return mailError(err);
  }
}
