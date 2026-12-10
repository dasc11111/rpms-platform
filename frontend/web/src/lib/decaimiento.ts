/**
 * Calculadora de decaimiento radiactivo y curva de decaimiento medida.
 *
 * Funciones puras (sin base de datos) usadas por la calculadora, el registro
 * diario de actividad medida y la comparación histórica.
 *
 *   λ = ln 2 / T½        A = A₀ · e^(−λt) = A₀ · (½)^(t/T½)
 *
 * El ajuste de la curva medida es una regresión lineal por mínimos cuadrados de
 * ln A frente a t, que entrega A₀ ajustada y λ efectiva (→ T½ efectiva).
 */

// ─── Radioisótopos ──────────────────────────────────────────────────────────

export type UnidadTiempo = "s" | "min" | "h" | "d" | "a";

export const UNIDADES_TIEMPO: { id: UnidadTiempo; label: string; horas: number }[] = [
  { id: "s", label: "Segundos", horas: 1 / 3600 },
  { id: "min", label: "Minutos", horas: 1 / 60 },
  { id: "h", label: "Horas", horas: 1 },
  { id: "d", label: "Días", horas: 24 },
  { id: "a", label: "Años", horas: 24 * 365.25 },
];

export interface Isotopo {
  id: string;
  nombre: string;
  simbolo: string;
  /** Vida media en la unidad indicada (tal como se publica). */
  tMedia: number;
  unidad: UnidadTiempo;
  emision: string;
  aplicacion: string;
}

export const ISOTOPOS: Isotopo[] = [
  { id: "I-131", nombre: "Yodo-131", simbolo: "I-131", tMedia: 8.02, unidad: "d", emision: "β⁻, γ", aplicacion: "Tratamiento de tiroides" },
  { id: "Tc-99m", nombre: "Tecnecio-99m", simbolo: "Tc-99m", tMedia: 6.01, unidad: "h", emision: "γ", aplicacion: "Gammagrafía, SPECT" },
  { id: "Mo-99", nombre: "Molibdeno-99", simbolo: "Mo-99", tMedia: 65.94, unidad: "h", emision: "β⁻", aplicacion: "Generador de Tc-99m" },
  { id: "Ge-68", nombre: "Germanio-68", simbolo: "Ge-68", tMedia: 270.95, unidad: "d", emision: "CE", aplicacion: "Generador de Ga-68" },
  { id: "Ga-68", nombre: "Galio-68", simbolo: "Ga-68", tMedia: 67.71, unidad: "min", emision: "β⁺", aplicacion: "PET diagnóstico" },
  { id: "Lu-177", nombre: "Lutecio-177", simbolo: "Lu-177", tMedia: 6.647, unidad: "d", emision: "β⁻, γ", aplicacion: "Terapia de tumores" },
  { id: "F-18", nombre: "Flúor-18", simbolo: "F-18", tMedia: 109.77, unidad: "min", emision: "β⁺", aplicacion: "PET (FDG)" },
  { id: "Cs-137", nombre: "Cesio-137", simbolo: "Cs-137", tMedia: 30.17, unidad: "a", emision: "β⁻, γ", aplicacion: "Calibración, braquiterapia" },
  { id: "Y-90", nombre: "Itrio-90", simbolo: "Y-90", tMedia: 64.1, unidad: "h", emision: "β⁻", aplicacion: "Radioembolización" },
];

export function isotopo(id: string | null | undefined): Isotopo | null {
  return ISOTOPOS.find((i) => i.id === id) ?? null;
}

export function aHoras(valor: number, unidad: UnidadTiempo): number {
  return valor * (UNIDADES_TIEMPO.find((u) => u.id === unidad)?.horas ?? 1);
}

export function desdeHoras(horas: number, unidad: UnidadTiempo): number {
  return horas / (UNIDADES_TIEMPO.find((u) => u.id === unidad)?.horas ?? 1);
}

/** Vida media nominal del isótopo, en horas. */
export function tMediaHoras(iso: Isotopo): number {
  return aHoras(iso.tMedia, iso.unidad);
}

/** Unidad de tiempo legible para mostrar un intervalo dado en horas. */
export function unidadLegible(horas: number): UnidadTiempo {
  const h = Math.abs(horas);
  if (h < 1 / 60) return "s";
  if (h < 2) return "min";
  if (h < 72) return "h";
  if (h < 3 * 365.25 * 24) return "d";
  return "a";
}

// ─── Actividad ──────────────────────────────────────────────────────────────

export type UnidadActividad = "Bq" | "kBq" | "MBq" | "GBq" | "TBq" | "uCi" | "mCi" | "Ci";

const CI = 3.7e10;
export const UNIDADES_ACTIVIDAD: { id: UnidadActividad; label: string; bq: number }[] = [
  { id: "Bq", label: "Bq", bq: 1 },
  { id: "kBq", label: "kBq", bq: 1e3 },
  { id: "MBq", label: "MBq", bq: 1e6 },
  { id: "GBq", label: "GBq", bq: 1e9 },
  { id: "TBq", label: "TBq", bq: 1e12 },
  { id: "uCi", label: "µCi", bq: CI * 1e-6 },
  { id: "mCi", label: "mCi", bq: CI * 1e-3 },
  { id: "Ci", label: "Ci", bq: CI },
];

export function esUnidadActividad(u: unknown): u is UnidadActividad {
  return UNIDADES_ACTIVIDAD.some((x) => x.id === u);
}

export function convertirActividad(valor: number, de: UnidadActividad, a: UnidadActividad): number {
  const f = UNIDADES_ACTIVIDAD.find((x) => x.id === de)?.bq ?? 1;
  const t = UNIDADES_ACTIVIDAD.find((x) => x.id === a)?.bq ?? 1;
  return (valor * f) / t;
}

// ─── Decaimiento ────────────────────────────────────────────────────────────

export const lambda = (tMediaH: number): number => Math.LN2 / tMediaH;

export const factorDecaimiento = (tH: number, tMediaH: number): number => Math.exp(-lambda(tMediaH) * tH);

export type Modo = "final" | "tiempo" | "inicial";

export interface ResultadoCalculo {
  modo: Modo;
  a0: number;
  a: number;
  tH: number;
  tMediaH: number;
  lambdaH: number;
  vidasMedias: number;
  factor: number;
}

/**
 * Resuelve la ecuación de decaimiento para la incógnita del modo.
 * Actividades en la misma unidad (la que el usuario elija); tiempo y T½ en horas.
 */
export function calcular(modo: Modo, p: { tMediaH: number; a0?: number | null; a?: number | null; tH?: number | null }): ResultadoCalculo | string {
  const { tMediaH } = p;
  if (!(tMediaH > 0)) return "Ingrese una vida media mayor que cero.";
  const l = lambda(tMediaH);
  if (modo === "final") {
    if (!(p.a0 != null && p.a0 > 0)) return "Ingrese la actividad inicial (A₀).";
    if (p.tH == null || !Number.isFinite(p.tH)) return "Ingrese el tiempo transcurrido o las fechas.";
    const f = Math.exp(-l * p.tH);
    return { modo, a0: p.a0, a: p.a0 * f, tH: p.tH, tMediaH, lambdaH: l, vidasMedias: p.tH / tMediaH, factor: f };
  }
  if (modo === "inicial") {
    if (!(p.a != null && p.a > 0)) return "Ingrese la actividad final (A).";
    if (p.tH == null || !Number.isFinite(p.tH)) return "Ingrese el tiempo transcurrido o las fechas.";
    const f = Math.exp(-l * p.tH);
    return { modo, a0: p.a / f, a: p.a, tH: p.tH, tMediaH, lambdaH: l, vidasMedias: p.tH / tMediaH, factor: f };
  }
  if (!(p.a0 != null && p.a0 > 0)) return "Ingrese la actividad inicial (A₀).";
  if (!(p.a != null && p.a > 0)) return "Ingrese la actividad final (A).";
  const f = p.a / p.a0;
  const tH = -Math.log(f) / l;
  return { modo, a0: p.a0, a: p.a, tH, tMediaH, lambdaH: l, vidasMedias: tH / tMediaH, factor: f };
}

/** Horas entre dos fechas ISO (negativo si la medición es anterior a la calibración). */
export function horasEntre(desdeIso: string, hastaIso: string): number | null {
  const a = Date.parse(desdeIso), b = Date.parse(hastaIso);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return (b - a) / 3_600_000;
}

// ─── Curva medida: ajuste y desviaciones ───────────────────────────────────

export interface Medicion {
  id?: number;
  fecha_hora: string; // ISO
  actividad: number;  // en la unidad de la serie
  nota?: string | null;
}

export interface PuntoAnalizado extends Medicion {
  tH: number;
  esperada: number;
  ajustada: number | null;
  desviacion: number; // % (medida − esperada) / esperada
  estado: "ok" | "alerta" | "fuera";
}

export interface Ajuste {
  a0: number;
  lambdaH: number;
  tMediaH: number;
  r2: number | null;
  n: number;
}

/**
 * Regresión lineal ln A = ln A₀ − λ t por mínimos cuadrados.
 * Necesita al menos dos instantes distintos con actividad positiva.
 */
export function ajustarExponencial(puntos: { tH: number; a: number }[]): Ajuste | null {
  const p = puntos.filter((x) => x.a > 0 && Number.isFinite(x.tH));
  if (p.length < 2) return null;
  const n = p.length;
  const xs = p.map((x) => x.tH), ys = p.map((x) => Math.log(x.a));
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx, dy = ys[i]! - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx <= 0) return null;
  const pendiente = sxy / sxx;
  const lnA0 = my - pendiente * mx;
  const l = -pendiente;
  const r2 = n > 2 && syy > 0 ? (sxy * sxy) / (sxx * syy) : null;
  return { a0: Math.exp(lnA0), lambdaH: l, tMediaH: l > 0 ? Math.LN2 / l : Infinity, r2, n };
}

export interface SerieBase {
  isotopo: string;
  t_media_h: number;       // vida media nominal usada (h)
  a0: number;              // actividad de referencia (calibración) en `unidad`
  unidad: UnidadActividad;
  fecha_ref: string;       // ISO de la actividad de referencia
  tolerancia: number;      // % aceptable
}

export interface Analisis {
  puntos: PuntoAnalizado[];
  ajuste: Ajuste | null;
  /** Diferencia % de la T½ efectiva respecto de la nominal. */
  difTMedia: number | null;
  desvMedia: number | null;
  desvMaxAbs: number | null;
  rms: number | null;
  estado: "sin-datos" | "ok" | "alerta" | "fuera";
}

export function estadoDesviacion(dev: number, tol: number): "ok" | "alerta" | "fuera" {
  const a = Math.abs(dev);
  if (a <= tol) return "ok";
  if (a <= tol * 2) return "alerta";
  return "fuera";
}

export function analizarSerie(s: SerieBase, mediciones: Medicion[]): Analisis {
  const tol = s.tolerancia > 0 ? s.tolerancia : 5;
  const base = [...mediciones]
    .map((m) => ({ ...m, tH: horasEntre(s.fecha_ref, m.fecha_hora) ?? NaN }))
    .filter((m) => Number.isFinite(m.tH) && m.actividad > 0)
    .sort((a, b) => a.tH - b.tH);
  const ajuste = ajustarExponencial(base.map((m) => ({ tH: m.tH, a: m.actividad })));
  const puntos: PuntoAnalizado[] = base.map((m) => {
    const esperada = s.a0 * factorDecaimiento(m.tH, s.t_media_h);
    const desviacion = ((m.actividad - esperada) / esperada) * 100;
    return {
      ...m,
      esperada,
      ajustada: ajuste ? ajuste.a0 * Math.exp(-ajuste.lambdaH * m.tH) : null,
      desviacion,
      estado: estadoDesviacion(desviacion, tol),
    };
  });
  if (!puntos.length) return { puntos, ajuste, difTMedia: null, desvMedia: null, desvMaxAbs: null, rms: null, estado: "sin-datos" };
  const devs = puntos.map((p) => p.desviacion);
  const desvMedia = devs.reduce((a, b) => a + b, 0) / devs.length;
  const desvMaxAbs = Math.max(...devs.map(Math.abs));
  const rms = Math.sqrt(devs.reduce((a, b) => a + b * b, 0) / devs.length);
  const difTMedia = ajuste && Number.isFinite(ajuste.tMediaH) ? ((ajuste.tMediaH - s.t_media_h) / s.t_media_h) * 100 : null;
  return { puntos, ajuste, difTMedia, desvMedia, desvMaxAbs, rms, estado: estadoDesviacion(desvMaxAbs, tol) };
}

// ─── Agrupación para comparación ───────────────────────────────────────────

export type Periodo = "semana" | "mes" | "anio";

/** Lunes (YYYY-MM-DD) de la semana de una fecha ISO, en hora local. */
export function lunesDe(iso: string): string {
  const d = new Date(iso);
  const dia = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - dia);
  return fechaLocal(d);
}

export function fechaLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Número de semana ISO‑8601. */
export function semanaIso(iso: string): { anio: number; semana: number } {
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  const jueves = new Date(d);
  jueves.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const primero = new Date(jueves.getFullYear(), 0, 4);
  const semana = 1 + Math.round(((jueves.getTime() - primero.getTime()) / 86_400_000 - 3 + ((primero.getDay() + 6) % 7)) / 7);
  return { anio: jueves.getFullYear(), semana };
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function clavePeriodo(semanaInicio: string, periodo: Periodo): { clave: string; etiqueta: string } {
  if (periodo === "anio") return { clave: semanaInicio.slice(0, 4), etiqueta: semanaInicio.slice(0, 4) };
  if (periodo === "mes") {
    const [y, m] = semanaInicio.split("-");
    return { clave: `${y}-${m}`, etiqueta: `${MESES[Number(m) - 1]} ${y}` };
  }
  const { anio, semana } = semanaIso(semanaInicio);
  return { clave: `${anio}-S${String(semana).padStart(2, "0")}`, etiqueta: `S${semana} ${anio}` };
}

export interface ResumenSerie {
  id: number;
  isotopo: string;
  semana_inicio: string;
  t_media_h: number;
  n: number;
  tMediaEf: number | null;
  difTMedia: number | null;
  desvMedia: number | null;
  desvMaxAbs: number | null;
}

export interface Grupo {
  clave: string;
  etiqueta: string;
  series: number;
  mediciones: number;
  tMediaEf: number | null;
  difTMedia: number | null;
  desvMedia: number | null;
  desvMaxAbs: number | null;
}

const media = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function agrupar(series: ResumenSerie[], periodo: Periodo): Grupo[] {
  const m = new Map<string, { etiqueta: string; s: ResumenSerie[] }>();
  for (const s of series) {
    const { clave, etiqueta } = clavePeriodo(s.semana_inicio, periodo);
    const g = m.get(clave) ?? { etiqueta, s: [] };
    g.s.push(s);
    m.set(clave, g);
  }
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([clave, g]) => ({
      clave,
      etiqueta: g.etiqueta,
      series: g.s.length,
      mediciones: g.s.reduce((a, s) => a + s.n, 0),
      tMediaEf: media(g.s.map((s) => s.tMediaEf)),
      difTMedia: media(g.s.map((s) => s.difTMedia)),
      desvMedia: media(g.s.map((s) => s.desvMedia)),
      desvMaxAbs: g.s.some((s) => s.desvMaxAbs != null) ? Math.max(...g.s.map((s) => s.desvMaxAbs ?? 0)) : null,
    }));
}

// ─── Formato ────────────────────────────────────────────────────────────────

/** Número con cifras significativas razonables, en formato es‑CL. */
export function fmt(x: number | null | undefined, sig = 4): string {
  if (x == null || !Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) return x.toExponential(sig - 1).replace(".", ",");
  const dec = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  return x.toLocaleString("es-CL", { maximumFractionDigits: Math.min(dec, 6), minimumFractionDigits: 0 });
}

export function fmtPct(x: number | null | undefined, d = 2): string {
  if (x == null || !Number.isFinite(x)) return "—";
  return `${x > 0 ? "+" : ""}${x.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d })} %`;
}

export function fmtTiempo(horas: number | null | undefined, unidad?: UnidadTiempo): string {
  if (horas == null || !Number.isFinite(horas)) return "—";
  const u = unidad ?? unidadLegible(horas);
  const label = { s: "s", min: "min", h: "h", d: "días", a: "años" }[u];
  return `${fmt(desdeHoras(horas, u))} ${label}`;
}
