/** GET /api/correo/adjunto?msg=&att=&name=&type=&dl=1 — descarga o vista previa de un adjunto. */
import { NextRequest, NextResponse } from "next/server";
import { getAttachment } from "@/lib/gmail";
import { mailError, requireMailAccess } from "@/lib/correo-auth";

export const dynamic = "force-dynamic";

// Solo estos tipos se abren en el navegador; el resto siempre se descarga.
const PREVIEWABLE = /^(application\/pdf|image\/(png|jpe?g|gif|webp)|text\/plain)$/i;

export async function GET(req: NextRequest) {
  const auth = await requireMailAccess(req);
  if (auth instanceof NextResponse) return auth;
  const sp = req.nextUrl.searchParams;
  const msg = sp.get("msg");
  const att = sp.get("att");
  if (!msg || !att) return NextResponse.json({ error: "Faltan parámetros" }, { status: 400 });
  const name = (sp.get("name") || "adjunto").replace(/[\r\n"]/g, "");
  const type = sp.get("type") || "application/octet-stream";
  const inline = sp.get("dl") !== "1" && PREVIEWABLE.test(type);
  try {
    const data = await getAttachment(msg, att);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": inline ? type : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, max-age=300",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'self'",
      },
    });
  } catch (err) {
    return mailError(err);
  }
}
