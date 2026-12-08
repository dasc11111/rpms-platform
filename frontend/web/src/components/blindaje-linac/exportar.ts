"use client";

import { esAltaEnergia, fmt, type DisenoLinac, type ResultadoDiseno } from "@/lib/blindaje-linac-wizard";
import { construirFilasResumen, PASOS_PROCESO } from "./pasos";

function nombreArchivo(d: DisenoLinac, ext: string) {
  const base = (d.general.nombre || "bunker-linac").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  const fecha = new Date().toISOString().slice(0, 10);
  return `registro-diseno-${base || "bunker"}-${fecha}.${ext}`;
}

function datosGenerales(d: DisenoLinac, r: ResultadoDiseno): (string | number)[][] {
  return [
    ["Diseño", d.general.nombre || "—"],
    ["Institución", d.general.institucion || "—"],
    ["Sala", d.general.sala || "—"],
    ["Acelerador", d.general.fabricanteModelo || "—"],
    ["Energía máxima", `${d.general.energiaMV} MV`],
    ["Eje de giro del gantry", d.general.ejeGiro === "norte_sur" ? "Norte–sur" : "Este–oeste"],
    ["Físico médico", d.general.fisicoMedico || "—"],
    ["Pacientes/día × días/semana × Gy/paciente", `${d.carga.pacientesDia ?? "—"} × ${d.carga.diasSemana ?? "—"} × ${d.carga.gyPorPaciente ?? "—"}`],
    ["Fracción IMRT / factor C_I", `${d.carga.fraccionIMRT ?? 0} / ${d.carga.factorIMRT ?? 1}`],
    ["W (Gy/semana)", r.carga ? fmt(r.carga.wGySemana) : "—"],
    ["W_L (Gy/semana)", r.carga ? fmt(r.carga.wlGySemana) : "—"],
  ];
}

function filasBarreras(d: DisenoLinac, r: ResultadoDiseno): (string | number)[][] {
  const filas: (string | number)[][] = [];
  for (const { barrera: b, r: x } of r.primarias) {
    filas.push([b.nombre, "Primaria", b.recinto, b.zona === "controlada" ? "Controlada" : "No controlada", fmt(b.factorT, 3), fmt(b.distanciaM), fmt(b.factorU, 3),
      x ? fmt(x.b, 3) : "—", x ? fmt(x.n) : "—", x ? fmt(x.espesorCm, 1) : "—", x ? fmt(x.anchoFranjaM) : "—", fmt(b.espesorProyectadoCm, 1)]);
  }
  for (const { barrera: b, r: x } of r.secundarias) {
    filas.push([b.nombre, "Secundaria", b.recinto, b.zona === "controlada" ? "Controlada" : "No controlada", fmt(b.factorT, 3), fmt(b.distanciaFugaM), "1",
      x ? `B_L ${fmt(x.bFuga, 3)}${x.bDispersion !== null ? ` / B_ps ${fmt(x.bDispersion, 3)}` : ""}` : "—", x ? fmt(x.nFuga) : "—", x ? fmt(x.espesorFinalCm, 1) : "—", "—", fmt(b.espesorProyectadoCm, 1)]);
  }
  return filas;
}

const CAB_BARRERAS = ["Barrera", "Tipo", "Recinto", "Zona", "T", "d (m)", "U", "B", "n (TVL)", "Espesor (cm)", "Franja (m)", "Proyectado (cm)"];
const CAB_LEV = ["Punto", "IDR (µSv/h)", "D0 (Gy/h)", "U", "T", "R_W (µSv/sem)", "R_W×T", "P (µSv/sem)", "Resultado"];

function filasLevantamiento(r: ResultadoDiseno): (string | number)[][] {
  return r.mediciones.map(({ m, r: x }) => [
    m.punto || "—", fmt(m.idrMicroSvH), fmt(m.d0GyH), fmt(m.factorU, 3), fmt(m.factorT, 3),
    x ? fmt(x.rwMicroSvSemana) : "—", x ? fmt(x.dosisSemanalMicroSv) : "—", fmt(m.pMicroSvSemana), x ? (x.adecuada ? "Adecuada" : "No adecuada") : "Pendiente",
  ]);
}

function filasPuerta(d: DisenoLinac, r: ResultadoDiseno): (string | number)[][] {
  const p = r.puerta;
  if (!d.laberinto.tieneLaberinto) return [["Sin laberinto"]];
  const f: (string | number)[][] = [
    ["Muro de la puerta", d.laberinto.ubicacionPuerta],
    ["Recinto detrás de la puerta", d.laberinto.recintoPuerta || "—"],
    ["Objetivo en la puerta (µSv/sem)", p ? fmt(p.objetivoSv * 1e6) : "—"],
    ["Dosis sin puerta (µSv/sem)", p ? fmt(p.hSinPuertaSv * 1e6) : "—"],
  ];
  if (p && esAltaEnergia(d.general.energiaMV)) {
    f.push(["Polietileno borado (cm)", fmt(p.espesorBPECm, 1)], ["Plomo (cm)", fmt(p.espesorPlomoCm, 1)]);
  } else if (p) {
    f.push(["n (TVL)", fmt(p.nPuerta)], ["Espesor (cm)", fmt(p.espesorPuertaCm, 2)]);
  }
  f.push(
    ["Ductos por barrera secundaria", d.laberinto.ductoPorBarreraSecundaria ? "Sí" : "No"],
    ["Ductos con ángulo o codos", d.laberinto.ductoConAnguloOCodos ? "Sí" : "No"],
    ["Ductos sobre techo del laberinto", d.laberinto.ductoSobreTechoLaberinto ? "Sí" : "No"],
  );
  return f;
}

export async function exportarExcel(d: DisenoLinac, r: ResultadoDiseno) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const resumen = construirFilasResumen(d, r);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Registro de diseño de búnker LINAC"], [], ...datosGenerales(d, r), [], ["Elemento", "Resultado", "Estado"], ...resumen.map((f) => [f.elemento, f.resultado, f.estado])]), "Resumen");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([CAB_BARRERAS, ...filasBarreras(d, r)]), "Barreras");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filasPuerta(d, r)), "Laberinto y puerta");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Fecha", d.levantamiento.fecha || "—"], ["Instrumentos", d.levantamiento.instrumentos || "—"], [], CAB_LEV, ...filasLevantamiento(r)]), "Levantamiento");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Etapa", "Cumplida"], ...PASOS_PROCESO.map((p, i) => [`${i + 1}. ${p.texto}`, d.proceso[p.clave] ? "Sí" : "No"]), [], ["Notas", d.notas || ""]]), "Proceso");
  XLSX.writeFile(wb, nombreArchivo(d, "xlsx"));
}

export async function exportarPdf(d: DisenoLinac, r: ResultadoDiseno) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const azul: [number, number, number] = [12, 110, 128];
  doc.setFontSize(14);
  doc.text("Registro de diseño de búnker LINAC", 14, 15);
  doc.setFontSize(9);
  doc.text(`Generado ${new Date().toLocaleString("es-CL")} · NCRP 151 (2005) / IAEA SRS 47 (2006)`, 14, 21);
  autoTable(doc, { startY: 26, head: [["Dato", "Valor"]], body: datosGenerales(d, r).map((x) => x.map(String)), styles: { fontSize: 8 }, headStyles: { fillColor: azul }, tableWidth: 140 });
  const y1 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  autoTable(doc, { startY: y1, head: [["Elemento", "Resultado", "Estado"]], body: construirFilasResumen(d, r).map((f) => [f.elemento, f.resultado, f.estado]), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  doc.addPage();
  doc.setFontSize(11);
  doc.text("Barreras", 14, 15);
  autoTable(doc, { startY: 19, head: [CAB_BARRERAS], body: filasBarreras(d, r).map((x) => x.map(String)), styles: { fontSize: 7 }, headStyles: { fillColor: azul } });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.text("Laberinto y puerta", 14, y);
  autoTable(doc, { startY: y + 4, body: filasPuerta(d, r).map((x) => x.map(String)), styles: { fontSize: 8 }, tableWidth: 140 });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  if (y > 170) { doc.addPage(); y = 15; }
  doc.text(`Levantamiento radiométrico${d.levantamiento.fecha ? ` (${d.levantamiento.fecha})` : ""}`, 14, y);
  autoTable(doc, { startY: y + 4, head: [CAB_LEV], body: filasLevantamiento(r).map((x) => x.map(String)), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  doc.addPage();
  doc.text("Proceso de diseño", 14, 15);
  autoTable(doc, { startY: 19, head: [["Etapa", "Cumplida"]], body: PASOS_PROCESO.map((p, i) => [`${i + 1}. ${p.texto}`, d.proceso[p.clave] ? "Sí" : "No"]), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  if (d.notas) {
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(`Notas: ${d.notas}`, 260), 14, y);
    y += 12;
  }
  doc.setFontSize(8);
  doc.text("Cálculo de apoyo. Una instalación real debe ser diseñada y verificada por un experto calificado y aprobada por la autoridad regulatoria.", 14, 200);
  doc.save(nombreArchivo(d, "pdf"));
}
