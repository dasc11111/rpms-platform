/**
 * Acta de alta (liberación) de habitación de terapia con I‑131.
 *
 * Contaminación superficial a partir de la lectura del monitor, según
 * ISO 7503‑1:2016 (medición directa):
 *
 *   A_s [Bq/cm²] = (R − R_B) / (ε · W)
 *
 *   R, R_B  tasa de conteo bruta y de fondo [s⁻¹] (CPM / 60 si el equipo lee en CPM)
 *   W       área activa de la ventana de la sonda [cm²]
 *   ε       eficiencia total para I‑131:
 *             · método "certificado": ε = eficiencia del certificado de calibración (4π) para I‑131
 *             · método "ISO 7503‑1": ε = ε_i · ε_s, con ε_i eficiencia instrumental (2π)
 *               y ε_s eficiencia de la fuente (0,5 para β con E_max > 0,4 MeV, como I‑131, 606 keV)
 *
 * Incertidumbre por estadística de conteo (k = 2):
 *   u(R − R_B) = √(R/t + R_B/t_B)
 * Límite de detección (Currie, tiempos iguales, α = β = 5 %):
 *   MDA [Bq/cm²] = (2,71/t + 4,65·√(R_B/t)) / (ε · W)
 *
 * Los valores por defecto (15 % y 15 cm², lectura en CPS) reproducen el
 * cálculo histórico de las actas y de la planilla de residuos: (CPS − fondo) × (100/15) / 15.
 */

export type MetodoEficiencia = "certificado" | "iso7503";
export type UnidadLectura = "cps" | "cpm";

export type DetectorActa = {
  modelo: string;
  serie: string;
  sonda: string;
  fechaCalibracion: string; // YYYY-MM-DD
  unidad: UnidadLectura;
  metodo: MetodoEficiencia;
  eficienciaPct: number; // ε (certificado) o ε_i (ISO)
  eficienciaFuentePct: number; // ε_s (solo ISO 7503‑1)
  areaCm2: number;
  tiempoConteoS: number;
};

export const SONDAS = [
  "GM tipo pancake (ventana delgada)",
  "Proporcional de gas (gran área)",
  "Centelleador plástico β",
  "Centelleador NaI(Tl) γ",
  "Otra",
];

export const DETECTOR_ACTA_DEFAULT: DetectorActa = {
  modelo: "",
  serie: "",
  sonda: SONDAS[0]!,
  fechaCalibracion: "",
  unidad: "cps",
  metodo: "certificado",
  eficienciaPct: 15,
  eficienciaFuentePct: 50,
  areaCm2: 15,
  tiempoConteoS: 10,
};

export const LIMITE_CONTROLADA_BQ_CM2 = 30;
export const LIMITE_PUBLICA_BQ_CM2 = 3;
export const VIGENCIA_CALIBRACION_MESES = 12;

/** Eficiencia total (fracción) que se usa en la fórmula. */
export function eficienciaTotal(d: Pick<DetectorActa, "metodo" | "eficienciaPct" | "eficienciaFuentePct">): number {
  const e = (Number(d.eficienciaPct) || 0) / 100;
  return d.metodo === "iso7503" ? e * ((Number(d.eficienciaFuentePct) || 0) / 100) : e;
}

/** Normaliza un detector guardado (acta antigua sin detector → valores históricos). */
export function detectorDe(v: unknown): DetectorActa {
  const o = (v && typeof v === "object" ? v : {}) as Partial<DetectorActa>;
  return {
    ...DETECTOR_ACTA_DEFAULT,
    ...Object.fromEntries(Object.entries(o).filter(([, x]) => x !== null && x !== undefined && x !== "")),
  } as DetectorActa;
}

export type ResultadoPunto = {
  neto: number | null; // s⁻¹
  bqCm2: number | null;
  incertidumbre: number | null; // Bq/cm², k = 2
  mda: number | null; // Bq/cm²
  bajoLd: boolean;
  limite: number;
  contaminado: boolean | null;
};

/**
 * @param nLecturas / nFondo  número de lecturas promediadas (cada una de t s): el tiempo
 *   de conteo efectivo es n·t, lo que reduce la incertidumbre y el límite de detección.
 */
export function calcularPunto(
  lectura: number | null, fondo: number | null, limite: number, d: DetectorActa,
  { nLecturas = 1, nFondo = 1 }: { nLecturas?: number; nFondo?: number } = {},
): ResultadoPunto {
  const eps = eficienciaTotal(d);
  const W = Number(d.areaCm2) || 0;
  const t0 = Number(d.tiempoConteoS) || 0;
  const t = t0 * Math.max(1, nLecturas);
  const tB = t0 * Math.max(1, nFondo);
  const k = d.unidad === "cpm" ? 1 / 60 : 1;
  const den = eps * W;
  const vacio: ResultadoPunto = { neto: null, bqCm2: null, incertidumbre: null, mda: null, bajoLd: false, limite, contaminado: null };
  if (lectura == null || !Number.isFinite(lectura) || !(den > 0)) return vacio;
  const R = lectura * k;
  const RB = (fondo ?? 0) * k;
  const neto = Math.max(0, R - RB);
  const bq = neto / den;
  const u = t > 0 && tB > 0 ? (2 * Math.sqrt(R / t + RB / tB)) / den : null;
  // Currie con tiempos distintos: L_D = 2,71/t + 3,29·√(R_B·(1/t + 1/t_B)); con t = t_B se reduce a 4,65·√(R_B/t).
  const mda = t > 0 && tB > 0 ? (2.71 / t + 3.29 * Math.sqrt(RB * (1 / t + 1 / tB))) / den : null;
  const bajoLd = mda != null && bq < mda;
  return { neto, bqCm2: bq, incertidumbre: u, mda, bajoLd, limite, contaminado: bq > limite };
}

export function calibracionVigente(fecha: string, hoy = new Date()): { estado: "vigente" | "vencida" | "sin_dato"; meses: number | null } {
  if (!fecha) return { estado: "sin_dato", meses: null };
  const f = new Date(`${fecha}T12:00:00`);
  if (Number.isNaN(f.getTime())) return { estado: "sin_dato", meses: null };
  const meses = (hoy.getFullYear() - f.getFullYear()) * 12 + (hoy.getMonth() - f.getMonth()) - (hoy.getDate() < f.getDate() ? 1 : 0);
  return { estado: meses >= VIGENCIA_CALIBRACION_MESES ? "vencida" : "vigente", meses };
}

/** Actividad física remanente del paciente (sin eliminación biológica). */
export function remanenteMci(a0Mci: number | null, desde: string, hasta: string): number | null {
  if (a0Mci == null || !desde || !hasta) return null;
  const dias = (Date.parse(`${hasta}T12:00:00`) - Date.parse(`${desde}T12:00:00`)) / 86_400_000;
  if (!Number.isFinite(dias) || dias < 0) return null;
  return a0Mci * Math.pow(2, -dias / 8.0252);
}

export function fmtBq(v: number | null, d = 1): string {
  if (v == null) return "—";
  return v.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function textoDetector(d: DetectorActa): string {
  const eq = [d.modelo, d.serie ? `N° serie ${d.serie}` : ""].filter(Boolean).join(", ");
  const ef = d.metodo === "iso7503"
    ? `eficiencia instrumental ${d.eficienciaPct} % × eficiencia de fuente ${d.eficienciaFuentePct} % (ISO 7503-1)`
    : `eficiencia I-131 ${d.eficienciaPct} %`;
  const cal = d.fechaCalibracion ? `, calibrado el ${d.fechaCalibracion.split("-").reverse().join("-")}` : "";
  return `${eq || "Monitor de contaminación"}${d.sonda ? ` (${d.sonda})` : ""}; ${ef}, área de sonda ${d.areaCm2} cm², lectura en ${d.unidad.toUpperCase()}, tiempo de conteo ${d.tiempoConteoS} s${cal}.`;
}

/**
 * Lee una celda que admite una o varias lecturas separadas por espacio, ";" o "/"
 * (la coma es el separador decimal: "3,5 4 3,8" → 3,5; 4; 3,8) y devuelve su promedio.
 */
export function leerLecturas(txt: string): { media: number | null; n: number; valores: number[]; invalido: boolean } {
  const partes = txt.trim().split(/[\s;/]+/).filter(Boolean);
  if (!partes.length) return { media: null, n: 0, valores: [], invalido: false };
  const valores = partes.map((p) => Number(p.replace(",", ".")));
  if (valores.some((v) => !Number.isFinite(v) || v < 0)) return { media: null, n: 0, valores: [], invalido: true };
  return { media: valores.reduce((a, b) => a + b, 0) / valores.length, n: valores.length, valores, invalido: false };
}
