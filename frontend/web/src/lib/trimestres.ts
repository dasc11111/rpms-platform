/**
 * Colores fijos por trimestre para todo el módulo de dosimetría.
 *
 *   T1 (enero a marzo)       naranja
 *   T2 (abril a junio)       verde
 *   T3 (julio a septiembre)  amarillo
 *   T4 (octubre a diciembre) azul
 *
 * Cada trimestre define varios tonos para usarlos sobre el tema claro
 * "Clínico intenso" sin perder legibilidad:
 *   - fill:   color vivo del dosímetro, barras y líneas de gráficos.
 *   - strong: borde o texto de color sobre fondo blanco (contraste ≥ 4,5:1).
 *   - soft:   fondo suave de chips, filas y tarjetas.
 *   - ink:    texto oscuro sobre `soft`.
 *   - onFill: texto sobre `fill` (el amarillo lleva texto oscuro).
 * El amarillo usa un borde ámbar más oscuro para que se distinga del blanco.
 */

export type Trimestre = 1 | 2 | 3 | 4;

export interface TrimestreColor {
  q: Trimestre;
  codigo: "T1" | "T2" | "T3" | "T4";
  color: "Naranja" | "Verde" | "Amarillo" | "Azul";
  meses: string;
  mesesLargo: string;
  fill: string;
  strong: string;
  soft: string;
  ink: string;
  onFill: string;
  border: string;
}

export const TRIMESTRES: Record<Trimestre, TrimestreColor> = {
  1: {
    q: 1, codigo: "T1", color: "Naranja", meses: "Ene–Mar", mesesLargo: "Enero a marzo",
    fill: "#EE6C12", strong: "#C2410C", soft: "#FFEFE2", ink: "#7C2D12", onFill: "#FFFFFF", border: "#F6B07C",
  },
  2: {
    q: 2, codigo: "T2", color: "Verde", meses: "Abr–Jun", mesesLargo: "Abril a junio",
    fill: "#1F9D4C", strong: "#15803D", soft: "#E5F5EA", ink: "#14532D", onFill: "#FFFFFF", border: "#8FD1A6",
  },
  3: {
    q: 3, codigo: "T3", color: "Amarillo", meses: "Jul–Sep", mesesLargo: "Julio a septiembre",
    fill: "#F6C619", strong: "#A16207", soft: "#FEF6CF", ink: "#5C3A06", onFill: "#3B2604", border: "#D9A307",
  },
  4: {
    q: 4, codigo: "T4", color: "Azul", meses: "Oct–Dic", mesesLargo: "Octubre a diciembre",
    fill: "#2C6BD9", strong: "#1D4ED8", soft: "#E6EEFC", ink: "#1E3A8A", onFill: "#FFFFFF", border: "#9DB9F0",
  },
};

export const TRIMESTRE_LIST: TrimestreColor[] = [TRIMESTRES[1], TRIMESTRES[2], TRIMESTRES[3], TRIMESTRES[4]];

/** Trimestre de un mes (1-12). */
export function trimestreDeMes(mes: number): Trimestre {
  return (Math.min(4, Math.max(1, Math.ceil(mes / 3))) as Trimestre);
}

/**
 * Lee el trimestre desde los formatos que usa el sistema:
 * 1, "1", "T1", "T 1", "1T", "T1-2026", "1T 2026", "2026-T3", "Q2", o una fecha ISO.
 * Devuelve null si no se reconoce.
 */
export function parseTrimestre(v: unknown): Trimestre | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v >= 1 && v <= 4 ? (Math.trunc(v) as Trimestre) : null;
  if (v instanceof Date) return trimestreDeMes(v.getMonth() + 1);
  const s = String(v).trim().toUpperCase();
  if (/^[1-4]$/.test(s)) return Number(s) as Trimestre;
  let m = s.match(/(?:^|[^A-Z0-9])(?:T|Q)\s*([1-4])(?![0-9])/) || s.match(/^(?:T|Q)\s*([1-4])(?![0-9])/);
  if (m) return Number(m[1]) as Trimestre;
  m = s.match(/(?:^|[^0-9])([1-4])\s*[°º]?\s*T(?![A-Z])/);
  if (m) return Number(m[1]) as Trimestre;
  m = s.match(/^(\d{4})-(\d{2})(?:-\d{2})?/);
  if (m) return trimestreDeMes(Number(m[2]));
  return null;
}

export function colorTrimestre(v: unknown): TrimestreColor | null {
  const q = parseTrimestre(v);
  return q ? TRIMESTRES[q] : null;
}

/** Color de relleno para gráficos; gris neutro si no hay trimestre. */
export function fillTrimestre(v: unknown, fallback = "#94A3B8"): string {
  return colorTrimestre(v)?.fill ?? fallback;
}
