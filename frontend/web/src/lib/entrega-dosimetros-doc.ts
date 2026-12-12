/**
 * Documento de entrega de dosímetros (servidor): PDF y Excel con la misma
 * estructura de la planilla del hospital
 *   DOSIMETRIA T2-2023 MEDICINA NUCLEAR
 *   N° | NOMBRE | RUN | DV | FECHA DE ENTREGA | N° Dosímetro recibido | FIRMA |
 *   FECHA DE DEVOLUCIÓN | N° Dosímetro devuelto | FIRMA
 * Nombre, RUN, DV y N° de dosímetro recibido vienen de la lista de envío; el
 * resto queda en blanco para completar a mano en la entrega y la devolución.
 */
import { imagenDataUrl } from "@/lib/acta-alta-pdf";
import { etiquetaTipo, tituloEntrega, type FilaEntrega } from "@/lib/entrega-dosimetros";
import { TRIMESTRES, type Trimestre } from "@/lib/trimestres";

export interface DatosEntrega {
  servicio: string;
  year: number;
  quarter: Trimestre;
  mes?: number | null;
  cliente?: string | null;
  institucion?: string | null;
  filas: FilaEntrega[];
  /** Número correlativo guardado (si ya se guardó). */
  id?: number | null;
}

type RGB = [number, number, number];
const TINTA: RGB = [11, 43, 51];
const ACENTO: RGB = [0, 116, 129];
const GRIS: RGB = [96, 112, 120];
const LINEA: RGB = [150, 165, 172];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const COLUMNAS_PLANILLA = [
  "N°", "NOMBRE", "RUN", "DV", "TIPO", "FECHA DE ENTREGA\nDÍA/MES/AÑO", "N° DOSÍMETRO RECIBIDO", "FIRMA",
  "FECHA DE DEVOLUCIÓN\nDÍA/MES/AÑO", "N° DOSÍMETRO DEVUELTO", "FIRMA",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = any;

export async function generarEntregaPdf(d: DatosEntrega): Promise<ArrayBuffer> {
  const { jsPDF } = await import("jspdf");
  await import("jspdf-autotable");
  const doc: Doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 32;
  const t = TRIMESTRES[d.quarter];
  const tFill = hex(t.fill);
  const tOn = hex(t.onFill);
  const tSoft = hex(t.soft);
  const tInk = hex(t.ink);
  const titulo = tituloEntrega(d.servicio, d.quarter, d.year);
  const hospital = d.institucion && d.institucion !== "Establecimiento de Salud" ? d.institucion : "Hospital Dr. Hernán Henríquez Aravena";
  const logoPr = imagenDataUrl("assets/logo-proteccion-radiologica.png");

  const fuente = (size: number, estilo: "normal" | "bold" = "normal", c: RGB = TINTA) => {
    doc.setFont("helvetica", estilo);
    doc.setFontSize(size);
    doc.setTextColor(c[0], c[1], c[2]);
  };

  const encabezado = () => {
    let x = M;
    const y = M;
    if (logoPr) {
      const h = 30;
      doc.addImage(logoPr.data, logoPr.fmt, x, y - 4, h * logoPr.ratio, h);
      x += h * logoPr.ratio + 10;
    }
    fuente(10, "bold");
    doc.text(hospital, x, y + 7);
    fuente(8, "normal", GRIS);
    doc.text("Unidad de Protección Radiológica · Programa de dosimetría personal", x, y + 18);

    // Caja Servicio / Trimestre / Año (siempre visibles)
    const cajas: { l: string; v: string; w: number; trimestre?: boolean }[] = [
      { l: "SERVICIO", v: d.servicio, w: 190 },
      { l: "TRIMESTRE", v: `${t.codigo} · ${t.meses}`, w: 92, trimestre: true },
      { l: "AÑO", v: String(d.year), w: 56 },
    ];
    let cx = W - M - cajas.reduce((a, c) => a + c.w, 0);
    for (const c of cajas) {
      doc.setLineWidth(0.6);
      doc.setDrawColor(LINEA[0], LINEA[1], LINEA[2]);
      if (c.trimestre) {
        doc.setFillColor(tFill[0], tFill[1], tFill[2]);
        doc.rect(cx, y - 6, c.w, 34, "FD");
      } else doc.rect(cx, y - 6, c.w, 34);
      fuente(6.5, "normal", c.trimestre ? tOn : GRIS);
      doc.text(c.l, cx + 6, y + 3);
      fuente(c.v.length > 26 ? 8.5 : 10.5, "bold", c.trimestre ? tOn : TINTA);
      doc.text(doc.splitTextToSize(c.v, c.w - 12)[0], cx + 6, y + 19);
      cx += c.w;
    }

    doc.setDrawColor(ACENTO[0], ACENTO[1], ACENTO[2]);
    doc.setLineWidth(1.4);
    doc.line(M, y + 36, W - M, y + 36);

    // Título con el formato de la planilla
    fuente(13, "bold");
    doc.text(titulo, W / 2, y + 56, { align: "center" });
    fuente(8, "normal", GRIS);
    const sub = [
      "Registro de entrega y devolución de dosímetros personales",
      d.mes ? `lista de envío de ${MESES[d.mes - 1]} ${d.year}` : null,
      d.cliente ? d.cliente : null,
    ].filter(Boolean).join(" · ");
    doc.text(sub, W / 2, y + 68, { align: "center" });
  };

  const filas = d.filas.map((f, i) => [
    String(i + 1), f.nombre, f.run, f.dv, f.tipo ? `${f.tipo}` : "", "", f.dosimetro, "", "", "", "",
  ]);
  // Filas en blanco para personas que se agreguen a mano (mínimo 3, hasta llenar la hoja).
  const extra = Math.max(3, 14 - filas.length);
  for (let i = 0; i < extra; i++) filas.push([String(d.filas.length + i + 1), "", "", "", "", "", "", "", "", "", ""]);

  doc.autoTable({
    startY: M + 78,
    margin: { left: M, right: M, top: M + 78, bottom: 60 },
    head: [COLUMNAS_PLANILLA],
    body: filas,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 6, bottom: 6, left: 4, right: 4 }, lineColor: LINEA, lineWidth: 0.5, textColor: TINTA, valign: "middle", minCellHeight: 24 },
    headStyles: { fillColor: tSoft, textColor: tInk, fontStyle: "bold", fontSize: 7, halign: "center", minCellHeight: 28 },
    columnStyles: {
      0: { cellWidth: 22, halign: "center", textColor: GRIS },
      1: { cellWidth: 178, fontStyle: "bold" },
      2: { cellWidth: 56, halign: "right" },
      3: { cellWidth: 22, halign: "center" },
      4: { cellWidth: 30, halign: "center", fontSize: 7, textColor: GRIS },
      5: { cellWidth: 66 },
      6: { cellWidth: 82, halign: "center", font: "courier", fontStyle: "bold" },
      7: { cellWidth: 82 },
      8: { cellWidth: 66 },
      9: { cellWidth: 82 },
      10: { cellWidth: "auto" },
    },
    didDrawPage: () => encabezado(),
  });

  let y = doc.lastAutoTable.finalY + 14;
  const tipos = [...new Set(d.filas.map((f) => f.tipo).filter(Boolean))];
  const leyenda = tipos.length ? `Tipo: ${tipos.map((x) => `${x} = ${etiquetaTipo(x).toLowerCase()}`).join(" · ")}.  ` : "";
  if (y > H - 80) { doc.addPage(); y = M + 90; }
  fuente(7.5, "normal", GRIS);
  doc.text(
    `${leyenda}${d.filas.length} dosímetro${d.filas.length === 1 ? "" : "s"} de ${new Set(d.filas.map((f) => f.run)).size} persona${new Set(d.filas.map((f) => f.run)).size === 1 ? "" : "s"}. ` +
      "Al recibir, la persona verifica que el N° del dosímetro coincida, anota la fecha y firma. Al devolver, se registra la fecha, el N° devuelto y la firma.",
    M, y, { maxWidth: W - 2 * M },
  );

  // Pie: firmas de responsable y pie de página
  y += 40;
  if (y > H - 50) { doc.addPage(); y = M + 120; }
  doc.setDrawColor(LINEA[0], LINEA[1], LINEA[2]);
  doc.setLineWidth(0.6);
  const fw = 200;
  doc.line(M, y, M + fw, y);
  doc.line(W - M - fw, y, W - M, y);
  fuente(7.5, "normal", GRIS);
  doc.text("Entrega: nombre y firma (OPR / encargado del servicio)", M, y + 10);
  doc.text("Fecha de entrega al servicio", W - M - fw, y + 10);

  const total = doc.internal.getNumberOfPages();
  const generado = new Date().toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" });
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(201, 211, 216);
    doc.setLineWidth(0.5);
    doc.line(M, H - 26, W - M, H - 26);
    fuente(6.8, "normal", GRIS);
    doc.text(`${titulo}${d.id ? `  ·  Entrega N° ${d.id}` : ""}  ·  Generado por RPMS el ${generado}`, M, H - 16);
    doc.text(`Página ${i} de ${total}`, W - M, H - 16, { align: "right" });
  }
  return doc.output("arraybuffer");
}

/** Excel con las columnas de la planilla original (hoja "PRE LISTA"). */
export async function generarEntregaXlsx(d: DatosEntrega): Promise<Buffer> {
  const XLSX = await import("xlsx");
  const t = TRIMESTRES[d.quarter];
  const aoa: (string | number)[][] = [
    ["", tituloEntrega(d.servicio, d.quarter, d.year)],
    ["", `Servicio: ${d.servicio}`, "", "", "", `Trimestre: ${t.codigo} (${t.mesesLargo.toLowerCase()})`, "", `Año: ${d.year}`],
    ["DEPARTAMENTO", ...COLUMNAS_PLANILLA.map((c) => c.replace("\n", " "))],
    ...d.filas.map((f, i) => [
      `${d.institucion || "Hosp. Dr. Hernán Henríquez Aravena"} - ${d.servicio.toUpperCase()}`,
      i + 1, f.nombre, Number(f.run) || f.run, f.dv, f.tipo, "", f.dosimetro, "", "", "", "",
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [{ s: { r: 0, c: 1 }, e: { r: 0, c: 11 } }];
  ws["!cols"] = [4.6, 4.6, 36.4, 10.9, 4.1, 6, 17.9, 18, 19, 18, 15.4, 16.4].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PRE LISTA");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
