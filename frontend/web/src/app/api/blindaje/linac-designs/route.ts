import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureBlindajeLinacDesignsTable, getBlindajeLinacDesign, listBlindajeLinacDesigns } from "@/lib/blindaje-linac";

export const dynamic = "force-dynamic";

const ESTADOS = new Set(["borrador", "en_revision", "aprobado"]);
const MODALIDADES = new Set(["linac", "rx", "mn", "braqui"]);
const NOMBRE_POR_MODALIDAD: Record<string, string> = { linac: "Nuevo búnker LINAC", rx: "Nueva sala de rayos X", mn: "Nueva sala PET/CT", braqui: "Nueva sala de braquiterapia" };

function texto(v: unknown, max = 300): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

export async function GET(request: NextRequest) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (id) {
      const design = await getBlindajeLinacDesign(id);
      if (!design) return NextResponse.json({ ok: false, error: "Diseño no encontrado." }, { status: 404 });
      return NextResponse.json({ ok: true, design });
    }
    const designs = await listBlindajeLinacDesigns();
    return NextResponse.json({ ok: true, designs });
  } catch (e) {
    console.error("[blindaje/linac-designs] GET", e);
    return NextResponse.json({ ok: false, error: "No se pudieron cargar los diseños." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureBlindajeLinacDesignsTable();
    const body = await request.json().catch(() => ({}));
    const modality = typeof body.modality === "string" && MODALIDADES.has(body.modality) ? body.modality : "linac";
    const name = texto(body.name) || NOMBRE_POR_MODALIDAD[modality]!;
    const data = body.data && typeof body.data === "object" ? body.data : {};
    const { rows } = await sql`
      INSERT INTO blindaje_linac_designs (project_id, name, modality, energy_mv, data, created_by, updated_by)
      VALUES (${Number(body.project_id) || null}, ${name}, ${modality}, ${texto(body.energy_mv, 10)}, ${JSON.stringify(data)}::jsonb,
              ${texto(body.user_name)}, ${texto(body.user_name)})
      RETURNING *
    `;
    return NextResponse.json({ ok: true, design: rows[0] });
  } catch (e) {
    console.error("[blindaje/linac-designs] POST", e);
    return NextResponse.json({ ok: false, error: "No se pudo crear el diseño." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await ensureBlindajeLinacDesignsTable();
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return NextResponse.json({ ok: false, error: "id es obligatorio." }, { status: 400 });
    const status = typeof body.status === "string" && ESTADOS.has(body.status) ? body.status : null;
    const step = Number.isInteger(body.current_step) && body.current_step >= 1 && body.current_step <= 7 ? body.current_step : null;
    const data = body.data && typeof body.data === "object" ? JSON.stringify(body.data) : null;
    const { rows } = await sql`
      UPDATE blindaje_linac_designs SET
        name = COALESCE(${texto(body.name)}, name),
        project_id = COALESCE(${Number(body.project_id) || null}::int, project_id),
        energy_mv = COALESCE(${texto(body.energy_mv, 10)}, energy_mv),
        status = COALESCE(${status}, status),
        current_step = COALESCE(${step}::int, current_step),
        data = COALESCE(${data}::jsonb, data),
        updated_by = COALESCE(${texto(body.user_name)}, updated_by),
        updated_at = now()
      WHERE id = ${id}
      RETURNING *
    `;
    if (!rows[0]) return NextResponse.json({ ok: false, error: "Diseño no encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true, design: rows[0] });
  } catch (e) {
    console.error("[blindaje/linac-designs] PATCH", e);
    return NextResponse.json({ ok: false, error: "No se pudo guardar el diseño." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await ensureBlindajeLinacDesignsTable();
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ ok: false, error: "id es obligatorio." }, { status: 400 });
    await sql`DELETE FROM blindaje_linac_designs WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[blindaje/linac-designs] DELETE", e);
    return NextResponse.json({ ok: false, error: "No se pudo eliminar el diseño." }, { status: 500 });
  }
}
