import { NextResponse } from "next/server";
import { candidatosEgreso, guardarEgreso, listarEgresos } from "@/lib/mn-ns06-db";

export const dynamic = "force-dynamic";
const err = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));
const fechaHora = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

export async function GET() {
  try {
    const [egresos, candidatos] = await Promise.all([listarEgresos(), candidatosEgreso()]);
    return NextResponse.json({ ok: true, egresos, candidatos });
  } catch (e) { return err(e); }
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b) return err("Cuerpo inválido.", 400);
  const fecha = fechaHora(b.fecha);
  if (!fecha) return err("Fecha y hora del egreso inválidas.", 400);
  if (!String(b.pacienteNombre ?? "").trim()) return err("Indique el nombre del paciente.", 400);
  if (!String(b.responsableOpr ?? "").trim()) return err("Indique el OPR o profesional que midió.", 400);
  const actividad = num(b.actividadMci), tasa = num(b.tasaMedidaUsvH), dist = num(b.distanciaM);
  if (!(actividad && actividad > 0)) return err("La actividad administrada debe ser mayor que cero.", 400);
  if (!(tasa != null && tasa >= 0)) return err("Ingrese la tasa de dosis medida al alta.", 400);
  if (!(dist && dist > 0)) return err("Ingrese la distancia de la medición.", 400);
  const pos = (v: unknown, d: number) => { const n = num(v); return n && n > 0 ? n : d; };
  const ocup = (v: unknown) => Math.min(1, pos(v, 0.25));
  try {
    const r = await guardarEgreso({
      fecha, pacienteNombre: String(b.pacienteNombre).trim(), pacienteRun: String(b.pacienteRun ?? "").trim() || null, fichaClinica: String(b.fichaClinica ?? "").trim() || null,
      i131Id: Number(b.i131Id) || null, roomReleaseId: Number(b.roomReleaseId) || null, indicacion: ["cdt", "hiper", "otra"].includes(b.indicacion) ? b.indicacion : null,
      fechaAdministracion: fechaHora(b.fechaAdministracion), actividadMci: actividad, tasaMedidaUsvH: tasa, distanciaM: dist,
      tasaInicial1mUsvH: num(b.tasaInicial1mUsvH), periodoEfectivoH: num(b.periodoEfectivoH),
      lecturas: Array.isArray(b.lecturas) ? b.lecturas.filter((l: { horas: number; tasa: number }) => Number.isFinite(+l?.horas) && +l?.tasa > 0).map((l: { horas: number; tasa: number }) => ({ horas: +l.horas, tasa: +l.tasa })) : [],
      cuidadorDistanciaM: pos(b.cuidadorDistanciaM, 1), cuidadorOcupacion: ocup(b.cuidadorOcupacion), publicoDistanciaM: pos(b.publicoDistanciaM, 1), publicoOcupacion: ocup(b.publicoOcupacion),
      instruccionesEntregadas: !!b.instruccionesEntregadas, instrumento: String(b.instrumento ?? "").trim() || null, responsableOpr: String(b.responsableOpr).trim(),
      medico: String(b.medico ?? "").trim() || null, observaciones: String(b.observaciones ?? "").trim() || null, actor: b.actorEmail || null,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) { return err(e, 400); }
}

// Sin DELETE: los registros de egreso se conservan durante toda la vida útil de la instalación (NS‑06.0 §2.3.6 b).
