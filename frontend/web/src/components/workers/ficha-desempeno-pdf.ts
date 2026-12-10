/**
 * Ficha PDF de la autorización de desempeño de un trabajador: resumen de los
 * datos registrados en RPMS (leídos de la resolución o ingresados a mano),
 * con el estado de vigencia calculado a la fecha de generación.
 */
import { buildAuthSummary, AUTH_STATUS_LABEL, formatDaysRemaining } from "@/lib/authorization";
import { fmtFecha } from "@/lib/autorizacion-desempeno";

export interface FichaWorker {
  rut: string;
  name?: string | null;
  address?: string | null;
  authorization_number?: string | null;
  authorization_issue_date?: string | null;
  authorization_expiry_date?: string | null;
  authorization_categories?: string | null;
  authorization_kind?: string | null;
  authorization_entity?: string | null;
  authorization_validation?: string | null;
}

export interface FichaDoc {
  original_name: string;
  description?: string | null;
  uploaded_at?: string | null;
}

export async function descargarFichaDesempeno(w: FichaWorker, docs: FichaDoc[] = []) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const teal: [number, number, number] = [0, 116, 129];
  const s = buildAuthSummary({ rut: w.rut, name: w.name ?? "", authorization_number: w.authorization_number, authorization_expiry_date: w.authorization_expiry_date?.slice(0, 10) });

  doc.setFillColor(...teal);
  doc.rect(0, 0, 210, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text("Autorización de desempeño", 14, 11);
  doc.setFontSize(9);
  doc.text("D.S. N° 133/84 MINSAL · Hospital Dr. Hernán Henríquez Aravena", 14, 18);
  doc.setTextColor(0, 0, 0);

  doc.setFontSize(12);
  doc.text(w.name || w.rut, 14, 34);
  doc.setFontSize(9);
  doc.text(`RUN ${w.rut}`, 14, 40);

  const estado = `${AUTH_STATUS_LABEL[s.status]}${s.days !== null ? ` · ${formatDaysRemaining(s.days)}` : ""}`;
  const color: [number, number, number] = s.status === "vigente" ? [22, 128, 61] : s.status === "proxima_vencer" ? [180, 110, 0] : [185, 28, 28];
  doc.setFontSize(10);
  doc.setTextColor(...color);
  doc.text(`Estado: ${estado}`, 196, 34, { align: "right" });
  doc.setTextColor(0, 0, 0);

  const filas: [string, string][] = [
    ["N° de resolución", w.authorization_number || "—"],
    ["Fecha de resolución", fmtFecha(w.authorization_issue_date) || "—"],
    ["Vigente hasta", fmtFecha(w.authorization_expiry_date) || "—"],
    ["Categorías de instalación", w.authorization_categories ? `${w.authorization_categories} categoría` : "—"],
    ["Tipo de trámite", w.authorization_kind || "—"],
    ["Organismo que autoriza", w.authorization_entity || "—"],
    ["Validación electrónica", w.authorization_validation ? `${w.authorization_validation} (seremienlinea.minsal.cl)` : "—"],
    ["Domicilio registrado", w.address || "—"],
  ];
  autoTable(doc, {
    startY: 46,
    head: [["Dato", "Valor"]],
    body: filas,
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: teal },
    columnStyles: { 0: { cellWidth: 55, fontStyle: "bold" } },
  });

  if (docs.length) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    doc.setFontSize(10);
    doc.text("Resoluciones archivadas en RPMS", 14, y);
    autoTable(doc, {
      startY: y + 3,
      head: [["Archivo", "Descripción", "Cargado"]],
      body: docs.map((d, i) => [
        `${d.original_name}${i === 0 ? " (actual)" : ""}`,
        d.description ?? "",
        d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString("es-CL") : "",
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: teal },
    });
  }

  doc.setFontSize(7.5);
  doc.setTextColor(110, 110, 110);
  doc.text(
    `Generado por RPMS el ${new Date().toLocaleString("es-CL")}. Documento de apoyo: el documento oficial es la resolución emitida por la autoridad.`,
    14,
    287,
  );
  doc.save(`autorizacion-desempeno-${w.rut.replace(/[^0-9kK]/g, "")}.pdf`);
}
