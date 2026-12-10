/**
 * Planta esquemática de la habitación de terapia con I‑131 para el acta de alta.
 *
 * Los formularios de liberación de salas (survey forms) suelen incluir un croquis
 * de la habitación con los puntos de medición numerados. Esta geometría se usa
 * tanto en el formulario (SVG en vivo) como en el PDF del acta (dibujo vectorial),
 * para que el número de cada punto coincida en pantalla, en la tabla y en el papel.
 *
 * Coordenadas en unidades de plano: ancho 200 × alto 130.
 */

export const PLANO_ANCHO = 200;
export const PLANO_ALTO = 130;

export type Rect = { x: number; y: number; w: number; h: number };

export const PLANO = {
  habitacion: { x: 0, y: 0, w: 200, h: 130 } as Rect,
  // Baño en la esquina superior derecha, con puerta en su muro inferior.
  bano: { x: 132, y: 0, w: 68, h: 62 } as Rect,
  puertaBano: { x1: 150, x2: 172, y: 62 },
  // Puerta de acceso a la habitación, en el muro inferior.
  puertaSala: { x1: 18, x2: 46, y: 130 },
  cama: { x: 14, y: 14, w: 66, h: 40 } as Rect,
  almohada: { x: 17, y: 20, w: 12, h: 28 } as Rect,
  velador: { x: 84, y: 14, w: 14, h: 14 } as Rect,
  lavamanos: { x: 178, y: 6, w: 16, h: 14 } as Rect,
  wc: { x: 148, y: 6, w: 16, h: 22 } as Rect,
  // Zona de acopio de bolsas (ropa y basura) junto a la puerta.
  acopio: { x: 60, y: 104, w: 48, h: 20 } as Rect,
};

/** Posición del marcador de cada punto de ACTA_PUNTOS_INTERES (misma clave). */
export const PLANO_PUNTOS: Record<string, { x: number; y: number }> = {
  piso_bano_sala: { x: 104, y: 82 },
  manillas_puertas: { x: 50, y: 116 },
  interior_lavamanos: { x: 186, y: 13 },
  interior_contorno_wc: { x: 156, y: 19 },
  bolsa_ropa_cama: { x: 72, y: 114 },
  bolsas_basura_comun_sala: { x: 96, y: 114 },
  bolsa_basura_bano: { x: 188, y: 50 },
  almohada_cama: { x: 23, y: 34 },
};

export type EstadoPunto = "contaminado" | "limpio" | "bajo_ld" | "sin_medir";

export function estadoPunto(p: { bqCm2?: number | null; contaminado?: boolean | null; bajoLd?: boolean }): EstadoPunto {
  if (p.bqCm2 == null || p.contaminado == null) return "sin_medir";
  if (p.contaminado) return "contaminado";
  return p.bajoLd ? "bajo_ld" : "limpio";
}

/** Colores del acta (RGB), compartidos por pantalla y PDF. */
export const COLOR_ESTADO: Record<EstadoPunto, [number, number, number]> = {
  contaminado: [180, 35, 24],
  limpio: [0, 116, 129],
  bajo_ld: [96, 125, 139],
  sin_medir: [176, 190, 197],
};

export const rgb = ([r, g, b]: [number, number, number]) => `rgb(${r} ${g} ${b})`;

/** N° correlativo visible del acta: AH‑I131‑AAAA‑0000. */
export function numeroActa(id: number, fecha: string | null | undefined): string {
  const anio = String(fecha ?? "").slice(0, 4) || String(new Date().getFullYear());
  return `AH-${anio}-${String(id).padStart(4, "0")}`;
}

/** Días de aislamiento entre administración y liberación. */
export function diasAislamiento(desde: string | null | undefined, hasta: string | null | undefined): number | null {
  if (!desde || !hasta) return null;
  const d = (Date.parse(`${String(hasta).slice(0, 10)}T12:00:00`) - Date.parse(`${String(desde).slice(0, 10)}T12:00:00`)) / 86_400_000;
  return Number.isFinite(d) && d >= 0 ? Math.round(d) : null;
}
