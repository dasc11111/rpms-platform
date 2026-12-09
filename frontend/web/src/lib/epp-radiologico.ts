/**
 * EPP radiológico: catálogo de tipos, criterios técnicos y cálculos del
 * programa de control de integridad (inventario, inspecciones, QR).
 *
 * Referencias usadas en los criterios:
 * - Lambert K, McKeon T. "Inspection of lead aprons: criteria for rejection".
 *   Health Phys 2001;80(5 Suppl):S67-69. Rechazo si el defecto supera
 *   15 mm² sobre órganos críticos, 670 mm² en costuras, espalda o zonas de
 *   traslape, y 11 mm² en protectores tiroideos.
 * - ICRP 117/120 y OIEA SRS 59 / GSG-7: protección del personal en
 *   procedimientos guiados por fluoroscopía (delantal ≥ 0,35 mm Pb en salas
 *   intervencionales, protector tiroideo y lentes ≥ 0,5 mm Pb).
 * - DS 3/1985 (Minsal), Art. 12: el empleador provee los elementos de
 *   protección personal y vela por su buen estado.
 */

import { CLINICAL_SERVICES, matchClinicalService } from "@/lib/clinical-services";

export const VISTAS_EPP = ["dashboard", "inventario", "inspecciones", "criterios"] as const;
export type VistaEpp = (typeof VISTAS_EPP)[number];

export type TipoEpp = {
  id: string;
  nombre: string;
  prefijo: string;
  color: string;
  /** Equivalencia mínima en mm Pb (servicio no intervencional). */
  pbMin: number;
  /** Equivalencia mínima en salas intervencionales. */
  pbMinIntervencional: number;
  /** Se inspecciona con imagen (fluoroscopía/radiografía) además de visual-táctil. */
  imagen: boolean;
  vidaUtil: number;
};

export const TIPOS_EPP: TipoEpp[] = [
  { id: "apron", nombre: "Delantal plomado", prefijo: "DEL", color: "#007481", pbMin: 0.25, pbMinIntervencional: 0.35, imagen: true, vidaUtil: 10 },
  { id: "vest_skirt", nombre: "Chaleco + falda", prefijo: "CHF", color: "#2563eb", pbMin: 0.25, pbMinIntervencional: 0.35, imagen: true, vidaUtil: 10 },
  { id: "thyroid_collar", nombre: "Protector tiroideo", prefijo: "TIR", color: "#7c3aed", pbMin: 0.5, pbMinIntervencional: 0.5, imagen: true, vidaUtil: 10 },
  { id: "glasses", nombre: "Lentes plomados", prefijo: "LEN", color: "#db2777", pbMin: 0.5, pbMinIntervencional: 0.5, imagen: false, vidaUtil: 10 },
  { id: "gloves", nombre: "Guantes plomados", prefijo: "GUA", color: "#ea580c", pbMin: 0.25, pbMinIntervencional: 0.25, imagen: true, vidaUtil: 5 },
  { id: "cap", nombre: "Gorro / protector cefálico", prefijo: "GOR", color: "#65a30d", pbMin: 0.35, pbMinIntervencional: 0.35, imagen: true, vidaUtil: 10 },
  { id: "table_skirt", nombre: "Faldón de mesa", prefijo: "FAL", color: "#0891b2", pbMin: 0.5, pbMinIntervencional: 0.5, imagen: true, vidaUtil: 10 },
  { id: "ceiling_shield", nombre: "Mampara suspendida", prefijo: "MST", color: "#475569", pbMin: 0.5, pbMinIntervencional: 0.5, imagen: false, vidaUtil: 15 },
  { id: "screen", nombre: "Biombo / mampara móvil", prefijo: "BIO", color: "#a16207", pbMin: 1, pbMinIntervencional: 1, imagen: false, vidaUtil: 20 },
  { id: "other", nombre: "Otro EPP", prefijo: "EPP", color: "#94a3b8", pbMin: 0, pbMinIntervencional: 0, imagen: false, vidaUtil: 10 },
];

export function tipoEpp(id: string | null | undefined): TipoEpp {
  return TIPOS_EPP.find((t) => t.id === id) ?? TIPOS_EPP[TIPOS_EPP.length - 1]!;
}

/** Servicios donde se trabaja junto al paciente bajo fluoroscopía. */
export const SERVICIOS_INTERVENCIONALES = ["Hemodinamia", "Angiógrafo Imagenología", "Pabellón Central", "Pabellón CMA"];

export function esIntervencional(servicio: string | null | undefined): boolean {
  const m = matchClinicalService(servicio ?? "");
  return !!m && SERVICIOS_INTERVENCIONALES.includes(m);
}

/** Intervalo sugerido entre inspecciones (meses). */
export function intervaloSugerido(servicio: string | null | undefined): number {
  return esIntervencional(servicio) ? 6 : 12;
}

export const DISENOS = [
  { id: "frontal", nombre: "Frontal" },
  { id: "envolvente", nombre: "Envolvente (wrap)" },
  { id: "chaleco_falda", nombre: "Chaleco + falda" },
  { id: "ninguno", nombre: "No aplica" },
];

export const ESTADOS = [
  { id: "active", nombre: "En uso" },
  { id: "in_repair", nombre: "En reparación" },
  { id: "decommissioned", nombre: "Dado de baja" },
  { id: "lost", nombre: "Extraviado" },
];
export const CONDICIONES = [
  { id: "excellent", nombre: "Excelente" },
  { id: "good", nombre: "Bueno" },
  { id: "acceptable", nombre: "Aceptable" },
  { id: "needs_inspection", nombre: "Requiere inspección" },
  { id: "damaged", nombre: "Dañado" },
];
export const nombreEstado = (id: string) => ESTADOS.find((e) => e.id === id)?.nombre ?? id;
export const nombreCondicion = (id: string) => CONDICIONES.find((e) => e.id === id)?.nombre ?? id;

export const METODOS = [
  { id: "visual", nombre: "Visual y táctil" },
  { id: "fluoroscopy", nombre: "Fluoroscopía / radiografía" },
  { id: "both", nombre: "Visual-táctil + imagen" },
];
export const RESULTADOS = [
  { id: "pass", nombre: "Aprobado" },
  { id: "conditional", nombre: "Condicional (seguimiento)" },
  { id: "fail", nombre: "Rechazado" },
];
export const nombreMetodo = (id: string) => METODOS.find((m) => m.id === id)?.nombre ?? id;
export const nombreResultado = (id: string) => RESULTADOS.find((m) => m.id === id)?.nombre ?? id;

/** Zona del defecto, con su área máxima aceptable (mm²). */
export const ZONAS_DEFECTO = [
  { id: "critica", nombre: "Sobre órganos críticos (tórax, abdomen, gónadas)", limite: 15 },
  { id: "no_critica", nombre: "Costura, espalda o zona de traslape", limite: 670 },
  { id: "tiroides", nombre: "Protector tiroideo", limite: 11 },
];

export type VeredictoDefecto = { resultado: "pass" | "fail"; texto: string; limite: number };

/** Criterio de Lambert & McKeon (2001) aplicado al defecto medido. */
export function veredictoDefecto(areaMm2: number | null, zona: string | null): VeredictoDefecto | null {
  if (areaMm2 == null || !Number.isFinite(areaMm2) || !zona) return null;
  const z = ZONAS_DEFECTO.find((x) => x.id === zona);
  if (!z) return null;
  if (areaMm2 <= 0) return { resultado: "pass", texto: "Sin defectos en la imagen.", limite: z.limite };
  return areaMm2 > z.limite
    ? { resultado: "fail", texto: `Defecto de ${fmtNum(areaMm2)} mm² supera el límite de ${z.limite} mm² para esta zona: retirar de uso.`, limite: z.limite }
    : { resultado: "pass", texto: `Defecto de ${fmtNum(areaMm2)} mm² bajo el límite de ${z.limite} mm²: puede seguir en uso con seguimiento.`, limite: z.limite };
}

/* ───────────── Registros ───────────── */

export type ItemEpp = {
  id: number;
  ppe_code: string;
  ppe_type: string;
  description: string;
  design: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  qr_code: string | null;
  lead_equivalent: string | number | null;
  size_category: string | null;
  service: string | null;
  location: string | null;
  status: string;
  condition: string;
  assigned_to_name: string | null;
  assigned_date: string | null;
  purchase_date: string | null;
  expected_life_years: string | number | null;
  inspection_interval_months: number | null;
  last_inspection_date: string | null;
  next_inspection_date: string | null;
  inspection_result: string | null;
  notes: string | null;
  created_at?: string;
};

export type InspeccionEpp = {
  id: number;
  item_id: number;
  ppe_code?: string;
  ppe_type?: string;
  service?: string | null;
  inspection_date: string;
  inspector: string;
  method: string;
  result: string;
  defect_area_mm2: string | number | null;
  defect_zone: string | null;
  findings: string | null;
  action_taken: string | null;
  next_due: string | null;
};

export type AsignacionEpp = {
  id: number;
  item_id: number;
  worker_name: string;
  assigned_date: string;
  returned_date: string | null;
  reason: string | null;
};

/* ───────────── Fechas y números ───────────── */

export function hoyIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const soloFecha = (s: string | null | undefined) => (s ? String(s).slice(0, 10) : null);

export function sumarMeses(fecha: string, meses: number): string {
  const [y = 1970, m = 1, d = 1] = fecha.split("-").map(Number);
  const r = new Date(Date.UTC(y, m - 1 + meses, d));
  return r.toISOString().slice(0, 10);
}
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
export function fmtFecha(s: string | null | undefined): string {
  const f = soloFecha(s);
  if (!f) return "—";
  const [y, m, d] = f.split("-");
  return `${d}-${m}-${y}`;
}
export function fmtNum(n: number, dec = 0): string {
  return n.toLocaleString("es-CL", { maximumFractionDigits: dec, minimumFractionDigits: 0 });
}
export const num = (v: string | number | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/* ───────────── Estado de cada EPP ───────────── */

export type EstadoControl = "fuera_servicio" | "rechazado" | "sin_inspeccion" | "vencida" | "proxima" | "vigente";

export const ESTADO_CONTROL: Record<EstadoControl, { nombre: string; cls: string; orden: number }> = {
  rechazado: { nombre: "Rechazado", cls: "bg-danger-subtle text-danger", orden: 0 },
  vencida: { nombre: "Inspección vencida", cls: "bg-danger-subtle text-danger", orden: 1 },
  sin_inspeccion: { nombre: "Sin inspección", cls: "bg-warning-subtle text-warning", orden: 2 },
  proxima: { nombre: "Vence pronto", cls: "bg-warning-subtle text-warning", orden: 3 },
  vigente: { nombre: "Vigente", cls: "bg-success-subtle text-success", orden: 4 },
  fuera_servicio: { nombre: "Fuera de servicio", cls: "bg-muted text-muted-foreground", orden: 5 },
};

export function proximaInspeccion(it: ItemEpp): string | null {
  const next = soloFecha(it.next_inspection_date);
  if (next) return next;
  const last = soloFecha(it.last_inspection_date);
  if (!last) return null;
  return sumarMeses(last, it.inspection_interval_months || intervaloSugerido(it.service));
}

export function estadoControl(it: ItemEpp, hoy: string): EstadoControl {
  if (it.status !== "active") return "fuera_servicio";
  if (it.condition === "damaged" || it.inspection_result === "fail") return "rechazado";
  const next = proximaInspeccion(it);
  if (!soloFecha(it.last_inspection_date) || !next) return "sin_inspeccion";
  if (next < hoy) return "vencida";
  if (diasEntre(hoy, next) <= 30) return "proxima";
  return "vigente";
}

/** Equivalencia en plomo frente al mínimo recomendado para su servicio. */
export function cumplePlomo(it: ItemEpp): { ok: boolean | null; minimo: number } {
  const t = tipoEpp(it.ppe_type);
  const minimo = esIntervencional(it.service) ? t.pbMinIntervencional : t.pbMin;
  const pb = num(it.lead_equivalent);
  if (minimo <= 0) return { ok: true, minimo };
  if (pb == null) return { ok: null, minimo };
  return { ok: pb + 1e-9 >= minimo, minimo };
}

export function edadAnios(it: ItemEpp, hoy: string): number | null {
  const p = soloFecha(it.purchase_date);
  if (!p) return null;
  return diasEntre(p, hoy) / 365.25;
}
export function vidaUtil(it: ItemEpp): number {
  return num(it.expected_life_years) ?? tipoEpp(it.ppe_type).vidaUtil;
}

export function servicioDe(it: ItemEpp): string {
  return matchClinicalService(it.service ?? "") ?? matchClinicalService(it.location ?? "") ?? (it.service || "Sin servicio");
}

export const SERVICIOS = CLINICAL_SERVICES;

/** Texto que se codifica en la etiqueta QR propia del sistema. */
export function urlQr(origen: string, codigo: string): string {
  return `${origen}/ppe-radiation/inventario?qr=${encodeURIComponent(codigo)}`;
}

/** Extrae el código si el QR leído es una URL de la propia app. */
export function codigoDesdeQr(texto: string): string {
  const t = texto.trim();
  try {
    const u = new URL(t);
    const q = u.searchParams.get("qr");
    if (q && u.pathname.startsWith("/ppe-radiation")) return q;
  } catch {
    /* no es URL */
  }
  return t;
}
