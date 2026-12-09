/**
 * Control de calidad del activímetro (calibrador de dosis) según OIEA
 * TECDOC‑602 "Quality Control of Nuclear Medicine Instruments", siguiendo la
 * planilla del servicio "Anexo QA 08 — Activímetro" (hojas Precision_Exactitud,
 * Linealidad, Respuesta_Fondo, Geometria_Volumen y Registro_Historico).
 *
 * Todas las fórmulas reproducen las de la planilla celda por celda (ver
 * comentarios "Excel:"). Funciones puras: sin acceso a base de datos, para
 * poder usarlas en el navegador (cálculo en vivo) y en el servidor (al guardar).
 */

export type TipoControl = "precision" | "linealidad" | "fondo" | "geometria";
export type Resultado = "PASO" | "NO PASO" | "DENTRO" | "INVESTIGAR" | "PENDIENTE";

export const VISTAS_ACTIVIMETRO = ["panel", "precision", "linealidad", "fondo", "geometria", "historial", "formulas"] as const;
export type VistaActivimetro = (typeof VISTAS_ACTIVIMETRO)[number];

/** Tolerancias de la planilla (TECDOC‑602). */
export const TOLERANCIAS = {
  precision: 5, // ± 5 % (máx. |Precisión_i|)
  exactitud: 10, // ± 10 % vs. actividad certificada corregida
  linealidad: 10, // ± 10 % vs. decaimiento teórico
  fondo: 20, // investigar si |variación| ≥ 20 % vs. línea base
  geometria: 10, // ± 10 % vs. volumen de referencia
} as const;

/** Frecuencias recomendadas (Portada de la planilla). */
export const FRECUENCIAS: Record<TipoControl, { dias: number; label: string }> = {
  precision: { dias: 92, label: "Trimestral" },
  linealidad: { dias: 92, label: "Trimestral" },
  fondo: { dias: 7, label: "Semanal" },
  geometria: { dias: 365, label: "Anual o al cambiar de contenedor/jeringa" },
};

export const NOMBRE_CONTROL: Record<TipoControl, string> = {
  precision: "Precisión y exactitud",
  linealidad: "Linealidad",
  fondo: "Respuesta al fondo",
  geometria: "Geometría / volumen",
};

/* ───────────────────────── Unidades y radionúclidos ───────────────────────── */

export const UNIDADES_ACTIVIDAD = ["µCi", "mCi", "Ci", "kBq", "MBq", "GBq"] as const;
export type UnidadActividad = (typeof UNIDADES_ACTIVIDAD)[number];
const A_BQ: Record<UnidadActividad, number> = {
  "µCi": 3.7e4, mCi: 3.7e7, Ci: 3.7e10, kBq: 1e3, MBq: 1e6, GBq: 1e9,
};

/** Normaliza "uCi", "µCi", "μCi", "MBQ"… a la unidad canónica (o null). */
export function normalizarUnidad(u: unknown): UnidadActividad | null {
  const s = String(u ?? "").trim().replace(/[μu]/i, "µ").toLowerCase();
  const m = UNIDADES_ACTIVIDAD.find((x) => x.toLowerCase() === s);
  return m ?? null;
}

export function convertir(valor: number, de: UnidadActividad, a: UnidadActividad): number {
  return (valor * A_BQ[de]) / A_BQ[a];
}

export type UnidadTiempo = "años" | "días" | "horas" | "minutos";
export const UNIDADES_TIEMPO: UnidadTiempo[] = ["años", "días", "horas", "minutos"];

/** Excel C31: =IF(F6="años",D6*365.25,IF(F6="dias",D6,D6/24)) (+ minutos). */
export function vidaMediaEnDias(t: number, u: UnidadTiempo): number {
  if (u === "años") return t * 365.25;
  if (u === "días") return t;
  if (u === "horas") return t / 24;
  return t / 1440;
}

export function vidaMediaEnHoras(t: number, u: UnidadTiempo): number {
  return vidaMediaEnDias(t, u) * 24;
}

/**
 * Períodos de semidesintegración de referencia (NNDC/DDEP). Se proponen al
 * elegir el radionúclido; el usuario puede reemplazarlos (la planilla del
 * servicio usa 30,27 años para Cs‑137 y 6,02 h para Tc‑99m).
 */
export const RADIONUCLIDOS: { id: string; t: number; u: UnidadTiempo; uso: string }[] = [
  { id: "Cs-137", t: 30.08, u: "años", uso: "Fuente de referencia (precisión/exactitud)" },
  { id: "Co-57", t: 271.74, u: "días", uso: "Fuente de referencia (precisión/exactitud)" },
  { id: "Ba-133", t: 10.551, u: "años", uso: "Fuente de referencia (precisión/exactitud)" },
  { id: "Co-60", t: 5.2711, u: "años", uso: "Fuente de referencia" },
  { id: "Tc-99m", t: 6.0067, u: "horas", uso: "Linealidad, geometría" },
  { id: "I-131", t: 8.0252, u: "días", uso: "Clínico" },
  { id: "F-18", t: 109.77, u: "minutos", uso: "Linealidad PET" },
  { id: "Ga-68", t: 67.71, u: "minutos", uso: "Clínico" },
  { id: "Lu-177", t: 6.647, u: "días", uso: "Clínico" },
  { id: "In-111", t: 2.8047, u: "días", uso: "Clínico" },
  { id: "Tl-201", t: 3.0421, u: "días", uso: "Clínico" },
];

export function radionuclido(id: string) {
  return RADIONUCLIDOS.find((r) => r.id.toLowerCase() === id.trim().toLowerCase()) ?? null;
}

/** Acepta números con coma decimal ("30,27") como hace la planilla en es‑CL. */
export function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(/\s/g, "");
  if (!s) return null;
  // "30,27" o "1.234,5" (es‑CL) → coma decimal; sin coma se lee tal cual.
  const norm = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const x = Number(norm);
  return Number.isFinite(x) ? x : null;
}

function media(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** STDEV de Excel (muestral, n‑1). */
function desvEst(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = media(xs)!;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

/** SLOPE de Excel (mínimos cuadrados). */
export function pendiente(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const mx = media(xs.slice(0, n))!;
  const my = media(ys.slice(0, n))!;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { const x = xs[i]!, y = ys[i]!; sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
  return sxx === 0 ? null : sxy / sxx;
}

function diasEntre(desdeIso: string, hastaIso: string): number | null {
  const a = Date.parse(desdeIso.slice(0, 10) + "T00:00:00Z");
  const b = Date.parse(hastaIso.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(a) && Number.isFinite(b) ? (b - a) / 86_400_000 : null;
}

/** Diferencia en horas entre dos fechas‑hora locales "YYYY-MM-DDTHH:mm". */
export function horasEntre(desde: string, hasta: string): number | null {
  const a = Date.parse(desde.length <= 10 ? desde + "T00:00" : desde);
  const b = Date.parse(hasta.length <= 10 ? hasta + "T00:00" : hasta);
  return Number.isFinite(a) && Number.isFinite(b) ? (b - a) / 3_600_000 : null;
}

/* ───────────────────────── 1. Precisión y exactitud ───────────────────────── */

export interface EntradaPrecision {
  radionuclido: string;
  certificado?: string;
  actividad_cert: number | null;
  unidad_cert: UnidadActividad;
  fecha_cert: string; // YYYY-MM-DD
  vida_media: number | null;
  unidad_vida_media: UnidadTiempo;
  fecha_medicion: string; // YYYY-MM-DD
  fondo: number | null;
  unidad_lectura: UnidadActividad;
  lecturas: { hora?: string; valor: number | null }[];
}

export interface ResultadoPrecision {
  netas: (number | null)[];
  precisiones: (number | null)[];
  n: number;
  media: number | null; // Ā
  desviacion: number | null; // s
  cv: number | null; // %
  maxPrecision: number | null;
  lsc: number | null; // Ā·1,05
  lic: number | null; // Ā·0,95
  resultadoPrecision: Resultado;
  diasTranscurridos: number | null;
  vidaMediaDias: number | null;
  actividadCorregida: number | null; // C_corr en unidad de lectura
  exactitud: number | null; // %
  resultadoExactitud: Resultado;
  /** Sospecha de unidades cruzadas (razón ≈ 1000 o ≈ 0,001). */
  avisoUnidades: string | null;
  resultado: Resultado;
}

export function calcularPrecision(e: EntradaPrecision): ResultadoPrecision {
  const fondo = e.fondo ?? 0;
  // Excel D11: =IF(C11="","",C11-$D$7)
  const netas = e.lecturas.map((l) => (l.valor == null ? null : l.valor - fondo));
  const validas = netas.filter((x): x is number => x != null);
  const m = media(validas); // C22
  const s = desvEst(validas); // C23
  const cv = m && s != null ? (100 * s) / m : null; // C24
  // E11: =100*(D11-$C$22)/$C$22
  const precisiones = netas.map((x) => (x == null || !m ? null : (100 * (x - m)) / m));
  const absP = precisiones.filter((x): x is number => x != null).map(Math.abs);
  const maxP = absP.length ? Math.max(...absP) : null; // C25
  const resP: Resultado = maxP == null ? "PENDIENTE" : maxP <= TOLERANCIAS.precision ? "PASO" : "NO PASO"; // C27

  // Exactitud: C30 = B7-B6 ; C31 = T½ en días ; C32 = B5*EXP(-LN(2)*C30/C31) ; C33 = 100*(C22-C32)/C32
  const dias = e.fecha_cert && e.fecha_medicion ? diasEntre(e.fecha_cert, e.fecha_medicion) : null;
  const tDias = e.vida_media ? vidaMediaEnDias(e.vida_media, e.unidad_vida_media) : null;
  let corr: number | null = null;
  if (e.actividad_cert != null && dias != null && tDias) {
    const certEnLectura = convertir(e.actividad_cert, e.unidad_cert, e.unidad_lectura);
    corr = certEnLectura * Math.exp((-Math.LN2 * dias) / tDias);
  }
  const ex = m != null && corr ? (100 * (m - corr)) / corr : null;
  const resE: Resultado = ex == null ? "PENDIENTE" : Math.abs(ex) <= TOLERANCIAS.exactitud ? "PASO" : "NO PASO"; // C35

  let aviso: string | null = null;
  if (m != null && corr) {
    const r = m / corr;
    if (r > 300 || r < 1 / 300) {
      aviso = `La lectura promedio es ${r > 1 ? "≈" + Math.round(r).toLocaleString("es-CL") + " veces mayor" : "≈" + Math.round(1 / r).toLocaleString("es-CL") + " veces menor"} que la actividad certificada corregida: revise la unidad de la actividad certificada (por ejemplo mCi en lugar de µCi).`;
    }
  }

  const resultado: Resultado =
    resP === "PENDIENTE" ? "PENDIENTE" : resP === "NO PASO" || resE === "NO PASO" ? "NO PASO" : resE === "PENDIENTE" ? "PENDIENTE" : "PASO";

  return {
    netas, precisiones, n: validas.length, media: m, desviacion: s, cv, maxPrecision: maxP,
    lsc: m != null ? m * 1.05 : null, lic: m != null ? m * 0.95 : null, resultadoPrecision: resP,
    diasTranscurridos: dias, vidaMediaDias: tDias, actividadCorregida: corr, exactitud: ex, resultadoExactitud: resE,
    avisoUnidades: aviso, resultado,
  };
}

/* ───────────────────────── 2. Linealidad ───────────────────────── */

export interface EntradaLinealidad {
  radionuclido: string;
  vida_media_h: number | null; // D4
  actividad_inicial: number | null; // B5 (A0)
  unidad: UnidadActividad; // D5
  inicio: string; // B6 (YYYY-MM-DDTHH:mm)
  fondo: number | null; // D6
  lecturas: { fecha: string; valor: number | null }[];
}

export interface FilaLinealidad {
  t: number | null; neta: number | null; teorica: number | null; desviacion: number | null; lnNeta: number | null; lnTeorica: number | null;
}

export interface ResultadoLinealidad {
  filas: FilaLinealidad[];
  n: number;
  maxDesviacion: number | null;
  pendiente: number | null; // h⁻¹
  vidaMediaMedida: number | null; // h
  difVidaMedia: number | null; // %
  rangoActividad: { max: number; min: number } | null;
  resultado: Resultado;
}

export function calcularLinealidad(e: EntradaLinealidad): ResultadoLinealidad {
  const fondo = e.fondo ?? 0;
  const filas: FilaLinealidad[] = e.lecturas.map((l) => {
    const t = l.fecha && e.inicio ? horasEntre(e.inicio, l.fecha) : null; // C10: (B10-$B$6)*24
    const neta = l.valor == null ? null : l.valor - fondo; // E10
    const teorica = t == null || e.actividad_inicial == null || !e.vida_media_h ? null : e.actividad_inicial * Math.exp((-Math.LN2 * t) / e.vida_media_h); // F10
    const desviacion = neta == null || !teorica ? null : (100 * (neta - teorica)) / teorica; // G10
    return {
      t, neta, teorica, desviacion,
      lnNeta: neta != null && neta > 0 ? Math.log(neta) : null, // H10
      lnTeorica: teorica != null && teorica > 0 ? Math.log(teorica) : null, // I10
    };
  });
  const devs = filas.map((f) => f.desviacion).filter((x): x is number => x != null).map(Math.abs);
  const maxD = devs.length ? Math.max(...devs) : null; // C23
  const pares = filas.filter((f) => f.t != null && f.lnNeta != null);
  const p = pendiente(pares.map((f) => f.t!), pares.map((f) => f.lnNeta!)); // C24 SLOPE(H,C)
  const tMed = p ? -Math.LN2 / p : null; // C25
  const dif = tMed != null && e.vida_media_h ? (100 * (tMed - e.vida_media_h)) / e.vida_media_h : null; // C26
  const netas = filas.map((f) => f.neta).filter((x): x is number => x != null && x > 0);
  return {
    filas, n: devs.length, maxDesviacion: maxD, pendiente: p, vidaMediaMedida: tMed, difVidaMedia: dif,
    rangoActividad: netas.length ? { max: Math.max(...netas), min: Math.min(...netas) } : null,
    resultado: maxD == null ? "PENDIENTE" : maxD <= TOLERANCIAS.linealidad ? "PASO" : "NO PASO", // C28
  };
}

/* ───────────────────────── 3. Respuesta al fondo ───────────────────────── */

export interface LecturaFondo { id?: number; fecha: string; lectura: number; unidad?: string; observacion?: string | null }

export interface ResultadoFondo {
  lineaBase: number | null;
  filas: (LecturaFondo & { variacion: number | null; estado: Resultado })[];
  maxVariacion: number | null;
  resultado: Resultado;
}

/** Línea base = promedio de las primeras 4 lecturas (Excel C26 = AVERAGE(C9:C12)). */
export function calcularFondo(lecturas: LecturaFondo[], lineaBaseManual?: number | null): ResultadoFondo {
  const orden = [...lecturas].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0));
  const base = lineaBaseManual && lineaBaseManual > 0 ? lineaBaseManual : media(orden.slice(0, 4).map((l) => l.lectura));
  const filas = orden.map((l) => {
    const v = base ? (100 * (l.lectura - base)) / base : null; // D9
    const estado: Resultado = v == null ? "PENDIENTE" : Math.abs(v) >= TOLERANCIAS.fondo ? "INVESTIGAR" : "DENTRO"; // E9
    return { ...l, variacion: v, estado };
  });
  const vs = filas.map((f) => f.variacion).filter((x): x is number => x != null).map(Math.abs);
  const maxV = vs.length ? Math.max(...vs) : null; // C27
  return { lineaBase: base, filas, maxVariacion: maxV, resultado: maxV == null ? "PENDIENTE" : maxV < TOLERANCIAS.fondo ? "DENTRO" : "INVESTIGAR" };
}

/** Variación de una lectura nueva respecto de la línea base vigente. */
export function variacionFondo(lectura: number, base: number | null): { variacion: number | null; estado: Resultado } {
  if (!base) return { variacion: null, estado: "PENDIENTE" };
  const v = (100 * (lectura - base)) / base;
  return { variacion: v, estado: Math.abs(v) >= TOLERANCIAS.fondo ? "INVESTIGAR" : "DENTRO" };
}

/* ───────────────────────── 4. Geometría / volumen ───────────────────────── */

export interface EntradaGeometria {
  radionuclido: string;
  actividad_nominal: number | null;
  unidad: UnidadActividad;
  contenedor?: string;
  lecturas: { volumen: number | null; valor: number | null }[]; // fila 1 = referencia
}

export interface ResultadoGeometria {
  filas: { volumen: number | null; valor: number | null; desviacion: number | null; resultado: Resultado }[];
  maxDesviacion: number | null;
  resultado: Resultado;
}

export function calcularGeometria(e: EntradaGeometria): ResultadoGeometria {
  const ref = e.lecturas[0]?.valor ?? null; // $C$9
  const filas = e.lecturas.map((l) => {
    const d = l.valor == null || !ref ? null : (100 * (l.valor - ref)) / ref; // D9
    const resultado: Resultado = d == null ? "PENDIENTE" : Math.abs(d) <= TOLERANCIAS.geometria ? "PASO" : "NO PASO"; // E9
    return { volumen: l.volumen, valor: l.valor, desviacion: d, resultado };
  });
  const ds = filas.slice(1).map((f) => f.desviacion).filter((x): x is number => x != null).map(Math.abs); // C18 usa D10:D16
  const maxD = ds.length ? Math.max(...ds) : null;
  return { filas, maxDesviacion: maxD, resultado: maxD == null ? "PENDIENTE" : maxD <= TOLERANCIAS.geometria ? "PASO" : "NO PASO" };
}

/* ───────────────────────── Vencimientos ───────────────────────── */

export type EstadoVencimiento = "al_dia" | "por_vencer" | "vencido" | "sin_registro";

export function vencimiento(tipo: TipoControl, ultimaFecha: string | null, hoy: string): { estado: EstadoVencimiento; proxima: string | null; dias: number | null } {
  if (!ultimaFecha) return { estado: "sin_registro", proxima: null, dias: null };
  const f = FRECUENCIAS[tipo].dias;
  const prox = new Date(Date.parse(ultimaFecha.slice(0, 10) + "T00:00:00Z") + f * 86_400_000).toISOString().slice(0, 10);
  const dias = diasEntre(hoy, prox)!;
  const margen = tipo === "fondo" ? 2 : 15;
  return { estado: dias < 0 ? "vencido" : dias <= margen ? "por_vencer" : "al_dia", proxima: prox, dias };
}

export function fmt(x: number | null | undefined, dec = 2): string {
  if (x == null || !Number.isFinite(x)) return "—";
  return x.toLocaleString("es-CL", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

export function fmtFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}-${m}-${y}` : iso;
}

export function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
