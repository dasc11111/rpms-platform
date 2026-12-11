/**
 * Informes PDF del programa TECDOC‑602 (en el navegador, jsPDF).
 * informeRegistro: un control con sus mediciones, chequeos y firma.
 * informePeriodo: tabla de los controles filtrados, para auditoría/CCHEN.
 */
import { prueba as buscarPrueba, tipoEquipo, ESTADOS, fmt, type EquipoQC, type Campo } from "@/lib/qc-tecdoc";
import type { RegistroQC } from "@/lib/qc-tecdoc-db";

const s = (x: unknown) => String(x ?? "").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/‑/g, "-").replace(/[–—−]/g, "-")
  .replace(/→/g, "->").replace(/χ²/g, "chi2").replace(/σ/g, "sigma").replace(/Σ/g, "suma").replace(/·/g, "-").replace(/×/g, "x").replace(/÷/g, "/").replace(/±/g, "+/-");
const TEAL: [number, number, number] = [0, 116, 129];
const fechaCl = (x: string | null | undefined) => (x ? x.slice(0, 10).split("-").reverse().join("-") : "-");

async function base(titulo: string, subtitulo: string) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(s(titulo), 40, 30);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(s(subtitulo), 40, 48);
  doc.setTextColor(20, 30, 35);
  const finalY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  return { doc, autoTable, W, finalY };
}

function pie(doc: import("jspdf").jsPDF) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5); doc.setTextColor(110);
    doc.text(s(`Programa de control de calidad OIEA IAEA-TECDOC-602 · Generado por RPMS el ${new Date().toLocaleString("es-CL")} · Página ${i} de ${n}`), 40, doc.internal.pageSize.getHeight() - 20);
  }
}

function valorCampo(c: Campo, v: unknown): string {
  if (c.tipo === "serie") return (Array.isArray(v) ? v : []).filter((x) => x !== "" && x != null).join(" · ") || "-";
  if (c.tipo === "check") return Object.entries((v as Record<string, string>) ?? {}).map(([k, x]) => `${x === "si" ? "OK" : "OBS"} ${k}`).join("; ") || "-";
  if (c.tipo === "opcion") return v === "si" ? "Sí" : v === "no" ? "No" : "-";
  const t = v == null || v === "" ? "-" : String(v);
  return "unidad" in c && c.unidad && t !== "-" ? `${t} ${c.unidad}` : t;
}

export async function informeRegistro(r: RegistroQC, eq: EquipoQC | null): Promise<void> {
  const p = buscarPrueba(r.prueba);
  const { doc, autoTable, W, finalY } = await base(`Control de calidad: ${p?.nombre ?? r.prueba}`,
    `${eq?.nombre ?? ""} · ${tipoEquipo(eq?.tipo ?? "")?.nombre ?? ""} · TECDOC-602 ${p?.seccion ?? ""} · ${fechaCl(r.fecha)}`);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.setTextColor(r.estado === "cumple" ? 21 : r.estado === "no_cumple" ? 190 : 160, r.estado === "cumple" ? 128 : r.estado === "no_cumple" ? 18 : 98, r.estado === "cumple" ? 61 : r.estado === "no_cumple" ? 60 : 6);
  doc.text(s(`Resultado: ${ESTADOS[r.estado].label.toUpperCase()}`), W - 40, 84, { align: "right" });
  doc.setTextColor(20, 30, 35); doc.setFont("helvetica", "normal");

  autoTable(doc, {
    startY: 96, margin: { left: 40, right: 40 }, theme: "plain", styles: { fontSize: 9, cellPadding: 3 }, columnStyles: { 0: { fontStyle: "bold", cellWidth: 160 } },
    body: [
      ["Equipo", s([eq?.nombre, eq?.marca, eq?.modelo].filter(Boolean).join(" · "))],
      ["N° de serie / ubicación", s([eq?.serie, eq?.ubicacion].filter(Boolean).join(" · ") || "-")],
      ["Fecha y hora", s(`${fechaCl(r.fecha)} ${r.hora ?? ""}`)],
      ["Realizado por", s(r.operador ?? "-")],
      ["Objetivo", s(p?.objetivo ?? "")],
      ["Criterio de aceptación", s(p?.criterio ?? "")],
    ],
  });
  let y = finalY() + 12;
  doc.setFont("helvetica", "bold"); doc.text("Mediciones", 40, y); doc.setFont("helvetica", "normal");
  autoTable(doc, {
    startY: y + 6, margin: { left: 40, right: 40 }, head: [["Parámetro", "Valor"]], headStyles: { fillColor: TEAL }, styles: { fontSize: 9 },
    body: (p?.campos ?? []).map((c) => [s(c.label), s(valorCampo(c, r.valores[c.key]))]).concat((r.resultado?.derivados ?? []).map((d) => [s(d.label + " (calculado)"), s(`${fmt(d.valor, d.dec ?? 2)} ${d.unidad}`)])),
  });
  y = finalY() + 14;
  doc.setFont("helvetica", "bold"); doc.text("Evaluación", 40, y); doc.setFont("helvetica", "normal");
  autoTable(doc, {
    startY: y + 6, margin: { left: 40, right: 40 }, head: [["Chequeo", "Resultado", "Detalle"]], headStyles: { fillColor: TEAL }, styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 140 }, 1: { cellWidth: 80 } },
    body: (r.resultado?.chequeos ?? []).map((c) => [s(c.label), s(ESTADOS[c.estado].corto), s(c.detalle)]),
  });
  y = finalY() + 14;
  if (r.observaciones || r.accion) {
    autoTable(doc, {
      startY: y, margin: { left: 40, right: 40 }, theme: "plain", styles: { fontSize: 9, cellPadding: 3 }, columnStyles: { 0: { fontStyle: "bold", cellWidth: 160 } },
      body: [["Observaciones", s(r.observaciones ?? "-")], ["Acción correctiva", s(r.accion ?? "-")]],
    });
    y = finalY() + 10;
  }
  if (y > 720) { doc.addPage(); y = 60; }
  y += 40;
  doc.setDrawColor(120);
  doc.line(40, y, 240, y); doc.line(W - 240, y, W - 40, y);
  doc.setFontSize(8.5);
  doc.text("Responsable del control", 40, y + 12); doc.text("Físico médico / OPR", W - 240, y + 12);
  pie(doc);
  doc.save(`CC_${(eq?.nombre ?? "equipo").replace(/[^a-zA-Z0-9]+/g, "_")}_${r.prueba}_${r.fecha}.pdf`);
}

export async function informePeriodo(o: { registros: RegistroQC[]; equipos: EquipoQC[]; filtros: { equipo: string | null; prueba: string | null; desde: string | null }; hoy: string }): Promise<void> {
  const { doc, autoTable, finalY } = await base("Registro de controles de calidad",
    `Equipo: ${o.filtros.equipo ?? "todos"} · Prueba: ${o.filtros.prueba ?? "todas"} · Desde: ${fechaCl(o.filtros.desde)} · Emitido ${fechaCl(o.hoy)}`);
  const n = (e: string) => o.registros.filter((r) => r.estado === e).length;
  doc.setFontSize(9.5);
  doc.text(s(`${o.registros.length} controles · ${n("cumple")} cumplen · ${n("advertencia")} por investigar · ${n("no_cumple")} no cumplen · ${n("incompleto")} incompletos`), 40, 84);
  autoTable(doc, {
    startY: 96, margin: { left: 40, right: 40 }, headStyles: { fillColor: TEAL }, styles: { fontSize: 7.8, cellPadding: 2.5 },
    head: [["Fecha", "Equipo", "Prueba", "Valor", "Resultado", "Acción correctiva"]],
    columnStyles: { 0: { cellWidth: 52 }, 3: { cellWidth: 70, halign: "right" }, 4: { cellWidth: 62 } },
    body: o.registros.map((r) => {
      const p = buscarPrueba(r.prueba);
      const e = o.equipos.find((x) => x.id === r.equipo_id);
      return [fechaCl(r.fecha), s(e?.nombre ?? ""), s(`${p?.nombre ?? r.prueba} (${p?.seccion ?? ""})`),
        s(r.resultado?.principal?.valor != null ? `${fmt(r.resultado.principal.valor, 2)} ${r.resultado.principal.unidad}` : "-"),
        s(ESTADOS[r.estado].corto), s(r.accion ?? "")];
    }),
    didParseCell: (h) => {
      if (h.section !== "body" || h.column.index !== 4) return;
      const r = o.registros[h.row.index];
      if (r?.estado === "no_cumple") { h.cell.styles.textColor = [190, 18, 60]; h.cell.styles.fontStyle = "bold"; }
      if (r?.estado === "advertencia") h.cell.styles.textColor = [160, 98, 6];
    },
  });
  void finalY;
  pie(doc);
  doc.save(`Registro_CC_TECDOC602_${o.hoy}.pdf`);
}
