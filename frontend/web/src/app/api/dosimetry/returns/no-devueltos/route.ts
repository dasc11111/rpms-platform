import { NextResponse } from "next/server";
import { guardarSeguimiento, personasNoDevuelven, unidadesPanel } from "@/lib/dosimeter-returns";
import { ESTADOS_SEGUIMIENTO, type EstadoSeguimiento } from "@/lib/dosimeter-returns-shared";

export const dynamic = "force-dynamic";

const fallo = (e: unknown, status = 500) =>
  NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** GET ?year=2025 → personas con dosímetros no devueltos ese año (más repetidas primero) y el detalle. */
export async function GET(request: Request) {
  try {
    const unidades = await unidadesPanel();
    const anios = [...new Set(unidades.filter((u) => u.estado === "No devuelto").map((u) => u.year))].sort((a, b) => b - a);
    const pedido = Number(new URL(request.url).searchParams.get("year"));
    const year = Number.isInteger(pedido) && pedido > 2000 ? pedido : anios[0] ?? new Date().getFullYear();
    const personas = await personasNoDevuelven(year, unidades);
    const detalle = unidades.filter((u) => u.year === year && u.estado === "No devuelto");
    return NextResponse.json({ ok: true, year, anios, personas, detalle });
  } catch (e) {
    return fallo(e);
  }
}

/** PUT → guarda el seguimiento (estado, fecha de entrevista, notas) de una persona en un año. */
export async function PUT(request: Request) {
  try {
    const b: Record<string, unknown> = await request.json().catch(() => ({}));
    const rut_key = String(b.rut_key ?? "").replace(/[^0-9]/g, "");
    const year = Number(b.year);
    const estado = String(b.estado ?? "Pendiente") as EstadoSeguimiento;
    if (!rut_key || !Number.isInteger(year)) return fallo(new Error("Faltan RUT o año."), 400);
    if (!ESTADOS_SEGUIMIENTO.includes(estado)) return fallo(new Error("Estado de seguimiento inválido."), 400);
    await guardarSeguimiento({
      rut_key, year, estado,
      worker_rut: b.worker_rut ? String(b.worker_rut) : null,
      worker_name: b.worker_name ? String(b.worker_name) : null,
      fecha_entrevista: b.fecha_entrevista ? String(b.fecha_entrevista) : null,
      notas: b.notas ? String(b.notas) : null,
      responsable: b.responsable ? String(b.responsable) : null,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fallo(e);
  }
}
