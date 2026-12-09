/**
 * Gestión de residuos radiactivos por decaimiento (almacenamiento hasta
 * dispensa), replicando la planilla "GESTION DE RESIDUOS.xlsm" del servicio de
 * Medicina Nuclear (hojas "Gestion de Residuos" y "Estadistica").
 *
 * Fórmulas de la planilla:
 *   Bq/cm²           = (CPS medida − CPS fondo) × (100 / 15) / 15
 *                      (eficiencia del detector 15 % y área de la sonda 15 cm²)
 *   Tiempo dispensa  = LN(Bq/cm² / límite) / λ          [días]
 *   Fecha eliminación = Fecha dispensa + tiempo dispensa
 *   Días restantes   = HOY − Fecha eliminación
 *   Sin medición     → días de referencia por radionúclido (Mo‑99 66 d,
 *                      Tc‑99m 3 d, I‑131 81 d), como la fórmula IF(...) de la hoja.
 *
 * λ por radionúclido (λ = ln2 / T½):
 *   I‑131  T½ 8,02 d  → 0,0864 d⁻¹   (la planilla usaba 0,0865)
 *   Mo‑99  T½ 65,94 h → 0,2522 d⁻¹   (la planilla usaba 0,252)
 *   Tc‑99m T½ 6,007 h → 2,769 d⁻¹    (la planilla usaba 2,769)
 */

export type TipoResiduo =
  | "capacho_i131"
  | "basura_bano_i131"
  | "basura_comun_i131"
  | "almohada_i131"
  | "generador_mo99"
  | "cortopunzante_tc99m"
  | "ropa_cama_i131";

export type Radionuclido = "I-131" | "Mo-99" | "Tc-99m";

export interface NuclidoInfo {
  nombre: Radionuclido;
  semividaTexto: string;
  semividaDias: number;
  lambdaDia: number;
  diasReferencia: number;
}

export const NUCLIDOS: Record<Radionuclido, NuclidoInfo> = {
  "I-131": { nombre: "I-131", semividaTexto: "8,02 días", semividaDias: 8.0252, lambdaDia: Math.LN2 / 8.0252, diasReferencia: 81 },
  "Mo-99": { nombre: "Mo-99", semividaTexto: "65,9 horas", semividaDias: 65.94 / 24, lambdaDia: Math.LN2 / (65.94 / 24), diasReferencia: 66 },
  "Tc-99m": { nombre: "Tc-99m", semividaTexto: "6,01 horas", semividaDias: 6.0067 / 24, lambdaDia: Math.LN2 / (6.0067 / 24), diasReferencia: 3 },
};

export interface TipoInfo {
  id: TipoResiduo;
  nombre: string;
  /** Texto tal como aparece en la planilla (columna "PUNTO DE MEDICIÓN"). */
  nombreExcel: string;
  nuclido: Radionuclido;
  /** El lote se usa en capachos (lote de cápsula) y generadores (N° de generador). */
  usaLote: boolean;
  /** Tipos que solo existen en el histórico importado. */
  historico?: boolean;
  /** Color de la franja del tipo (token-friendly, usado solo en etiqueta y chips). */
  color: string;
}

export const TIPOS: TipoInfo[] = [
  { id: "capacho_i131", nombre: "Capacho I-131", nombreExcel: "CAPACHO I-131", nuclido: "I-131", usaLote: true, color: "#6d28d9" },
  { id: "basura_bano_i131", nombre: "Basura baño I-131", nombreExcel: "BASURA BAÑO I-131", nuclido: "I-131", usaLote: false, color: "#a21caf" },
  { id: "basura_comun_i131", nombre: "Basura común I-131", nombreExcel: "BASURA COMUN I-131", nuclido: "I-131", usaLote: false, color: "#be123c" },
  { id: "almohada_i131", nombre: "Almohada I-131", nombreExcel: "ALMOHADA I-131", nuclido: "I-131", usaLote: false, color: "#3730a3" },
  { id: "generador_mo99", nombre: "Generador Mo-99", nombreExcel: "GENERADOR", nuclido: "Mo-99", usaLote: true, color: "#b45309" },
  { id: "cortopunzante_tc99m", nombre: "Cortopunzante Tc-99m", nombreExcel: "CORTOPUNZANTE Tc99M", nuclido: "Tc-99m", usaLote: false, color: "#0e7490" },
  { id: "ropa_cama_i131", nombre: "Ropa de cama I-131", nombreExcel: "ROPA DE CAMA I-131", nuclido: "I-131", usaLote: false, historico: true, color: "#64748b" },
];

export const TIPOS_ACTIVOS = TIPOS.filter((t) => !t.historico);

export function tipoInfo(id: string): TipoInfo {
  return TIPOS.find((t) => t.id === id) ?? TIPOS[0]!;
}

export function tipoDesdeExcel(texto: unknown): TipoResiduo | null {
  const s = String(texto ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return null;
  if (s.startsWith("CAPACHO")) return "capacho_i131";
  if (s.includes("BAÑO") || s.includes("BANO")) return "basura_bano_i131";
  if (s.includes("BASURA")) return "basura_comun_i131";
  if (s.startsWith("ALMOHADA")) return "almohada_i131";
  if (s.startsWith("GENERADOR")) return "generador_mo99";
  if (s.startsWith("CORTOPUNZANTE")) return "cortopunzante_tc99m";
  if (s.startsWith("ROPA")) return "ropa_cama_i131";
  return null;
}

/** Parámetros del detector y del criterio de dispensa (valores de la planilla). */
export const DETECTOR_DEFAULT = {
  eficienciaPct: 15,
  areaCm2: 15,
  limiteBqCm2: 0.4,
};

export interface ParametrosCalculo {
  eficienciaPct: number;
  areaCm2: number;
  limiteBqCm2: number;
  lambdaDia: number;
  diasReferencia: number;
}

export function parametrosPorTipo(tipo: TipoResiduo): ParametrosCalculo {
  const n = NUCLIDOS[tipoInfo(tipo).nuclido];
  return { ...DETECTOR_DEFAULT, lambdaDia: n.lambdaDia, diasReferencia: n.diasReferencia };
}

/** Bq/cm² = (CPS − fondo) × (100/ε) / A. Devuelve null si falta un dato. */
export function bqPorCm2(cps: number | null | undefined, fondo: number | null | undefined, eficienciaPct = 15, areaCm2 = 15): number | null {
  if (cps == null || fondo == null || !Number.isFinite(cps) || !Number.isFinite(fondo)) return null;
  if (!(eficienciaPct > 0) || !(areaCm2 > 0)) return null;
  return ((cps - fondo) * (100 / eficienciaPct)) / areaCm2;
}

export type MetodoCalculo = "medicion" | "bajo_limite" | "referencia";

export interface ResultadoDecaimiento {
  bqCm2: number | null;
  /** Días de decaimiento exactos (puede ser fraccionario). */
  dias: number;
  /** Días enteros usados para la fecha (redondeo hacia arriba, conservador). */
  diasEnteros: number;
  metodo: MetodoCalculo;
  fechaEliminacion: string | null;
}

/** Suma días a una fecha ISO (YYYY-MM-DD) sin problemas de zona horaria. */
export function sumarDias(fechaIso: string, dias: number): string {
  const y = Number(fechaIso.slice(0, 4)), m = Number(fechaIso.slice(5, 7)), d = Number(fechaIso.slice(8, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

export function diferenciaDias(desdeIso: string, hastaIso: string): number {
  const a = Date.UTC(+desdeIso.slice(0, 4), +desdeIso.slice(5, 7) - 1, +desdeIso.slice(8, 10));
  const b = Date.UTC(+hastaIso.slice(0, 4), +hastaIso.slice(5, 7) - 1, +hastaIso.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

export function hoyIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Tiempo de dispensa y fecha de eliminación.
 *   - Con medición sobre el límite: t = ln(A/L)/λ.
 *   - Con medición igual o bajo el límite: 0 días (eliminable en la fecha de dispensa).
 *   - Sin medición: días de referencia del radionúclido.
 */
export function calcularDecaimiento(input: {
  fechaDispensa: string | null | undefined;
  cps: number | null | undefined;
  fondo: number | null | undefined;
  params: ParametrosCalculo;
}): ResultadoDecaimiento {
  const { params } = input;
  const bq = bqPorCm2(input.cps, input.fondo, params.eficienciaPct, params.areaCm2);
  let dias: number;
  let metodo: MetodoCalculo;
  if (bq == null) {
    dias = params.diasReferencia;
    metodo = "referencia";
  } else if (bq <= params.limiteBqCm2) {
    dias = 0;
    metodo = "bajo_limite";
  } else {
    dias = Math.log(bq / params.limiteBqCm2) / params.lambdaDia;
    metodo = "medicion";
  }
  const diasEnteros = Math.max(0, Math.ceil(dias - 1e-9));
  const fechaEliminacion = input.fechaDispensa ? sumarDias(input.fechaDispensa, diasEnteros) : null;
  return { bqCm2: bq, dias, diasEnteros, metodo, fechaEliminacion };
}

export type EstadoResiduo = "en_decaimiento" | "listo" | "eliminado";

export function estadoResiduo(r: { eliminado: boolean; fecha_eliminacion: string | null }, hoy = hoyIso()): EstadoResiduo {
  if (r.eliminado) return "eliminado";
  if (r.fecha_eliminacion && r.fecha_eliminacion.slice(0, 10) <= hoy) return "listo";
  return "en_decaimiento";
}

export const ESTADO_LABEL: Record<EstadoResiduo, string> = {
  en_decaimiento: "En decaimiento",
  listo: "Listo para eliminar",
  eliminado: "Eliminado",
};

/** "674/2052" → { etiqueta: 674, lote: "2052" }; "668/4-20731" → lote "4-20731"; 669 → sin lote. */
export function separarEtiquetaLote(valor: unknown): { etiqueta: number | null; lote: string | null } {
  if (valor == null) return { etiqueta: null, lote: null };
  if (typeof valor === "number") return { etiqueta: Number.isInteger(valor) ? valor : null, lote: null };
  const s = String(valor).trim();
  const m = s.match(/^(\d+)\s*(?:\/\s*(.+))?$/);
  if (!m) return { etiqueta: null, lote: null };
  return { etiqueta: Number(m[1]), lote: m[2] ? m[2].trim() : null };
}

export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const s = iso.slice(0, 10);
  const [y, m, d] = s.split("-");
  return `${d}-${m}-${y}`;
}

export function formatoNumero(n: number | null | undefined, dec = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: dec });
}

/* ───────────────────────── Importación de la planilla ───────────────────────── */

export interface FilaImportada {
  tipo: TipoResiduo;
  n_etiqueta: number;
  n_lote: string | null;
  fecha_dispensa: string;
  cps_medida: number | null;
  cps_fondo: number | null;
  usv_medida: number | null;
  cps_final: number | null;
  fondo_final: number | null;
  usv_final: number | null;
  eliminado: boolean;
  firma_opr: string | null;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function fechaExcel(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date && !isNaN(v.getTime())) {
    // xlsx (cellDates) entrega fechas a medianoche local; usar componentes locales.
    return hoyIso(v);
  }
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // Serial de Excel (sistema 1900).
    const ms = Math.round((v - 25569) * 86400000);
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${(m[2] ?? "").padStart(2, "0")}-${(m[1] ?? "").padStart(2, "0")}`;
  return null;
}

/**
 * Convierte las filas (matriz de celdas, A=0) de la hoja "Estadistica" en
 * registros. Columnas: A tipo, B etiqueta/lote, C CPS, D fondo, E µSv,
 * H fecha dispensa, K/L/M medición final, O eliminado, P firma OPR.
 */
export function filasDesdeEstadistica(matriz: unknown[][]): { filas: FilaImportada[]; omitidas: number } {
  const filas: FilaImportada[] = [];
  let omitidas = 0;
  for (const fila of matriz) {
    if (!Array.isArray(fila)) continue;
    const tipo = tipoDesdeExcel(fila[0]);
    if (!tipo) continue;
    const { etiqueta, lote } = separarEtiquetaLote(fila[1]);
    const fecha = fechaExcel(fila[7]);
    if (etiqueta == null || !fecha) { omitidas++; continue; }
    const o = String(fila[14] ?? "").trim().toUpperCase();
    const p = String(fila[15] ?? "").trim();
    filas.push({
      tipo,
      n_etiqueta: etiqueta,
      n_lote: lote,
      fecha_dispensa: fecha,
      cps_medida: num(fila[2]),
      cps_fondo: num(fila[3]),
      usv_medida: num(fila[4]),
      cps_final: num(fila[10]),
      fondo_final: num(fila[11]),
      usv_final: num(fila[12]),
      eliminado: o === "OK",
      firma_opr: p && p.toUpperCase() !== "PENDIENTE" ? p : null,
    });
  }
  return { filas, omitidas };
}

/** Contaminación estimada a una fecha: A(t) = A0 · e^(−λ·t). */
export function bqEstimado(r: { bq_cm2: number | null; lambda_dia: number; fecha_dispensa: string }, fechaIso: string): number | null {
  if (r.bq_cm2 == null || !Number.isFinite(r.bq_cm2)) return null;
  const t = Math.max(0, diferenciaDias(r.fecha_dispensa, fechaIso));
  return Math.max(0, r.bq_cm2) * Math.exp(-Number(r.lambda_dia) * t);
}

/** Pantallas del módulo (rutas /residuos/[vista]). */
export const VISTAS_RESIDUOS = ["dashboard", "bodega", "registro", "formulas"] as const;
export type VistaResiduos = (typeof VISTAS_RESIDUOS)[number];
