/**
 * Informe PDF de un control del activímetro (TECDOC‑602), generado en el
 * navegador a partir del mismo modelo que la vista previa en pantalla.
 */
import { armarInforme, type DatosInforme } from "@/lib/activimetro-informe";

export type DatosPdf = DatosInforme;

// Helvetica (WinAnsi) no tiene algunos signos: se reemplazan.
const s = (x: unknown) => String(x ?? "").replace(/Ā/g, "A prom").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/‑/g, "-").replace(/⁻¹/g, "^-1").replace(/·/g, "x").replace(/[–—]/g, "-").replace(/→/g, "->").replace(/−/g, "-");

export async function descargarPdfControl(d: DatosInforme): Promise<void> {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const inf = armarInforme(d);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const TEAL: [number, number, number] = [0, 116, 129];
  const finalY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(s(inf.titulo), M, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(s(inf.subtitulo + (d.borrador ? " · BORRADOR (no guardado)" : "")), M, 48);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(s(`Resultado: ${inf.resultado === "DENTRO" ? "DENTRO DE RANGO" : inf.resultado}`), W - M, 48, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(20, 30, 35);

  let y = 84;
  for (const sec of inf.secciones) {
    if (y > 740) { doc.addPage(); y = 50; }
    if (sec.titulo) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(s(sec.titulo), M, y); doc.setFont("helvetica", "normal"); y += 6;
    }
    if (sec.kv) {
      autoTable(doc, {
        startY: y, margin: { left: M, right: M }, theme: "plain", styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: "bold", cellWidth: 220 } }, body: sec.kv.map(([a, b]) => [s(a), s(b)]),
      });
      y = finalY() + 12;
    }
    if (sec.tabla) {
      const resaltar = new Set(sec.tabla.resaltar ?? []);
      autoTable(doc, {
        startY: y, margin: { left: M, right: M }, head: [sec.tabla.head.map(s)], body: sec.tabla.body.map((r) => r.map(s)),
        styles: { fontSize: 8.5, cellPadding: 3, halign: "right" }, headStyles: { fillColor: TEAL, halign: "center" },
        didParseCell: (h) => { if (h.section === "body" && resaltar.has(h.row.index)) { h.cell.styles.textColor = [190, 18, 60]; h.cell.styles.fontStyle = "bold"; } },
      });
      y = finalY() + 14;
    }
  }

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
  doc.save(inf.archivo);
}
