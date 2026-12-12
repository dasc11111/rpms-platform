import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { asegurarTablasEntrega } from "@/lib/entrega-dosimetros-db";
import { datosDesdeCuerpo, responderDocumento } from "@/lib/entrega-dosimetros-api";

export const dynamic = "force-dynamic";

// Documento de una entrega guardada: ?formato=pdf|xlsx&dl=1
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  await asegurarTablasEntrega();
  const { rows } = await sql`SELECT * FROM dosimetry_deliveries WHERE id = ${id}`;
  const r = rows[0];
  if (!r) return NextResponse.json({ error: "Entrega no encontrada" }, { status: 404 });
  const d = datosDesdeCuerpo(r);
  if (typeof d === "string") return NextResponse.json({ error: d }, { status: 500 });
  d.id = id;
  const sp = new URL(req.url).searchParams;
  return responderDocumento(d, sp.get("formato") ?? "pdf", sp.get("dl") === "1");
}
