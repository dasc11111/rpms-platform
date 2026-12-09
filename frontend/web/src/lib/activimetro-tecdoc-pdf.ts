/**
 * Informe PDF de un control del activímetro (TECDOC‑602), generado en el navegador.
 */
import {
  NOMBRE_CONTROL, TOLERANCIAS, FRECUENCIAS, fmt, fmtFecha,
  calcularPrecision, calcularLinealidad, calcularGeometria,
  type EntradaPrecision, type EntradaLinealidad, type EntradaGeometria, type TipoControl,
} from "@/lib/activimetro-tecdoc";

export interface DatosPdf {
  tipo: TipoControl;
  fecha: string;
  responsable: string | null;
  observaciones: string | null;
  estado: string;
  entrada: Record<string, unknown>;
  equipo: { marca: string | null; modelo: string | null; serie: string | null; institucion: string | null; servicio: string } | null;
  fondo?: { lineaBase: number | null; variacion: number | null };
}

// Helvetica (WinAnsi) no tiene algunos signos: se reemplazan.
const s = (x: unknown) => String(x ?? "").replace(/Ā/g, "A prom").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/‑/g, "-").replace(/⁻¹/g, "^-1").replace(/·/g, "x").replace(/[–—]/g, "-");

export async function descargarPdfControl(d: DatosPdf): Promise<void> {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const TEAL: [number, number, number] = [0, 116, 129];

  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(s(`Control de calidad del activímetro — ${NOMBRE_CONTROL[d.tipo]}`), M, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(s(`OIEA TECDOC-602 · Anexo QA 08 · ${d.equipo?.institucion ?? ""} ${d.equipo?.servicio ?? ""}`.trim()), M, 48);
  doc.setTextColor(20, 30, 35);

  let y = 84;
  const kv = (rows: [string, string][]) => {
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "plain", styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 200 } }, body: rows.map(([a, b]) => [s(a), s(b)]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  };
  const tabla = (head: string[], body: string[][]) => {
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, head: [head.map(s)], body: body.map((r) => r.map(s)),
      styles: { fontSize: 8.5, cellPadding: 3, halign: "right" }, headStyles: { fillColor: TEAL, halign: "center" },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  };
  const titulo = (t: string) => { doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(s(t), M, y); doc.setFont("helvetica", "normal"); y += 6; };

  kv([
    ["Equipo", `${d.equipo?.marca ?? ""} ${d.equipo?.modelo ?? ""}`.trim() || "—"],
    ["N° de serie", d.equipo?.serie ?? "—"],
    ["Fecha del control", fmtFecha(d.fecha)],
    ["Responsable", d.responsable ?? "—"],
    ["Frecuencia recomendada", FRECUENCIAS[d.tipo].label],
  ]);

  if (d.tipo === "precision") {
    const e = d.entrada as unknown as EntradaPrecision;
    const r = calcularPrecision({ ...e, fecha_medicion: d.fecha });
    titulo("Datos de entrada");
    kv([
      ["Radionúclido de referencia", `${e.radionuclido}${e.certificado ? ` · certificado ${e.certificado}` : ""}`],
      ["Actividad certificada (A_cert)", `${fmt(e.actividad_cert, 4)} ${e.unidad_cert} al ${fmtFecha(e.fecha_cert)}`],
      ["Vida media", `${fmt(e.vida_media, 4)} ${e.unidad_vida_media}`],
      ["Lectura de fondo", `${fmt(e.fondo, 3)} ${e.unidad_lectura}`],
    ]);
    titulo("Lecturas sucesivas (misma geometría y radionúclido)");
    tabla(["N°", "Hora", "Lectura bruta", "Lectura neta", "Precisión_i (%)"],
      e.lecturas.map((l, i) => [String(i + 1), l.hora ?? "", fmt(l.valor, 3), fmt(r.netas[i], 3), fmt(r.precisiones[i], 3)]));
    titulo("Resultados");
    kv([
      ["Promedio de lecturas netas (Ā)", `${fmt(r.media, 3)} ${e.unidad_lectura}`],
      ["Desviación estándar (s)", fmt(r.desviacion, 4)],
      ["Coeficiente de variación", `${fmt(r.cv, 3)} %`],
      ["Máximo |Precisión_i|", `${fmt(r.maxPrecision, 3)} % (tolerancia ± ${TOLERANCIAS.precision} %)`],
      ["RESULTADO PRECISIÓN", r.resultadoPrecision],
      ["Días desde la certificación", fmt(r.diasTranscurridos, 0)],
      ["Vida media en días", fmt(r.vidaMediaDias, 2)],
      ["Actividad certificada corregida (C_corr)", `${fmt(r.actividadCorregida, 3)} ${e.unidad_lectura}`],
      ["Exactitud = 100·(Ā − C_corr)/C_corr", `${fmt(r.exactitud, 3)} % (tolerancia ± ${TOLERANCIAS.exactitud} %)`],
      ["RESULTADO EXACTITUD", r.resultadoExactitud],
    ]);
  } else if (d.tipo === "linealidad") {
    const e = d.entrada as unknown as EntradaLinealidad;
    const r = calcularLinealidad(e);
    titulo("Datos de entrada");
    kv([
      ["Radionúclido", `${e.radionuclido} · T½ nominal ${fmt(e.vida_media_h, 4)} h`],
      ["Actividad inicial (A0)", `${fmt(e.actividad_inicial, 3)} ${e.unidad} · inicio ${e.inicio.replace("T", " ")}`],
      ["Lectura de fondo", fmt(e.fondo, 3)],
    ]);
    tabla(["N°", "Fecha/hora", "t (h)", "Bruta", "Neta", "Teórica", "Desv. (%)"],
      e.lecturas.map((l, i) => { const f = r.filas[i]!; return [String(i + 1), l.fecha.replace("T", " "), fmt(f.t, 2), fmt(l.valor, 3), fmt(f.neta, 3), fmt(f.teorica, 3), fmt(f.desviacion, 2)]; }));
    kv([
      ["Máxima |desviación| vs teórica", `${fmt(r.maxDesviacion, 2)} % (tolerancia ± ${TOLERANCIAS.linealidad} %)`],
      ["Pendiente ln(neta) vs t", `${fmt(r.pendiente, 6)} h^-1`],
      ["Vida media medida", `${fmt(r.vidaMediaMedida, 3)} h (${fmt(r.difVidaMedia, 2)} % vs nominal)`],
      ["RESULTADO LINEALIDAD", r.resultado],
    ]);
  } else if (d.tipo === "geometria") {
    const e = d.entrada as unknown as EntradaGeometria;
    const r = calcularGeometria(e);
    kv([["Radionúclido / actividad nominal", `${e.radionuclido} · ${fmt(e.actividad_nominal, 3)} ${e.unidad}${e.contenedor ? ` · ${e.contenedor}` : ""}`]]);
    tabla(["N°", "Volumen (mL)", "Lectura", "Desv. vs referencia (%)", "Resultado"],
      r.filas.map((f, i) => [String(i + 1), fmt(f.volumen, 1), fmt(f.valor, 3), i === 0 ? "referencia" : fmt(f.desviacion, 2), i === 0 ? "—" : f.resultado]));
    kv([["Máxima |desviación|", `${fmt(r.maxDesviacion, 2)} % (tolerancia ± ${TOLERANCIAS.geometria} %)`], ["RESULTADO GEOMETRÍA/VOLUMEN", r.resultado]]);
  } else {
    kv([
      ["Lectura de fondo", `${fmt(Number(d.entrada.lectura), 3)} ${String(d.entrada.unidad ?? "")}`],
      ["Línea base (promedio primeras 4 lecturas)", fmt(d.fondo?.lineaBase, 3)],
      ["Variación vs línea base", `${fmt(d.fondo?.variacion, 1)} % (investigar si >= ${TOLERANCIAS.fondo} %)`],
      ["RESULTADO", d.estado],
    ]);
  }

  if (d.observaciones) kv([["Observaciones", d.observaciones]]);
  if (y > 700) { doc.addPage(); y = 60; }
  y += 30;
  doc.setDrawColor(120);
  doc.line(M, y, M + 200, y);
  doc.line(W - M - 200, y, W - M, y);
  doc.setFontSize(8.5);
  doc.text("Responsable del control", M, y + 12);
  doc.text("Físico médico / OPR", W - M - 200, y + 12);
  doc.setFontSize(7.5);
  doc.setTextColor(110);
  doc.text(s(`Generado por RPMS el ${new Date().toLocaleString("es-CL")}`), M, doc.internal.pageSize.getHeight() - 24);
  doc.save(`QA08_activimetro_${d.tipo}_${d.fecha}.pdf`);
}
