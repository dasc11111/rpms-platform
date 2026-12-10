import fs from "fs";
import path from "path";
import {
  ACTA_FIRMA_NOMBRE,
  ACTA_FIRMA_CARGO,
  ACTA_FIRMA_LICENCIAS,
  ACTA_REFERENCIA_NORMATIVA,
  ACTA_PUNTOS_INTERES,
  type ActaPuntoMedicion,
} from "@/lib/waste";
import {
  LIMITE_CONTROLADA_BQ_CM2, LIMITE_PUBLICA_BQ_CM2,
  calibracionVigente, detectorDe, eficienciaTotal, remanenteMci,
} from "@/lib/alta-habitacion";
import {
  COLOR_ESTADO, PLANO, PLANO_ALTO, PLANO_ANCHO, PLANO_MARGEN, PLANO_PUNTOS, PLANO_ROTULOS, aspasTrebol, diasAislamiento, estadoPunto, numeroActa,
  type EstadoPunto, type Rect,
} from "@/lib/alta-habitacion-plano";
import type { InstitutionInfo } from "@/lib/institution-settings";

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

type RGB = [number, number, number];
const TINTA: RGB = [11, 43, 51]; // petróleo (sidebar RPMS)
const ACENTO: RGB = [0, 116, 129]; // teal RPMS
const GRIS: RGB = [96, 112, 120];
const LINEA: RGB = [201, 211, 216];
const FONDO: RGB = [243, 246, 247];

function fechaLarga(v: unknown): string {
  const s = String(v ?? "").slice(0, 10);
  const d = new Date(`${s}T12:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
function fechaCorta(v: unknown): string {
  const s = String(v ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("-") : s || "—";
}
const num = (v: unknown, d = 1) => {
  const x = v === null || v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(x) ? x.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";
};

/** Imagen de public/ como data URL, con su formato real y su proporción ancho/alto. */
function imagenDataUrl(rel: string): { data: string; fmt: "PNG" | "JPEG"; ratio: number } | null {
  try {
    const buf = fs.readFileSync(path.join(process.cwd(), "public", rel));
    const jpeg = buf[0] === 0xff && buf[1] === 0xd8;
    let ratio = 3;
    if (!jpeg && buf.length > 24) ratio = buf.readUInt32BE(16) / buf.readUInt32BE(20);
    if (jpeg) {
      // Recorre los segmentos hasta el SOFn para leer el tamaño.
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1]!;
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          ratio = buf.readUInt16BE(i + 7) / buf.readUInt16BE(i + 5);
          break;
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    if (!Number.isFinite(ratio) || ratio <= 0) ratio = 3;
    return { data: `data:image/${jpeg ? "jpeg" : "png"};base64,${buf.toString("base64")}`, fmt: jpeg ? "JPEG" : "PNG", ratio };
  } catch {
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = any;

/**
 * Acta oficial "ACTA ENTREGA DE SALA / AISLAMIENTO DE PACIENTE CON I 131".
 *
 * Mantiene la estructura del documento original (párrafos de encabezado, tabla
 * PUNTO / ACTIVIDAD / DOSIS / OBSERVACIONES, tabla de niveles de referencia,
 * referencia ICRP 57 y pie de firma del OPR) y la presenta como documento
 * controlado: N° de acta, identificación del paciente y la sala, dictamen,
 * croquis de la habitación con los puntos numerados, instrumento y método
 * (ISO 7503‑1) y bloque de recepción de la sala.
 *
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function generarActaAltaPdf(record: Record<string, any>, inst: InstitutionInfo): Promise<{ pdf: ArrayBuffer; nActa: string }> {
  // Puntos en el orden del modelo, con su número de croquis.
  const guardados: ActaPuntoMedicion[] = Array.isArray(record.puntos_medicion) ? record.puntos_medicion : [];
  const puntos = ACTA_PUNTOS_INTERES.map((def, i) => {
    const p = guardados.find((x) => x.key === def.key);
    const limite = p?.limite_bq_cm2 ?? (def.categoria === "publica_ropa_basura" ? LIMITE_PUBLICA_BQ_CM2 : LIMITE_CONTROLADA_BQ_CM2);
    const medido = p != null && p.cps != null;
    const bq = medido ? Number(p!.actividad_bq_cm2 ?? 0) : null;
    const contaminado = medido ? p!.observacion === "Contaminado" : null;
    return {
      n: i + 1, def, p, limite, bq, contaminado,
      estado: estadoPunto({ bqCm2: bq, contaminado, bajoLd: p?.bajo_ld }) as EstadoPunto,
    };
  });
  // Actas antiguas: puntos con claves distintas a las del modelo.
  for (const p of guardados) {
    if (!puntos.some((x) => x.def.key === p.key)) {
      const bq = Number(p.actividad_bq_cm2 ?? 0);
      const contaminado = p.observacion === "Contaminado";
      puntos.push({
        n: puntos.length + 1, def: { key: p.key, label: p.label, categoria: p.categoria }, p,
        limite: p.limite_bq_cm2 ?? (p.categoria === "publica_ropa_basura" ? LIMITE_PUBLICA_BQ_CM2 : LIMITE_CONTROLADA_BQ_CM2),
        bq, contaminado, estado: estadoPunto({ bqCm2: bq, contaminado, bajoLd: p.bajo_ld }),
      });
    }
  }
  const medidos = puntos.filter((x) => x.estado !== "sin_medir");
  const contaminados = medidos.filter((x) => x.contaminado);
  const apta = medidos.length > 0 && contaminados.length === 0;
  const maxBq = medidos.reduce<number | null>((m, x) => (x.bq != null && (m == null || x.bq > m) ? x.bq : m), null);
  const usvs = puntos.map((x) => x.p?.tasa_dosis_usv_h).filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number);
  const maxUsv = usvs.length ? Math.max(...usvs) : null;
  const ld = guardados.find((p) => p.mda_bq_cm2 != null)?.mda_bq_cm2 ?? null;
  const det = detectorDe(record.detector);
  const cal = calibracionVigente(det.fechaCalibracion, new Date(`${String(record.release_date).slice(0, 10)}T12:00:00`));
  const eps = eficienciaTotal(det);
  const dias = diasAislamiento(record.admission_date, record.release_date);
  const rem = remanenteMci(record.actividad_administrada != null ? Number(record.actividad_administrada) : null,
    String(record.admission_date ?? "").slice(0, 10), String(record.release_date ?? "").slice(0, 10));
  const nActa = numeroActa(record.id, record.release_date);

  const { jsPDF } = await import("jspdf");
  await import("jspdf-autotable");
  const doc: Doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const CW = W - M * 2;
  const PIE = 40; // reservado al pie de página
  let y = M;

  const color = (c: RGB, tipo: "text" | "draw" | "fill") => {
    if (tipo === "text") doc.setTextColor(c[0], c[1], c[2]);
    else if (tipo === "draw") doc.setDrawColor(c[0], c[1], c[2]);
    else doc.setFillColor(c[0], c[1], c[2]);
  };
  const fuente = (size: number, estilo: "normal" | "bold" = "normal", c: RGB = TINTA) => {
    doc.setFont("helvetica", estilo);
    doc.setFontSize(size);
    color(c, "text");
  };
  const asegurar = (alto: number) => {
    if (y + alto > H - PIE) {
      doc.addPage();
      y = M;
    }
  };
  const tituloSeccion = (n: number, t: string) => {
    asegurar(40);
    fuente(10.5, "bold", ACENTO);
    doc.text(`${n}`, M, y);
    fuente(10.5, "bold", TINTA);
    doc.text(t, M + 14, y);
    color(LINEA, "draw");
    doc.setLineWidth(0.5);
    doc.line(M + 14 + doc.getTextWidth(t) + 8, y - 3.5, W - M, y - 3.5);
    y += 12;
  };

  // ── Encabezado institucional y control del documento ──────────────────────
  // Esquina superior izquierda: logo del hospital (public/assets/logo-hhha.*);
  // a continuación, el logo de la Unidad de Protección Radiológica.
  const logoHospital = imagenDataUrl("assets/logo-hhha.png") ?? imagenDataUrl("assets/logo-hhha.jpg");
  const logoPr = imagenDataUrl("assets/logo-proteccion-radiologica.png");
  let xTxt = M;
  if (logoHospital) {
    const h = 42;
    const w = Math.min(110, h * logoHospital.ratio);
    doc.addImage(logoHospital.data, logoHospital.fmt, M, y - 8, w, w / logoHospital.ratio);
    xTxt = M + w + 12;
  }
  if (logoPr) {
    const h = logoHospital ? 24 : 32;
    doc.addImage(logoPr.data, logoPr.fmt, xTxt, y - 4 + (logoHospital ? 4 : 0), h * logoPr.ratio, h);
    xTxt += h * logoPr.ratio + 12;
  }
  fuente(10, "bold");
  doc.text(inst.name && inst.name !== "Establecimiento de Salud" ? inst.name : "Hospital Dr. Hernán Henríquez Aravena", xTxt, y + 8);
  fuente(8, "normal", GRIS);
  doc.text("Unidad de Protección Radiológica", xTxt, y + 19);
  doc.text("Medicina Nuclear, terapia con radioyodo", xTxt, y + 29);

  const cajaW = 150;
  const cajaX = W - M - cajaW;
  color(LINEA, "draw");
  doc.setLineWidth(0.6);
  doc.rect(cajaX, y - 6, cajaW, 44);
  doc.line(cajaX, y + 12, cajaX + cajaW, y + 12);
  fuente(7, "normal", GRIS);
  doc.text("Acta N°", cajaX + 8, y + 3);
  fuente(10, "bold", ACENTO);
  doc.text(nActa, cajaX + cajaW - 8, y + 4, { align: "right" });
  fuente(7, "normal", GRIS);
  doc.text("Código", cajaX + 8, y + 22);
  doc.text("Fecha de emisión", cajaX + 8, y + 33);
  fuente(7.5, "bold");
  doc.text("RPMS-MN-AH-01 rev. 2", cajaX + cajaW - 8, y + 22, { align: "right" });
  doc.text(fechaCorta(record.release_date), cajaX + cajaW - 8, y + 33, { align: "right" });
  y += 50;
  color(ACENTO, "draw");
  doc.setLineWidth(1.6);
  doc.line(M, y, W - M, y);
  y += 26;

  // ── Título y dictamen ─────────────────────────────────────────────────────
  fuente(17, "bold");
  doc.text("Acta entrega de sala", M, y);
  fuente(11, "normal", ACENTO);
  doc.text("Aislamiento de paciente con I-131", M, y + 16);

  const sello: RGB = !medidos.length ? COLOR_ESTADO.sin_medir : apta ? ACENTO : COLOR_ESTADO.contaminado;
  const selloW = 190;
  const selloX = W - M - selloW;
  color(sello, "draw");
  doc.setLineWidth(1.4);
  doc.roundedRect(selloX, y - 16, selloW, 38, 3, 3);
  fuente(10.5, "bold", sello);
  doc.text(!medidos.length ? "SIN MEDICIONES" : apta ? "SALA APTA PARA LIBERACIÓN" : "REQUIERE DESCONTAMINACIÓN", selloX + selloW / 2, y - 1, { align: "center" });
  fuente(7.5, "normal", GRIS);
  doc.text(
    !medidos.length ? "Registre los puntos de medición" : apta
      ? `${medidos.length} de ${medidos.length} puntos bajo el nivel de referencia`
      : `${contaminados.length} de ${medidos.length} puntos sobre el nivel de referencia`,
    selloX + selloW / 2, y + 11, { align: "center" },
  );
  y += 34;

  // ── Ficha de identificación ───────────────────────────────────────────────
  type Celda = { l: string; v: string; span?: number };
  const filas: Celda[][] = [
    [{ l: "Paciente", v: String(record.paciente_nombre ?? "—"), span: 2 }, { l: "RUN", v: String(record.paciente_run ?? "—") }, { l: "Ficha clínica", v: String(record.ficha_clinica ?? "—") }],
    [{ l: "Servicio", v: String(record.service ?? "—") }, { l: "Sala / habitación", v: `${record.sala ?? ""}${record.room_number ? ` ${record.room_number}` : ""}`.trim() || "—" },
      { l: "Ubicación", v: String(record.ubicacion ?? "—") }, { l: "Fecha de liberación", v: fechaCorta(record.release_date) }],
    [{ l: "Radionúclido", v: String(record.radionuclide_code ?? "I-131") }, { l: "Actividad administrada", v: record.actividad_administrada != null ? `${num(record.actividad_administrada, 1)} mCi` : "—" },
      { l: "Administración", v: record.admission_date ? `${fechaCorta(record.admission_date)}${dias != null ? `  (${dias} d)` : ""}` : "—" },
      { l: "Remanente físico estimado", v: rem != null ? `${num(rem, 1)} mCi` : "—" }],
  ];
  const colW = CW / 4;
  const filaH = 26;
  color(FONDO, "fill");
  color(LINEA, "draw");
  doc.setLineWidth(0.5);
  doc.rect(M, y, CW, filaH * filas.length, "FD");
  filas.forEach((fila, fi) => {
    let cx = M;
    const fy = y + fi * filaH;
    if (fi > 0) doc.line(M, fy, W - M, fy);
    fila.forEach((c, ci) => {
      const w = colW * (c.span ?? 1);
      if (ci > 0) doc.line(cx, fy, cx, fy + filaH);
      fuente(6.8, "normal", GRIS);
      doc.text(c.l, cx + 6, fy + 9);
      fuente(8.8, "bold");
      const v = doc.splitTextToSize(c.v, w - 12)[0] ?? "";
      doc.text(v, cx + 6, fy + 20);
      cx += w;
    });
  });
  y += filaH * filas.length + 18;

  // ── Párrafos del documento original ───────────────────────────────────────
  fuente(9.5, "normal");
  const salaTxt = `${record.sala}${record.room_number ? " " + record.room_number : ""}`;
  const p1 = `Con fecha ${fechaLarga(record.release_date)}, se informa procedimiento realizado para verificar contaminación post ` +
    `hospitalización de la sala ${salaTxt} del Servicio ${record.service}${record.ubicacion ? `, ubicado en ${record.ubicacion}` : ""}.`;
  const p2 = `La evaluación fue realizada por Tecnólogo Médico Diego Solís, Oficial de Protección Radiológica del establecimiento, encontrando los siguientes niveles:`;
  for (const p of [p1, p2]) {
    const l = doc.splitTextToSize(p, CW);
    doc.text(l, M, y, { lineHeightFactor: 1.35 });
    y += l.length * 12.8 + 5;
  }
  y += 10;

  // ── 1. Plano de la sala y puntos medidos ─────────────────────────────────
  tituloSeccion(1, "Plano de la sala y puntos medidos");
  const esc = 1.12;
  const MG = PLANO_MARGEN;
  const planoW = (PLANO_ANCHO + MG.izq + MG.der) * esc;
  const planoH = (PLANO_ALTO + MG.sup + MG.inf) * esc;
  asegurar(planoH + 6);
  const px = M;
  const py = y;
  const X = (v: number) => px + (v + MG.izq) * esc;
  const Y = (v: number) => py + (v + MG.sup) * esc;
  const S = (v: number) => v * esc;
  const caja = (r: Rect, relleno: RGB | null, borde: RGB, ancho = 0.6, radio = 0) => {
    color(borde, "draw");
    doc.setLineWidth(ancho);
    if (relleno) color(relleno, "fill");
    const st = relleno ? "FD" : "S";
    if (radio) doc.roundedRect(X(r.x), Y(r.y), S(r.w), S(r.h), radio, radio, st);
    else doc.rect(X(r.x), Y(r.y), S(r.w), S(r.h), st);
  };
  const linea = (x1: number, y1: number, x2: number, y2: number) => doc.line(X(x1), Y(y1), X(x2), Y(y2));
  const arco = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + ((a1 - a0) * i) / n;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / n;
      linea(cx + r * Math.cos(t0), cy + r * Math.sin(t0), cx + r * Math.cos(t1), cy + r * Math.sin(t1));
    }
  };
  const PW = PLANO_ANCHO;
  const PH = PLANO_ALTO;
  const { puertaSala: ps, puertaBano: pb, bano, ventanilla: vt, ventana: vn, senal, ducha, wc, lavamanos } = PLANO;
  color([255, 255, 255], "fill");
  doc.rect(X(0), Y(0), S(PW), S(PH), "F");
  // muros perimetrales con vanos de puerta, ventana y ventanilla
  color(TINTA, "draw");
  doc.setLineWidth(2.6);
  linea(0, 0, ps.x1, 0); linea(ps.x2, 0, PW, 0); linea(PW, 0, PW, PH);
  linea(0, PH, vn.x1, PH); linea(vn.x2, PH, PW, PH);
  linea(0, 0, 0, vt.y1); linea(0, vt.y2, 0, PH);
  doc.setLineWidth(1.3);
  linea(bano.x, 0, bano.x, pb.y1); linea(bano.x, pb.y2, bano.x, bano.h); linea(bano.x, bano.h, PW, bano.h);
  doc.setLineWidth(0.5);
  linea(vn.x1, PH - 1.3, vn.x2, PH - 1.3); linea(vn.x1, PH + 1.3, vn.x2, PH + 1.3);
  linea(-1.3, vt.y1, -1.3, vt.y2); linea(1.3, vt.y1, 1.3, vt.y2);
  // puertas con su abatimiento
  const rs = ps.x2 - ps.x1;
  const rb = pb.y2 - pb.y1;
  color(GRIS, "draw");
  doc.setLineWidth(0.9);
  linea(ps.x1, 0, ps.x1, rs);
  linea(bano.x, pb.y2, bano.x + rb, pb.y2);
  doc.setLineWidth(0.4);
  arco(ps.x1, 0, rs, 0, Math.PI / 2);
  arco(bano.x, pb.y2, rb, -Math.PI / 2, 0);
  // artefactos y mobiliario
  caja(lavamanos, FONDO, GRIS, 0.6, 2);
  color([255, 255, 255], "fill");
  doc.ellipse(X(lavamanos.x + lavamanos.w / 2), Y(lavamanos.y + lavamanos.h / 2 + 1), S(7), S(8), "FD");
  caja(ducha, FONDO, GRIS);
  color([255, 255, 255], "fill");
  doc.circle(X(ducha.x + ducha.w / 2), Y(ducha.y + ducha.h - 8), S(2.2), "FD");
  caja({ x: wc.x + wc.w - 4, y: wc.y + 4, w: 4, h: wc.h - 8 }, FONDO, GRIS);
  color([255, 255, 255], "fill");
  doc.ellipse(X(wc.x + (wc.w - 4) / 2), Y(wc.y + wc.h / 2), S((wc.w - 4) / 2), S(wc.h / 2), "FD");
  caja(PLANO.cama, FONDO, GRIS, 0.6, 3);
  caja(PLANO.almohada, [255, 255, 255], GRIS, 0.5, 2);
  doc.setLineDashPattern([2, 2], 0);
  caja(PLANO.acopio, null, GRIS, 0.5);
  doc.setLineDashPattern([], 0);
  // señal de zona de radiación sobre la puerta
  caja(senal, [250, 204, 21], GRIS, 0.4, 1);
  color([190, 24, 93], "fill");
  for (const aspa of aspasTrebol(senal.x + senal.w / 2, senal.y + 6.5, 1.6, 5)) {
    const pts = aspa.map(([a, b]) => [X(a), Y(b)] as [number, number]);
    const rel = pts.slice(1).map((pt, i) => [pt[0] - pts[i]![0], pt[1] - pts[i]![1]]);
    doc.lines(rel, pts[0]![0], pts[0]![1], [1, 1], "F", true);
  }
  doc.circle(X(senal.x + senal.w / 2), Y(senal.y + 6.5), S(1), "F");
  fuente(3, "bold");
  doc.text("RADIACIÓN", X(senal.x + senal.w / 2), Y(senal.y + 13.4), { align: "center" });
  // cotas
  color(GRIS, "draw");
  doc.setLineWidth(0.4);
  linea(0, PH + 11, PW, PH + 11); linea(0, PH + 8, 0, PH + 14); linea(PW, PH + 8, PW, PH + 14);
  linea(-12, 0, -12, PH); linea(-15, 0, -9, 0); linea(-15, PH, -9, PH);
  fuente(6.2, "normal", GRIS);
  doc.text("3,40 m", X(PW / 2), Y(PH + 19), { align: "center" });
  doc.text("3,57 m", X(-15), Y(PH / 2), { align: "center", angle: 90 });
  for (const r of PLANO_ROTULOS) {
    fuente((r.tam ?? 6) * esc, "normal", GRIS);
    doc.text(r.t, X(r.x), Y(r.y), r.centro ? { align: "center" } : undefined);
  }
  // marcadores numerados
  for (const pt of puntos) {
    const pos = PLANO_PUNTOS[pt.def.key];
    if (!pos) continue;
    color(COLOR_ESTADO[pt.estado], "fill");
    color([255, 255, 255], "draw");
    doc.setLineWidth(1);
    doc.circle(X(pos.x), Y(pos.y), S(7), "FD");
    fuente(7.6, "bold", [255, 255, 255]);
    doc.text(String(pt.n), X(pos.x), Y(pos.y) + 2.7, { align: "center" });
  }

  // Resumen a la derecha del croquis
  const rx = px + planoW + 20;
  const rw = W - M - rx;
  let ry = py + 4;
  const fila = (l: string, v: string, c: RGB = TINTA) => {
    fuente(7.5, "normal", GRIS);
    doc.text(l, rx, ry);
    fuente(9, "bold", c);
    doc.text(v, rx + rw, ry, { align: "right" });
    ry += 6;
    color(LINEA, "draw");
    doc.setLineWidth(0.4);
    doc.line(rx, ry, rx + rw, ry);
    ry += 11;
  };
  fila("Puntos medidos", `${medidos.length} de ${puntos.length}`);
  fila("Máximo medido", maxBq == null ? "—" : `${num(maxBq, 2)} Bq/cm²`, contaminados.length ? COLOR_ESTADO.contaminado : TINTA);
  fila("Límite de detección", ld == null ? "—" : `${num(ld, 2)} Bq/cm²`);
  fila("Tasa de dosis máx. en superficie", maxUsv == null ? "—" : `${num(maxUsv, 1)} µSv/h`);
  fila("Paciente al alta (1 m)", record.tasa_dosis_medida ? `${record.tasa_dosis_medida} µSv/h` : "—");
  fila("Calibración del monitor", cal.estado === "vencida" ? "Vencida" : cal.estado === "vigente" ? "Vigente" : "Sin fecha",
    cal.estado === "vencida" ? COLOR_ESTADO.contaminado : cal.estado === "vigente" ? ACENTO : GRIS);
  ry += 2;
  const leyenda: [EstadoPunto, string][] = [
    ["limpio", "Bajo nivel de referencia"], ["bajo_ld", "Bajo límite de detección"],
    ["contaminado", "Sobre nivel de referencia"], ["sin_medir", "Sin medición"],
  ];
  for (const [e, t] of leyenda) {
    color(COLOR_ESTADO[e], "fill");
    doc.circle(rx + 4, ry - 2.6, 3.6, "F");
    fuente(7.5, "normal", GRIS);
    doc.text(t, rx + 13, ry);
    ry += 11;
  }
  y = Math.max(py + planoH, ry) + 14;

  // ── 2. Resultados por punto (tabla PUNTO / ACTIVIDAD / DOSIS / OBSERVACIONES) ─
  tituloSeccion(2, "Niveles encontrados por punto");
  const cuerpo = puntos.map((x) => [
    String(x.n),
    x.def.label,
    x.def.categoria === "publica_ropa_basura" ? "Sale del área controlada" : "Área controlada",
    String(x.limite),
    x.estado === "sin_medir" ? "—" : x.p?.bajo_ld ? "< LD" : `${num(x.bq, 2)}${x.p?.incertidumbre_bq_cm2 != null ? ` ± ${num(x.p.incertidumbre_bq_cm2, 2)}` : ""}`,
    x.p?.tasa_dosis_usv_h != null ? num(x.p.tasa_dosis_usv_h, 1) : "—",
    x.estado === "sin_medir" ? "Sin medición" : x.contaminado ? "Contaminado" : "No contaminado",
  ]);
  doc.autoTable({
    head: [["N°", "Punto", "Categoría", "Nivel ref.\n(Bq/cm²)", "Actividad\n(Bq/cm², k=2)", "Dosis\n(µSv/h)", "Observaciones"]],
    body: cuerpo,
    startY: y,
    margin: { left: M, right: M, bottom: PIE + 6 },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8.4, cellPadding: { top: 4.2, bottom: 4.2, left: 5, right: 5 }, textColor: TINTA, lineColor: LINEA, lineWidth: 0 },
    headStyles: { fontStyle: "bold", fontSize: 7.4, textColor: GRIS, fillColor: FONDO, valign: "bottom" },
    columnStyles: {
      0: { halign: "center", cellWidth: 24, fontStyle: "bold", textColor: [255, 255, 255] },
      1: { cellWidth: 128, fontStyle: "bold" },
      2: { cellWidth: 96, textColor: GRIS, fontSize: 7.6 },
      3: { halign: "right", cellWidth: 52 },
      4: { halign: "right", cellWidth: 82 },
      5: { halign: "right", cellWidth: 46 },
      6: { fontStyle: "bold" },
    },
    didParseCell: (d: Doc) => {
      if (d.section === "head" && d.column.index >= 3 && d.column.index <= 5) d.cell.styles.halign = "right";
      if (d.section !== "body") return;
      const pt = puntos[d.row.index];
      if (!pt) return;
      d.cell.styles.lineWidth = { bottom: 0.4 };
      if (d.column.index === 6) d.cell.styles.textColor = COLOR_ESTADO[pt.estado === "bajo_ld" ? "limpio" : pt.estado];
      if (d.column.index === 4 && pt.contaminado) d.cell.styles.textColor = COLOR_ESTADO.contaminado;
    },
    didDrawCell: (d: Doc) => {
      if (d.section !== "body" || d.column.index !== 0) return;
      const pt = puntos[d.row.index];
      if (!pt) return;
      color(COLOR_ESTADO[pt.estado], "fill");
      doc.circle(d.cell.x + d.cell.width / 2, d.cell.y + d.cell.height / 2, 6.2, "F");
      fuente(7.2, "bold", [255, 255, 255]);
      doc.text(String(pt.n), d.cell.x + d.cell.width / 2, d.cell.y + d.cell.height / 2 + 2.5, { align: "center" });
    },
  });
  y = doc.lastAutoTable.finalY + 22;

  // ── 3. Instrumento y método ───────────────────────────────────────────────
  asegurar(150);
  tituloSeccion(3, "Instrumento y método de medición");
  const inst2: [string, string][] = [
    ["Monitor", [det.modelo || "Monitor de contaminación", det.serie ? `N° serie ${det.serie}` : ""].filter(Boolean).join(", ")],
    ["Sonda", det.sonda || "—"],
    ["Calibración", det.fechaCalibracion ? `${fechaCorta(det.fechaCalibracion)}${cal.meses != null ? ` (${cal.meses} meses a la fecha del acta)` : ""}` : "Sin fecha registrada"],
    ["Eficiencia total", det.metodo === "iso7503"
      ? `${num(eps * 100, 1)} % = ${det.eficienciaPct} % instrumental x ${det.eficienciaFuentePct} % de fuente (ISO 7503-1)`
      : `${num(eps * 100, 1)} % (certificado de calibración para I-131, 4pi)`],
    ["Área de sonda y conteo", `${num(det.areaCm2, 1)} cm², lectura en ${det.unidad.toUpperCase()}, ${det.tiempoConteoS} s por punto`],
    ["Cálculo", `As = (R - RB) / (e x W); incertidumbre por estadística de conteo (k = 2); límite de detección de Currie.`],
  ];
  doc.autoTable({
    body: inst2,
    startY: y,
    margin: { left: M, right: M, bottom: PIE + 6 },
    theme: "plain",
    styles: { fontSize: 8.2, cellPadding: { top: 3, bottom: 3, left: 0, right: 6 }, textColor: TINTA },
    columnStyles: { 0: { cellWidth: 120, textColor: GRIS } },
  });
  y = doc.lastAutoTable.finalY + 22;

  // ── 4. Niveles de referencia (tabla del documento original) ───────────────
  tituloSeccion(4, "Niveles de referencia");
  doc.autoTable({
    head: [["Superficie", "Clase de radionucleido A (I-131) Bq/cm²", "Dosis µSv/h"]],
    body: [
      ["Superficie y equipamiento en áreas controladas", "> 30 (Contaminado)", "> 45"],
      ["Superficies del cuerpo", "> 3 (B) (Contaminado)", ""],
      ["Áreas supervisadas y de acceso público, vestimenta y ropa de cama", "> 3 (Contaminado)", "> 15"],
    ],
    foot: [["(B) Uso de 1/10 del valor para emisores alfa.", "", ""]],
    startY: y,
    margin: { left: M, right: M, bottom: PIE + 6 },
    theme: "plain",
    styles: { fontSize: 8.2, cellPadding: { top: 4, bottom: 4, left: 5, right: 5 }, textColor: TINTA },
    headStyles: { fontStyle: "bold", fontSize: 7.4, textColor: GRIS, fillColor: FONDO },
    footStyles: { fontStyle: "normal", fontSize: 7.2, textColor: GRIS },
    columnStyles: { 1: { cellWidth: 170 }, 2: { cellWidth: 70, halign: "right" } },
    didParseCell: (d: Doc) => {
      if (d.section === "body") d.cell.styles.lineWidth = { bottom: 0.4 };
      d.cell.styles.lineColor = LINEA;
      if (d.section === "head" && d.column.index === 2) d.cell.styles.halign = "right";
    },
  });
  y = doc.lastAutoTable.finalY + 8;
  fuente(7.4, "normal", GRIS);
  doc.text(doc.splitTextToSize(`Referencia: ${ACTA_REFERENCIA_NORMATIVA.replace(/^\d+\s*/, "")}`, CW), M, y);
  y += 16;

  // Observaciones y criterio, si existen
  const extra = [
    record.criterio_liberacion ? `Criterio de liberación: ${record.criterio_liberacion}.` : "",
    record.actividad_medida_liberacion != null ? `Actividad medida al alta: ${num(record.actividad_medida_liberacion, 1)} mCi.` : "",
    record.observaciones ? `Observaciones: ${record.observaciones}` : "",
    contaminados.length === 1 ? `Los residuos del punto ${contaminados[0]!.n} se derivan a la bodega de decaimiento.`
      : contaminados.length > 1 ? `Los residuos de los puntos ${contaminados.map((x) => x.n).join(", ")} se derivan a la bodega de decaimiento.` : "",
  ].filter(Boolean).join(" ");
  if (extra) {
    const l = doc.splitTextToSize(extra, CW);
    asegurar(l.length * 11 + 8);
    fuente(8.6, "normal");
    doc.text(l, M, y);
    y += l.length * 11 + 8;
  }

  // ── Firmas: OPR que entrega y servicio que recibe ─────────────────────────
  asegurar(110);
  y += 8;
  const colF = (CW - 30) / 2;
  const firma = imagenDataUrl("assets/firma-diego-solis.png");
  if (firma) doc.addImage(firma.data, firma.fmt, M + 10, y - 4, 66 * firma.ratio, 66);
  const baseF = y + 64;
  color(TINTA, "draw");
  doc.setLineWidth(0.6);
  doc.line(M, baseF, M + colF, baseF);
  doc.line(M + colF + 30, baseF, W - M, baseF);
  fuente(8.8, "bold");
  doc.text(ACTA_FIRMA_NOMBRE, M, baseF + 12);
  fuente(7.6, "normal", GRIS);
  doc.text(ACTA_FIRMA_CARGO, M, baseF + 23);
  ACTA_FIRMA_LICENCIAS.forEach((lic, i) => doc.text(lic, M, baseF + 33 + i * 10));
  fuente(8.8, "bold");
  doc.text("Recibe la sala", M + colF + 30, baseF + 12);
  fuente(7.6, "normal", GRIS);
  doc.text(`Nombre, firma y fecha. Servicio ${record.service ?? ""}`.trim(), M + colF + 30, baseF + 23);
  fuente(7, "normal", GRIS);
  doc.text("Entrega", M, y - 10);
  doc.text("Recepción", M + colF + 30, y - 10);

  // ── Pie de página en todas las hojas ──────────────────────────────────────
  const total = doc.internal.getNumberOfPages();
  const generado = new Date().toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" });
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    color(LINEA, "draw");
    doc.setLineWidth(0.5);
    doc.line(M, H - 28, W - M, H - 28);
    fuente(6.8, "normal", GRIS);
    doc.text(`Acta ${nActa}  ·  RPMS-MN-AH-01 rev. 2  ·  Generada por RPMS el ${generado}`, M, H - 18);
    doc.text(`Página ${i} de ${total}`, W - M, H - 18, { align: "right" });
  }

  return { pdf: doc.output("arraybuffer"), nActa };
}
