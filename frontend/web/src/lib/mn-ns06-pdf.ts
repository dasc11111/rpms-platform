/**
 * Documentos PDF del cumplimiento NS‑06.0 de Medicina Nuclear, generados en el
 * navegador (jsPDF + autotable): constancia de egreso I‑131 con instrucciones
 * al paciente, acta de recepción de bulto e informe de cumplimiento.
 */
import {
  AREAS, DEPENDENCIAS, FRECUENCIAS, I131, NORMAS, REQUISITOS, RESTRICCION_EGRESO, citar, evaluarMedicion30, evaluarVerificacion, instruccionesPaciente, itemsPara,
  type EstadoItem, type EstadoRequisito, type EvaluacionRecepcion, type Frecuencia, type Medicion30, type ResultadoEgreso,
} from "@/lib/mn-ns06";
import { HOSPITAL_RT } from "@/lib/rt-hospital";

type RGB = [number, number, number];
const ACENTO: RGB = [0, 116, 129];
const TINTA: RGB = [22, 34, 40];
const GRIS: RGB = [96, 110, 118];
const VERDE: RGB = [21, 128, 61];
const ROJO: RGB = [185, 28, 28];
const AMBAR: RGB = [161, 98, 7];

/** Las fuentes estándar de jsPDF solo cubren WinAnsi: reemplaza los signos que no existen allí. */
export function t(s: unknown): string {
  return String(s ?? "")
    .replace(/[‐-–]/g, "-").replace(/—/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/≈/g, "~")
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/½/g, "1/2").replace(/Ḣ/g, "H").replace(/τ/g, "tau")
    .replace(/→/g, "->").replace(/↻/g, "").replace(/λ/g, "lambda").replace(/ | /g, " ");
}

const n = (v: number | null | undefined, d = 2) => (v != null && Number.isFinite(v) ? v.toLocaleString("es-CL", { maximumFractionDigits: d }) : "—");
const fcl = (s: string | null | undefined) => (s ? String(s).slice(0, 10).split("-").reverse().join("-") : "—");
const fhcl = (s: string | null | undefined) => {
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleString("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = any;

async function nuevo(orientation: "portrait" | "landscape" = "portrait"): Promise<Doc> {
  const { jsPDF } = await import("jspdf");
  await import("jspdf-autotable");
  return new jsPDF({ orientation, unit: "pt", format: "a4" });
}

function cabecera(doc: Doc, titulo: string, codigo: string, sub: string): number {
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  doc.setFillColor(...ACENTO); doc.rect(0, 0, W, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...ACENTO);
  doc.text(t(`${HOSPITAL_RT.nombre} · Servicio de Medicina Nuclear`), M, 30);
  doc.setFont("helvetica", "normal"); doc.setTextColor(...GRIS);
  doc.text(t(codigo), W - M, 30, { align: "right" });
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(...TINTA);
  doc.text(t(titulo), M, 52);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
  const l = doc.splitTextToSize(t(sub), W - 2 * M);
  doc.text(l, M, 66);
  return 66 + l.length * 11 + 6;
}

function pie(doc: Doc, texto: string) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(210, 218, 222); doc.line(40, H - 34, W - 40, H - 34);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    doc.text(doc.splitTextToSize(t(texto), W - 80 - 70)[0], 40, H - 22);
    doc.text(`Página ${i} de ${total}`, W - 40, H - 22, { align: "right" });
  }
}

function sello(doc: Doc, y: number, ok: boolean, titulo: string, detalle: string): number {
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const c = ok ? VERDE : ROJO;
  doc.setDrawColor(...c); doc.setLineWidth(1.2);
  doc.setFillColor(ok ? 240 : 254, ok ? 253 : 242, ok ? 244 : 242);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  const lineas = doc.splitTextToSize(t(detalle), W - 2 * M - 24);
  const h = 26 + lineas.length * 11;
  doc.roundedRect(M, y, W - 2 * M, h, 4, 4, "FD");
  doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...c);
  doc.text(t(titulo), M + 12, y + 17);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...TINTA);
  doc.text(lineas, M + 12, y + 31);
  doc.setLineWidth(0.5);
  return y + h + 12;
}

function firmas(doc: Doc, y: number, a: string, b: string) {
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const H = doc.internal.pageSize.getHeight();
  if (y > H - 110) { doc.addPage(); y = 60; }
  y += 40;
  const w = (W - 2 * M - 40) / 2;
  doc.setDrawColor(...GRIS);
  doc.line(M, y, M + w, y); doc.line(M + w + 40, y, W - M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
  doc.text(t(a), M, y + 12); doc.text(t(b), M + w + 40, y + 12);
}

// ───────────────────────────── Constancia de egreso I‑131 ─────────────────────────────

export interface DatosEgresoPdf {
  id?: number | null; fecha: string; pacienteNombre: string; pacienteRun?: string | null; fichaClinica?: string | null;
  indicacion?: string | null; fechaAdministracion?: string | null; actividadMci: number; tasaMedidaUsvH: number; distanciaM: number;
  tasaInicial1mUsvH?: number | null; cuidadorDistanciaM: number; cuidadorOcupacion: number; publicoDistanciaM: number; publicoOcupacion: number;
  instrumento?: string | null; responsableOpr: string; medico?: string | null; observaciones?: string | null; instruccionesEntregadas: boolean;
  resultado: ResultadoEgreso;
}

const INDICACION: Record<string, string> = { cdt: "Cáncer diferenciado de tiroides", hiper: "Hipertiroidismo", otra: "Otra" };

export async function constanciaEgresoPdf(x: DatosEgresoPdf): Promise<Blob> {
  const doc = await nuevo();
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const r = x.resultado;
  const codigo = `RPMS-MN-EG-01 · ${x.id ? `N° EG-${String(x.fecha).slice(0, 4)}-${String(x.id).padStart(4, "0")}` : "BORRADOR"}`;
  let y = cabecera(doc, "Constancia de evaluación de egreso · Terapia con I-131", codigo,
    "Evaluación de la dosis a cuidadores y público según CCHEN NS-06.0 §2.3.2 d iii-v (restricción por evento: 5 mSv cuidadores, 1 mSv público). Metodología OIEA SRS 63 Anexo II.");

  y = sello(doc, y, r.egresoAutorizable, r.egresoAutorizable ? (r.publico.cumple ? "EGRESO AUTORIZABLE" : "EGRESO AUTORIZABLE CON INSTRUCCIONES") : "NO EGRESAR", r.texto);

  const base = { margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 8.8, cellPadding: 3.5, textColor: TINTA, lineColor: [215, 222, 226] }, headStyles: { textColor: 255, fillColor: ACENTO, fontSize: 9 } };
  doc.autoTable({ ...base, startY: y,
    head: [["Paciente y tratamiento", "", "Medición al alta", ""]],
    body: [
      ["Paciente", t(x.pacienteNombre), "Fecha y hora", t(fhcl(x.fecha))],
      ["RUN / ficha", t(`${x.pacienteRun || "—"} / ${x.fichaClinica || "—"}`), "Tasa medida", `${n(x.tasaMedidaUsvH, 2)} µSv/h a ${n(x.distanciaM, 2)} m`],
      ["Indicación", t(INDICACION[x.indicacion ?? ""] ?? "—"), "Equivalente a 1 m", `${n(r.tasa1mUsvH, 2)} µSv/h`],
      ["Administración", t(fhcl(x.fechaAdministracion)), "Instrumento", t(x.instrumento || "—")],
      ["Actividad administrada", `${n(x.actividadMci, 1)} mCi (${n(x.actividadMci * 37, 0)} MBq)`, "Actividad retenida", `${n(r.retenidaMBq, 0)} MBq (${n(r.retenidaMBq / 37, 1)} mCi)`],
      ["Período usado", t(`${n(r.periodoH / 24, 2)} d ${r.periodoFisico ? "(físico, conservador)" : "(efectivo medido)"}`), "Método retenida", r.metodoRetenida === "medicion_inicial" ? "A0 · D/D0 (medición inicial)" : "Tasa a 1 m (SRS 63 Tabla II-2)"],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 110 }, 2: { fontStyle: "bold", cellWidth: 110 } },
  });
  y = doc.lastAutoTable.finalY + 12;

  doc.autoTable({ ...base, startY: y,
    head: [["Grupo", "Distancia", "Ocupación", "Dosis estimada", "Restricción", "Resultado", "Días de restricción"]],
    body: [
      ["Cuidador / familiar", `${n(x.cuidadorDistanciaM)} m`, n(x.cuidadorOcupacion, 2), `${n(r.cuidador.dosisMsv, 2)} mSv`, `${RESTRICCION_EGRESO.cuidador} mSv`, r.cuidador.cumple ? "Cumple" : "No cumple", String(r.cuidador.diasRestriccion)],
      ["Público", `${n(x.publicoDistanciaM)} m`, n(x.publicoOcupacion, 2), `${n(r.publico.dosisMsv, 2)} mSv`, `${RESTRICCION_EGRESO.publico} mSv`, r.publico.cumple ? "Cumple" : "Con instrucciones", String(r.publico.diasRestriccion)],
    ],
    didParseCell: (d: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: RGB; fontStyle: string } } }) => {
      if (d.section === "body" && d.column.index === 5) { d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = d.cell.raw === "Cumple" ? VERDE : d.cell.raw === "No cumple" ? ROJO : AMBAR; }
    },
  });
  y = doc.lastAutoTable.finalY + 10;

  doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); doc.setTextColor(...GRIS);
  const met = doc.splitTextToSize(t(
    `Método: D = H(1 m) · f(r) · E · T1/2 / ln2, con f(r) = r^-1,5 bajo 3 m (SRS 63 Anexo II-1) y E = factor de ocupación. ` +
    `Contraste con SRS 63 Tabla II-1: actividad retenida ${r.tabla.cumple5 ? "<=" : ">"} ${I131.mbqPara5mSv} MBq (5 mSv) y ${r.tabla.cumple1 ? "<=" : ">"} ${I131.mbqPara1mSv} MBq (1 mSv). ` +
    `Los días de restricción son el tiempo que el paciente debe mantener las instrucciones para que la dosis restante quede bajo la restricción.`), W - 2 * M);
  doc.text(met, M, y); y += met.length * 10 + 8;

  if (x.observaciones) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...TINTA); doc.text("Observaciones", M, y); y += 12;
    doc.setFont("helvetica", "normal"); const o = doc.splitTextToSize(t(x.observaciones), W - 2 * M); doc.text(o, M, y); y += o.length * 11 + 4;
  }
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...TINTA);
  doc.text(t(`Instrucciones escritas entregadas al paciente: ${x.instruccionesEntregadas ? "Sí" : "No"} (§2.3.2 d-iv).`), M, y);
  firmas(doc, y + 6, `OPR / profesional que mide: ${x.responsableOpr}`, `Médico tratante: ${x.medico || ""}`);

  // Página 2: instrucciones al paciente, en lenguaje simple.
  doc.addPage();
  let y2 = cabecera(doc, "Instrucciones para usted después de su tratamiento con yodo radiactivo", codigo,
    `Paciente: ${x.pacienteNombre} · Egreso: ${fhcl(x.fecha)}. Siga estas indicaciones para proteger a su familia y a otras personas.`);
  const ins = instruccionesPaciente(r.publico.diasRestriccion, r.cuidador.diasRestriccion);
  doc.setFontSize(10.5); doc.setTextColor(...TINTA);
  ins.forEach((linea, i) => {
    const l = doc.splitTextToSize(t(linea), W - 2 * M - 26);
    doc.setFillColor(...ACENTO); doc.circle(M + 8, y2 + 4, 8, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(255, 255, 255); doc.text(String(i + 1), M + 8, y2 + 7, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...TINTA); doc.text(l, M + 26, y2 + 8);
    y2 += l.length * 14 + 10;
  });
  y2 += 6;
  doc.setDrawColor(...ACENTO); doc.setFillColor(236, 246, 247);
  const aviso = doc.splitTextToSize(t("Ante cualquier duda, una hospitalización, una cirugía de urgencia o un fallecimiento en los días siguientes, avise al Servicio de Medicina Nuclear del hospital: el personal tomará las medidas de protección necesarias."), W - 2 * M - 24);
  doc.roundedRect(M, y2, W - 2 * M, aviso.length * 13 + 16, 4, 4, "FD");
  doc.setFontSize(9.5); doc.text(aviso, M + 12, y2 + 16);
  firmas(doc, y2 + aviso.length * 13 + 30, "Recibí las instrucciones (paciente o tutor)", `Entregadas por: ${x.responsableOpr}`);

  pie(doc, `${codigo} · Generado por RPMS el ${fhcl(new Date().toISOString())} · CCHEN NS-06.0 §2.3.2 d · Conservar durante la vida útil de la instalación (§2.3.6 b)`);
  return doc.output("blob");
}

// ───────────────────────────── Acta de recepción de bulto ─────────────────────────────

export interface DatosRecepcionPdf {
  id?: number | null; fechaRecepcion: string; proveedor: string; guia?: string | null; nuclido: string; forma: string; radiofarmaco?: string | null;
  unidad: string; actividadDeclarada: number; fechaCalibracion?: string | null; actividadMedida?: number | null; fechaMedicion?: string | null;
  limiteAutorizado?: number | null; recibidoPor: string; medidoPor?: string | null; integridad: boolean; frotisBqCm2?: number | null;
  frotisCps?: number | null; frotisFondoCps?: number | null; frotisEficienciaPct?: number | null; frotisAreaCm2?: number | null; frotisN?: number | null;
  contactoUsvH?: number | null; unMetroUsvH?: number | null; porVentanilla: boolean; fueraZonaControlada: boolean; ruta?: string | null; observaciones?: string | null;
  evaluacion: EvaluacionRecepcion;
}

export async function actaRecepcionPdf(x: DatosRecepcionPdf): Promise<Blob> {
  const doc = await nuevo();
  const M = 40;
  const ev = x.evaluacion;
  const codigo = `RPMS-MN-RB-01 · ${x.id ? `N° RB-${String(x.fechaRecepcion).slice(0, 4)}-${String(x.id).padStart(4, "0")}` : "BORRADOR"}`;
  let y = cabecera(doc, "Acta de recepción de material radiactivo", codigo,
    "Recepción del bulto según CCHEN NS-06.0 §2.3.2 a i-v: fuera de zona controlada, por personal autorizado, con verificación de actividad, integridad y vía de traslado al laboratorio. Categoría de bulto según OIEA SSR-6 (DS 12/1985).");
  y = sello(doc, y, ev.aceptable, ev.aceptable ? "BULTO ACEPTADO" : "BULTO RECHAZADO O RETENIDO", ev.observaciones.length ? ev.observaciones.join(" ") : "Actividad, integridad y contaminación del bulto dentro de los criterios de aceptación.");
  const base = { margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 8.8, cellPadding: 3.5, textColor: TINTA, lineColor: [215, 222, 226] }, headStyles: { textColor: 255, fillColor: ACENTO, fontSize: 9 } };
  const u = x.unidad;
  doc.autoTable({ ...base, startY: y, head: [["Identificación", "", "Actividad", ""]],
    body: [
      ["Recepción", t(fhcl(x.fechaRecepcion)), "Declarada", `${n(x.actividadDeclarada, 3)} ${u} al ${t(fhcl(x.fechaCalibracion))}`],
      ["Proveedor", t(x.proveedor), "Esperada a la medición", ev.esperada != null ? `${n(ev.esperada, 3)} ${u}` : "—"],
      ["Guía / remesa", t(x.guia || "—"), "Medida (activímetro)", x.actividadMedida != null ? `${n(x.actividadMedida, 3)} ${u} · ${t(fhcl(x.fechaMedicion))}` : "No medida"],
      ["Radionúclido", t(x.nuclido), "Desviación", ev.desviacionPct != null ? `${n(ev.desviacionPct, 1)} % (tolerancia ±10 %)` : "—"],
      ["Forma / radiofármaco", t(`${x.forma}${x.radiofarmaco ? ` · ${x.radiofarmaco}` : ""}`), "Máximo autorizado", x.limiteAutorizado ? `${n(x.limiteAutorizado, 2)} ${u} ${ev.superaLimite ? "(SUPERADO)" : "(dentro)"}` : "No registrado"],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 110 }, 2: { fontStyle: "bold", cellWidth: 120 } } });
  y = doc.lastAutoTable.finalY + 12;
  doc.autoTable({ ...base, startY: y, head: [["Control del bulto", "Resultado", "Criterio"]],
    body: [
      ["Integridad de contención y blindaje", x.integridad ? "Íntegro" : "Dañado", "§2.3.2 a-iv"],
      ["Contaminación removible externa", x.frotisBqCm2 != null ? `${n(x.frotisBqCm2, 2)} Bq/cm²` : "No medida", "<= 4 Bq/cm² (SSR-6 §508)"],
      ...(x.frotisCps != null ? [["  Lectura del monitor (frotis)", `${n(x.frotisCps, 1)} CPS${x.frotisN && x.frotisN > 1 ? ` (media de ${x.frotisN})` : ""} · fondo ${n(x.frotisFondoCps ?? 0, 1)} CPS`,
        `Bq/cm² = (CPS - fondo) / (ef. x área); ef. ${n(x.frotisEficienciaPct ?? 15, 0)} %, área ${n(x.frotisAreaCm2 ?? 15, 0)} cm² (ISO 7503-1)`]] : []),
      ["Tasa de dosis en contacto", x.contactoUsvH != null ? `${n(x.contactoUsvH, 2)} µSv/h` : "—", "Categoría por superficie"],
      ["Tasa de dosis a 1 m / índice de transporte", x.unMetroUsvH != null ? `${n(x.unMetroUsvH, 3)} µSv/h · IT ${n(ev.it, 1)}` : "—", "IT = mSv/h a 1 m × 100"],
      ["Categoría del bulto", ev.categoria ?? "—", "SSR-6 Tabla 10"],
      ["Recibido fuera de zona controlada", x.fueraZonaControlada ? "Sí" : "No", "§2.3.2 a-ii"],
      ["Ingreso por ventanilla bidireccional", x.porVentanilla ? "Sí" : "No", "§2.1.2.1 d"],
      ["Vía de traslado al laboratorio", t(x.ruta || "—"), "§2.3.2 a-iii"],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 200 } } });
  y = doc.lastAutoTable.finalY + 10;
  if (x.observaciones) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...TINTA); doc.text("Observaciones", M, y); y += 12;
    doc.setFont("helvetica", "normal"); const o = doc.splitTextToSize(t(x.observaciones), doc.internal.pageSize.getWidth() - 2 * M); doc.text(o, M, y); y += o.length * 11;
  }
  firmas(doc, y, `Recibe (personal autorizado): ${x.recibidoPor}`, `Mide: ${x.medidoPor || ""}`);
  pie(doc, `${codigo} · Generado por RPMS el ${fhcl(new Date().toISOString())} · CCHEN NS-06.0 §2.3.2 a y §2.3.6 a-xi`);
  return doc.output("blob");
}

// ───────────────────────────── Informe de cumplimiento ─────────────────────────────

export interface DatosInformePdf {
  hoy: string; porcentaje: number | null; alcance: { aplica: boolean; motivo: string };
  requisitos: { id: string; estado: EstadoRequisito; detalle: string; auto: boolean; docs?: number; vence?: string | null }[];
  responsable?: string | null;
}

const ESTADO_TXT: Record<EstadoRequisito, string> = { cumple: "Cumple", parcial: "Parcial", no_cumple: "No cumple", no_aplica: "No aplica", sin_evaluar: "Sin evaluar" };
const ESTADO_RGB: Record<EstadoRequisito, RGB> = { cumple: VERDE, parcial: AMBAR, no_cumple: ROJO, no_aplica: GRIS, sin_evaluar: GRIS };

export async function informeCumplimientoPdf(x: DatosInformePdf): Promise<Blob> {
  const doc = await nuevo("landscape");
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const codigo = `RPMS-MN-NS06-01 · ${fcl(x.hoy)}`;
  let y = cabecera(doc, "Informe de cumplimiento · CCHEN NS-06.0 Laboratorio de alta radiotoxicidad", codigo,
    `${NORMAS.NS06.titulo}. ${x.alcance.motivo} Estado calculado por RPMS con los registros del sistema y las evaluaciones del OPR.`);
  const est = new Map(x.requisitos.map((r) => [r.id, r]));
  const cuenta = (e: EstadoRequisito) => x.requisitos.filter((r) => r.estado === e).length;

  doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "plain", styles: { fontSize: 10, cellPadding: 4, textColor: TINTA, halign: "center" },
    head: [["Cumplimiento", "Cumple", "Parcial", "No cumple", "Sin evaluar", "No aplica"]], headStyles: { textColor: GRIS, fontSize: 8.5, fontStyle: "normal" },
    body: [[x.porcentaje != null ? `${x.porcentaje} %` : "—", cuenta("cumple"), cuenta("parcial"), cuenta("no_cumple"), cuenta("sin_evaluar"), cuenta("no_aplica")]],
    bodyStyles: { fontStyle: "bold", fontSize: 14 } });
  y = doc.lastAutoTable.finalY + 8;

  const brechas = REQUISITOS.filter((r) => ["no_cumple", "parcial"].includes(est.get(r.id)?.estado ?? ""));
  if (brechas.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...ROJO); doc.text(t(`Brechas a resolver (${brechas.length})`), M, y + 8); y += 14;
    doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 8, cellPadding: 3, textColor: TINTA, lineColor: [215, 222, 226] },
      headStyles: { textColor: 255, fillColor: ROJO }, head: [["Requisito", "Estado", "Detalle", "Cláusula"]],
      body: brechas.map((r) => { const e = est.get(r.id)!; return [t(r.texto), ESTADO_TXT[e.estado], t(e.detalle), t(citar(r.fuentes))]; }),
      columnStyles: { 0: { cellWidth: 260 }, 1: { cellWidth: 60, fontStyle: "bold" }, 3: { cellWidth: 150 } } });
    y = doc.lastAutoTable.finalY + 12;
  }

  for (const a of AREAS) {
    const reqs = REQUISITOS.filter((r) => r.area === a.id);
    if (!reqs.length) continue;
    doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 8, cellPadding: 3, textColor: TINTA, lineColor: [215, 222, 226] },
      headStyles: { textColor: 255, fillColor: ACENTO }, head: [[t(`${a.id} (${a.clausula})`), "Estado", "Evidencia o detalle", "Cláusula", "PDF"]],
      body: reqs.map((r) => { const e = est.get(r.id); return [t(r.texto), ESTADO_TXT[e?.estado ?? "sin_evaluar"], t(`${e?.auto ? "[auto] " : ""}${e?.detalle ?? ""}${e?.vence ? ` · revisar antes de ${fcl(e.vence)}` : ""}`), t(citar(r.fuentes)), String(e?.docs ?? 0)]; }),
      columnStyles: { 0: { cellWidth: 270 }, 1: { cellWidth: 60, fontStyle: "bold" }, 3: { cellWidth: 140 }, 4: { cellWidth: 30, halign: "center" } },
      didParseCell: (d: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: RGB } } }) => {
        if (d.section === "body" && d.column.index === 1) {
          const k = (Object.keys(ESTADO_TXT) as EstadoRequisito[]).find((s) => ESTADO_TXT[s] === d.cell.raw);
          if (k) d.cell.styles.textColor = ESTADO_RGB[k];
        }
      } });
    y = doc.lastAutoTable.finalY + 10;
  }
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS);
  doc.text(t("[auto] = evaluado automáticamente con los registros de RPMS. Una evaluación del OPR prevalece sobre la automática."), M, Math.min(y + 4, doc.internal.pageSize.getHeight() - 50));
  void W;
  pie(doc, `${codigo} · ${HOSPITAL_RT.nombre} · Responsable: ${x.responsable || "OPR del servicio"} · Generado por RPMS`);
  return doc.output("blob");
}

// ───────────────────────────── Acta de verificación de la instalación ─────────────────────────────

export interface DatosVerificacionPdf {
  id?: number | null; fecha: string; frecuencia: Frecuencia; responsable: string; instrumento?: string | null; observaciones?: string | null;
  resultados: Record<string, { estado: EstadoItem; nota?: string | null }>; mediciones: Medicion30[];
}

const ESTADO_ITEM: Record<EstadoItem, string> = { conforme: "Conforme", no_conforme: "No conforme", no_aplica: "No aplica" };

export async function actaVerificacionPdf(x: DatosVerificacionPdf): Promise<Blob> {
  const doc = await nuevo();
  const M = 40;
  const ev = evaluarVerificacion(x.frecuencia, Object.fromEntries(Object.entries(x.resultados).map(([k, v]) => [k, v.estado])));
  const fr = FRECUENCIAS.find((f) => f.value === x.frecuencia)!;
  const codigo = `RPMS-MN-VI-01 · ${x.id ? `N° VI-${x.fecha.slice(0, 4)}-${String(x.id).padStart(4, "0")}` : "BORRADOR"}`;
  let y = cabecera(doc, `Verificación de la instalación · ${fr.corta}`, codigo,
    `${fr.label}. Laboratorio de alta radiotoxicidad, CCHEN NS-06.0. Fecha ${fcl(x.fecha)} · Responsable ${x.responsable}${x.instrumento ? ` · Instrumento ${x.instrumento}` : ""}.`);
  const nc = ev.noConformes.map((i) => i.texto);
  y = sello(doc, y, ev.aptoParaOperar, ev.aptoParaOperar ? (nc.length ? "APTA PARA OPERAR CON OBSERVACIONES" : "APTA PARA OPERAR") : "NO APTA: NO INICIAR LA MANIPULACIÓN",
    ev.bloqueantes.length ? `Fallas que impiden operar (fallo seguro, §1.3.5.4): ${ev.bloqueantes.map((i) => i.texto).join("; ")}.` : nc.length ? `No conformidades: ${nc.join("; ")}.` : "Todos los ítems verificados conformes.");
  const items = itemsPara(x.frecuencia);
  doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 7.8, cellPadding: 2.8, textColor: TINTA, lineColor: [215, 222, 226] }, headStyles: { textColor: 255, fillColor: ACENTO },
    head: [["Recinto", "Ítem", "Resultado", "Nota", "Cláusula"]],
    body: items.map((i) => {
      const r = x.resultados[i.id];
      const dep = DEPENDENCIAS.find((d) => d.id === i.dependencia);
      return [t(`${dep?.letra ?? ""}) ${dep?.nombre ?? i.dependencia}`), t(`${i.texto}${i.bloquea ? " [crítico]" : ""}`), r ? ESTADO_ITEM[r.estado] : "Pendiente", t(r?.nota ?? ""), t(citar(i.fuentes))];
    }),
    columnStyles: { 0: { cellWidth: 95 }, 1: { cellWidth: 190 }, 2: { cellWidth: 58, fontStyle: "bold" }, 4: { cellWidth: 95 } },
    didParseCell: (d: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: RGB } } }) => {
      if (d.section === "body" && d.column.index === 2) d.cell.styles.textColor = d.cell.raw === "Conforme" ? VERDE : d.cell.raw === "No conforme" ? ROJO : GRIS;
    } });
  y = doc.lastAutoTable.finalY + 12;
  if (x.mediciones.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...TINTA);
    doc.text(t("Levantamiento de tasa de dosis a 30 cm de las estructuras (§2.3.4 f-ii) frente a los límites de diseño (§1.3.6)"), M, y + 4); y += 10;
    doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 7.8, cellPadding: 2.8, textColor: TINTA, lineColor: [215, 222, 226] }, headStyles: { textColor: 255, fillColor: ACENTO },
      head: [["Recinto", "Punto", "Población", "H (µSv/h)", "Fondo", "Horas/sem", "T", "Dosis anual", "Límite diseño", "Resultado"]],
      body: x.mediciones.map((m) => {
        const e = evaluarMedicion30(m);
        return [t(DEPENDENCIAS.find((d) => d.id === m.dependencia)?.nombre ?? m.dependencia), t(m.punto), m.poblacion === "poe" ? "POE" : "Público", n(m.tasaUsvH, 3), n(m.fondoUsvH ?? 0, 3), n(m.horasSemana, 1), n(m.ocupacion, 3), `${n(e.anualMsv, 3)} mSv`, `${e.limiteMsv} mSv`, e.cumple ? "Cumple" : "Supera"];
      }),
      didParseCell: (d: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: RGB; fontStyle: string } } }) => {
        if (d.section === "body" && d.column.index === 9) { d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = d.cell.raw === "Cumple" ? VERDE : ROJO; }
      } });
    y = doc.lastAutoTable.finalY + 6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
    doc.text(t("Dosis anual = (H - fondo) · horas con fuente por semana · T · 50 semanas."), M, y + 6); y += 12;
  }
  if (x.observaciones) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...TINTA); doc.text("Observaciones", M, y + 6); y += 18;
    doc.setFont("helvetica", "normal"); const o = doc.splitTextToSize(t(x.observaciones), doc.internal.pageSize.getWidth() - 2 * M); doc.text(o, M, y); y += o.length * 11;
  }
  firmas(doc, y, `Verifica: ${x.responsable}`, "Visto bueno OPR");
  pie(doc, `${codigo} · Generado por RPMS el ${fhcl(new Date().toISOString())} · CCHEN NS-06.0 §2.3.2 c-ii, §2.3.6 a`);
  return doc.output("blob");
}
