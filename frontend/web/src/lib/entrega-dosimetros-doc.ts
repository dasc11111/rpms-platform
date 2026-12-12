/**
 * Documento de entrega de dosímetros (servidor): PDF y Excel iguales a la
 * planilla del hospital "DOSIMETRO <SERVICIO> T4-2024.xlsx", hoja PRE LISTA:
 *
 *   Encabezado de página: <SERVICIO> (centrado, 20 pt)
 *   Fila 1: DOSIMETRIA TRIMESTRE 4-2024 | RECIBE DOSIMETRO | DEVUELVE DOSIMETRO
 *   Fila 2 (naranja FFC000): N° | NOMBRE | RUN | DV | FECHA DE ENTREGA DIA/MES/AÑO |
 *     N° DOSIMETRO QUE RECIBE | FIRMA RECIBE DOSIMETRO NUEVO |
 *     FECHA DE DEVOLUCION DIA/MES/AÑO | N° DOSIMETRO DEVUELTO | FIRMA DEVUELVE DOSIMETRO
 *   Pie de página: *NOTA 1) … 4) …
 *
 * Nombre, RUN, DV y N° de dosímetro vienen de la lista de envío; el resto
 * queda en blanco para completar a mano en la entrega y la devolución.
 */
import { tituloEntrega, type FilaEntrega } from "@/lib/entrega-dosimetros";
import type { Trimestre } from "@/lib/trimestres";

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

export const GRUPO_RECIBE = "RECIBE DOSIMETRO";
export const GRUPO_DEVUELVE = "DEVUELVE DOSIMETRO";

export const COLUMNAS_PLANILLA = [
  "N°",
  "NOMBRE",
  "RUN",
  "DV",
  "FECHA DE ENTREGA DIA/MES/AÑO",
  "N° DOSIMETRO QUE RECIBE",
  "FIRMA RECIBE DOSIMETRO NUEVO",
  "FECHA DE DEVOLUCION DIA/MES/AÑO",
  "N° DOSIMETRO DEVUELTO",
  "FIRMA DEVUELVE DOSIMETRO",
];

/** Anchos de columna de la planilla original (B a K, en caracteres de Excel). */
export const ANCHOS_PLANILLA = [4.57, 36.43, 10.86, 4.14, 17.86, 18, 19, 18, 16.43, 16.57];

export const NOTAS_PLANILLA = [
  "*NOTA",
  "1) Verificar que el dosímetro que usa cuenta con su nombre y Rut",
  "2) El dosímetro es personal e intransferible (no se presta)",
  "3) El dosímetro debe ser usado durante toda la jornada",
  "4) Recuerde devolver todos los dosimetros que haya usado",
];

const NARANJA: [number, number, number] = [255, 192, 0];
const NEGRO: [number, number, number] = [0, 0, 0];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = any;

/** Servicio en mayúsculas para el encabezado de página: "Angiógrafo Imagenología" → "ANGIÓGRAFO IMAGENOLOGÍA". */
const servicioMayus = (s: string) => s.toLocaleUpperCase("es-CL");

export async function generarEntregaPdf(d: DatosEntrega): Promise<ArrayBuffer> {
  return generarEntregasPdf([d]);
}

/**
 * Un solo PDF con la planilla de cada servicio: cada servicio parte en hoja
 * nueva y lleva su propio encabezado (nombre del servicio) y notas al pie.
 */
export async function generarEntregasPdf(lista: DatosEntrega[]): Promise<ArrayBuffer> {
  const { jsPDF } = await import("jspdf");
  await import("jspdf-autotable");
  const doc: Doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  lista.forEach((d, i) => {
    if (i > 0) doc.addPage();
    dibujarPlanilla(doc, d);
  });
  return doc.output("arraybuffer");
}

function dibujarPlanilla(doc: Doc, d: DatosEntrega) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  // Márgenes de la planilla: 0,25" a los lados, 0,75" arriba y abajo (encabezado/pie a 0,3").
  const ML = 18;
  const MT = 54;
  const MB = 70;
  const ancho = W - ML * 2;
  const total = ANCHOS_PLANILLA.reduce((a, b) => a + b, 0);
  const anchos = ANCHOS_PLANILLA.map((w) => (w / total) * ancho);

  const encabezadoYPie = () => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.text(servicioMayus(d.servicio), W / 2, 34, { align: "center" });
    doc.setFontSize(8);
    let y = H - MB + 16;
    for (const n of NOTAS_PLANILLA) {
      doc.text(n, ML, y);
      y += 10;
    }
  };

  const cuerpo = d.filas.map((f, i) => [String(i + 1), f.nombre, f.run, f.dv, "", f.dosimetro, "", "", "", ""]);

  doc.autoTable({
    startY: MT,
    margin: { left: ML, right: ML, top: MT, bottom: MB },
    head: [
      [
        { content: tituloEntrega(d.quarter, d.year), colSpan: 4, styles: { fontSize: 13, halign: "center" } },
        { content: GRUPO_RECIBE, colSpan: 3, styles: { fontSize: 12, halign: "center" } },
        { content: GRUPO_DEVUELVE, colSpan: 3, styles: { fontSize: 12, halign: "center" } },
      ],
      COLUMNAS_PLANILLA.map((c, i) => ({
        content: c,
        styles: { fillColor: NARANJA, halign: i === 0 ? "left" : "center", fontStyle: i >= 4 || i === 0 ? "bold" : "normal" },
      })),
    ],
    body: cuerpo,
    theme: "grid",
    showHead: "everyPage",
    styles: {
      font: "helvetica", fontSize: 8.5, textColor: NEGRO, lineColor: NEGRO, lineWidth: 0.5,
      cellPadding: { top: 3, bottom: 3, left: 3, right: 3 }, valign: "middle", minCellHeight: 23, overflow: "linebreak",
    },
    headStyles: { fillColor: [255, 255, 255], textColor: NEGRO, fontStyle: "bold", fontSize: 7.5, valign: "middle", minCellHeight: 18 },
    columnStyles: Object.fromEntries(anchos.map((w, i) => [i, {
      cellWidth: w,
      halign: i === 0 || i === 1 ? "left" : "center",
      fontStyle: i === 0 ? "bold" : "normal",
      fontSize: i === 1 ? 9 : 8.5,
    }])),
    didParseCell: (data: Doc) => {
      // Fila 2 del encabezado más alta (45 pt en la planilla)
      if (data.section === "head" && data.row.index === 1) data.cell.styles.minCellHeight = 34;
      // Bordes gruesos de los grupos de la fila 1
      if (data.section === "head" && data.row.index === 0) data.cell.styles.lineWidth = 1.4;
    },
    didDrawPage: () => encabezadoYPie(),
  });
}

/** Excel con el mismo formato de la planilla (hoja "PRE LISTA"). */
export async function generarEntregaXlsx(d: DatosEntrega): Promise<Buffer> {
  return generarEntregasXlsx([d]);
}

/** Nombre de hoja de Excel válido (máx. 31, sin []:*?/\\) y sin repetir. */
export function nombreHoja(servicio: string, usados: Set<string>): string {
  const base = servicioMayus(servicio).replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "PRE LISTA";
  let n = base;
  for (let i = 2; usados.has(n.toLowerCase()); i++) n = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  usados.add(n.toLowerCase());
  return n;
}

/** Excel: una hoja por servicio (con una sola entrega, la hoja se llama "PRE LISTA" como la planilla). */
export async function generarEntregasXlsx(lista: DatosEntrega[]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const usados = new Set<string>();
  for (const d of lista) agregarHoja(wb, d, lista.length === 1 ? "PRE LISTA" : nombreHoja(d.servicio, usados));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function agregarHoja(wb: any, d: DatosEntrega, nombre: string) {
  const ws = wb.addWorksheet(nombre, {
    pageSetup: {
      orientation: "landscape", paperSize: 9, scale: 77, fitToPage: false,
      margins: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
      printTitlesRow: "2:2",
    },
    headerFooter: {
      oddHeader: `&C&20${servicioMayus(d.servicio).replace(/&/g, "&&")}`,
      oddFooter: `&L&10${NOTAS_PLANILLA.join("\n")}`,
    },
  });

  ws.columns = [{ width: 4.57, hidden: true }, ...ANCHOS_PLANILLA.map((w) => ({ width: w }))];
  const fino = { style: "thin" as const, color: { argb: "FF000000" } };
  const grueso = { style: "thick" as const, color: { argb: "FF000000" } };
  const todos = { top: fino, left: fino, bottom: fino, right: fino };

  // Fila 1: título y grupos
  const r1 = ws.getRow(1);
  r1.height = 19.5;
  ws.mergeCells("B1:E1");
  ws.mergeCells("F1:H1");
  ws.mergeCells("I1:K1");
  ws.getCell("B1").value = tituloEntrega(d.quarter, d.year);
  ws.getCell("F1").value = GRUPO_RECIBE;
  ws.getCell("I1").value = GRUPO_DEVUELVE;
  for (const [c, sz] of [["B1", 18], ["F1", 16], ["I1", 16]] as const) {
    ws.getCell(c).font = { name: "Calibri", size: sz, bold: true };
    ws.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
  }
  for (const col of ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K"]) {
    ws.getCell(`${col}1`).border = { top: grueso, bottom: grueso, left: grueso, right: grueso };
  }

  // Fila 2: encabezados naranjos
  const r2 = ws.getRow(2);
  r2.height = 45;
  r2.values = ["DEPARTAMENTO", ...COLUMNAS_PLANILLA];
  r2.eachCell({ includeEmpty: true }, (cell: Doc, n: number) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC000" } };
    cell.font = { name: "Calibri", size: 11, bold: n === 2 || n >= 6 };
    cell.alignment = { horizontal: n === 2 ? "left" : "center", vertical: "middle", wrapText: true };
    cell.border = todos;
  });

  // Filas de personas
  const depto = `${d.institucion && d.institucion !== "Establecimiento de Salud" ? d.institucion : "Hosp. Dr. Hernán Henríquez Aravena"} - ${servicioMayus(d.servicio)}`;
  d.filas.forEach((f, i) => {
    const r = ws.getRow(3 + i);
    r.height = 30;
    r.values = [depto, i + 1, f.nombre, /^\d+$/.test(f.run) ? Number(f.run) : f.run, /^\d$/.test(f.dv) ? Number(f.dv) : f.dv, null, f.dosimetro, null, null, null, null];
    for (let c = 1; c <= 11; c++) {
      const cell = r.getCell(c);
      cell.font = { name: "Calibri", size: c === 2 || c === 7 ? 11 : 12, bold: c === 2 };
      cell.alignment = { horizontal: c <= 3 ? "left" : "center", vertical: "middle" };
      cell.border = todos;
    }
  });
}
