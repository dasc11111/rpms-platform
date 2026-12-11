/**
 * Planta de la habitación de terapia con I‑131 para el acta de alta.
 *
 * Reproduce el plano de arquitectura de la sala de aislamiento del HHHA
 * (3,40 × 3,57 m, 8,69 m²; baño de 2,41 m² con lavamanos, ducha y WC;
 * ventanilla de traspaso; puerta de acceso con señal de zona de radiación).
 * Se usa en el formulario (SVG en vivo) y en el PDF (dibujo vectorial), para
 * que el número de cada punto coincida en pantalla, en la tabla y en el papel.
 *
 * Coordenadas en unidades de plano: 50 unidades = 1 m. Origen en la esquina
 * interior superior izquierda de la sala.
 */

export const U_POR_M = 50;
export const PLANO_ANCHO = 170; // 3,40 m
export const PLANO_ALTO = 178.5; // 3,57 m
/** Margen alrededor del recinto para muros, cotas y señalética. */
export const PLANO_MARGEN = { izq: 22, der: 8, sup: 24, inf: 22 };

export type Rect = { x: number; y: number; w: number; h: number };

export const PLANO = {
  habitacion: { x: 0, y: 0, w: PLANO_ANCHO, h: PLANO_ALTO } as Rect,
  // Puerta de acceso en el muro superior (0,80–1,75 m), bisagra a la izquierda, abre hacia la sala.
  puertaSala: { x1: 40, x2: 87.5, y: 0 },
  // Señal "Zona de radiación ionizante" sobre la puerta, por fuera.
  senal: { x: 54, y: -21, w: 14, h: 15 } as Rect,
  // Ventanilla de traspaso en el muro izquierdo.
  ventanilla: { x: 0, y1: 23, y2: 46 },
  // Baño en la esquina superior derecha; puerta en su muro izquierdo, bisagra abajo.
  bano: { x: 99, y: 0, w: 71, h: 89 } as Rect,
  puertaBano: { x: 99, y1: 45, y2: 85 },
  // WC contra el muro superior (estanque arriba); lavamanos contra el muro derecho.
  wc: { x: 105, y: 3, w: 18, h: 28 } as Rect,
  ducha: { x: 133, y: 3, w: 34, h: 35 } as Rect,
  lavamanos: { x: 146, y: 54, w: 21, h: 26 } as Rect,
  // Cama junto al muro derecho, con la cabecera contra él.
  cama: { x: 70, y: 124, w: 97, h: 42 } as Rect,
  almohada: { x: 153, y: 128, w: 11, h: 34 } as Rect,
  // Ventana en el muro inferior.
  ventana: { x1: 45, x2: 115, y: PLANO_ALTO },
  // Zona de acopio de bolsas (ropa y basura) junto a la ventanilla de traspaso.
  acopio: { x: 5, y: 58, w: 28, h: 46 } as Rect,
};

/** Rótulos del plano (texto, posición, tamaño, centrado). */
export const PLANO_ROTULOS: { t: string; x: number; y: number; tam?: number; centro?: boolean }[] = [
  { t: "Sala 8,69 m²", x: 74, y: 113 },
  { t: "Baño", x: 141, y: 45, tam: 5.4 },
  { t: "2,41 m²", x: 141, y: 51, tam: 5.4 },
  { t: "WC", x: 114, y: 37, tam: 5, centro: true },
  { t: "Ducha", x: 150, y: 20, tam: 5, centro: true },
  { t: "Lo", x: 156.5, y: 86, tam: 5, centro: true },
  { t: "Cama", x: 108, y: 147, centro: true },
  { t: "Ventanilla", x: 4, y: 31, tam: 5 },
  { t: "de traspaso", x: 4, y: 37, tam: 5 },
  { t: "Acopio", x: 6, y: 56, tam: 5 },
  { t: "Acceso", x: 90, y: -4, tam: 5.4 },
];

/** Posición del marcador de cada punto de ACTA_PUNTOS_INTERES (misma clave). */
export const PLANO_PUNTOS: Record<string, { x: number; y: number }> = {
  piso_bano_sala: { x: 40, y: 140 },
  manillas_puertas: { x: 52, y: 50 },
  interior_lavamanos: { x: 156.5, y: 67 },
  interior_contorno_wc: { x: 114, y: 19 },
  bolsa_ropa_cama: { x: 19, y: 70 },
  bolsas_basura_comun_sala: { x: 19, y: 92 },
  bolsa_basura_bano: { x: 124, y: 62 },
  almohada_cama: { x: 158.5, y: 145 },
};

/** Aspas del trébol de radiación (sectores anulares a 90°, 210° y 330°). */
export function aspasTrebol(cx: number, cy: number, r0: number, r1: number): [number, number][][] {
  return [90, 210, 330].map((a) => {
    const pts: [number, number][] = [];
    const ini = ((a - 30) * Math.PI) / 180;
    const fin = ((a + 30) * Math.PI) / 180;
    for (let i = 0; i <= 8; i++) {
      const t = ini + ((fin - ini) * i) / 8;
      pts.push([cx + r1 * Math.cos(t), cy - r1 * Math.sin(t)]);
    }
    for (let i = 8; i >= 0; i--) {
      const t = ini + ((fin - ini) * i) / 8;
      pts.push([cx + r0 * Math.cos(t), cy - r0 * Math.sin(t)]);
    }
    return pts;
  });
}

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

/** N° correlativo visible del acta: AH‑AAAA‑0000. */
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
