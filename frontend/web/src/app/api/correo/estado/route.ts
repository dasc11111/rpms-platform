/** GET /api/correo/estado — diagnóstico: credenciales y permiso de lectura. */
import { NextRequest, NextResponse } from "next/server";
import { getSummary, MAILBOX_ADDRESS } from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const s = await getSummary();
    return NextResponse.json({ ok: true, mailbox: MAILBOX_ADDRESS, unread: s.unread });
  } catch (err) {
    return mailError(err);
  }
}
