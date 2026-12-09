import { NextResponse } from "next/server";
import {
  ErrorDuplicado, actualizarDevolucion, buscarCodigo, eliminarDevolucion, listarDevoluciones, registrarDevolucion,
} from "@/lib/dosimeter-returns";
import { ESTADOS_DEVOLUCION, normalizarCodigo } from "@/lib/dosimeter-returns-shared";

export const dynamic = "force-dynamic";

const entero = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const err = (e: unknown, status = 500) =>
  NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/**
 * GET ?code=XA…            → datos de la persona, servicio, año y trimestre (asignación + laboratorio)
 * GET ?year=&quarter=&estado= → registros de la lista de devolución
 */
export async function GET(request: Request) {
  try {
    const sp = new URL(request.url).searchParams;
    const code = sp.get("code");
    if (code != null) {
      const candidatos = await buscarCodigo(code);
      const c = candidatos[0] ?? null;
      // Compatibilidad con la respuesta anterior (info.unidad, info.worker_name…).
      const info = c
        ? { unidad: c.servicio ?? c.unidad, worker_rut: c.worker_rut, worker_name: c.worker_name, period_label: c.year && c.quarter ? `T${c.quarter}-${c.year}` : null }
        : null;
      return NextResponse.json({ ok: true, codigo: normalizarCodigo(code), found: !!c, candidatos, info, statuses: ESTADOS_DEVOLUCION });
    }
    const returns = await listarDevoluciones({
      year: entero(sp.get("year")),
      quarter: entero(sp.get("quarter")),
      estado: sp.get("estado") || null,
    });
    return NextResponse.json({ ok: true, returns, statuses: ESTADOS_DEVOLUCION });
  } catch (e) {
    return err(e);
  }
}

export async function POST(request: Request) {
  try {
    const b: Record<string, unknown> = await request.json().catch(() => ({}));
    const codigo = normalizarCodigo(b.dosimeter_code ?? b.codigo);
    const estado = String(b.estado ?? "").trim();
    if (!codigo) return err(new Error("El código del dosímetro es obligatorio."), 400);
    if (!(ESTADOS_DEVOLUCION as readonly string[]).includes(estado)) {
      return err(new Error("Estado inválido. Debe ser uno de: " + ESTADOS_DEVOLUCION.join(", ")), 400);
    }
    const quarter = entero(b.quarter);
    if (quarter && quarter > 4) return err(new Error("Trimestre inválido."), 400);
    const record = await registrarDevolucion({
      codigo,
      estado,
      year: entero(b.year),
      quarter,
      worker_rut: b.worker_rut ? String(b.worker_rut) : null,
      servicio: b.servicio ? String(b.servicio) : null,
      observaciones: String(b.observaciones ?? "").trim() || null,
      registered_by: String(b.registered_by ?? "").trim() || null,
    });
    return NextResponse.json({ ok: true, matched: !!record.worker_name, record });
  } catch (e) {
    if (e instanceof ErrorDuplicado) {
      return NextResponse.json({ ok: false, duplicado: true, error: e.message, record: e.existente }, { status: 409 });
    }
    return err(e);
  }
}

export async function PATCH(request: Request) {
  try {
    const b: Record<string, unknown> = await request.json().catch(() => ({}));
    const id = entero(b.id);
    if (!id) return err(new Error("Falta el id."), 400);
    const estado = b.estado != null ? String(b.estado) : undefined;
    if (estado && !(ESTADOS_DEVOLUCION as readonly string[]).includes(estado)) return err(new Error("Estado inválido."), 400);
    const record = await actualizarDevolucion(id, {
      estado,
      observaciones: b.observaciones !== undefined ? String(b.observaciones ?? "").trim() || null : undefined,
    });
    if (!record) return err(new Error("Registro no encontrado."), 404);
    return NextResponse.json({ ok: true, record });
  } catch (e) {
    return err(e);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = entero(new URL(request.url).searchParams.get("id"));
    if (!id) return err(new Error("Falta el id."), 400);
    const ok = await eliminarDevolucion(id);
    return NextResponse.json({ ok });
  } catch (e) {
    return err(e);
  }
}
