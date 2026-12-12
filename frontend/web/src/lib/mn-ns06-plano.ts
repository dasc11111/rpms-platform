/**
 * Plano real del Laboratorio de Alta Radiotoxicidad del HHHA (Medicina Nuclear),
 * digitalizado del plano entregado por el usuario el 12‑12‑2026. Coordenadas en
 * píxeles de esa imagen (marco 20,85 – 1100,1395); superficies tal como figuran.
 *
 * `dep` vincula el recinto real con la dependencia exigida por NS‑06.0 §2.1.1.
 * `confirmado: false` = vínculo propuesto por RPMS a partir del rótulo o la
 * ubicación; el OPR debe confirmarlo. El plano solo clasifica la zona controlada.
 */
export interface SalaPlano {
  id: string; nombre: string; m2: number | null;
  x1: number; y1: number; x2: number; y2: number;
  controlada: boolean; dep?: string; confirmado?: boolean; nota?: string;
  /** Recinto contenido dentro de otro (se dibuja encima). */
  interior?: boolean; sinRotulo?: boolean;
  /** Centro del rótulo cuando el recinto contiene otros (para no quedar tapado). */
  lx?: number; ly?: number;
}

export const MARCO_PLANO = { x: 20, y: 85, w: 1080, h: 1310 } as const;

export const SALAS_HHHA: SalaPlano[] = [
  { id: "bano_m", nombre: "Baño M", m2: 7.55, x1: 40, y1: 110, x2: 165, y2: 410, controlada: false },
  { id: "hall", nombre: "Hall y espera de público", m2: null, x1: 165, y1: 270, x2: 715, y2: 500, controlada: false },
  { id: "bano_h", nombre: "Baño H", m2: 7.55, x1: 735, y1: 125, x2: 915, y2: 390, controlada: true, dep: "bano_pacientes", confirmado: true, nota: "Baño de pacientes inyectados (confirmado por el OPR, dic. 2026)." },
  { id: "bodega_ctrl", nombre: "Bodega", m2: 7.55, x1: 915, y1: 125, x2: 1050, y2: 390, controlada: true, dep: "desechos", confirmado: true, nota: "Bodega de desechos radiactivos (confirmado por el OPR, dic. 2026)." },
  { id: "sala_1404", nombre: "Sala", m2: 14.04, x1: 145, y1: 510, x2: 390, y2: 715, controlada: false },
  { id: "entrevista", nombre: "Sala de entrevista", m2: 5.79, x1: 145, y1: 715, x2: 285, y2: 855, controlada: false },
  { id: "secretaria", nombre: "Secretaría", m2: null, x1: 285, y1: 715, x2: 390, y2: 855, controlada: false, dep: "recepcion", confirmado: true, nota: "Recepción de pacientes (confirmado por el OPR, dic. 2026)." },
  { id: "pasillo", nombre: "Pasillo Medicina Nuclear", m2: null, x1: 390, y1: 510, x2: 490, y2: 1035, controlada: false },
  { id: "espera_iny", nombre: "Pacientes inyectados en espera de examen", m2: 18.34, x1: 505, y1: 527, x2: 765, y2: 762, lx: 635, ly: 632, controlada: true, dep: "espera", confirmado: true },
  { id: "ducha", nombre: "Ducha", m2: 2.16, x1: 590, y1: 680, x2: 672, y2: 762, controlada: true, interior: true },
  { id: "material", nombre: "Material radiactivo", m2: 2.16, x1: 672, y1: 680, x2: 762, y2: 762, controlada: true, interior: true, dep: "laboratorio", confirmado: true, nota: "Almacenamiento de material radiactivo, con acceso desde la sala de espera de inyectados." },
  { id: "laboratorio", nombre: "Laboratorio", m2: 15.81, x1: 490, y1: 762, x2: 760, y2: 1027, lx: 675, ly: 905, controlada: true, dep: "laboratorio", confirmado: true },
  { id: "bano_lab1", nombre: "Baño", m2: 2.4, x1: 495, y1: 765, x2: 590, y2: 850, controlada: true, interior: true },
  { id: "bano_lab2", nombre: "Baño", m2: 2.24, x1: 495, y1: 850, x2: 590, y2: 945, controlada: true, interior: true },
  { id: "jefe", nombre: "Oficina jefe de servicio", m2: 12.08, x1: 145, y1: 890, x2: 390, y2: 1035, controlada: false },
  { id: "procedimiento", nombre: "Sala de procedimiento", m2: 7.21, x1: 145, y1: 1035, x2: 390, y2: 1145, controlada: false, dep: "administracion", confirmado: true, nota: "Sala de administración (confirmado por el OPR, dic. 2026); NS‑06.0 §2.1.1 c la pide contigua al laboratorio o con traslado blindado." },
  { id: "estar", nombre: "Sala de estar del personal", m2: 15.21, x1: 145, y1: 1145, x2: 390, y2: 1350, controlada: false },
  { id: "aseo", nombre: "Recinto de aseo", m2: 6.44, x1: 390, y1: 1150, x2: 500, y2: 1350, controlada: false, dep: "aseo", confirmado: true },
  { id: "gamma", nombre: "Gammacámara", m2: 25.52, x1: 500, y1: 1035, x2: 760, y2: 1350, controlada: false, dep: "imagenes", confirmado: true },
  { id: "bodega_1484", nombre: "Bodega", m2: 14.84, x1: 780, y1: 530, x2: 1050, y2: 690, controlada: false },
  { id: "bodega_360", nombre: "Bodega", m2: 3.6, x1: 765, y1: 690, x2: 800, y2: 780, controlada: false, sinRotulo: true },
  { id: "bano_universal", nombre: "Baño universal", m2: 3.81, x1: 800, y1: 780, x2: 900, y2: 880, controlada: false },
  { id: "banos_func", nombre: "Baños funcionarios", m2: null, x1: 900, y1: 780, x2: 1050, y2: 880, controlada: false, dep: "bano_personal", confirmado: true },
  { id: "adm", nombre: "Administración", m2: null, x1: 780, y1: 890, x2: 1050, y2: 1390, controlada: false },
  { id: "mn_622", nombre: "Med. Nuclear", m2: 6.22, x1: 55, y1: 870, x2: 140, y2: 1380, controlada: false },
];

/** Recuadros de zona controlada del plano (en rojo en el original). */
export const ZONAS_CONTROLADAS_PLANO = [
  { x1: 730, y1: 120, x2: 1055, y2: 395 },
  { x1: 505, y1: 527, x2: 765, y2: 762 },
  { x1: 490, y1: 762, x2: 760, y2: 1027 },
];

/** Señales «Zona de radiación ionizante» del plano (centro). */
export const SENALES_PLANO = [
  { x: 445, y: 512 }, { x: 442, y: 815 }, { x: 455, y: 965 }, { x: 395, y: 1157 }, { x: 922, y: 178 }, { x: 850, y: 368 },
];

export function salasDe(dep: string): SalaPlano[] {
  return SALAS_HHHA.filter((s) => s.dep === dep);
}

/** Dependencias de §2.1.1 que no se identifican en el plano del laboratorio. */
export const FUERA_DEL_PLANO: Record<string, string> = {
  paso: "No se ve demarcada en el plano. Debe estar a la salida de la zona controlada, con monitor, lavamanos y receptáculo (§2.1.2.2).",
  hospitalizacion: "La habitación de aislamiento I‑131 está en otra planta: al seleccionarla se muestra su propio plano.",
  aire: "El sistema de extracción no figura en el plano de arquitectura; respaldarlo con el plano de clima y el informe del mantenedor.",
};
