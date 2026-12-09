/**
 * Terapia con I‑131: cálculos e indicadores clínicos y de protección
 * radiológica a partir del libro de administraciones (i131_administrations).
 *
 * Referencias usadas para umbrales y bandas:
 *  - SNMMI/EANM Practice Guideline for Radioiodine Therapy of Thyroid Cancer
 *    (ablación de remanente 30–100 mCi; adyuvante 100–150 mCi; enfermedad
 *    metastásica ≥150 mCi). Hipertiroidismo típicamente 10–30 mCi.
 *  - Actividad acumulada ≥ 600 mCi (22,2 GBq): mayor riesgo de efectos
 *    tardíos (segundas neoplasias, mielosupresión); requiere evaluación médica.
 *  - Exactitud de la actividad administrada: ±10 % respecto de la prescrita
 *    (OIEA SSG‑46 / práctica habitual de verificación en activímetro).
 */

export const T_MEDIO_I131_DIAS = 8.0252; // NNDC
export const MCI_A_GBQ = 0.037;
export const TOLERANCIA_ACTIVIDAD_PCT = 10;
export const UMBRAL_HOSPITALIZACION_MCI = 30; // 1,11 GBq
export const UMBRAL_ACUMULADA_MCI = 600; // 22,2 GBq

export type Indicacion = "cdt" | "hiper" | "otra";

export const INDICACIONES: Record<Indicacion, { nombre: string; corto: string; color: string }> = {
  cdt: { nombre: "Cáncer diferenciado de tiroides", corto: "CDT", color: "#007481" },
  hiper: { nombre: "Hipertiroidismo", corto: "Hipertiroidismo", color: "#d97706" },
  otra: { nombre: "Otra / sin clasificar", corto: "Otra", color: "#64748b" },
};

const RX_CDT = /c[aá]ncer|carcinoma|cdt|operad|ablaci|met[aá]st|papilar|folicular|remanente|tiroidectom/i;
const RX_HIPER = /hipertiroid|graves|basedow|bocio|plummer|t[oó]xic|tirotoxic/i;

export function clasificarIndicacion(diagnostico: string | null | undefined): Indicacion {
  const d = (diagnostico ?? "").trim();
  if (!d) return "otra";
  if (RX_HIPER.test(d)) return "hiper";
  if (RX_CDT.test(d)) return "cdt";
  return "otra";
}

export type Banda = { id: string; nombre: string; desde: number; hasta: number };

export const BANDAS_ACTIVIDAD: Banda[] = [
  { id: "b30", nombre: "≤ 30 mCi", desde: 0, hasta: 30 },
  { id: "b100", nombre: "30–100 mCi", desde: 30, hasta: 100 },
  { id: "b150", nombre: "100–150 mCi", desde: 100, hasta: 150 },
  { id: "bmax", nombre: "> 150 mCi", desde: 150, hasta: Infinity },
];

export function bandaDe(mci: number): Banda {
  return BANDAS_ACTIVIDAD.find((b) => mci > b.desde && mci <= b.hasta) ?? BANDAS_ACTIVIDAD[0]!;
}

export function aGBq(mci: number | null | undefined): number | null {
  if (mci == null || !Number.isFinite(Number(mci))) return null;
  return Number(mci) * MCI_A_GBQ;
}

/** Desviación % de la actividad administrada respecto de la solicitada. */
export function desviacionPct(solicitada: number | null | undefined, administrada: number | null | undefined): number | null {
  const s = Number(solicitada);
  const a = Number(administrada);
  if (solicitada == null || administrada == null || !(s > 0) || !Number.isFinite(a)) return null;
  return (100 * (a - s)) / s;
}

/** Interpreta la tasa de dosis registrada como texto libre ("30uSv", "22", "5,4 µSv/h"). */
export function tasaDosisNumero(v: string | number | null | undefined): number | null {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const m = v.replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** Actividad remanente física (sin eliminación biológica) tras t días. */
export function actividadRemanente(mci: number, dias: number): number {
  return mci * Math.pow(2, -dias / T_MEDIO_I131_DIAS);
}

export const CHECKLIST_SEGURIDAD: { campo: string; nombre: string }[] = [
  { campo: "identidad_confirmada", nombre: "Identidad reconfirmada" },
  { campo: "embarazo_descartado", nombre: "Embarazo descartado" },
  { campo: "lactancia_consultada", nombre: "Lactancia consultada" },
  { campo: "segunda_verificacion_responsable", nombre: "Doble verificación de la actividad" },
  { campo: "actividad_dentro_tolerancia", nombre: "Actividad dentro de ±10 %" },
  { campo: "informacion_radioproteccion_entregada", nombre: "Instrucciones de radioprotección" },
];

type Fila = Record<string, unknown>;

function cumplido(v: unknown): boolean {
  if (v === true) return true;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s !== "" && s !== "no" && s !== "false";
  }
  return false;
}

export function checklist(r: Fila): { ok: number; total: number; faltan: string[] } {
  const faltan = CHECKLIST_SEGURIDAD.filter((c) => !cumplido(r[c.campo])).map((c) => c.nombre);
  return { ok: CHECKLIST_SEGURIDAD.length - faltan.length, total: CHECKLIST_SEGURIDAD.length, faltan };
}

function norm(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

/** Identidad del paciente para detectar retratamientos: RUN si existe; si no, nombre normalizado. */
export function clavePaciente(r: { paciente_run?: unknown; paciente_nombre?: unknown }): string {
  const run = String(r.paciente_run ?? "").replace(/[.\-\s]/g, "").toUpperCase();
  return run.length >= 7 ? `RUN:${run}` : `NOM:${norm(r.paciente_nombre)}`;
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function etiquetaMes(year: number, month: number): string {
  return `${MESES_CORTOS[month - 1]} ${String(year).slice(2)}`;
}

function mediana(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export type RegistroAnalisis = {
  id: number;
  admin_date: string;
  admin_year: number;
  admin_month: number;
  paciente_nombre: string;
  paciente_run: string | null;
  diagnostico: string | null;
  dosis_administrada: number | null;
  cantidad_solicitada: number | null;
  tasa_dosis: string | null;
  [k: string]: unknown;
};

export type AnalisisI131 = {
  kpis: {
    total: number;
    pacientes: number;
    actividadTotalMci: number;
    ultimos12m: number;
    ultimos12mPrevios: number;
    anioActual: number;
    hospitalizadas: number;
    ambulatorias: number;
    evaluablesTolerancia: number;
    fueraTolerancia: number;
    conTasaDosis: number;
    tasaDosisMediana: number | null;
    retratados: number;
    sobreAcumulada: number;
    ultimaFecha: string | null;
  };
  porIndicacion: { id: Indicacion; nombre: string; color: string; n: number; total: number; media: number | null; mediana: number | null; min: number | null; max: number | null }[];
  mensual: { clave: string; label: string; cdt: number; hiper: number; otra: number; gbq: number }[];
  bandas: { id: string; nombre: string; cdt: number; hiper: number; otra: number }[];
  dispersion: { t: number; fecha: string; mci: number; indicacion: Indicacion; paciente: string }[];
  heatmap: { years: number[]; celdas: Record<string, number>; max: number };
  retratamientos: { clave: string; paciente: string; n: number; acumuladaMci: number; fechas: string[] }[];
  calidad: { id: string; nivel: "critica" | "media" | "info"; texto: string; n: number }[];
};

function fechaIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v ?? "").slice(0, 10);
}

export function analizarI131(filas: RegistroAnalisis[], hoy = new Date()): AnalisisI131 {
  const rows = filas.map((r) => ({ ...r, admin_date: fechaIso(r.admin_date), mci: r.dosis_administrada == null ? null : Number(r.dosis_administrada), ind: clasificarIndicacion(r.diagnostico) }));
  const hoyMs = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dia = 86_400_000;
  const edadDias = (f: string) => (hoyMs - Date.parse(`${f}T00:00:00Z`)) / dia;

  const pacientes = new Map<string, { paciente: string; fechas: string[]; total: number }>();
  for (const r of rows) {
    const k = clavePaciente(r);
    const p = pacientes.get(k) ?? { paciente: r.paciente_nombre, fechas: [], total: 0 };
    p.fechas.push(r.admin_date);
    p.total += r.mci ?? 0;
    pacientes.set(k, p);
  }
  const retratamientos = [...pacientes.entries()]
    .filter(([, p]) => p.fechas.length > 1)
    .map(([clave, p]) => ({ clave, paciente: p.paciente, n: p.fechas.length, acumuladaMci: p.total, fechas: p.fechas.sort() }))
    .sort((a, b) => b.acumuladaMci - a.acumuladaMci);
  const sobreAcumulada = [...pacientes.values()].filter((p) => p.total >= UMBRAL_ACUMULADA_MCI).length;

  let evaluables = 0;
  let fuera = 0;
  const tasas: number[] = [];
  for (const r of rows) {
    const d = desviacionPct(r.cantidad_solicitada, r.mci);
    if (d != null) {
      evaluables++;
      if (Math.abs(d) > TOLERANCIA_ACTIVIDAD_PCT) fuera++;
    }
    const t = tasaDosisNumero(r.tasa_dosis);
    if (t != null) tasas.push(t);
  }

  const porIndicacion = (Object.keys(INDICACIONES) as Indicacion[]).map((id) => {
    const v = rows.filter((r) => r.ind === id && r.mci != null).map((r) => r.mci!);
    return {
      id,
      nombre: INDICACIONES[id].nombre,
      color: INDICACIONES[id].color,
      n: rows.filter((r) => r.ind === id).length,
      total: v.reduce((a, b) => a + b, 0),
      media: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null,
      mediana: mediana(v),
      min: v.length ? Math.min(...v) : null,
      max: v.length ? Math.max(...v) : null,
    };
  });

  // Serie mensual continua desde el primer al último mes con datos.
  const mensual: AnalisisI131["mensual"] = [];
  if (rows.length) {
    const fechas = rows.map((r) => r.admin_date).sort();
    let [y, m] = fechas[0]!.split("-").map(Number) as [number, number];
    const [y1, m1] = fechas[fechas.length - 1]!.split("-").map(Number) as [number, number];
    while (y < y1 || (y === y1 && m <= m1)) {
      const clave = `${y}-${String(m).padStart(2, "0")}`;
      const delMes = rows.filter((r) => r.admin_date.startsWith(clave));
      mensual.push({
        clave,
        label: etiquetaMes(y, m),
        cdt: delMes.filter((r) => r.ind === "cdt").length,
        hiper: delMes.filter((r) => r.ind === "hiper").length,
        otra: delMes.filter((r) => r.ind === "otra").length,
        gbq: Number((delMes.reduce((a, r) => a + (r.mci ?? 0), 0) * MCI_A_GBQ).toFixed(2)),
      });
      m++;
      if (m > 12) { m = 1; y++; }
    }
  }

  const bandas = BANDAS_ACTIVIDAD.map((b) => {
    const en = rows.filter((r) => r.mci != null && bandaDe(r.mci).id === b.id);
    return { id: b.id, nombre: b.nombre, cdt: en.filter((r) => r.ind === "cdt").length, hiper: en.filter((r) => r.ind === "hiper").length, otra: en.filter((r) => r.ind === "otra").length };
  });

  const celdas: Record<string, number> = {};
  for (const r of rows) {
    const k = r.admin_date.slice(0, 7);
    celdas[k] = (celdas[k] ?? 0) + 1;
  }
  const years = [...new Set(rows.map((r) => Number(r.admin_date.slice(0, 4))))].sort();

  const ultimos12m = rows.filter((r) => edadDias(r.admin_date) < 365).length;
  const ultimos12mPrevios = rows.filter((r) => edadDias(r.admin_date) >= 365 && edadDias(r.admin_date) < 730).length;

  // Calidad del registro y alertas clínicas.
  const recientes = rows.filter((r) => edadDias(r.admin_date) < 365);
  const sinRun = recientes.filter((r) => !String(r.paciente_run ?? "").trim()).length;
  const hospSinTasa = recientes.filter((r) => (r.mci ?? 0) > UMBRAL_HOSPITALIZACION_MCI && tasaDosisNumero(r.tasa_dosis) == null).length;
  const sinActividad = rows.filter((r) => r.mci == null).length;
  const terapRecientes = rows.filter((r) => edadDias(r.admin_date) < 180);
  const checklistIncompleto = terapRecientes.filter((r) => checklist(r).ok < CHECKLIST_SEGURIDAD.length).length;
  const otras = rows.filter((r) => r.ind === "otra").length;
  const calidad: AnalisisI131["calidad"] = [];
  if (sobreAcumulada) calidad.push({ id: "acumulada", nivel: "critica", n: sobreAcumulada, texto: `paciente(s) con actividad acumulada ≥ ${UMBRAL_ACUMULADA_MCI} mCi (22,2 GBq): evaluar riesgo de efectos tardíos antes de una nueva dosis.` });
  if (fuera) calidad.push({ id: "tolerancia", nivel: "critica", n: fuera, texto: `administración(es) con desviación mayor a ±${TOLERANCIA_ACTIVIDAD_PCT} % entre actividad solicitada y administrada.` });
  if (hospSinTasa) calidad.push({ id: "tasa", nivel: "media", n: hospSinTasa, texto: `terapia(s) > ${UMBRAL_HOSPITALIZACION_MCI} mCi en los últimos 12 meses sin tasa de dosis a 1 m registrada.` });
  if (checklistIncompleto) calidad.push({ id: "checklist", nivel: "media", n: checklistIncompleto, texto: "administración(es) de los últimos 6 meses con la lista de verificación de seguridad incompleta." });
  if (sinRun) calidad.push({ id: "run", nivel: "info", n: sinRun, texto: "registro(s) de los últimos 12 meses sin RUN: impide la trazabilidad de retratamientos." });
  if (sinActividad) calidad.push({ id: "actividad", nivel: "info", n: sinActividad, texto: "registro(s) sin actividad administrada." });
  if (otras) calidad.push({ id: "indicacion", nivel: "info", n: otras, texto: "registro(s) cuyo diagnóstico no permite clasificar la indicación (CDT / hipertiroidismo)." });

  const conMci = rows.filter((r) => r.mci != null);
  return {
    kpis: {
      total: rows.length,
      pacientes: pacientes.size,
      actividadTotalMci: conMci.reduce((a, r) => a + r.mci!, 0),
      ultimos12m,
      ultimos12mPrevios,
      anioActual: rows.filter((r) => r.admin_date.startsWith(String(hoy.getFullYear()))).length,
      hospitalizadas: conMci.filter((r) => r.mci! > UMBRAL_HOSPITALIZACION_MCI).length,
      ambulatorias: conMci.filter((r) => r.mci! <= UMBRAL_HOSPITALIZACION_MCI).length,
      evaluablesTolerancia: evaluables,
      fueraTolerancia: fuera,
      conTasaDosis: tasas.length,
      tasaDosisMediana: mediana(tasas),
      retratados: retratamientos.length,
      sobreAcumulada,
      ultimaFecha: rows.length ? rows.map((r) => r.admin_date).sort().at(-1)! : null,
    },
    porIndicacion,
    mensual,
    bandas,
    dispersion: conMci
      .map((r) => ({ t: Date.parse(`${r.admin_date}T00:00:00Z`), fecha: r.admin_date, mci: r.mci!, indicacion: r.ind, paciente: r.paciente_nombre }))
      .sort((a, b) => a.t - b.t),
    heatmap: { years, celdas, max: Math.max(1, ...Object.values(celdas)) },
    retratamientos,
    calidad,
  };
}
