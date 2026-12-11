/**
 * Informe PDF del levantamiento radiométrico con el contenido mínimo exigido
 * por CCHEN NS‑04.0 §3.3.5 (a–g). Se genera en el navegador.
 */
import { evaluarPunto, resumirLevantamiento, RESTRICCION_DISENO, SEMANAS_ANIO, horasHazSemana, type PuntoMedicion } from "@/lib/rt-pr";
import { HOSPITAL_RT } from "@/lib/rt-hospital";

type RGB = [number, number, number];
const ACENTO: RGB = [0, 116, 129];
const TINTA: RGB = [22, 34, 40];
const GRIS: RGB = [96, 110, 118];

export interface DatosInformeLevantamiento {
  fecha: string; motivo: string; equipo: string; energiaMv: number; tasaIsocentroGyMin: number; cargaGySemana: number; campo: string;
  instrumento: string; calibracionFecha: string | null; opr: string; avisoCchen: string | null; conclusion: string | null;
  puntos: (PuntoMedicion & { descripcion?: string | null; barrera: string; gantryDeg?: number | null })[];
}

const n = (v: number, d = 2) => (Number.isFinite(v) ? v.toLocaleString("es-CL", { maximumFractionDigits: d }) : "—");
const f = (s: string | null) => (s ? s.split("-").reverse().join("-") : "—");
const MOTIVO: Record<string, string> = { inicial: "Inicial (puesta en marcha)", modificacion: "Tras modificación", periodico: "Periódico", otro: "Otro" };

export async function informeLevantamientoPdf(x: DatosInformeLevantamiento): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  await import("jspdf-autotable");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc: any = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 36;
  let y = M + 4;
  const c = { cargaGySemana: x.cargaGySemana, tasaIsocentroGyMin: x.tasaIsocentroGyMin };
  const res = resumirLevantamiento(x.puntos, c);

  doc.setFillColor(...ACENTO); doc.rect(0, 0, W, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...TINTA);
  doc.text("Informe de levantamiento radiométrico · Búnker de acelerador lineal", M, y + 10);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
  doc.text(`${HOSPITAL_RT.nombre} · ${HOSPITAL_RT.direccion}`, M, y + 24);
  doc.text(`Contenido según CCHEN NS‑04.0 §3.3.5 · Restricciones de diseño §1.2.1 · Factores W·U·T según NS‑02.0 §6`, M, y + 36);
  y += 52;

  const veredicto = { conforme: "CONFORME", observaciones: "CONFORME CON OBSERVACIONES", no_conforme: "NO CONFORME", incompleto: "INCOMPLETO" }[res.veredicto];
  doc.autoTable({
    startY: y, margin: { left: M, right: M }, theme: "grid", styles: { fontSize: 8.5, cellPadding: 3, textColor: TINTA }, headStyles: { fillColor: ACENTO },
    head: [["a) Parámetros de operación", "", "e) Instrumento", "", "Resultado", ""]],
    body: [
      ["Fecha", f(x.fecha), "Instrumento", x.instrumento, "Veredicto", veredicto],
      ["Motivo", MOTIVO[x.motivo] ?? x.motivo, "Última calibración", f(x.calibracionFecha), "Puntos conformes", `${res.conformes} de ${res.puntos}`],
      ["Equipo", x.equipo, "OPR responsable", x.opr, "Peor punto", res.peor ? `${res.peor.punto} (${n(res.peor.fraccion * 100, 0)} %)` : "—"],
      ["Energía / campo", `${n(x.energiaMv, 1)} MV · ${x.campo}`, "Aviso a CCHEN", f(x.avisoCchen), "Restricción POE / público", `${RESTRICCION_DISENO.ocupacional} / ${RESTRICCION_DISENO.publico} mSv/año`],
      ["Tasa isocentro / W", `${n(x.tasaIsocentroGyMin, 2)} Gy/min · ${n(x.cargaGySemana, 0)} Gy/sem`, "Horas de haz por semana", n(horasHazSemana(c), 2), "Semanas por año", String(SEMANAS_ANIO)],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 95 }, 2: { fontStyle: "bold", cellWidth: 115 }, 4: { fontStyle: "bold", cellWidth: 120 } },
  });
  y = doc.lastAutoTable.finalY + 14;

  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...TINTA);
  doc.text("b, c, f) Puntos de medición y dosis estimada", M, y); y += 6;
  const BARRERA: Record<string, string> = { primaria: "Primaria", secundaria: "Secundaria", puerta: "Puerta/laberinto", techo: "Techo", otra: "Otra" };
  doc.autoTable({
    startY: y, margin: { left: M, right: M }, theme: "striped", styles: { fontSize: 8, cellPadding: 2.5, textColor: TINTA }, headStyles: { fillColor: ACENTO },
    head: [["Punto", "Descripción", "Barrera", "Gantry", "Población", "T", "U", "Ḣ medida µSv/h", "Fondo", "µSv/sem", "mSv/año", "% restr.", "Resultado"]],
    body: x.puntos.map((p) => {
      const e = evaluarPunto(p, c);
      return [p.punto, p.descripcion ?? "", BARRERA[p.barrera] ?? p.barrera, p.gantryDeg != null ? `${n(p.gantryDeg, 0)}°` : "—", p.poblacion === "ocupacional" ? "POE" : "Público",
        n(p.ocupacion, 3), n(p.uso, 2), n(p.tasaUsvH, 2), n(p.fondoUsvH ?? 0, 2), n(e.semanalUsv, 2), n(e.anualMsv, 3), `${n(e.fraccion * 100, 0)} %`,
        e.cumple ? (e.prohibida ? "Cumple · zona prohibida" : "Cumple") : "NO CUMPLE"];
    }),
    didParseCell: (h: { section: string; column: { index: number }; cell: { raw: unknown; styles: { textColor: RGB; fontStyle: string } } }) => {
      if (h.section === "body" && h.column.index === 12 && String(h.cell.raw).startsWith("NO")) { h.cell.styles.textColor = [176, 32, 32]; h.cell.styles.fontStyle = "bold"; }
    },
  });
  y = doc.lastAutoTable.finalY + 14;

  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS);
  const metodo = "b) Método: H_semana = (Ḣ_medida − Ḣ_fondo) · t_haz · U · T, con t_haz = W / (Ḋ_isocentro · 60). Dosis anual = H_semana · 50. Medición con haz a máxima tasa y campo máximo, gantry hacia cada barrera (NS‑04.0 §3.3.4). d) Adjunte plantas y elevaciones con los puntos.";
  doc.text(doc.splitTextToSize(metodo, W - 2 * M), M, y); y += 24;
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...TINTA);
  doc.text("g) Conclusiones y recomendaciones", M, y); y += 12;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  const auto = res.veredicto === "no_conforme"
    ? `Las barreras de ${x.puntos.filter((p) => !evaluarPunto(p, c).cumple).map((p) => p.punto).join(", ")} no cumplen lo proyectado en la memoria de cálculo. Se requieren medidas y una nueva medición.`
    : "El blindaje cumple lo proyectado en la memoria de cálculo para las condiciones medidas.";
  doc.text(doc.splitTextToSize(`${auto}${res.publicoComoControlada.length ? ` Los puntos de público ${res.publicoComoControlada.join(", ")} superan 1 mSv/año: deben tratarse como zona controlada o reforzarse.` : ""}${x.conclusion ? ` ${x.conclusion}` : ""}`, W - 2 * M), M, y);

  const H = doc.internal.pageSize.getHeight();
  doc.setFontSize(9); doc.setTextColor(...TINTA);
  doc.line(M, H - 50, M + 200, H - 50); doc.text(`Oficial de Protección Radiológica: ${x.opr}`, M, H - 38);
  doc.line(W - M - 200, H - 50, W - M, H - 50); doc.text("Jefe de la instalación", W - M - 200, H - 38);
  return doc.output("blob");
}
