/**
 * Programa de control de calidad de instrumentos de medicina nuclear según
 * OIEA IAEA‑TECDOC‑602 «Quality Control of Nuclear Medicine Instruments» (1991).
 *
 * Capítulos usados:
 *   2  Activímetros (calibradores de dosis) — 2.3.1–2.3.4 y chequeos 2.4.1/2.4.2
 *   3  Sistemas de conteo in vitro (contador de pozo) — 3.3.x y chequeos 3.4.1/3.4.2
 *   4  Sistemas de conteo in vivo (sonda de captación) — 4.3.x y chequeos 4.4.1–4.4.5
 *   6  Gammacámaras — 6.3.x y chequeos operacionales 6.4.1–6.4.4
 *   7  Sistemas cámara‑computador — 7.4.1
 *   8  SPECT — 8.3.x y 8.4.1
 * PET/CT no está en el TECDOC‑602 (es de 1991): se usa OIEA Human Health
 * Series No. 1 (2009) y se marca como tal.
 *
 * Límites numéricos: cuando el TECDOC‑602 da un número se cita como fuente
 * «TECDOC‑602». Cuando el TECDOC remite al fabricante o no da número, el valor
 * por defecto se marca «Fabricante» o «Criterio local» y cada equipo puede
 * reemplazarlo por su especificación (equipo.tolerancias).
 *
 * Todo es puro (sin BD) para poder probarlo y usarlo en cliente y servidor.
 */

/* ───────────────────────── Tipos de equipo ───────────────────────── */

export type TipoEquipo = "activimetro" | "contador_pozo" | "sonda_captacion" | "gammacamara" | "spect" | "petct";

export const TIPOS_EQUIPO: { id: TipoEquipo; nombre: string; corto: string; capitulo: string; descripcion: string; fuenteRef: string }[] = [
  { id: "activimetro", nombre: "Activímetro (calibrador de dosis)", corto: "Activímetro", capitulo: "TECDOC‑602 cap. 2",
    descripcion: "Cámara de ionización de pozo con que se mide la actividad de cada dosis antes de administrarla.", fuenteRef: "Cs‑137" },
  { id: "contador_pozo", nombre: "Contador de pozo (conteo in vitro)", corto: "Contador de pozo", capitulo: "TECDOC‑602 cap. 3",
    descripcion: "Detector de centelleo NaI(Tl) con pozo para muestras (frotis, pruebas de fuga, muestras biológicas).", fuenteRef: "Cs‑137" },
  { id: "sonda_captacion", nombre: "Sonda de captación tiroidea (conteo in vivo)", corto: "Sonda de captación", capitulo: "TECDOC‑602 cap. 4",
    descripcion: "Sonda de centelleo colimada para captación tiroidea y conteo de I‑131 en el cuello.", fuenteRef: "Cs‑137 o Ba‑133" },
  { id: "gammacamara", nombre: "Gammacámara planar", corto: "Gammacámara", capitulo: "TECDOC‑602 cap. 6 y 7",
    descripcion: "Cámara de centelleo para imagen planar con su computador de adquisición.", fuenteRef: "Co‑57 (fuente plana) o Tc‑99m" },
  { id: "spect", nombre: "Gammacámara SPECT", corto: "SPECT", capitulo: "TECDOC‑602 cap. 6, 7 y 8",
    descripcion: "Gammacámara tomográfica: además de los controles planares, centro de rotación y desempeño tomográfico.", fuenteRef: "Co‑57 o Tc‑99m" },
  { id: "petct", nombre: "PET/CT", corto: "PET/CT", capitulo: "OIEA HHS No. 1 (fuera del TECDOC‑602)",
    descripcion: "Tomógrafo PET con CT. El TECDOC‑602 no lo cubre; se usa la guía OIEA de PET/CT.", fuenteRef: "Ge‑68 o F‑18" },
];

export const tipoEquipo = (id: string) => TIPOS_EQUIPO.find((t) => t.id === id) ?? null;

/* ───────────────────────── Frecuencias ───────────────────────── */

export type Frecuencia = "diaria" | "semanal" | "mensual" | "trimestral" | "semestral" | "anual";

export const FRECUENCIAS: Record<Frecuencia, { dias: number; label: string; orden: number; nota: string }> = {
  diaria: { dias: 1, label: "Diaria", orden: 1, nota: "Cada día de uso, antes del primer paciente" },
  semanal: { dias: 7, label: "Semanal", orden: 2, nota: "Una vez por semana" },
  mensual: { dias: 31, label: "Mensual", orden: 3, nota: "Una vez al mes" },
  trimestral: { dias: 92, label: "Trimestral", orden: 4, nota: "Cada 3 meses" },
  semestral: { dias: 183, label: "Semestral", orden: 5, nota: "Cada 6 meses" },
  anual: { dias: 365, label: "Anual / referencia", orden: 6, nota: "Prueba de referencia: al aceptar el equipo, una vez al año y tras cada reparación" },
};
export const ORDEN_FRECUENCIAS: Frecuencia[] = ["diaria", "semanal", "mensual", "trimestral", "semestral", "anual"];

/* ───────────────────────── Radionúclidos de referencia ───────────────────────── */

/** Períodos de semidesintegración en días (NNDC / DDEP). */
export const NUCLIDOS_REF: { id: string; tDias: number; label: string }[] = [
  { id: "Co-57", tDias: 271.74, label: "Co‑57 (271,7 d)" },
  { id: "Cs-137", tDias: 11019, label: "Cs‑137 (30,17 a)" },
  { id: "Ba-133", tDias: 3848.7, label: "Ba‑133 (10,54 a)" },
  { id: "Ge-68", tDias: 270.95, label: "Ge‑68 (271 d)" },
  { id: "Na-22", tDias: 950.6, label: "Na‑22 (2,60 a)" },
  { id: "Tc-99m", tDias: 6.0067 / 24, label: "Tc‑99m (6,01 h)" },
  { id: "I-131", tDias: 8.0252, label: "I‑131 (8,02 d)" },
  { id: "F-18", tDias: 109.77 / 1440, label: "F‑18 (109,8 min)" },
  { id: "Ga-67", tDias: 3.2617, label: "Ga‑67 (3,26 d)" },
];

export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10) + "T00:00:00Z") - Date.parse(a.slice(0, 10) + "T00:00:00Z")) / 86400000);
}
export function sumarDias(iso: string, dias: number): string {
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Actividad de la fuente de referencia decaída a `fecha`. */
export function actividadDecaida(a0: number, nuclido: string, fechaRef: string, fecha: string): number | null {
  const n = NUCLIDOS_REF.find((x) => x.id === nuclido);
  if (!n || !(a0 > 0) || !fechaRef || !fecha) return null;
  const d = diasEntre(fechaRef, fecha);
  return a0 * Math.exp((-Math.LN2 * d) / n.tDias);
}

/** Fecha de hoy en Chile (el servidor corre en UTC). */
export function hoyChile(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/* ───────────────────────── Resultado ───────────────────────── */

export type Estado = "cumple" | "advertencia" | "no_cumple" | "incompleto";

export const ESTADOS: Record<Estado, { label: string; corto: string; chip: string; punto: string }> = {
  cumple: { label: "Cumple", corto: "Cumple", chip: "bg-success-subtle text-success border-success/30", punto: "bg-success" },
  advertencia: { label: "Investigar / repetir", corto: "Investigar", chip: "bg-warning-subtle text-warning border-warning/30", punto: "bg-warning" },
  no_cumple: { label: "No cumple", corto: "No cumple", chip: "bg-danger-subtle text-danger border-danger/30", punto: "bg-danger" },
  incompleto: { label: "Datos incompletos", corto: "Incompleto", chip: "bg-muted text-muted-foreground border-border", punto: "bg-muted-foreground" },
};

const PESO: Record<Estado, number> = { cumple: 0, incompleto: 1, advertencia: 2, no_cumple: 3 };
export function peor(estados: Estado[]): Estado {
  if (!estados.length) return "incompleto";
  // Si todo lo evaluable cumple pero falta algún dato, queda incompleto.
  return estados.reduce((a, b) => (PESO[b] > PESO[a] ? b : a), "cumple" as Estado);
}

export interface Chequeo { label: string; estado: Estado; detalle: string }
export interface Derivado { label: string; valor: number | null; unidad: string; dec?: number }
export interface Evaluacion {
  estado: Estado;
  chequeos: Chequeo[];
  derivados: Derivado[];
  /** Valor que se grafica en tendencias. */
  principal: { label: string; valor: number | null; unidad: string } | null;
}

/* ───────────────────────── Campos y tolerancias ───────────────────────── */

export type FuenteLimite = "TECDOC‑602" | "Fabricante" | "Criterio local" | "OIEA HHS No. 1" | "OIEA HHS No. 6";

export interface Tolerancia { label: string; valor: number; unidad: string; fuente: FuenteLimite; nota?: string }

export type Campo =
  | { key: string; label: string; tipo: "num"; unidad?: string; ayuda?: string; ref?: string; opcional?: boolean; paso?: string }
  | { key: string; label: string; tipo: "serie"; unidad?: string; ayuda?: string; n: number; opcional?: boolean }
  | { key: string; label: string; tipo: "check"; items: string[]; ayuda?: string }
  | { key: string; label: string; tipo: "texto"; ayuda?: string; opcional?: boolean }
  | { key: string; label: string; tipo: "opcion"; opciones: string[]; ayuda?: string };

export type Valores = Record<string, unknown>;

export interface Contexto {
  tol: Record<string, number>;
  /** Actividad de la fuente de referencia decaída al día del control (MBq). */
  actividadFuente: number | null;
}

export type Diagrama =
  | "pozo" | "sonda" | "flood" | "barras" | "espectro" | "cor" | "jaszczak" | "cilindro" | "agua" | "chi2" | "checklist" | "fondo" | "activimetro" | "registro";

export interface Prueba {
  codigo: string;
  tipos: TipoEquipo[];
  nombre: string;
  seccion: string;
  frecuencia: Frecuencia;
  /** Si no cumple, el equipo no debe usarse en pacientes hasta corregir. */
  bloqueante: boolean;
  objetivo: string;
  materiales: string[];
  pasos: string[];
  criterio: string;
  campos: Campo[];
  tolerancias: Record<string, Tolerancia>;
  diagrama: Diagrama;
  /** Se registra en otro módulo (activímetro Anexo QA 08). */
  externo?: { href: string; tipoActivimetro: "precision" | "linealidad" | "fondo" | "geometria" };
  /** Qué valor de hoy puede guardarse como línea base del equipo (referencias[ref]). */
  lineaBase?: { ref: string; label: string; valor: (v: Valores, e: Evaluacion) => number | null };
  evaluar: (v: Valores, ctx: Contexto) => Evaluacion;
}

/* ───────────────────────── Utilidades numéricas ───────────────────────── */

export function n(v: unknown): number | null {
  if (v == null || v === "") return null;
  const x = typeof v === "number" ? v : Number(String(v).replace(",", ".").trim());
  return Number.isFinite(x) ? x : null;
}
export function serie(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v.map(n).filter((x): x is number => x != null);
}
export function fmt(x: number | null | undefined, dec = 2): string {
  if (x == null || !Number.isFinite(x)) return "—";
  return x.toLocaleString("es-CL", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
const pct = (x: number, ref: number) => ((x - ref) / ref) * 100;
/** Límite en formato chileno (coma decimal). */
const fl = (x: number) => x.toLocaleString("es-CL", { maximumFractionDigits: 3 });

/** Valores críticos de χ² (p = 0,05 y 0,95). Exactos para 9 g.l. (10 cuentas, TECDOC 3.3.6); Wilson–Hilferty para otros. */
export function limitesChi2(gl: number): { min: number; max: number } {
  if (gl === 9) return { min: 3.325, max: 16.919 };
  const z = 1.6449;
  const f = (s: number) => gl * Math.pow(1 - 2 / (9 * gl) + s * z * Math.sqrt(2 / (9 * gl)), 3);
  return { min: f(-1), max: f(1) };
}

export function chi2(cuentas: number[]): { media: number; chi2: number; gl: number; cv: number } | null {
  if (cuentas.length < 3) return null;
  const media = cuentas.reduce((a, b) => a + b, 0) / cuentas.length;
  if (!(media > 0)) return null;
  const ss = cuentas.reduce((a, b) => a + (b - media) ** 2, 0);
  const sd = Math.sqrt(ss / (cuentas.length - 1));
  return { media, chi2: ss / media, gl: cuentas.length - 1, cv: (sd / media) * 100 };
}

/* ───────────────────────── Evaluadores reutilizables ───────────────────────── */

function ev(chequeos: Chequeo[], derivados: Derivado[], principal: Evaluacion["principal"]): Evaluacion {
  return { estado: peor(chequeos.map((c) => c.estado)), chequeos, derivados, principal };
}

function chequeoChecklist(v: Valores, key: string, label: string): Chequeo {
  const marcados = (v[key] as Record<string, string> | undefined) ?? {};
  const vals = Object.values(marcados);
  const malos = Object.entries(marcados).filter(([, x]) => x === "no").map(([k]) => k);
  if (!vals.length) return { label, estado: "incompleto", detalle: "Sin ítems revisados." };
  if (malos.length) return { label, estado: "no_cumple", detalle: `Con observación: ${malos.join("; ")}.` };
  return { label, estado: "cumple", detalle: `${vals.length} ítems conformes.` };
}

function evalChecklist(key: string, label: string, itemsTotal: number) {
  return (v: Valores): Evaluacion => {
    const c = chequeoChecklist(v, key, label);
    const marcados = Object.values((v[key] as Record<string, string>) ?? {});
    if (c.estado === "cumple" && marcados.length < itemsTotal) {
      c.estado = "incompleto";
      c.detalle = `Faltan ${itemsTotal - marcados.length} ítems por revisar.`;
    }
    return ev([c], [], null);
  };
}

/** Fondo: un aumento ≥ 20 % sobre la referencia obliga a investigar (TECDOC 2.3.4, 3.3.8, 4.4.5, 6.4.4). */
function evalFondo(unidad: string) {
  return (v: Valores, ctx: Contexto): Evaluacion => {
    const f = n(v.fondo), ref = n(v.fondo_ref);
    const lim = ctx.tol.aumento ?? 20;
    if (f == null) return ev([{ label: "Fondo", estado: "incompleto", detalle: "Falta la lectura de fondo." }], [], null);
    if (ref == null || ref <= 0)
      return ev([{ label: "Fondo", estado: "incompleto", detalle: "Sin fondo de referencia: guarda esta lectura como referencia." }], [], { label: "Fondo", valor: f, unidad });
    const d = pct(f, ref);
    const c: Chequeo = d >= lim
      ? { label: "Fondo vs referencia", estado: "advertencia", detalle: `Aumentó ${fmt(d, 1)} % (≥ ${fl(lim)} %): buscar contaminación o fuentes cercanas, descontaminar y repetir.` }
      : { label: "Fondo vs referencia", estado: "cumple", detalle: `${d >= 0 ? "+" : ""}${fmt(d, 1)} % respecto de la referencia (límite +${fl(lim)} %).` };
    return ev([c], [{ label: "Variación del fondo", valor: d, unidad: "%", dec: 1 }], { label: "Fondo", valor: f, unidad });
  };
}

/** Posición del fotopico respecto de la energía nominal. */
function evalPico(defEnergia: number) {
  return (v: Valores, ctx: Contexto): Evaluacion => {
    const e0 = n(v.energia) ?? defEnergia, p = n(v.pico);
    const lim = ctx.tol.desvio ?? 2;
    if (p == null) return ev([{ label: "Fotopico", estado: "incompleto", detalle: "Falta la posición medida del fotopico." }], [], null);
    const d = pct(p, e0);
    const c: Chequeo = Math.abs(d) <= lim
      ? { label: "Fotopico centrado", estado: "cumple", detalle: `Desvío ${fmt(d, 2)} % (±${fl(lim)} %).` }
      : { label: "Fotopico centrado", estado: "no_cumple", detalle: `Desvío ${fmt(d, 2)} % fuera de ±${fl(lim)} %: reajustar la ventana/ganancia antes de usar.` };
    const extra: Chequeo[] = [];
    if (v.visual === "no") extra.push({ label: "Forma del espectro", estado: "no_cumple", detalle: "Espectro anómalo (pico ensanchado o doble): revisar cristal/fotomultiplicadores." });
    return ev([c, ...extra], [{ label: "Desvío del pico", valor: d, unidad: "%", dec: 2 }], { label: "Fotopico", valor: p, unidad: "keV" });
  };
}

/** Sensibilidad con fuente de referencia: límite estadístico 2σ del conteo (TECDOC 3.3.5) y desvío porcentual. */
function evalSensibilidadConteo(v: Valores, ctx: Contexto): Evaluacion {
  const N = n(v.cuentas), t = n(v.tiempo), fondo = n(v.fondo_cps) ?? 0, ref = n(v.tasa_ref);
  if (N == null || t == null || t <= 0) return ev([{ label: "Sensibilidad", estado: "incompleto", detalle: "Faltan cuentas o tiempo." }], [], null);
  const tasa = N / t - fondo;
  const der: Derivado[] = [{ label: "Tasa neta", valor: tasa, unidad: "cps", dec: 1 }];
  const ch: Chequeo[] = [];
  if (N < 10000) ch.push({ label: "Estadística", estado: "advertencia", detalle: `Solo ${N} cuentas: el TECDOC pide ≥ 10 000 para que el error aleatorio sea ≤ 1 %.` });
  if (ctx.actividadFuente) der.push({ label: "Sensibilidad", valor: tasa / ctx.actividadFuente, unidad: "cps/MBq", dec: 2 });
  if (ref == null || ref <= 0) {
    ch.push({ label: "Tasa vs referencia", estado: "incompleto", detalle: "Sin tasa de referencia: guarda esta medición como línea base." });
  } else {
    // La referencia se corrige por decaimiento si conocemos la fuente: el usuario ingresa la tasa ya corregida.
    const lim2s = 2 * Math.sqrt(Math.max(tasa, 1) / t);
    const d = tasa - ref;
    const dp = pct(tasa, ref);
    der.push({ label: "Desvío", valor: dp, unidad: "%", dec: 2 }, { label: "Límite 2σ", valor: lim2s, unidad: "cps", dec: 2 });
    const tolPct = ctx.tol.desvio ?? 5;
    if (Math.abs(d) <= lim2s) ch.push({ label: "Dentro de 2σ", estado: "cumple", detalle: `Diferencia ${fmt(d, 1)} cps ≤ 2σ = ${fmt(lim2s, 1)} cps.` });
    else if (Math.abs(dp) <= tolPct) ch.push({ label: "Fuera de 2σ", estado: "advertencia", detalle: `Diferencia ${fmt(d, 1)} cps > 2σ (${fmt(lim2s, 1)}), desvío ${fmt(dp, 1)} %: repetir. Dos resultados seguidos fuera indican cambio de sensibilidad.` });
    else ch.push({ label: "Sensibilidad", estado: "no_cumple", detalle: `Desvío ${fmt(dp, 1)} % (> ±${tolPct} %): revisar ajuste del pico, alto voltaje y geometría.` });
  }
  return ev(ch, der, { label: "Tasa neta", valor: tasa, unidad: "cps" });
}

function evalChi2(v: Valores): Evaluacion {
  const c = serie(v.cuentas);
  const r = chi2(c);
  if (!r) return ev([{ label: "χ²", estado: "incompleto", detalle: "Ingresa al menos 3 conteos (el TECDOC usa 10)." }], [], null);
  const lim = limitesChi2(r.gl);
  const ch: Chequeo[] = [];
  if (c.length !== 10) ch.push({ label: "Número de conteos", estado: "advertencia", detalle: `Se ingresaron ${c.length}; el TECDOC 3.3.6 usa 10 (límites 3,33–16,92).` });
  if (Math.min(...c) < 10000) ch.push({ label: "Estadística", estado: "advertencia", detalle: "Algún conteo < 10 000 cuentas." });
  if (r.chi2 > lim.max) ch.push({ label: "Precisión de conteo", estado: "no_cumple", detalle: `χ² = ${fmt(r.chi2, 2)} > ${fmt(lim.max, 2)}: variación mayor que la estadística (inestabilidad electrónica). Repetir; si persiste, servicio técnico.` });
  else if (r.chi2 < lim.min) ch.push({ label: "Precisión de conteo", estado: "advertencia", detalle: `χ² = ${fmt(r.chi2, 2)} < ${fmt(lim.min, 2)}: variación menor que la esperada por azar (posible falla del contador). Repetir.` });
  else ch.push({ label: "Precisión de conteo", estado: "cumple", detalle: `χ² = ${fmt(r.chi2, 2)} dentro de ${fmt(lim.min, 2)}–${fmt(lim.max, 2)} (${r.gl} g.l., p 0,05–0,95).` });
  return ev(ch, [
    { label: "Media", valor: r.media, unidad: "cuentas", dec: 0 },
    { label: "χ²", valor: r.chi2, unidad: "", dec: 2 },
    { label: "CV", valor: r.cv, unidad: "%", dec: 2 },
  ], { label: "χ²", valor: r.chi2, unidad: "" });
}

/** Resolución energética % FWHM contra límite del fabricante. */
function evalResolucion(v: Valores, ctx: Contexto): Evaluacion {
  const fw = n(v.fwhm), p = n(v.pico);
  const lim = ctx.tol.max ?? 10;
  if (fw == null || p == null || p <= 0) return ev([{ label: "Resolución", estado: "incompleto", detalle: "Faltan FWHM o energía del pico." }], [], null);
  const r = (fw / p) * 100;
  const c: Chequeo = r <= lim
    ? { label: "Resolución energética", estado: "cumple", detalle: `${fmt(r, 1)} % ≤ ${fl(lim)} %.` }
    : { label: "Resolución energética", estado: "no_cumple", detalle: `${fmt(r, 1)} % > ${fl(lim)} %: posible hidratación del cristal o fotomultiplicador degradado.` };
  return ev([c], [{ label: "Resolución", valor: r, unidad: "% FWHM", dec: 1 }], { label: "Resolución", valor: r, unidad: "%" });
}

/** Valor ≤ límite. */
function evalMax(key: string, label: string, unidad: string, tolKey = "max", consejo = "") {
  return (v: Valores, ctx: Contexto): Evaluacion => {
    const x = n(v[key]);
    const lim = ctx.tol[tolKey] ?? 0;
    if (x == null) return ev([{ label, estado: "incompleto", detalle: `Falta ${label.toLowerCase()}.` }], [], null);
    const c: Chequeo = x <= lim
      ? { label, estado: "cumple", detalle: `${fmt(x, 2)} ${unidad} ≤ ${fl(lim)} ${unidad}.` }
      : { label, estado: "no_cumple", detalle: `${fmt(x, 2)} ${unidad} > ${fl(lim)} ${unidad}.${consejo ? " " + consejo : ""}` };
    return ev([c], [], { label, valor: x, unidad });
  };
}

/* ── Gammacámara ── */

export function uniformidadIntegral(max: number, min: number): number | null {
  if (!(max > 0) || !(min >= 0) || max < min) return null;
  return ((max - min) / (max + min)) * 100;
}

function evalFlood(v: Valores, ctx: Contexto): Evaluacion {
  const ch: Chequeo[] = [];
  const der: Derivado[] = [];
  if (v.visual === "no") ch.push({ label: "Imagen de uniformidad", estado: "no_cumple", detalle: "Se ven zonas frías/calientes o patrón de tubos: no usar en pacientes; revisar pico y corrección de uniformidad." });
  else if (v.visual === "si") ch.push({ label: "Imagen de uniformidad", estado: "cumple", detalle: "Sin defectos visibles." });
  else ch.push({ label: "Imagen de uniformidad", estado: "incompleto", detalle: "Falta la inspección visual de la imagen." });

  const ui = n(v.ui_cfov);
  if (ui != null) {
    const lim = ctx.tol.ui_cfov ?? 5;
    ch.push(ui <= lim
      ? { label: "Uniformidad integral CFOV", estado: "cumple", detalle: `${fmt(ui, 2)} % ≤ ${fl(lim)} %.` }
      : { label: "Uniformidad integral CFOV", estado: "no_cumple", detalle: `${fmt(ui, 2)} % > ${fl(lim)} %.` });
    der.push({ label: "UI CFOV", valor: ui, unidad: "%", dec: 2 });
  }
  const tasa = n(v.tasa), ref = n(v.tasa_ref);
  let principal: Evaluacion["principal"] = ui != null ? { label: "UI CFOV", valor: ui, unidad: "%" } : null;
  if (tasa != null) {
    if (ctx.actividadFuente) der.push({ label: "Sensibilidad", valor: tasa / ctx.actividadFuente, unidad: "cps/MBq", dec: 1 });
    if (ref != null && ref > 0) {
      const d = pct(tasa, ref), lim = ctx.tol.sens ?? 10;
      der.push({ label: "Desvío de sensibilidad", valor: d, unidad: "%", dec: 1 });
      ch.push(Math.abs(d) <= lim
        ? { label: "Sensibilidad vs referencia", estado: "cumple", detalle: `${fmt(d, 1)} % (±${fl(lim)} %).` }
        : { label: "Sensibilidad vs referencia", estado: "no_cumple", detalle: `${fmt(d, 1)} % fuera de ±${fl(lim)} %: revisar pico, colimador y actividad de la fuente.` });
    }
    if (!principal) principal = { label: "Tasa de conteo", valor: tasa, unidad: "cps" };
  }
  return ev(ch, der, principal);
}

function evalUniformidadIntrinseca(v: Valores, ctx: Contexto): Evaluacion {
  const ch: Chequeo[] = [];
  const der: Derivado[] = [];
  let uiC = n(v.ui_cfov);
  const mx = n(v.max_cfov), mn = n(v.min_cfov);
  if (uiC == null && mx != null && mn != null) {
    uiC = uniformidadIntegral(mx, mn);
    if (uiC != null) der.push({ label: "UI CFOV calculada", valor: uiC, unidad: "%", dec: 2 });
  }
  const pares: [string, number | null, string][] = [
    ["Integral UFOV", n(v.ui_ufov), "ui_ufov"],
    ["Integral CFOV", uiC, "ui_cfov"],
    ["Diferencial UFOV", n(v.ud_ufov), "ud_ufov"],
    ["Diferencial CFOV", n(v.ud_cfov), "ud_cfov"],
  ];
  for (const [label, x, k] of pares) {
    if (x == null) continue;
    const lim = ctx.tol[k] ?? 0;
    ch.push(x <= lim
      ? { label: `Uniformidad ${label}`, estado: "cumple", detalle: `${fmt(x, 2)} % ≤ ${fl(lim)} %.` }
      : { label: `Uniformidad ${label}`, estado: "no_cumple", detalle: `${fmt(x, 2)} % > ${fl(lim)} %: rehacer mapa de corrección de uniformidad/linealidad o llamar al servicio técnico.` });
  }
  if (!ch.length) ch.push({ label: "Uniformidad", estado: "incompleto", detalle: "Ingresa al menos la uniformidad integral CFOV (o máximo y mínimo del CFOV)." });
  const cuentas = n(v.cuentas_mill);
  if (cuentas != null && cuentas < 5) ch.push({ label: "Estadística", estado: "advertencia", detalle: `${cuentas} M cuentas: para uniformidad intrínseca se recomiendan ≥ 30 M (≥ 10 000 cuentas/píxel en CFOV).` });
  return ev(ch, der, uiC != null ? { label: "UI CFOV", valor: uiC, unidad: "%" } : null);
}

function evalBarras(v: Valores): Evaluacion {
  const ref = n(v.barra_ref);
  const cuad = serie(v.barras);
  const ch: Chequeo[] = [];
  if (!cuad.length) return ev([{ label: "Resolución", estado: "incompleto", detalle: "Ingresa la barra más fina resuelta." }], [], null);
  const peorB = Math.max(...cuad);
  if (ref == null) ch.push({ label: "Resolución vs referencia", estado: "incompleto", detalle: "Sin barra de referencia: guarda esta como línea base." });
  else ch.push(peorB <= ref
    ? { label: "Resolución vs referencia", estado: "cumple", detalle: `Barra más fina resuelta ${fmt(peorB, 1)} mm (referencia ${fmt(ref, 1)} mm).` }
    : { label: "Resolución vs referencia", estado: "no_cumple", detalle: `Solo se resuelven barras de ${fmt(peorB, 1)} mm (referencia ${fmt(ref, 1)} mm): pérdida de resolución.` });
  if (v.linealidad === "no") ch.push({ label: "Linealidad espacial", estado: "no_cumple", detalle: "Barras onduladas o curvas: revisar corrección de linealidad." });
  else if (v.linealidad === "si") ch.push({ label: "Linealidad espacial", estado: "cumple", detalle: "Barras rectas en todo el campo." });
  return ev(ch, [{ label: "Barra más fina (peor cuadrante)", valor: peorB, unidad: "mm", dec: 1 }], { label: "Barra resuelta", valor: peorB, unidad: "mm" });
}

function evalSensPlanar(v: Valores, ctx: Contexto): Evaluacion {
  const tasa = n(v.tasa), fondo = n(v.fondo_cps) ?? 0, a = n(v.actividad) ?? ctx.actividadFuente, ref = n(v.sens_ref);
  if (tasa == null || a == null || a <= 0) return ev([{ label: "Sensibilidad", estado: "incompleto", detalle: "Faltan tasa de conteo o actividad." }], [], null);
  const s = (tasa - fondo) / a;
  const ch: Chequeo[] = [];
  if (ref == null || ref <= 0) ch.push({ label: "Sensibilidad vs referencia", estado: "incompleto", detalle: "Sin referencia: guarda esta medición como línea base." });
  else {
    const d = pct(s, ref), lim = ctx.tol.desvio ?? 5;
    ch.push(Math.abs(d) <= lim
      ? { label: "Sensibilidad vs referencia", estado: "cumple", detalle: `${fmt(d, 1)} % (±${fl(lim)} %).` }
      : { label: "Sensibilidad vs referencia", estado: "no_cumple", detalle: `${fmt(d, 1)} % fuera de ±${fl(lim)} %.` });
  }
  return ev(ch, [{ label: "Sensibilidad", valor: s, unidad: "cps/MBq", dec: 1 }], { label: "Sensibilidad", valor: s, unidad: "cps/MBq" });
}

/* ── SPECT ── */

function evalCor(v: Valores, ctx: Contexto): Evaluacion {
  const px = n(v.pixel_mm);
  const offs = serie(v.offsets);
  if (!offs.length) return ev([{ label: "Centro de rotación", estado: "incompleto", detalle: "Ingresa el desplazamiento de cada cabezal." }], [], null);
  const peorO = Math.max(...offs.map(Math.abs));
  const lim = ctx.tol.max_px ?? 0.5;
  const der: Derivado[] = [{ label: "Mayor desplazamiento", valor: peorO, unidad: "píxel", dec: 2 }];
  if (px) der.push({ label: "En mm", valor: peorO * px, unidad: "mm", dec: 2 });
  const c: Chequeo = peorO <= lim
    ? { label: "Desplazamiento del COR", estado: "cumple", detalle: `${fmt(peorO, 2)} píxel ≤ ${fl(lim)} píxel.` }
    : { label: "Desplazamiento del COR", estado: "no_cumple", detalle: `${fmt(peorO, 2)} píxel > ${fl(lim)}: produce artefactos en anillo y pérdida de resolución; recalibrar el COR antes de adquirir SPECT.` };
  return ev([c], der, { label: "COR", valor: peorO, unidad: "píxel" });
}

function evalPixel(v: Valores, ctx: Contexto): Evaluacion {
  const d = n(v.distancia_mm), p = n(v.distancia_px), nom = n(v.pixel_nominal);
  if (d == null || p == null || p <= 0) return ev([{ label: "Tamaño de píxel", estado: "incompleto", detalle: "Faltan distancia real o en píxeles." }], [], null);
  const px = d / p;
  const ch: Chequeo[] = [];
  if (nom) {
    const dv = pct(px, nom), lim = ctx.tol.desvio ?? 2;
    ch.push(Math.abs(dv) <= lim
      ? { label: "Píxel vs nominal", estado: "cumple", detalle: `${fmt(dv, 2)} % (±${fl(lim)} %).` }
      : { label: "Píxel vs nominal", estado: "no_cumple", detalle: `${fmt(dv, 2)} % fuera de ±${fl(lim)} %: corregir calibración (afecta atenuación y volúmenes).` });
  } else ch.push({ label: "Píxel vs nominal", estado: "incompleto", detalle: "Ingresa el tamaño nominal del píxel." });
  if (v.ejes === "no") ch.push({ label: "Igual en X e Y", estado: "no_cumple", detalle: "El píxel difiere entre X e Y." });
  return ev(ch, [{ label: "Tamaño de píxel medido", valor: px, unidad: "mm", dec: 3 }], { label: "Píxel", valor: px, unidad: "mm" });
}

function evalJaszczak(v: Valores): Evaluacion {
  const r = n(v.varilla), ref = n(v.varilla_ref);
  const ch: Chequeo[] = [];
  if (r == null) return ev([{ label: "Desempeño tomográfico", estado: "incompleto", detalle: "Ingresa la varilla más fina visible." }], [], null);
  if (ref == null) ch.push({ label: "Varillas vs referencia", estado: "incompleto", detalle: "Sin referencia: guarda esta como línea base." });
  else ch.push(r <= ref
    ? { label: "Varillas vs referencia", estado: "cumple", detalle: `Se ven varillas de ${fmt(r, 1)} mm (referencia ${fmt(ref, 1)} mm).` }
    : { label: "Varillas vs referencia", estado: "no_cumple", detalle: `Solo se ven varillas de ${fmt(r, 1)} mm (referencia ${fmt(ref, 1)} mm).` });
  if (v.anillos === "si") ch.push({ label: "Artefactos en anillo", estado: "no_cumple", detalle: "Anillos en cortes uniformes: revisar COR y mapa de uniformidad." });
  else if (v.anillos === "no") ch.push({ label: "Artefactos en anillo", estado: "cumple", detalle: "Sin anillos." });
  return ev(ch, [], { label: "Varilla visible", valor: r, unidad: "mm" });
}

/* ── PET/CT ── */

export function suvCilindro(o: { concentracion_kbq_ml: number; actividad_mbq: number; volumen_ml: number; minutos: number }): number | null {
  const { concentracion_kbq_ml: c, actividad_mbq: a, volumen_ml: vol, minutos } = o;
  if (!(c > 0) || !(a > 0) || !(vol > 0)) return null;
  const aScan = a * Math.exp((-Math.LN2 * (minutos || 0)) / 109.77); // F‑18
  return c / ((aScan * 1000) / vol);
}

function evalSuv(v: Valores, ctx: Contexto): Evaluacion {
  const s = suvCilindro({ concentracion_kbq_ml: n(v.concentracion) ?? 0, actividad_mbq: n(v.actividad) ?? 0, volumen_ml: n(v.volumen) ?? 0, minutos: n(v.minutos) ?? 0 });
  if (s == null) return ev([{ label: "SUV", estado: "incompleto", detalle: "Faltan concentración, actividad o volumen." }], [], null);
  const lim = ctx.tol.desvio ?? 10;
  const d = (s - 1) * 100;
  const c: Chequeo = Math.abs(d) <= lim
    ? { label: "SUV medio del cilindro", estado: "cumple", detalle: `SUV = ${fmt(s, 3)} (1,00 ± ${fl(lim / 100)}).` }
    : { label: "SUV medio del cilindro", estado: "no_cumple", detalle: `SUV = ${fmt(s, 3)} fuera de 1,00 ± ${fl(lim / 100)}: revisar calibración cruzada PET‑activímetro, horas y volumen.` };
  return ev([c], [{ label: "SUV", valor: s, unidad: "", dec: 3 }, { label: "Desvío", valor: d, unidad: "%", dec: 1 }], { label: "SUV", valor: s, unidad: "" });
}

function evalAgua(v: Valores, ctx: Contexto): Evaluacion {
  const hu = n(v.hu), ruido = n(v.ruido), ruidoRef = n(v.ruido_ref);
  if (hu == null) return ev([{ label: "Número CT del agua", estado: "incompleto", detalle: "Falta el valor medio en HU." }], [], null);
  const lim = ctx.tol.hu ?? 4;
  const ch: Chequeo[] = [Math.abs(hu) <= lim
    ? { label: "Número CT del agua", estado: "cumple", detalle: `${fmt(hu, 1)} HU (0 ± ${fl(lim)}).` }
    : { label: "Número CT del agua", estado: "no_cumple", detalle: `${fmt(hu, 1)} HU fuera de 0 ± ${fl(lim)}: afecta la corrección de atenuación PET; recalibrar aire/agua.` }];
  if (ruido != null && ruidoRef != null && ruidoRef > 0) {
    const d = pct(ruido, ruidoRef), lr = ctx.tol.ruido ?? 20;
    ch.push(d <= lr
      ? { label: "Ruido", estado: "cumple", detalle: `σ ${fmt(ruido, 1)} HU (${fmt(d, 0)} % vs referencia).` }
      : { label: "Ruido", estado: "advertencia", detalle: `σ ${fmt(ruido, 1)} HU, ${fmt(d, 0)} % sobre la referencia.` });
  }
  return ev(ch, [], { label: "HU agua", valor: hu, unidad: "HU" });
}

function evalSiNo(key: string, label: string, malo: string) {
  return (v: Valores): Evaluacion => {
    const x = v[key];
    const c: Chequeo = x === "si" ? { label, estado: "cumple", detalle: "Conforme." }
      : x === "no" ? { label, estado: "no_cumple", detalle: malo }
      : { label, estado: "incompleto", detalle: "Sin respuesta." };
    return ev([c], [], null);
  };
}

/* ───────────────────────── Catálogo ───────────────────────── */

const CHECK_SONDA = ["Colimador sin daños y bien fijado", "Soporte y brazo firmes, sin juego", "Cables y conectores en buen estado", "Distancia de medición marcada (p. ej. 25 cm)"];
const CHECK_CAMARA = ["Colimador sin abolladuras ni perforaciones", "Fijaciones del colimador y del cabezal firmes", "Sensores anticolisión / de contacto funcionan", "Camilla y controles de movimiento operan suavemente", "Sin alarmas en la consola"];
const CHECK_POZO = ["Pozo limpio, sin contaminación visible", "Inserto/porta‑muestras presente", "Blindaje completo", "Pantalla, impresora y botones funcionan"];
const CHECK_ACT = ["Cámara y pozo limpios, con inserto (portaviales/jeringas)", "Pantalla y selector de radionúclido funcionan", "Fecha y hora correctas", "Ajuste de cero / alto voltaje según manual"];

export const PRUEBAS: Prueba[] = [
  /* ── Activímetro (cap. 2) ── */
  {
    codigo: "act_inspeccion", tipos: ["activimetro"], nombre: "Inspección física y funcional", seccion: "2.3.1", frecuencia: "diaria", bloqueante: false,
    objetivo: "Detectar daños, contaminación o desajustes evidentes antes de medir dosis.",
    materiales: ["Ninguno"], pasos: ["Revisar visualmente la cámara, el inserto y los cables.", "Verificar fecha, hora y radionúclidos programados.", "Registrar cualquier observación."],
    criterio: "Todos los ítems conformes.", campos: [{ key: "items", label: "Lista de verificación", tipo: "check", items: CHECK_ACT }],
    tolerancias: {}, diagrama: "checklist", evaluar: evalChecklist("items", "Inspección", CHECK_ACT.length),
  },
  {
    codigo: "act_reproducibilidad", tipos: ["activimetro"], nombre: "Reproducibilidad con fuente de referencia", seccion: "2.4.1", frecuencia: "diaria", bloqueante: true,
    objetivo: "Comprobar cada día que el activímetro mide igual la fuente de larga vida (constancia).",
    materiales: ["Fuente sellada de Cs‑137 (o Ba‑133/Co‑57) con certificado"],
    pasos: ["Medir el fondo.", "Colocar la fuente en el inserto en posición fija.", "Medir con el ajuste del radionúclido de la fuente (y con los ajustes de uso clínico: Tc‑99m, I‑131, F‑18…).", "Comparar con la actividad esperada (certificado decaído)."],
    criterio: "Cada lectura dentro de ±5 % de la actividad esperada (TECDOC 2.4.1).",
    campos: [
      { key: "lectura", label: "Lectura (con fondo restado)", tipo: "num", unidad: "MBq", paso: "0.01" },
      { key: "esperada", label: "Actividad esperada hoy", tipo: "num", unidad: "MBq", ayuda: "Se calcula con la fuente de referencia del equipo; puedes corregirla.", paso: "0.01" },
    ],
    tolerancias: { desvio: { label: "Desvío máximo", valor: 5, unidad: "%", fuente: "TECDOC‑602" } },
    diagrama: "activimetro",
    evaluar: (v, ctx) => {
      const l = n(v.lectura), e = n(v.esperada) ?? ctx.actividadFuente;
      if (l == null || e == null || e <= 0) return ev([{ label: "Reproducibilidad", estado: "incompleto", detalle: "Faltan lectura o actividad esperada." }], [], null);
      const d = pct(l, e), lim = ctx.tol.desvio ?? 5;
      return ev([Math.abs(d) <= lim
        ? { label: "Lectura vs esperada", estado: "cumple", detalle: `${fmt(d, 2)} % (±${fl(lim)} %).` }
        : { label: "Lectura vs esperada", estado: "no_cumple", detalle: `${fmt(d, 2)} % fuera de ±${fl(lim)} %: no medir dosis de pacientes; repetir y revisar ajustes.` }],
        [{ label: "Desvío", valor: d, unidad: "%", dec: 2 }], { label: "Desvío", valor: d, unidad: "%" });
    },
  },
  ...(["precision", "linealidad", "fondo", "geometria"] as const).map((t): Prueba => ({
    codigo: `act_${t}`, tipos: ["activimetro"],
    nombre: { precision: "Precisión y exactitud", linealidad: "Linealidad de respuesta en actividad", fondo: "Respuesta al fondo", geometria: "Geometría / volumen" }[t],
    seccion: { precision: "2.3.2", linealidad: "2.3.3", fondo: "2.3.4 / 2.4.2", geometria: "Anexo QA 08" }[t],
    frecuencia: ({ precision: "trimestral", linealidad: "trimestral", fondo: "semanal", geometria: "anual" } as const)[t],
    bloqueante: t !== "geometria",
    objetivo: {
      precision: "Verificar que las lecturas repetidas son consistentes (precisión) y concuerdan con el certificado (exactitud).",
      linealidad: "Verificar que la respuesta es lineal en todo el rango de actividades clínicas (decaimiento de Tc‑99m).",
      fondo: "Detectar contaminación del pozo o fuentes cercanas que alteren las lecturas.",
      geometria: "Cuantificar el efecto del volumen y del contenedor (vial/jeringa) en la lectura.",
    }[t],
    materiales: [{ precision: "Fuentes certificadas (Co‑57, Cs‑137, Ba‑133)", linealidad: "Vial de Tc‑99m de alta actividad", fondo: "Ninguno", geometria: "Jeringa/vial, Tc‑99m y agua" }[t]],
    pasos: ["Se registra en el módulo del activímetro (Anexo QA 08 del servicio), que ya calcula este control."],
    criterio: { precision: "Precisión ±5 %; exactitud ±10 %.", linealidad: "±10 % respecto de la recta ajustada.", fondo: "Investigar si aumenta ≥ 20 %.", geometria: "±10 %." }[t],
    campos: [], tolerancias: {}, diagrama: t === "fondo" ? "fondo" : "activimetro",
    externo: { href: `/quality-control/activimetro/${t}`, tipoActivimetro: t },
    evaluar: () => ev([], [], null),
  })),

  /* ── Contador de pozo (cap. 3) ── */
  {
    codigo: "cp_inspeccion", tipos: ["contador_pozo"], nombre: "Inspección física", seccion: "3.3.1", frecuencia: "mensual", bloqueante: false,
    objetivo: "Confirmar que el sistema está completo, limpio y operativo.", materiales: ["Ninguno"],
    pasos: ["Revisar el pozo y el blindaje.", "Probar teclado, pantalla e impresora.", "Anotar observaciones."],
    criterio: "Todos los ítems conformes.", campos: [{ key: "items", label: "Lista de verificación", tipo: "check", items: CHECK_POZO }],
    tolerancias: {}, diagrama: "checklist", evaluar: evalChecklist("items", "Inspección", CHECK_POZO.length),
  },
  {
    codigo: "cp_pico", tipos: ["contador_pozo"], nombre: "Ajuste del pico del analizador", seccion: "3.4.1", frecuencia: "diaria", bloqueante: true,
    objetivo: "Asegurar que la ventana del analizador está centrada en el fotopico del radionúclido.",
    materiales: ["Fuente de Cs‑137 (662 keV) o del radionúclido de trabajo"],
    pasos: ["Colocar la fuente en el pozo.", "Hacer el barrido o leer el espectro en la consola.", "Anotar la energía donde queda el máximo del fotopico."],
    criterio: "Pico dentro de ±2 % de la energía nominal (criterio local; ajustable).",
    campos: [
      { key: "energia", label: "Energía nominal", tipo: "num", unidad: "keV", ayuda: "662 para Cs‑137; 364 para I‑131; 140 para Tc‑99m." },
      { key: "pico", label: "Pico medido", tipo: "num", unidad: "keV" },
      { key: "visual", label: "Forma del espectro normal", tipo: "opcion", opciones: ["si", "no"] },
    ],
    tolerancias: { desvio: { label: "Desvío del pico", valor: 2, unidad: "%", fuente: "Criterio local" } },
    diagrama: "espectro", evaluar: evalPico(662),
  },
  {
    codigo: "cp_fondo", tipos: ["contador_pozo"], nombre: "Tasa de conteo de fondo", seccion: "3.4.2", frecuencia: "diaria", bloqueante: true,
    objetivo: "Detectar contaminación del pozo o fuentes cercanas.", materiales: ["Ninguno (pozo vacío)"],
    pasos: ["Retirar toda fuente del entorno.", "Contar el fondo con la ventana de trabajo (≥ 1 000 cuentas).", "Comparar con el fondo de referencia."],
    criterio: "Investigar si aumenta ≥ 20 % (TECDOC 3.3.8).",
    campos: [
      { key: "fondo", label: "Fondo", tipo: "num", unidad: "cps" },
      { key: "fondo_ref", label: "Fondo de referencia", tipo: "num", unidad: "cps", ref: "fondo_cps" },
    ],
    tolerancias: { aumento: { label: "Aumento que obliga a investigar", valor: 20, unidad: "%", fuente: "TECDOC‑602" } },
    diagrama: "fondo", lineaBase: { ref: "fondo_cps", label: "Fondo de hoy como fondo de referencia", valor: (v) => n(v.fondo) },
    evaluar: evalFondo("cps"),
  },
  {
    codigo: "cp_sensibilidad", tipos: ["contador_pozo"], nombre: "Sensibilidad con fuente de referencia", seccion: "3.3.5", frecuencia: "mensual", bloqueante: false,
    objetivo: "Verificar que la eficiencia de conteo no cambió.",
    materiales: ["Fuente de referencia de vida larga (Cs‑137)"],
    pasos: ["Contar la fuente en posición fija hasta ≥ 10 000 cuentas.", "Restar el fondo.", "Comparar con la tasa de referencia corregida por decaimiento."],
    criterio: "Diferencia dentro de 2σ = 2√(R/t) (TECDOC 3.3.5). Fuera de 2σ: repetir; dos seguidos fuera = cambio real.",
    campos: [
      { key: "cuentas", label: "Cuentas totales", tipo: "num", unidad: "cuentas" },
      { key: "tiempo", label: "Tiempo de conteo", tipo: "num", unidad: "s" },
      { key: "fondo_cps", label: "Fondo", tipo: "num", unidad: "cps", ref: "fondo_cps", opcional: true },
      { key: "tasa_ref", label: "Tasa neta de referencia (corregida a hoy)", tipo: "num", unidad: "cps", ref: "tasa_ref" },
    ],
    tolerancias: { desvio: { label: "Desvío que pasa de 'repetir' a 'no cumple'", valor: 5, unidad: "%", fuente: "Criterio local" } },
    diagrama: "pozo", lineaBase: { ref: "tasa_ref", label: "Tasa neta de hoy como referencia (se corrige por decaimiento)", valor: (_v, e) => e.principal?.valor ?? null },
    evaluar: evalSensibilidadConteo,
  },
  {
    codigo: "cp_chi2", tipos: ["contador_pozo"], nombre: "Precisión de conteo (prueba χ²)", seccion: "3.3.6", frecuencia: "trimestral", bloqueante: false,
    objetivo: "Comprobar que la variación entre conteos repetidos es la esperada por la estadística de Poisson.",
    materiales: ["Fuente de vida larga"], pasos: ["Hacer 10 conteos de la fuente sin moverla, cada uno ≥ 10 000 cuentas.", "Ingresar los 10 valores; el χ² se calcula solo."],
    criterio: "3,33 ≤ χ² ≤ 16,92 para 10 conteos (TECDOC 3.3.6).",
    campos: [{ key: "cuentas", label: "Conteos", tipo: "serie", n: 10, unidad: "cuentas" }],
    tolerancias: {}, diagrama: "chi2", evaluar: evalChi2,
  },
  {
    codigo: "cp_resolucion", tipos: ["contador_pozo"], nombre: "Resolución energética", seccion: "3.3.4", frecuencia: "semestral", bloqueante: false,
    objetivo: "Detectar degradación del cristal o del fotomultiplicador.", materiales: ["Fuente de Cs‑137"],
    pasos: ["Adquirir el espectro con ≥ 2 500 cuentas en el canal del pico.", "Medir el ancho a media altura (FWHM).", "Resolución = FWHM / energía del pico × 100."],
    criterio: "Igual o mejor que la especificación del fabricante (típico ≈ 9 % para Cs‑137).",
    campos: [{ key: "pico", label: "Energía del pico", tipo: "num", unidad: "keV" }, { key: "fwhm", label: "FWHM", tipo: "num", unidad: "keV" }],
    tolerancias: { max: { label: "Resolución máxima", valor: 10, unidad: "%", fuente: "Fabricante", nota: "El TECDOC cita ~9 % típico para Cs‑137." } },
    diagrama: "espectro", evaluar: evalResolucion,
  },

  /* ── Sonda de captación (cap. 4) ── */
  {
    codigo: "sc_inspeccion", tipos: ["sonda_captacion"], nombre: "Montaje de colimador y sonda", seccion: "4.4.1", frecuencia: "diaria", bloqueante: false,
    objetivo: "Asegurar la geometría de medición antes de medir pacientes.", materiales: ["Ninguno"],
    pasos: ["Revisar fijación del colimador.", "Verificar movimiento y bloqueo del brazo.", "Confirmar la distancia de medición."],
    criterio: "Todos los ítems conformes.", campos: [{ key: "items", label: "Lista de verificación", tipo: "check", items: CHECK_SONDA }],
    tolerancias: {}, diagrama: "sonda", evaluar: evalChecklist("items", "Montajes", CHECK_SONDA.length),
  },
  {
    codigo: "sc_pico", tipos: ["sonda_captacion"], nombre: "Ajuste del pico del analizador", seccion: "4.4.3", frecuencia: "diaria", bloqueante: true,
    objetivo: "Ventana centrada en el fotopico (I‑131 364 keV o Cs‑137 662 keV).", materiales: ["Fuente de Cs‑137 o I‑131"],
    pasos: ["Colocar la fuente frente a la sonda.", "Leer la posición del fotopico.", "Reajustar si se desplazó."],
    criterio: "Pico dentro de ±2 % de la energía nominal (criterio local).",
    campos: [
      { key: "energia", label: "Energía nominal", tipo: "num", unidad: "keV" },
      { key: "pico", label: "Pico medido", tipo: "num", unidad: "keV" },
      { key: "visual", label: "Forma del espectro normal", tipo: "opcion", opciones: ["si", "no"] },
    ],
    tolerancias: { desvio: { label: "Desvío del pico", valor: 2, unidad: "%", fuente: "Criterio local" } },
    diagrama: "espectro", evaluar: evalPico(364),
  },
  {
    codigo: "sc_sensibilidad", tipos: ["sonda_captacion"], nombre: "Sensibilidad de la sonda", seccion: "4.4.4", frecuencia: "diaria", bloqueante: true,
    objetivo: "Verificar la eficiencia con una fuente de referencia en geometría fija (fantoma de cuello).",
    materiales: ["Fuente de referencia (Cs‑137 / Ba‑133 'mock iodine')", "Fantoma de cuello (opcional)"],
    pasos: ["Colocar la fuente en el fantoma a la distancia de trabajo.", "Contar ≥ 10 000 cuentas.", "Restar el fondo y comparar con la referencia."],
    criterio: "Dentro de 2σ de la referencia (TECDOC); más de ±5 % = no cumple (criterio local).",
    campos: [
      { key: "cuentas", label: "Cuentas totales", tipo: "num", unidad: "cuentas" },
      { key: "tiempo", label: "Tiempo de conteo", tipo: "num", unidad: "s" },
      { key: "fondo_cps", label: "Fondo", tipo: "num", unidad: "cps", ref: "fondo_cps", opcional: true },
      { key: "tasa_ref", label: "Tasa neta de referencia (corregida a hoy)", tipo: "num", unidad: "cps", ref: "tasa_ref" },
    ],
    tolerancias: { desvio: { label: "Desvío que pasa de 'repetir' a 'no cumple'", valor: 5, unidad: "%", fuente: "Criterio local" } },
    diagrama: "sonda", lineaBase: { ref: "tasa_ref", label: "Tasa neta de hoy como referencia (se corrige por decaimiento)", valor: (_v, e) => e.principal?.valor ?? null },
    evaluar: evalSensibilidadConteo,
  },
  {
    codigo: "sc_fondo", tipos: ["sonda_captacion"], nombre: "Tasa de conteo de fondo", seccion: "4.4.5", frecuencia: "diaria", bloqueante: true,
    objetivo: "Detectar contaminación o pacientes inyectados cerca de la sonda.", materiales: ["Ninguno"],
    pasos: ["Apuntar la sonda al lugar de medición sin paciente.", "Contar el fondo.", "Comparar con la referencia."],
    criterio: "Investigar si aumenta ≥ 20 %.",
    campos: [
      { key: "fondo", label: "Fondo", tipo: "num", unidad: "cps" },
      { key: "fondo_ref", label: "Fondo de referencia", tipo: "num", unidad: "cps", ref: "fondo_cps" },
    ],
    tolerancias: { aumento: { label: "Aumento que obliga a investigar", valor: 20, unidad: "%", fuente: "TECDOC‑602" } },
    diagrama: "fondo", lineaBase: { ref: "fondo_cps", label: "Fondo de hoy como fondo de referencia", valor: (v) => n(v.fondo) },
    evaluar: evalFondo("cps"),
  },
  {
    codigo: "sc_chi2", tipos: ["sonda_captacion"], nombre: "Precisión de conteo (prueba χ²)", seccion: "4.3", frecuencia: "trimestral", bloqueante: false,
    objetivo: "Verificar la estabilidad del sistema de conteo.", materiales: ["Fuente de vida larga"],
    pasos: ["10 conteos de la fuente sin moverla, ≥ 10 000 cuentas cada uno."], criterio: "3,33 ≤ χ² ≤ 16,92.",
    campos: [{ key: "cuentas", label: "Conteos", tipo: "serie", n: 10, unidad: "cuentas" }],
    tolerancias: {}, diagrama: "chi2", evaluar: evalChi2,
  },
  {
    codigo: "sc_resolucion", tipos: ["sonda_captacion"], nombre: "Resolución energética", seccion: "4.3", frecuencia: "semestral", bloqueante: false,
    objetivo: "Detectar degradación del detector.", materiales: ["Fuente de Cs‑137"],
    pasos: ["Adquirir el espectro.", "Medir FWHM del fotopico."], criterio: "≤ especificación del fabricante.",
    campos: [{ key: "pico", label: "Energía del pico", tipo: "num", unidad: "keV" }, { key: "fwhm", label: "FWHM", tipo: "num", unidad: "keV" }],
    tolerancias: { max: { label: "Resolución máxima", valor: 10, unidad: "%", fuente: "Fabricante" } },
    diagrama: "espectro", evaluar: evalResolucion,
  },

  /* ── Gammacámara (cap. 6 y 7) — también aplican a SPECT ── */
  {
    codigo: "gc_inspeccion", tipos: ["gammacamara", "spect"], nombre: "Inspección de montajes y colimador", seccion: "6.4.1", frecuencia: "diaria", bloqueante: true,
    objetivo: "Un colimador dañado o mal fijado produce defectos de imagen y riesgo para el paciente.", materiales: ["Ninguno"],
    pasos: ["Inspeccionar la cara del colimador.", "Probar sensores anticolisión.", "Verificar fijaciones y movimientos."],
    criterio: "Todos los ítems conformes.", campos: [{ key: "items", label: "Lista de verificación", tipo: "check", items: CHECK_CAMARA }],
    tolerancias: {}, diagrama: "checklist", evaluar: evalChecklist("items", "Montajes y colimador", CHECK_CAMARA.length),
  },
  {
    codigo: "gc_pha", tipos: ["gammacamara", "spect"], nombre: "Calibración energética del analizador (PHA)", seccion: "6.4.2", frecuencia: "diaria", bloqueante: true,
    objetivo: "El fotopico debe quedar centrado en la ventana; si se corre, cae la sensibilidad y empeora la uniformidad.",
    materiales: ["Fuente puntual de Tc‑99m a ≥ 5 veces el campo (intrínseco) o fuente plana Co‑57"],
    pasos: ["Colocar la fuente.", "Mostrar el espectro y verificar el pico en la ventana (15–20 %).", "Anotar la energía del pico de cada cabezal."],
    criterio: "Pico dentro de ±2 % de 140,5 keV (criterio local; usar el del fabricante si es más estricto).",
    campos: [
      { key: "energia", label: "Energía nominal", tipo: "num", unidad: "keV", ayuda: "140,5 para Tc‑99m; 122 para Co‑57." },
      { key: "pico", label: "Pico medido", tipo: "num", unidad: "keV" },
      { key: "visual", label: "Espectro simétrico, sin hombros", tipo: "opcion", opciones: ["si", "no"] },
    ],
    tolerancias: { desvio: { label: "Desvío del pico", valor: 2, unidad: "%", fuente: "Criterio local" } },
    diagrama: "espectro", evaluar: evalPico(140.5),
  },
  {
    codigo: "gc_flood", tipos: ["gammacamara", "spect"], nombre: "Uniformidad de campo y sensibilidad", seccion: "6.4.3 / 7.4.1", frecuencia: "diaria", bloqueante: true,
    objetivo: "Detectar a diario no‑uniformidades que generan falsos defectos en las imágenes de pacientes.",
    materiales: ["Fuente plana de Co‑57 (extrínseca) o puntual de Tc‑99m (intrínseca)"],
    pasos: ["Adquirir la imagen de campo plano (≥ 3–5 M cuentas para el diario).", "Inspeccionar visualmente: zonas frías/calientes, patrón de tubos.", "Anotar la tasa de conteo y, si el software lo da, la uniformidad integral CFOV."],
    criterio: "Imagen sin defectos; UI CFOV ≤ especificación; tasa ±10 % de la referencia corregida por decaimiento.",
    campos: [
      { key: "visual", label: "Imagen uniforme, sin defectos", tipo: "opcion", opciones: ["si", "no"] },
      { key: "ui_cfov", label: "Uniformidad integral CFOV", tipo: "num", unidad: "%", opcional: true },
      { key: "tasa", label: "Tasa de conteo", tipo: "num", unidad: "cps", opcional: true },
      { key: "tasa_ref", label: "Tasa de referencia (corregida a hoy)", tipo: "num", unidad: "cps", ref: "tasa_ref", opcional: true },
    ],
    tolerancias: {
      ui_cfov: { label: "UI CFOV máxima (diaria)", valor: 5, unidad: "%", fuente: "Fabricante" },
      sens: { label: "Desvío de tasa", valor: 10, unidad: "%", fuente: "Criterio local" },
    },
    diagrama: "flood", lineaBase: { ref: "tasa_ref", label: "Tasa de hoy como referencia (se corrige por decaimiento)", valor: (v) => n(v.tasa) },
    evaluar: evalFlood,
  },
  {
    codigo: "gc_fondo", tipos: ["gammacamara", "spect"], nombre: "Fondo de la cámara", seccion: "6.4.4", frecuencia: "diaria", bloqueante: false,
    objetivo: "Detectar contaminación del colimador o fuentes cercanas.", materiales: ["Ninguno"],
    pasos: ["Retirar fuentes de la sala.", "Adquirir 60 s con la ventana de Tc‑99m.", "Comparar con la referencia."],
    criterio: "Investigar si aumenta ≥ 20 %.",
    campos: [
      { key: "fondo", label: "Fondo", tipo: "num", unidad: "cps" },
      { key: "fondo_ref", label: "Fondo de referencia", tipo: "num", unidad: "cps", ref: "fondo_cps" },
    ],
    tolerancias: { aumento: { label: "Aumento que obliga a investigar", valor: 20, unidad: "%", fuente: "TECDOC‑602" } },
    diagrama: "fondo", lineaBase: { ref: "fondo_cps", label: "Fondo de hoy como fondo de referencia", valor: (v) => n(v.fondo) },
    evaluar: evalFondo("cps"),
  },
  {
    codigo: "gc_uniformidad", tipos: ["gammacamara", "spect"], nombre: "Uniformidad intrínseca de alta estadística", seccion: "6.3", frecuencia: "semanal", bloqueante: true,
    objetivo: "Cuantificar la uniformidad integral y diferencial (UFOV/CFOV) y vigilar su tendencia.",
    materiales: ["Fuente puntual de Tc‑99m (≈ 20 MBq) a ≥ 5 diámetros del campo, sin colimador"],
    pasos: ["Retirar el colimador y colocar la fuente en el eje, a ≥ 5 × UFOV.", "Adquirir ≥ 30 M cuentas (matriz 64×64 o la del fabricante).", "Analizar con el software NEMA de la consola (suavizado 9 puntos).", "Registrar integral y diferencial en UFOV y CFOV."],
    criterio: "Igual o mejor que la especificación del fabricante (valores por defecto: UI UFOV ≤ 5 %, CFOV ≤ 4 %; UD UFOV ≤ 3 %, CFOV ≤ 2,5 %).",
    campos: [
      { key: "cuentas_mill", label: "Cuentas adquiridas", tipo: "num", unidad: "M", opcional: true },
      { key: "ui_ufov", label: "Integral UFOV", tipo: "num", unidad: "%", opcional: true },
      { key: "ui_cfov", label: "Integral CFOV", tipo: "num", unidad: "%", opcional: true },
      { key: "ud_ufov", label: "Diferencial UFOV", tipo: "num", unidad: "%", opcional: true },
      { key: "ud_cfov", label: "Diferencial CFOV", tipo: "num", unidad: "%", opcional: true },
      { key: "max_cfov", label: "Máximo de píxel CFOV (si no hay software)", tipo: "num", unidad: "cuentas", opcional: true },
      { key: "min_cfov", label: "Mínimo de píxel CFOV", tipo: "num", unidad: "cuentas", opcional: true },
    ],
    tolerancias: {
      ui_ufov: { label: "Integral UFOV", valor: 5, unidad: "%", fuente: "Fabricante" },
      ui_cfov: { label: "Integral CFOV", valor: 4, unidad: "%", fuente: "Fabricante" },
      ud_ufov: { label: "Diferencial UFOV", valor: 3, unidad: "%", fuente: "Fabricante" },
      ud_cfov: { label: "Diferencial CFOV", valor: 2.5, unidad: "%", fuente: "Fabricante" },
    },
    diagrama: "flood", evaluar: evalUniformidadIntrinseca,
  },
  {
    codigo: "gc_barras", tipos: ["gammacamara", "spect"], nombre: "Resolución y linealidad espacial (fantoma de barras)", seccion: "6.3", frecuencia: "semanal", bloqueante: false,
    objetivo: "Vigilar la resolución espacial intrínseca y la linealidad (barras rectas).",
    materiales: ["Fantoma de 4 cuadrantes de barras", "Fuente puntual de Tc‑99m o plana de Co‑57"],
    pasos: ["Colocar el fantoma sobre el detector (sin colimador) o sobre el colimador con fuente plana.", "Adquirir ≥ 5 M cuentas; rotar 90° el fantoma cada vez para recorrer todo el campo.", "Anotar la barra más fina claramente resuelta en cada cuadrante."],
    criterio: "No peor que la barra resuelta en la prueba de referencia; barras rectas.",
    campos: [
      { key: "barras", label: "Barra más fina resuelta por cuadrante", tipo: "serie", n: 4, unidad: "mm" },
      { key: "barra_ref", label: "Barra de referencia", tipo: "num", unidad: "mm", ref: "barra_ref" },
      { key: "linealidad", label: "Barras rectas (linealidad)", tipo: "opcion", opciones: ["si", "no"] },
    ],
    tolerancias: {}, diagrama: "barras", lineaBase: { ref: "barra_ref", label: "Barra más fina de hoy como referencia", valor: (v) => { const b = serie(v.barras); return b.length ? Math.max(...b) : null; } },
    evaluar: evalBarras,
  },
  {
    codigo: "gc_resolucion_energia", tipos: ["gammacamara", "spect"], nombre: "Resolución energética", seccion: "6.3", frecuencia: "semestral", bloqueante: false,
    objetivo: "Una peor resolución aumenta la dispersión aceptada y reduce el contraste.", materiales: ["Fuente puntual de Tc‑99m"],
    pasos: ["Adquirir el espectro intrínseco.", "Medir FWHM del pico de 140 keV."], criterio: "≤ especificación del fabricante (típico ≤ 10 %).",
    campos: [{ key: "pico", label: "Energía del pico", tipo: "num", unidad: "keV" }, { key: "fwhm", label: "FWHM", tipo: "num", unidad: "keV" }],
    tolerancias: { max: { label: "Resolución máxima", valor: 10.5, unidad: "%", fuente: "Fabricante" } },
    diagrama: "espectro", evaluar: evalResolucion,
  },
  {
    codigo: "gc_sensibilidad", tipos: ["gammacamara", "spect"], nombre: "Sensibilidad planar del sistema", seccion: "6.3", frecuencia: "semestral", bloqueante: false,
    objetivo: "Comprobar la sensibilidad con el colimador de uso clínico.",
    materiales: ["Placa de Petri con Tc‑99m de actividad conocida (medida en el activímetro)"],
    pasos: ["Medir la actividad en el activímetro.", "Colocar la placa a 10 cm del colimador.", "Adquirir y restar el fondo.", "Sensibilidad = tasa neta / actividad."],
    criterio: "±5 % de la referencia (criterio local).",
    campos: [
      { key: "tasa", label: "Tasa de conteo", tipo: "num", unidad: "cps" },
      { key: "fondo_cps", label: "Fondo", tipo: "num", unidad: "cps", ref: "fondo_cps", opcional: true },
      { key: "actividad", label: "Actividad en la placa", tipo: "num", unidad: "MBq" },
      { key: "sens_ref", label: "Sensibilidad de referencia", tipo: "num", unidad: "cps/MBq", ref: "sens_ref" },
    ],
    tolerancias: { desvio: { label: "Desvío", valor: 5, unidad: "%", fuente: "Criterio local" } },
    diagrama: "flood", lineaBase: { ref: "sens_ref", label: "Sensibilidad de hoy como referencia", valor: (_v, e) => e.principal?.valor ?? null },
    evaluar: evalSensPlanar,
  },
  {
    codigo: "gc_mwsr", tipos: ["gammacamara", "spect"], nombre: "Registro espacial multiventana", seccion: "6.3.17", frecuencia: "anual", bloqueante: false,
    objetivo: "Las imágenes de cada ventana de energía (Ga‑67, Tl‑201, In‑111) deben superponerse.", materiales: ["Fuente de Ga‑67 colimada"],
    pasos: ["Adquirir la fuente en distintas posiciones con cada ventana.", "Medir el desplazamiento máximo entre centroides."],
    criterio: "≤ especificación del fabricante (por defecto 2 mm).",
    campos: [{ key: "desplazamiento", label: "Desplazamiento máximo", tipo: "num", unidad: "mm" }],
    tolerancias: { max: { label: "Desplazamiento máximo", valor: 2, unidad: "mm", fuente: "Fabricante" } },
    diagrama: "registro", evaluar: evalMax("desplazamiento", "Registro multiventana", "mm"),
  },

  /* ── SPECT (cap. 8) ── */
  {
    codigo: "sp_cor", tipos: ["spect"], nombre: "Desplazamiento del centro de rotación (COR)", seccion: "8.4.1", frecuencia: "mensual", bloqueante: true,
    objetivo: "Un COR desplazado borra detalles y produce artefactos en anillo en la reconstrucción.",
    materiales: ["Fuente puntual de Tc‑99m fuera del eje de rotación"],
    pasos: ["Colocar la fuente a ~10–15 cm del eje.", "Adquirir SPECT 360° (64 proyecciones, matriz 64 o 128).", "Leer en el software el desplazamiento del COR (en píxeles) para cada cabezal."],
    criterio: "≤ 0,5 píxel en matriz 64 (OIEA HHS No. 6; usar el del fabricante si es más estricto).",
    campos: [
      { key: "offsets", label: "Desplazamiento por cabezal", tipo: "serie", n: 2, unidad: "píxel" },
      { key: "pixel_mm", label: "Tamaño de píxel", tipo: "num", unidad: "mm", ref: "pixel_mm", opcional: true },
    ],
    tolerancias: { max_px: { label: "Desplazamiento máximo", valor: 0.5, unidad: "píxel", fuente: "OIEA HHS No. 6" } },
    diagrama: "cor", evaluar: evalCor,
  },
  {
    codigo: "sp_pixel", tipos: ["spect"], nombre: "Tamaño de píxel", seccion: "8.3", frecuencia: "semestral", bloqueante: false,
    objetivo: "El tamaño del píxel se usa en la corrección de atenuación y en cuantificación.", materiales: ["Dos fuentes puntuales a distancia conocida"],
    pasos: ["Colocar dos fuentes a distancia conocida (p. ej. 200 mm) en X y luego en Y.", "Medir en la imagen la distancia entre centroides en píxeles."],
    criterio: "±2 % del valor nominal (criterio local).",
    campos: [
      { key: "distancia_mm", label: "Distancia real", tipo: "num", unidad: "mm" },
      { key: "distancia_px", label: "Distancia en la imagen", tipo: "num", unidad: "píxeles" },
      { key: "pixel_nominal", label: "Píxel nominal", tipo: "num", unidad: "mm", ref: "pixel_mm" },
      { key: "ejes", label: "Mismo valor en X e Y", tipo: "opcion", opciones: ["si", "no"] },
    ],
    tolerancias: { desvio: { label: "Desvío", valor: 2, unidad: "%", fuente: "Criterio local" } },
    diagrama: "cor", lineaBase: { ref: "pixel_mm", label: "Píxel medido como valor del equipo", valor: (_v, e) => e.principal?.valor ?? null },
    evaluar: evalPixel,
  },
  {
    codigo: "sp_jaszczak", tipos: ["spect"], nombre: "Desempeño tomográfico total (fantoma Jaszczak)", seccion: "8.3.9", frecuencia: "semestral", bloqueante: false,
    objetivo: "Prueba integral: uniformidad tomográfica, contraste y resolución en condiciones clínicas.",
    materiales: ["Fantoma Jaszczak con varillas y esferas", "≈ 400–800 MBq de Tc‑99m"],
    pasos: ["Llenar el fantoma con Tc‑99m homogéneo.", "Adquirir con el protocolo clínico.", "Reconstruir y evaluar: anillos en la zona uniforme, varillas y esferas más pequeñas visibles."],
    criterio: "Sin anillos; varillas no peores que la referencia.",
    campos: [
      { key: "varilla", label: "Varilla más fina visible", tipo: "num", unidad: "mm" },
      { key: "varilla_ref", label: "Varilla de referencia", tipo: "num", unidad: "mm", ref: "varilla_ref" },
      { key: "anillos", label: "¿Hay artefactos en anillo?", tipo: "opcion", opciones: ["no", "si"] },
    ],
    tolerancias: {}, diagrama: "jaszczak", lineaBase: { ref: "varilla_ref", label: "Varilla de hoy como referencia", valor: (v) => n(v.varilla) },
    evaluar: evalJaszczak,
  },

  /* ── PET/CT (OIEA HHS No. 1) ── */
  {
    codigo: "pet_diario", tipos: ["petct"], nombre: "Control diario de detectores PET", seccion: "HHS 1", frecuencia: "diaria", bloqueante: true,
    objetivo: "El control automático del fabricante verifica cada módulo detector (ganancias, coincidencias, sinograma).",
    materiales: ["Fuente de Ge‑68 del fabricante"], pasos: ["Ejecutar el QC diario del equipo.", "Revisar que no haya bloques fallados ni sinograma con líneas."],
    criterio: "Resultado 'aprobado' del software y sinograma sin defectos.",
    campos: [{ key: "ok", label: "QC diario aprobado", tipo: "opcion", opciones: ["si", "no"] }, { key: "nota", label: "Bloques/observaciones", tipo: "texto", opcional: true }],
    tolerancias: {}, diagrama: "cilindro", evaluar: evalSiNo("ok", "QC diario PET", "Detectores fuera de rango: no adquirir pacientes; contactar al servicio técnico."),
  },
  {
    codigo: "ct_agua", tipos: ["petct"], nombre: "Número CT y ruido en agua", seccion: "HHS 1", frecuencia: "diaria", bloqueante: true,
    objetivo: "El CT da el mapa de atenuación del PET: un número CT corrido sesga la cuantificación.",
    materiales: ["Fantoma de agua del fabricante"], pasos: ["Adquirir el fantoma con el protocolo de QC.", "ROI central: anotar media (HU) y desviación estándar."],
    criterio: "Agua 0 ± 4 HU (fabricante; ajustable).",
    campos: [
      { key: "hu", label: "Media en ROI central", tipo: "num", unidad: "HU" },
      { key: "ruido", label: "Desviación estándar", tipo: "num", unidad: "HU", opcional: true },
      { key: "ruido_ref", label: "Ruido de referencia", tipo: "num", unidad: "HU", ref: "ruido_ref", opcional: true },
    ],
    tolerancias: { hu: { label: "Tolerancia del agua", valor: 4, unidad: "HU", fuente: "Fabricante" }, ruido: { label: "Aumento de ruido", valor: 20, unidad: "%", fuente: "Criterio local" } },
    diagrama: "agua", lineaBase: { ref: "ruido_ref", label: "Ruido de hoy como referencia", valor: (v) => n(v.ruido) },
    evaluar: evalAgua,
  },
  {
    codigo: "pet_suv", tipos: ["petct"], nombre: "Exactitud de SUV con cilindro uniforme", seccion: "HHS 1", frecuencia: "trimestral", bloqueante: true,
    objetivo: "Verificar la calibración cruzada PET–activímetro: el SUV de un cilindro uniforme debe ser 1.",
    materiales: ["Cilindro uniforme con agua", "F‑18 medido en el activímetro"],
    pasos: ["Medir la actividad de F‑18 en el activímetro y anotar la hora.", "Inyectar en el cilindro de volumen conocido y homogeneizar.", "Adquirir y reconstruir con el protocolo clínico.", "Medir la concentración media en una ROI grande (kBq/ml)."],
    criterio: "SUV medio 1,00 ± 0,10 (OIEA HHS No. 1).",
    campos: [
      { key: "actividad", label: "Actividad de F‑18 (en el activímetro)", tipo: "num", unidad: "MBq" },
      { key: "minutos", label: "Minutos entre la medición y la adquisición", tipo: "num", unidad: "min" },
      { key: "volumen", label: "Volumen del cilindro", tipo: "num", unidad: "ml", ref: "volumen_cilindro" },
      { key: "concentracion", label: "Concentración medida en la imagen", tipo: "num", unidad: "kBq/ml" },
    ],
    tolerancias: { desvio: { label: "Desvío del SUV", valor: 10, unidad: "%", fuente: "OIEA HHS No. 1" } },
    diagrama: "cilindro", evaluar: evalSuv,
  },
  {
    codigo: "pet_registro", tipos: ["petct"], nombre: "Registro PET–CT", seccion: "HHS 1", frecuencia: "trimestral", bloqueante: false,
    objetivo: "Las imágenes PET y CT deben superponerse para localizar lesiones y corregir atenuación.",
    materiales: ["Fantoma de registro del fabricante o fuentes puntuales"], pasos: ["Adquirir PET y CT.", "Medir el desplazamiento máximo entre centroides."],
    criterio: "≤ especificación del fabricante (por defecto 2 mm).",
    campos: [{ key: "desplazamiento", label: "Desplazamiento máximo", tipo: "num", unidad: "mm" }],
    tolerancias: { max: { label: "Desplazamiento máximo", valor: 2, unidad: "mm", fuente: "Fabricante" } },
    diagrama: "registro", evaluar: evalMax("desplazamiento", "Registro PET–CT", "mm", "max", "Recalibrar el registro antes de usar en pacientes."),
  },
  {
    codigo: "pet_normalizacion", tipos: ["petct"], nombre: "Normalización y calibración del sistema", seccion: "HHS 1", frecuencia: "trimestral", bloqueante: false,
    objetivo: "Actualizar la normalización de detectores y el factor de calibración de actividad.", materiales: ["Fantoma/fuentes del fabricante"],
    pasos: ["Ejecutar el procedimiento del fabricante.", "Registrar si se completó y se aplicó."], criterio: "Completado sin errores.",
    campos: [{ key: "ok", label: "Normalización completada y aplicada", tipo: "opcion", opciones: ["si", "no"] }, { key: "nota", label: "Observaciones", tipo: "texto", opcional: true }],
    tolerancias: {}, diagrama: "cilindro", evaluar: evalSiNo("ok", "Normalización", "No se completó: el equipo puede dar valores cuantitativos erróneos."),
  },
];

export const prueba = (codigo: string) => PRUEBAS.find((p) => p.codigo === codigo) ?? null;
export const pruebasDeTipo = (tipo: string) => PRUEBAS.filter((p) => p.tipos.includes(tipo as TipoEquipo));

/* ───────────────────────── Equipo ───────────────────────── */

export interface EquipoQC {
  id: number;
  tipo: TipoEquipo;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  ubicacion: string | null;
  estado: "en_servicio" | "fuera_servicio" | "baja";
  fuente: { nuclido?: string; actividad_mbq?: number; fecha?: string } | null;
  referencias: Record<string, number>;
  tolerancias: Record<string, Record<string, number>>;
  frecuencias: Record<string, Frecuencia>;
  notas: string | null;
  activimetro_id: number | null;
}

/** Tolerancias efectivas de una prueba para un equipo (override del equipo o valor por defecto). */
export function toleranciasEfectivas(p: Prueba, eq: Pick<EquipoQC, "tolerancias"> | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, t] of Object.entries(p.tolerancias)) {
    const o = eq?.tolerancias?.[p.codigo]?.[k];
    out[k] = typeof o === "number" && Number.isFinite(o) ? o : t.valor;
  }
  return out;
}

export function frecuenciaEfectiva(p: Prueba, eq: Pick<EquipoQC, "frecuencias"> | null): Frecuencia {
  const f = eq?.frecuencias?.[p.codigo];
  return f && f in FRECUENCIAS ? f : p.frecuencia;
}

export function contexto(p: Prueba, eq: EquipoQC | null, fecha: string): Contexto {
  const f = eq?.fuente;
  const a = f?.actividad_mbq && f.nuclido && f.fecha ? actividadDecaida(f.actividad_mbq, f.nuclido, f.fecha, fecha) : null;
  return { tol: toleranciasEfectivas(p, eq), actividadFuente: a };
}

export function evaluar(p: Prueba, v: Valores, eq: EquipoQC | null, fecha: string): Evaluacion {
  return p.evaluar(v, contexto(p, eq, fecha));
}

/* ───────────────────────── Vencimientos ───────────────────────── */

export type EstadoPlazo = "al_dia" | "por_vencer" | "vencido" | "pendiente_hoy" | "sin_registro";

export const PLAZOS: Record<EstadoPlazo, { label: string; chip: string }> = {
  al_dia: { label: "Al día", chip: "bg-success-subtle text-success" },
  por_vencer: { label: "Por vencer", chip: "bg-warning-subtle text-warning" },
  vencido: { label: "Vencido", chip: "bg-danger-subtle text-danger" },
  pendiente_hoy: { label: "Pendiente hoy", chip: "bg-warning-subtle text-warning" },
  sin_registro: { label: "Sin registro", chip: "bg-muted text-muted-foreground" },
};

/**
 * Diarias: «al día» si se hizo hoy; si no, «pendiente hoy» (el TECDOC las pide
 * cada día de uso, no cuenta como vencida si el equipo no se usó).
 * El resto: vencida pasada la frecuencia; «por vencer» en el último 15 % (mín. 2 días).
 */
export function plazo(f: Frecuencia, ultima: string | null, hoy: string): { estado: EstadoPlazo; proxima: string | null; dias: number | null } {
  if (f === "diaria") {
    if (ultima && ultima.slice(0, 10) >= hoy) return { estado: "al_dia", proxima: sumarDias(hoy, 1), dias: 1 };
    return { estado: ultima ? "pendiente_hoy" : "sin_registro", proxima: hoy, dias: 0 };
  }
  if (!ultima) return { estado: "sin_registro", proxima: null, dias: null };
  const dias = FRECUENCIAS[f].dias;
  const prox = sumarDias(ultima, dias);
  const quedan = diasEntre(hoy, prox);
  const margen = Math.max(2, Math.round(dias * 0.15));
  return { estado: quedan < 0 ? "vencido" : quedan <= margen ? "por_vencer" : "al_dia", proxima: prox, dias: quedan };
}

/* ───────────────────────── Estado clínico del equipo ───────────────────────── */

export interface UltimoControl { prueba: string; fecha: string; estado: Estado }

export type Aptitud = "apto" | "precaucion" | "no_apto" | "pendiente" | "fuera_servicio";
export const APTITUD: Record<Aptitud, { label: string; detalle: string; cls: string }> = {
  apto: { label: "Apto para uso clínico", detalle: "Controles al día y dentro de tolerancia.", cls: "bg-success-subtle text-success border-success/30" },
  precaucion: { label: "Usar con precaución", detalle: "Hay resultados por investigar o controles vencidos.", cls: "bg-warning-subtle text-warning border-warning/30" },
  pendiente: { label: "Falta el control diario", detalle: "Registrar los controles diarios antes del primer paciente.", cls: "bg-warning-subtle text-warning border-warning/30" },
  no_apto: { label: "No usar en pacientes", detalle: "Un control crítico no cumple: corregir y repetir.", cls: "bg-danger-subtle text-danger border-danger/30" },
  fuera_servicio: { label: "Fuera de servicio", detalle: "Marcado fuera de servicio.", cls: "bg-muted text-muted-foreground border-border" },
};

export interface FilaPrograma {
  prueba: Prueba;
  frecuencia: Frecuencia;
  ultimo: UltimoControl | null;
  plazo: ReturnType<typeof plazo>;
}

export function programaEquipo(eq: EquipoQC, ultimos: UltimoControl[], hoy: string): { filas: FilaPrograma[]; aptitud: Aptitud; motivos: string[] } {
  const filas = pruebasDeTipo(eq.tipo).map((p) => {
    const f = frecuenciaEfectiva(p, eq);
    const u = ultimos.find((x) => x.prueba === p.codigo) ?? null;
    return { prueba: p, frecuencia: f, ultimo: u, plazo: plazo(f, u?.fecha ?? null, hoy) };
  }).sort((a, b) => FRECUENCIAS[a.frecuencia].orden - FRECUENCIAS[b.frecuencia].orden);

  const motivos: string[] = [];
  if (eq.estado !== "en_servicio") return { filas, aptitud: "fuera_servicio", motivos: ["Equipo marcado fuera de servicio."] };
  const criticas = filas.filter((x) => x.prueba.bloqueante && x.ultimo?.estado === "no_cumple");
  criticas.forEach((x) => motivos.push(`${x.prueba.nombre}: no cumple (${x.ultimo!.fecha.split("-").reverse().join("-")}).`));
  if (criticas.length) return { filas, aptitud: "no_apto", motivos };
  const diarias = filas.filter((x) => x.frecuencia === "diaria" && x.plazo.estado !== "al_dia");
  const otras = filas.filter((x) => (x.ultimo?.estado === "no_cumple" || x.ultimo?.estado === "advertencia") || x.plazo.estado === "vencido");
  otras.forEach((x) => motivos.push(`${x.prueba.nombre}: ${x.plazo.estado === "vencido" ? "vencido" : ESTADOS[x.ultimo!.estado].label.toLowerCase()}.`));
  if (otras.length) return { filas, aptitud: "precaucion", motivos };
  if (diarias.length) {
    diarias.forEach((x) => motivos.push(`${x.prueba.nombre}: pendiente hoy.`));
    return { filas, aptitud: "pendiente", motivos };
  }
  return { filas, aptitud: "apto", motivos };
}

/** Porcentaje de pruebas periódicas (no diarias) al día. */
export function cumplimiento(filas: FilaPrograma[]): { alDia: number; total: number; pct: number | null } {
  const per = filas.filter((x) => x.frecuencia !== "diaria");
  const alDia = per.filter((x) => x.plazo.estado === "al_dia" || x.plazo.estado === "por_vencer").length;
  return { alDia, total: per.length, pct: per.length ? Math.round((alDia / per.length) * 100) : null };
}

/* ───────────────────────── Líneas base ───────────────────────── */

/** Referencias que dependen de la actividad de la fuente: se guardan con su día y se corrigen por decaimiento. */
export const REFS_CON_DECAIMIENTO = ["tasa_ref"];
export const diaEpoch = (iso: string) => Math.round(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86400000);
export const isoDeDia = (d: number) => new Date(d * 86400000).toISOString().slice(0, 10);

/** Valor de referencia del equipo a la fecha indicada (corrigiendo por decaimiento de la fuente cuando corresponde). */
export function referenciaA(eq: Pick<EquipoQC, "referencias" | "fuente"> | null, ref: string, fecha: string): { valor: number; nota: string | null } | null {
  const v = eq?.referencias?.[ref];
  if (v == null) return null;
  const dia = eq?.referencias?.[`${ref}_dia`];
  const nuc = eq?.fuente?.nuclido;
  if (REFS_CON_DECAIMIENTO.includes(ref) && dia != null && nuc) {
    const desde = isoDeDia(dia);
    const c = actividadDecaida(v, nuc, desde, fecha);
    if (c != null) return { valor: c, nota: `Línea base ${fmt(v, 1)} del ${desde.split("-").reverse().join("-")}, corregida por decaimiento de ${nuc}.` };
  }
  return { valor: v, nota: null };
}
