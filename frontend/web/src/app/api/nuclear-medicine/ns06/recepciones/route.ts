import { NextResponse } from "next/server";
import { darDeBajaRecepcion, guardarRecepcion, inventarioDesde, listarRecepciones, sugerenciasRecepcion } from "@/lib/mn-ns06-db";

export const dynamic = "force-dynamic";
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));
const FORMAS = ["generador", "vial", "capsula", "jeringa", "fuente", "otro"];
const fechaHora = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

export async function GET() {
  try {
    const [rows, sug] = await Promise.all([listarRecepciones(), sugerenciasRecepcion()]);
    return NextResponse.json({ ok: true, recepciones: rows, inventario: inventarioDesde(rows), sugerencias: sug });
  } catch (e) { return err(e); }
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return err("Cuerpo inválido.", 400);
  const fechaRecepcion = fechaHora(b.fechaRecepcion);
  if (!fechaRecepcion) return err("Fecha y hora de recepción inválidas.", 400);
  if (!String(b.proveedor ?? "").trim()) return err("Indique el proveedor.", 400);
  if (!String(b.nuclido ?? "").trim()) return err("Indique el radionúclido.", 400);
  if (!FORMAS.includes(b.forma)) return err("Forma física inválida.", 400);
  const declarada = num(b.actividadDeclarada);
  if (!(declarada && declarada > 0)) return err("La actividad declarada debe ser mayor que cero.", 400);
  if (!String(b.recibidoPor ?? "").trim()) return err("Indique quién recibió el bulto.", 400);
  if (typeof b.integridad !== "boolean") return err("Indique si el bulto llegó íntegro.", 400);
  const medida = num(b.actividadMedida);
  const fechaMedicion = medida != null ? fechaHora(b.fechaMedicion) ?? fechaRecepcion : null;
  for (const [k, v] of Object.entries({ medida, frotis: num(b.frotisBqCm2), "frotis CPS": num(b.frotisCps), "fondo CPS": num(b.frotisFondoCps), eficiencia: num(b.frotisEficienciaPct), "área": num(b.frotisAreaCm2), contacto: num(b.contactoUsvH), metro: num(b.unMetroUsvH) }))
    if (v != null && !(Number.isFinite(v) && v >= 0)) return err(`Valor inválido en ${k}.`, 400);
  try {
    const r = await guardarRecepcion({
      fechaRecepcion, proveedor: String(b.proveedor).trim(), guia: String(b.guia ?? "").trim() || null, nuclido: String(b.nuclido), forma: b.forma,
      radiofarmaco: String(b.radiofarmaco ?? "").trim() || null, unidad: b.unidad === "MBq" ? "MBq" : "mCi", actividadDeclarada: declarada,
      fechaCalibracion: fechaHora(b.fechaCalibracion), actividadMedida: medida, fechaMedicion, limiteAutorizado: num(b.limiteAutorizado),
      recibidoPor: String(b.recibidoPor).trim(), medidoPor: String(b.medidoPor ?? "").trim() || null, integridad: b.integridad,
      frotisBqCm2: num(b.frotisBqCm2), contactoUsvH: num(b.contactoUsvH), unMetroUsvH: num(b.unMetroUsvH), porVentanilla: !!b.porVentanilla,
      frotisCps: num(b.frotisCps), frotisFondoCps: num(b.frotisFondoCps), frotisEficienciaPct: num(b.frotisEficienciaPct), frotisAreaCm2: num(b.frotisAreaCm2),
      fueraZonaControlada: b.fueraZonaControlada !== false, ruta: String(b.ruta ?? "").trim() || null, observaciones: String(b.observaciones ?? "").trim() || null,
      actor: b.actorEmail || null,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return err(e, 400); }
}

/** Baja del inventario: agotado, enviado a residuos o devuelto al proveedor. */
export async function PATCH(request: Request) {
  const b = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!Number.isInteger(id) || id <= 0) return err("Recepción inválida.", 400);
  if (!["agotado", "residuos", "devuelto"].includes(b.estado)) return err("Motivo de baja inválido.", 400);
  const fecha = typeof b.fecha === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.fecha) ? b.fecha : new Date().toISOString().slice(0, 10);
  try {
    const ok = await darDeBajaRecepcion(id, b.estado, fecha, String(b.motivo ?? "").trim() || null);
    return ok ? NextResponse.json({ ok: true }) : err("No existe esa recepción.", 404);
  } catch (e) { return err(e, 400); }
}
