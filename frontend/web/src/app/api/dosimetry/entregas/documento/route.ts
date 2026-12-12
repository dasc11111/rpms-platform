import { NextRequest, NextResponse } from "next/server";
import { listaDesdeCuerpo, responderDocumento } from "@/lib/entrega-dosimetros-api";

export const dynamic = "force-dynamic";

// Documento sin guardar (una entrega, o { entregas: [...] } = un servicio por planilla) (vista previa mientras se revisa la lista): ?formato=pdf|xlsx&dl=1
export async function POST(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const body = await req.json().catch(() => ({}));
  const d = listaDesdeCuerpo(body ?? {});
  if (typeof d === "string") return NextResponse.json({ error: d }, { status: 400 });
  return responderDocumento(d, sp.get("formato") ?? "pdf", sp.get("dl") === "1");
}
