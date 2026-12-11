import { NextResponse } from "next/server";
import { eliminarLevantamiento, guardarLevantamiento, listarLevantamientos } from "@/lib/rt-pr-db";

export const dynamic = "force-dynamic";
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
const FECHA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const num = (v: unknown) => (v === "" || v == null ? NaN : Number(String(v).replace(",", ".")));

export async function GET() {
  try { return NextResponse.json({ ok: true, levantamientos: await listarLevantamientos() }); } catch (e) { return err(e); }
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return err("Cuerpo inválido.", 400);
  const faltan: string[] = [];
  if (typeof b.fecha !== "string" || !FECHA.test(b.fecha)) faltan.push("fecha");
  if (!["inicial", "modificacion", "periodico", "otro"].includes(b.motivo)) faltan.push("motivo");
  const energia = num(b.energiaMv), tasa = num(b.tasaIsocentroGyMin), carga = num(b.cargaGySemana);
  if (!(energia > 0)) faltan.push("energía");
  if (!(tasa > 0)) faltan.push("tasa en el isocentro");
  if (!(carga > 0)) faltan.push("carga de trabajo");
  if (!String(b.instrumento ?? "").trim()) faltan.push("instrumento");
  if (!String(b.opr ?? "").trim()) faltan.push("OPR");
  if (faltan.length) return err(`Revise: ${faltan.join(", ")}.`, 400);
  const puntos = (Array.isArray(b.puntos) ? b.puntos : []).map((p: Record<string, unknown>) => ({
    punto: String(p.punto ?? "").trim(), descripcion: String(p.descripcion ?? "").trim() || null,
    barrera: ["primaria", "secundaria", "puerta", "techo", "otra"].includes(String(p.barrera)) ? String(p.barrera) : "otra",
    poblacion: p.poblacion === "ocupacional" ? "ocupacional" as const : "publico" as const,
    ocupacion: num(p.ocupacion), uso: num(p.uso), gantryDeg: p.gantryDeg === "" || p.gantryDeg == null ? null : num(p.gantryDeg),
    tasaUsvH: num(p.tasaUsvH), fondoUsvH: p.fondoUsvH === "" || p.fondoUsvH == null ? 0 : num(p.fondoUsvH),
  })).filter((p: { punto: string }) => p.punto);
  const malo = puntos.find((p: { ocupacion: number; uso: number; tasaUsvH: number; fondoUsvH: number }) => !(p.ocupacion > 0 && p.ocupacion <= 1) || !(p.uso > 0 && p.uso <= 1) || !(p.tasaUsvH >= 0) || !(p.fondoUsvH >= 0));
  if (malo) return err(`Punto «${malo.punto}»: T y U deben estar entre 0 y 1, y las tasas no pueden ser negativas.`, 400);
  try {
    const r = await guardarLevantamiento({ linacId: Number(b.linacId) || null, fecha: b.fecha, motivo: b.motivo, energiaMv: energia, tasaIsocentroGyMin: tasa, cargaGySemana: carga,
      campo: String(b.campo ?? "").trim() || "40 × 40 cm", instrumentoId: Number(b.instrumentoId) || null, instrumento: String(b.instrumento).trim(),
      calibracionFecha: FECHA.test(String(b.calibracionFecha ?? "")) ? b.calibracionFecha : null, opr: String(b.opr).trim(),
      avisoCchen: FECHA.test(String(b.avisoCchen ?? "")) ? b.avisoCchen : null, conclusion: String(b.conclusion ?? "").trim() || null, puntos, actor: b.actorEmail || null });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return err(e, 400); }
}

export async function DELETE(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return err("id es obligatorio.", 400);
  try { return (await eliminarLevantamiento(id)) ? NextResponse.json({ ok: true }) : err("No encontrado.", 404); } catch (e) { return err(e); }
}
