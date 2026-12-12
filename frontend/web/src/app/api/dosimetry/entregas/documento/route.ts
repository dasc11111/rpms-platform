import { NextRequest, NextResponse } from "next/server";
import { datosDesdeCuerpo, responderDocumento } from "@/lib/entrega-dosimetros-api";

export const dynamic = "force-dynamic";

// Documento sin guardar (vista previa mientras se revisa la lista): ?formato=pdf|xlsx&dl=1
export async function POST(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const body = await req.json().catch(() => ({}));
  const d = datosDesdeCuerpo(body ?? {});
  if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
  return responderDocumento(d, sp.get("formato") ?? "pdf", sp.get("dl") === "1");
}
