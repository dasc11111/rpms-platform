"use client";

import { fmt } from "@/lib/blindaje-linac-wizard";
import {
  etiquetaMaterial,
  METODOS_TC,
  TIPOS_BRAQUI,
  TIPOS_SALA_MN,
  TIPOS_SALA_RX,
  type DisenoSala,
  type ResultadoSala,
} from "@/lib/blindaje-sala-wizard";
import { construirFilasResumenSala, PASOS_PROCESO_SALA } from "./pasos-sala";

export const TITULO_SALA: Record<DisenoSala["modalidad"], string> = {
  rx: "Registro de diseño de blindaje: sala de rayos X",
  mn: "Registro de diseño de blindaje: medicina nuclear PET",
  braqui: "Registro de diseño de blindaje: sala de braquiterapia",
};
const NORMA: Record<DisenoSala["modalidad"], string> = { rx: "NCRP 147 (2004)", mn: "AAPM TG-108 (2006)", braqui: "IAEA SRS 47 (2006) / NCRP 151 (2005)" };

function nombreArchivo(d: DisenoSala, ext: string) {
  const base = (d.general.nombre || "sala").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return `registro-diseno-${base || "sala"}-${new Date().toISOString().slice(0, 10)}.${ext}`;
}

function datosGenerales(d: DisenoSala, r: ResultadoSala): (string | number)[][] {
  const f: (string | number)[][] = [
    ["Diseño", d.general.nombre || "—"],
    ["Institución", d.general.institucion || "—"],
    ["Sala", d.general.sala || "—"],
    ["Equipo", d.general.equipo || "—"],
    ["Físico médico", d.general.fisicoMedico || "—"],
  ];
  if (d.modalidad === "rx") {
    f.push(["Tipo de sala", TIPOS_SALA_RX[d.rx.tipoSala].etiqueta]);
    if (d.rx.tipoSala === "tc") {
      f.push(["Método", METODOS_TC.find((m) => m.valor === d.rx.tc.metodo)?.etiqueta || d.rx.tc.metodo], ["Tensión", `${d.rx.tc.kvp} kVp`]);
      if (r.cargaTc?.k1SemanaMGy != null) f.push(["Kerma disperso semanal a 1 m (mGy·m²)", fmt(r.cargaTc.k1SemanaMGy, 3)]);
      if (r.cargaTc?.factorIsodosisSemana) f.push(["Factor semanal del mapa de isodosis", fmt(r.cargaTc.factorIsodosisSemana, 1)]);
      if (r.cargaTc) f.push(["Exámenes por semana", fmt(r.cargaTc.examenesSemana)]);
    } else {
      f.push(["Pacientes por semana (N)", fmt(d.rx.pacientesSemana)]);
    }
  } else if (d.modalidad === "mn" && (d.mn.tipoSala === "lab_i131" || d.mn.tipoSala === "desechos_i131")) {
    f.push(["Tipo de sala", TIPOS_SALA_MN[d.mn.tipoSala]], ["Radionúclido", "I-131 (T½ 8,02 d, Γ 0,071 µSv·m²/MBq·h)"], ["Actividad (mCi)", fmt(d.mn.actividadMCi)], ["Actividad (MBq)", fmt(d.mn.actividadMCi ? d.mn.actividadMCi * 37 : null, 0)]);
    if (d.mn.tipoSala === "lab_i131") f.push(["Operaciones por semana", fmt(d.mn.operacionesSemana)], ["Duración por operación (min)", fmt(d.mn.tiempoOperacionMin)]);
    else f.push(["Horas almacenada por semana", fmt(d.mn.horasSemana)], ["Decaimiento durante la semana", d.mn.decaimientoDesechos ? "Sí" : "No"]);
    if (r.cargaMn) f.push(["D × d² (µSv·m²/semana)", fmt(r.cargaMn.fuenteSemanal, 0)], ["Espesores", "n TVL × TVL (Pb 11 mm, hormigón 186 mm, acero 50,2 mm)"]);
  } else if (d.modalidad === "mn") {
    f.push(
      ["Tipo de sala", TIPOS_SALA_MN[d.mn.tipoSala]],
      ["Radionúclido", d.mn.nuclido],
      ["Actividad por paciente (MBq)", fmt(d.mn.actividadMBq)],
      ["Pacientes por semana", fmt(d.mn.pacientesSemana)],
      ["Tiempo de captación (min)", fmt(d.mn.tiempoCaptacionMin)],
    );
    if (d.mn.tipoSala === "imagen") f.push(["Duración del estudio (min)", fmt(d.mn.tiempoImagenMin)]);
    if (r.cargaMn) f.push(["D × d² (µSv·m²/semana)", fmt(r.cargaMn.fuenteSemanal, 0)], ["R_t", fmt(r.cargaMn.rt, 3)]);
  } else {
    f.push(
      ["Tipo", TIPOS_BRAQUI[d.braqui.tipo]],
      ["Fuente", d.braqui.nuclido],
      ["Actividad por tratamiento (GBq)", fmt(d.braqui.actividadGBq)],
      ["Actividad máxima expuesta (GBq)", fmt(d.braqui.actividadMaxGBq ?? d.braqui.actividadGBq)],
      ["Tiempo por tratamiento (h)", fmt(d.braqui.tiempoTratamientoH, 3)],
      ["Tratamientos por semana", fmt(d.braqui.tratamientosSemana)],
    );
    if (r.cargaBraqui) f.push(["W (µGy·m²/semana)", fmt(r.cargaBraqui.wUGyM2Semana, 0)], ["D₀ (µGy·m²/h)", fmt(r.cargaBraqui.d0UGyM2H, 0)]);
  }
  return f;
}

function cabecera(d: DisenoSala): string[] {
  if (d.modalidad === "rx") return ["Barrera", "Recinto", "Zona", "T", "d (m)", "Primaria", "K sin blindaje (mGy/sem)", "B", "Material", "Espesor (mm)", "Proyectado (mm)"];
  if (d.modalidad === "mn") return ["Barrera", "Recinto", "Zona", "T", "d (m)", "Dosis sin blindaje (µSv/sem)", "B", "Plomo (mm)", "Hormigón (cm)", "Acero (cm)", "Material", "Espesor (mm)", "Proyectado (mm)"];
  return ["Barrera", "Recinto", "Zona", "T", "d (m)", "B semanal", "B instantánea", "B", "n (TVL)", "Material", "Espesor (mm)", "Proyectado (mm)"];
}

function filasBarreras(d: DisenoSala, r: ResultadoSala): string[][] {
  return r.barreras.map(({ barrera: b, rx, mn, braqui, espesorMm }) => {
    const comun = [b.nombre, b.recinto || "—", b.zona === "controlada" ? "Controlada" : "No controlada", fmt(b.factorT, 3), fmt(b.distanciaM)];
    if (d.modalidad === "rx") {
      const k = rx ? (rx.primaria ? `${fmt(rx.secundaria.kermaSinBlindajeMGy, 3)} / P ${fmt(rx.primaria.kermaSinBlindajeMGy, 3)}` : fmt(rx.secundaria.kermaSinBlindajeMGy, 3)) : "—";
      const bb = rx ? (rx.primaria ? `${fmt(rx.secundaria.b, 3)} / P ${fmt(rx.primaria.b, 3)}` : fmt(rx.secundaria.b, 3)) : "—";
      return [...comun, b.primaria ? "Sí" : "No", k, bb, etiquetaMaterial(b.material), fmt(espesorMm, 2), fmt(b.espesorProyectadoMm)];
    }
    if (d.modalidad === "mn") {
      return [...comun, mn ? fmt(mn.dosisSinBlindajeUSv, 1) : "—", mn ? fmt(mn.b, 3) : "—", mn ? fmt(mn.plomoMm, 1) : "—", mn ? fmt(mn.hormigonCm, 1) : "—", mn ? fmt(mn.hierroCm, 1) : "—", etiquetaMaterial(b.material), fmt(espesorMm, 1), fmt(b.espesorProyectadoMm)];
    }
    return [...comun, braqui ? fmt(braqui.bSemanal, 3) : "—", braqui ? fmt(braqui.bIdr, 3) : "—", braqui ? fmt(braqui.b, 3) : "—", braqui ? fmt(braqui.nTvl, 2) : "—", etiquetaMaterial(b.material), fmt(espesorMm, 0), fmt(b.espesorProyectadoMm)];
  });
}

function filasProtocolosTc(d: DisenoSala, r: ResultadoSala): string[][] | null {
  if (d.modalidad !== "rx" || d.rx.tipoSala !== "tc") return null;
  if (d.rx.tc.metodo === "isodosis") {
    return [["Distancia (m)", "Kerma del mapa (µGy/rotación)"], ...d.rx.tc.isodosis.puntos.map((p) => [fmt(p.distanciaM), fmt(p.kermaUGy)])];
  }
  return [
    ["Protocolo", "Región", "Exámenes/sem", "Fracción contraste", "CTDI_vol (mGy)", "DLP (mGy·cm)", "K¹ por examen (mGy)", "K¹ semanal (mGy·m²)"],
    ...(r.cargaTc?.protocolos ?? []).map((p) => [
      p.protocolo.nombre, p.protocolo.region, fmt(p.protocolo.examenesSemana), fmt(p.protocolo.fraccionContraste, 2), fmt(p.ctdiVol), fmt(p.dlp, 0), fmt(p.k1PorExamen, 4), fmt(p.k1Semana, 3),
    ]),
  ];
}

const unidadMedicion = (d: DisenoSala) => (d.modalidad === "rx" ? "µGy/sem" : "µSv/sem");

function filasVerificacion(d: DisenoSala, r: ResultadoSala): string[][] {
  return r.mediciones.map(({ m, r: x }) => [
    m.punto || "—",
    d.barreras.find((b) => b.id === m.barreraId)?.nombre || "—",
    fmt(m.medidoSemana),
    x ? fmt(x.objetivo) : "—",
    x ? (x.adecuada ? "Adecuada" : "No adecuada") : "Pendiente",
  ]);
}

export async function exportarExcelSala(d: DisenoSala, r: ResultadoSala) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const resumen = construirFilasResumenSala(d, r);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[TITULO_SALA[d.modalidad]], [], ...datosGenerales(d, r), [], ["Elemento", "Resultado", "Estado"], ...resumen.map((f) => [f.elemento, f.resultado, f.estado])]), "Resumen");
  const tc = filasProtocolosTc(d, r);
  if (tc) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tc), d.rx.tc.metodo === "isodosis" ? "Mapa de isodosis" : "Protocolos TC");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cabecera(d), ...filasBarreras(d, r)]), "Barreras");
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([["Fecha", d.verificacion.fecha || "—"], ["Instrumentos", d.verificacion.instrumentos || "—"], [], ["Punto", "Barrera", `Medido (${unidadMedicion(d)})`, `P/T (${unidadMedicion(d)})`, "Resultado"], ...filasVerificacion(d, r)]),
    "Verificación",
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Etapa", "Cumplida"], ...PASOS_PROCESO_SALA.map((p, i) => [`${i + 1}. ${p.texto}`, d.proceso[p.clave] ? "Sí" : "No"]), [], ["Notas", d.notas || ""]]), "Proceso");
  XLSX.writeFile(wb, nombreArchivo(d, "xlsx"));
}

export async function exportarPdfSala(d: DisenoSala, r: ResultadoSala) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const azul: [number, number, number] = [12, 110, 128];
  const finY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  // jsPDF con fuentes estándar no tiene subíndices ni algunos símbolos.
  const limpio = (t: string) => t.replace(/₁₀₀/g, "100").replace(/₀/g, "0").replace(/¹/g, "1").replace(/²/g, "2").replace(/≤/g, "<=").replace(/µ/g, "u");
  const filas = (x: (string | number)[][]) => x.map((f) => f.map((c) => limpio(String(c))));
  doc.setFontSize(14);
  doc.text(limpio(TITULO_SALA[d.modalidad]), 14, 15);
  doc.setFontSize(9);
  doc.text(`Generado ${new Date().toLocaleString("es-CL")} · ${NORMA[d.modalidad]}`, 14, 21);
  autoTable(doc, { startY: 26, head: [["Dato", "Valor"]], body: filas(datosGenerales(d, r)), styles: { fontSize: 8 }, headStyles: { fillColor: azul }, tableWidth: 150 });
  autoTable(doc, { startY: finY() + 6, head: [["Elemento", "Resultado", "Estado"]], body: filas(construirFilasResumenSala(d, r).map((f) => [f.elemento, f.resultado, f.estado])), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  doc.addPage();
  doc.setFontSize(11);
  let y = 15;
  const tc = filasProtocolosTc(d, r);
  if (tc) {
    doc.text(d.rx.tc.metodo === "isodosis" ? "Mapa de isodosis" : "Protocolos de tomografía", 14, y);
    autoTable(doc, { startY: y + 4, head: [filas([tc[0]!])[0]!], body: filas(tc.slice(1)), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
    y = finY() + 8;
  }
  doc.text("Barreras", 14, y);
  autoTable(doc, { startY: y + 4, head: [filas([cabecera(d)])[0]!], body: filas(filasBarreras(d, r)), styles: { fontSize: 7 }, headStyles: { fillColor: azul } });
  y = finY() + 8;
  if (y > 170) { doc.addPage(); y = 15; }
  doc.text(`Verificación${d.verificacion.fecha ? ` (${d.verificacion.fecha})` : ""}`, 14, y);
  autoTable(doc, { startY: y + 4, head: [filas([["Punto", "Barrera", `Medido (${unidadMedicion(d)})`, `P/T (${unidadMedicion(d)})`, "Resultado"]])[0]!], body: filas(filasVerificacion(d, r)), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  doc.addPage();
  doc.text("Proceso de diseño", 14, 15);
  autoTable(doc, { startY: 19, head: [["Etapa", "Cumplida"]], body: PASOS_PROCESO_SALA.map((p, i) => [`${i + 1}. ${p.texto}`, d.proceso[p.clave] ? "Sí" : "No"]), styles: { fontSize: 8 }, headStyles: { fillColor: azul } });
  y = finY() + 8;
  if (d.notas) {
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(limpio(`Notas: ${d.notas}`), 260), 14, y);
  }
  doc.setFontSize(8);
  doc.text("Cálculo de apoyo. Una instalación real debe ser diseñada y verificada por un experto calificado y aprobada por la autoridad regulatoria.", 14, 200);
  doc.save(nombreArchivo(d, "pdf"));
}
