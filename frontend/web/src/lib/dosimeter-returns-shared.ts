/**
 * Devolución de dosímetros: tipos y reglas compartidas entre el servidor y
 * la interfaz (sin acceso a base de datos).
 */
import { CLINICAL_SERVICES } from "@/lib/clinical-services";

/** Valores guardados en dosimetry_returns.estado (se conservan los históricos). */
export const ESTADOS_DEVOLUCION = ["Usado", "No usado", "Danado", "Irradiado el dosimetro, no la persona"] as const;
export type EstadoDevolucion = (typeof ESTADOS_DEVOLUCION)[number];

export const ETIQUETA_ESTADO: Record<string, string> = {
  Usado: "Usado",
  "No usado": "No usado",
  Danado: "Dañado",
  "Irradiado el dosimetro, no la persona": "Irradiado sin persona",
};

/** Estados del panel: los cuatro de la lista de devolución más los derivados. */
export const ESTADOS_PANEL = ["Usado", "No usado", "Dañado", "Irradiado sin persona", "No devuelto", "Pendiente"] as const;
export type EstadoPanel = (typeof ESTADOS_PANEL)[number];

export const COLOR_ESTADO: Record<EstadoPanel, string> = {
  Usado: "hsl(var(--success))",
  "No usado": "#6b8794",
  "Dañado": "hsl(var(--warning))",
  "Irradiado sin persona": "#7c5cc4",
  "No devuelto": "hsl(var(--danger))",
  Pendiente: "#b9c6cc",
};

export const ESTADOS_SEGUIMIENTO = ["Pendiente", "Citado", "Entrevistado", "Cerrado"] as const;
export type EstadoSeguimiento = (typeof ESTADOS_SEGUIMIENTO)[number];

export const SIN_SERVICIO = "Sin servicio";

/** XA 0213 7282 n → "XA02137282N" (el lector de códigos puede traer espacios o minúsculas). */
export function normalizarCodigo(v: unknown): string {
  return String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

/** Cuerpo del RUT sin DV ni puntos: agrupa "16.284.816-" con "16.284.816-K". */
export function claveRut(rut: unknown): string {
  const s = String(rut ?? "").toUpperCase().trim();
  const cuerpo = s.includes("-") ? (s.split("-")[0] ?? "") : s.replace(/[0-9K]$/, "");
  return cuerpo.replace(/[^0-9]/g, "");
}

const sinTildes = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/**
 * Lleva el texto libre de "departamento"/"servicio" (laboratorio, asignación,
 * ficha del trabajador) al catálogo de servicios clínicos del hospital.
 * Lo que no calza con el catálogo se muestra tal cual, en formato título.
 */
export function servicioClinico(raw: unknown): string | null {
  const v = sinTildes(String(raw ?? ""));
  if (!v) return null;
  const exacto = CLINICAL_SERVICES.find((s) => sinTildes(s) === v);
  if (exacto) return exacto;
  if (v.startsWith("ANGIO")) return "Angiógrafo Imagenología";
  if (v === "DENTAL" || v.startsWith("ODONTO") || v.includes("ODONTOL")) return "CR Odontológico";
  if (v.startsWith("HEMODINAM")) return "Hemodinamia";
  if (v === "CMA" || v.includes("PABELLON CMA")) return "Pabellón CMA";
  if (v.startsWith("PABELLON CENTRAL") || v === "PABELLON") return "Pabellón Central";
  if (v.startsWith("IMAGENOLOG")) return "Imagenología";
  if (v.startsWith("MEDICINA NUCLEAR")) return "Medicina Nuclear";
  if (v === "MEDICINA" || v.startsWith("MEDICINA INTERNA")) return "Medicina Interna";
  if (v.startsWith("PREV")) return "Prevención de Riesgos";
  if (v === "DEPTO") return null;
  return v.charAt(0) + v.slice(1).toLowerCase();
}

export function etiquetaPeriodo(year: number | null | undefined, quarter: number | null | undefined): string | null {
  if (!year || !quarter) return null;
  return `T${quarter}-${year}`;
}

/** Trimestre calendario actual. */
export function trimestreActual(d = new Date()): { year: number; quarter: number } {
  return { year: d.getFullYear(), quarter: Math.floor(d.getMonth() / 3) + 1 };
}

/** Datos encontrados para un código (uno por trabajador y período). */
export interface CandidatoCodigo {
  codigo: string;
  worker_name: string | null;
  worker_rut: string | null;
  servicio: string | null;
  servicio_origen: string | null;
  unidad: string | null;
  tipo: string | null;
  year: number | null;
  quarter: number | null;
  fuente: "asignacion" | "laboratorio";
}

export interface RegistroDevolucion {
  id: number;
  dosimeter_code: string;
  worker_name: string | null;
  worker_rut: string | null;
  servicio: string | null;
  unidad: string | null;
  tipo: string | null;
  year: number | null;
  quarter: number | null;
  period_label: string | null;
  estado: string;
  observaciones: string | null;
  registered_by: string | null;
  registered_at: string;
}

/** Un dosímetro en un trimestre, con su estado consolidado para el panel. */
export interface UnidadPanel {
  codigo: string;
  year: number;
  quarter: number;
  worker_name: string | null;
  worker_rut: string | null;
  rut_key: string;
  servicio: string;
  tipo: string | null;
  estado: EstadoPanel;
  fuente: "lista" | "laboratorio" | "asignacion";
  extraviado: boolean;
}

export interface PersonaNoDevuelve {
  rut_key: string;
  worker_rut: string | null;
  worker_name: string | null;
  servicio: string;
  year: number;
  veces: number;
  trimestres: string[];
  codigos: string[];
  seguimiento: {
    estado: EstadoSeguimiento;
    fecha_entrevista: string | null;
    notas: string | null;
    responsable: string | null;
    updated_at: string | null;
  };
  documentos: number;
}

export const ORIGEN_LABEL: Record<UnidadPanel["fuente"], string> = {
  lista: "Lista de devolución",
  laboratorio: "Informe del laboratorio",
  asignacion: "Asignación",
};
