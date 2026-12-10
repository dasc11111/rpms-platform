import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getInstitutionInfo } from "@/lib/institution-settings";
import { generarActaAltaPdf } from "@/lib/acta-alta-pdf";

export const dynamic = "force-dynamic";

// Acta oficial "ACTA ENTREGA DE SALA / AISLAMIENTO DE PACIENTE CON I 131"
// (diseño en lib/acta-alta-pdf.ts). ?preview=1 sirve el PDF inline.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!id) return NextResponse.json({ error: "ID invalido" }, { status: 400 });
  const preview = new URL(req.url).searchParams.get("preview") === "1";

  const { rows } = await sql`SELECT * FROM room_release_records WHERE id = ${id}`;
  const record = rows[0];
  if (!record) return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });

  const { pdf, nActa } = await generarActaAltaPdf(record, await getInstitutionInfo());
  const filename = `Acta_${nActa}_Sala_${record.sala}_${String(record.release_date).slice(0, 10)}.pdf`.replace(/\s+/g, "_");
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${preview ? "inline" : "attachment"}; filename="${filename}"`,
    },
  });
}
