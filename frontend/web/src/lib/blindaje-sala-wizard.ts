// ============================================================================
// ASISTENTES DE BLINDAJE: SALA DE RAYOS X (NCRP 147) Y MEDICINA NUCLEAR PET
// (AAPM TG-108)
// ----------------------------------------------------------------------------
// Motor de calculo puro, mismo enfoque que el asistente de bunker LINAC.
// Reutiliza las tablas ya transcritas en:
//   - ncrp147-diagnostic-calc-engine.ts (Tablas 4.5, 4.7, B.1, C.1 y modelo
//     de Archer, NCRP 147, 2004)
//   - blindaje-calc-engine.ts (AAPM TG-108: constantes, Rt, Archer 511 keV)
// Resultados de apoyo al Fisico Medico; un diseno real debe ser verificado por
// un experto calificado y aprobado por la autoridad regulatoria.
// ============================================================================

import {
  TABLA_4_5_KERMA_PRIMARIO_NO_BLINDADO,
  TABLA_4_7_KERMA_SECUNDARIO_NO_BLINDADO,
  TABLA_B1_TRANSMISION_PRIMARIA_POR_CARGA,
  TABLA_C1_TRANSMISION_SECUNDARIA_POR_CARGA,
  TABLA_C1_TRANSMISION_SECUNDARIA_POR_KVP,
  espesorRequeridoArcher as espesorArcherMm,
  type DistribucionCargaTrabajoNCRP147,
  type MaterialNCRP147,
} from "@/lib/ncrp147-diagnostic-calc-engine";
import {
  RADIONUCLIDOS_PET,
  PARAMETROS_ARCHER_511KEV,
  espesorRequeridoArcher as espesorArcher511Cm,
  calcularFactorReduccionDecaimiento,
  FACTOR_VACIADO_VESICAL,
  FACTOR_ABSORCION_CORPORAL_F18,
} from "@/lib/blindaje-calc-engine";
import { NUCLEIDOS_TABLA20, HVL_TVL_TABLA22 } from "@/lib/srs47-braquiterapia-references";
import { nuevoId, type UbicacionBarrera, type ZonaProtegida } from "@/lib/blindaje-linac-wizard";

export type ModalidadSala = "rx" | "mn" | "braqui";

// ----------------------------------------------------------------------------
// Rayos X: tipos de sala y su relacion con las distribuciones de NCRP 147
// ----------------------------------------------------------------------------

export type TipoSalaRx = "general" | "torax" | "rf" | "mamografia" | "angio_cardiaca" | "angio_periferica" | "tc";

export interface DefTipoSalaRx {
  etiqueta: string;
  /** Distribucion usada para la radiacion secundaria (Tablas 4.7 y C.1); null en tomografia. */
  secundaria: DistribucionCargaTrabajoNCRP147 | null;
  /** Haces primarios posibles en esta sala (Tablas 4.5 y B.1). */
  primarias: { valor: DistribucionCargaTrabajoNCRP147; etiqueta: string }[];
}

export const TIPOS_SALA_RX: Record<TipoSalaRx, DefTipoSalaRx> = {
  general: {
    etiqueta: "Radiología general (mesa y bucky mural)",
    secundaria: "Sala Rx (todas las barreras)",
    primarias: [
      { valor: "Sala Rx (bucky de torax)", etiqueta: "Muro con bucky de tórax" },
      { valor: "Sala Rx (piso u otras barreras)", etiqueta: "Piso u otras barreras" },
    ],
  },
  torax: {
    etiqueta: "Sala de tórax dedicada",
    secundaria: "Sala de torax",
    primarias: [{ valor: "Sala de torax", etiqueta: "Muro del receptor de tórax" }],
  },
  rf: {
    etiqueta: "Radiología y fluoroscopía (R&F)",
    secundaria: "Tubo de fluoroscopia (sala R&F)",
    primarias: [{ valor: "Tubo de Rx (sala R&F)", etiqueta: "Haz del tubo de Rx de la sala R&F" }],
  },
  mamografia: { etiqueta: "Mamografía", secundaria: "Sala de mamografia", primarias: [] },
  angio_cardiaca: { etiqueta: "Angiografía cardíaca / hemodinamia", secundaria: "Angiografia cardiaca", primarias: [] },
  angio_periferica: { etiqueta: "Angiografía periférica y neuroangiografía", secundaria: "Angiografia periferica (y neuroangiografia)", primarias: [] },
  tc: { etiqueta: "Tomografía computada (TC)", secundaria: null, primarias: [] },
};

// ----------------------------------------------------------------------------
// Tomografia computada (NCRP 147, seccion 5.6)
// ----------------------------------------------------------------------------

export type MetodoTc = "ctdi" | "dlp" | "isodosis";
export const METODOS_TC: { valor: MetodoTc; etiqueta: string }[] = [
  { valor: "ctdi", etiqueta: "CTDI₁₀₀ medido (centro y periferia del fantoma)" },
  { valor: "dlp", etiqueta: "DLP por examen (producto dosis-longitud)" },
  { valor: "isodosis", etiqueta: "Mapa de isodosis del fabricante" },
];
export type RegionTc = "cabeza" | "cuerpo";
/** Fraccion de kerma secundario a 1 m por unidad de DLP (cm⁻¹), NCRP 147 Ec. 5.2 y 5.3. */
export const KAPPA_TC: Record<RegionTc, number> = { cabeza: 9e-5, cuerpo: 3e-4 };
/** Factor 1,2 de NCRP 147 para examenes de cuerpo. */
export const FACTOR_CUERPO_TC = 1.2;
/** DLP tipicos por examen, NCRP 147 Tabla 5.2 (mGy·cm). */
export const DLP_TIPICO_TC: { nombre: string; region: RegionTc; dlp: number }[] = [
  { nombre: "Cabeza", region: "cabeza", dlp: 1200 },
  { nombre: "Tórax", region: "cuerpo", dlp: 525 },
  { nombre: "Abdomen", region: "cuerpo", dlp: 625 },
  { nombre: "Pelvis", region: "cuerpo", dlp: 500 },
];
/**
 * Transmision de la radiacion dispersa de TC: se usan los ajustes de Archer de
 * radiacion secundaria de NCRP 147 Tabla C.1 al kVp tabulado inmediatamente
 * superior (125 kVp para 120 kVp; 150 kVp para 140 kVp), lo que es conservador.
 */
export const KVP_TABLA_TC: Record<120 | 140, number> = { 120: 125, 140: 150 };

export interface ProtocoloTc {
  id: string;
  nombre: string;
  region: RegionTc;
  examenesSemana: number | null;
  /** Fraccion de examenes repetidos con contraste (0 a 1): el DLP se duplica en esa fraccion. */
  fraccionContraste: number | null;
  /** Metodo DLP: DLP por adquisicion (mGy·cm). */
  dlpMGyCm: number | null;
  /** Metodo CTDI: CTDI100 en el centro y en la periferia del fantoma (mGy por rotacion, tecnica del protocolo). */
  ctdiCentroMGy: number | null;
  ctdiPerifMGy: number | null;
  pitch: number | null;
  longitudCm: number | null;
}

export interface PuntoIsodosis {
  id: string;
  distanciaM: number | null;
  /** Kerma en aire disperso leido en el mapa (uGy por rotacion, tecnica de referencia). */
  kermaUGy: number | null;
}

export interface DatosTc {
  metodo: MetodoTc;
  kvp: 120 | 140;
  protocolos: ProtocoloTc[];
  isodosis: {
    puntos: PuntoIsodosis[];
    mAsReferencia: number | null;
    mAsSitio: number | null;
    rotacionesPorExamen: number | null;
    examenesSemana: number | null;
    fraccionContraste: number | null;
    /** Datos del PDF del fabricante del que se leyo el mapa, si se uso la lectura automatica. */
    fuente?: FuenteIsodosis | null;
  };
}

export interface FuenteIsodosis {
  archivo: string;
  equipo: string;
  kvpReferencia: number | null;
  unidadOriginal: string;
  baseValor: string;
  ctdiVolMGy: number | null;
  dlpMGyCm: number | null;
  avisos: string[];
  fecha: string;
}

export function protocoloTcVacio(nombre = "Cabeza", region: RegionTc = "cabeza", dlp: number | null = 1200): ProtocoloTc {
  return { id: nuevoId("p"), nombre, region, examenesSemana: null, fraccionContraste: 0, dlpMGyCm: dlp, ctdiCentroMGy: null, ctdiPerifMGy: null, pitch: 1, longitudCm: null };
}

// ----------------------------------------------------------------------------
// Braquiterapia (IAEA SRS 47, seccion 8)
// ----------------------------------------------------------------------------

export type TipoBraqui = "hdr" | "ldr";
export const TIPOS_BRAQUI: Record<TipoBraqui, string> = {
  hdr: "Alta tasa (HDR), con equipo de carga diferida remota",
  ldr: "Baja tasa (LDR), paciente hospitalizado con fuentes",
};
export type NuclidoBraqui = "Co-60" | "Ir-192";
export const NUCLIDOS_BRAQUI: NuclidoBraqui[] = ["Co-60", "Ir-192"];
export type MaterialBraqui = "hormigon" | "plomo" | "acero";
export const MATERIALES_BRAQUI: { valor: MaterialBraqui; etiqueta: string }[] = [
  { valor: "hormigon", etiqueta: "Hormigón" },
  { valor: "plomo", etiqueta: "Plomo" },
  { valor: "acero", etiqueta: "Acero" },
];
/** Criterio de tasa de dosis instantanea (IDR) de SRS 47, uSv/h. */
export const IDR_BRAQUI_USV_H: Record<ZonaProtegida, number> = { controlada: 7.5, no_controlada: 2.5 };

export function rakrBraqui(n: NuclidoBraqui): number {
  return NUCLEIDOS_TABLA20.find((x) => x.nucleido === n)?.rakrUGyMBqM2H ?? 0;
}

export function tvlBraquiMm(n: NuclidoBraqui, m: MaterialBraqui): number | null {
  const f = HVL_TVL_TABLA22.find((x) => x.nucleido === n);
  if (!f) return null;
  return m === "hormigon" ? f.hormigonTvlMm : m === "plomo" ? f.plomoTvlMm : f.aceroTvlMm;
}

/** Objetivos de diseno P de NCRP 147 (kerma en aire, mGy/semana). */
export const P_RX_MGY_SEMANA: Record<ZonaProtegida, number> = { controlada: 0.1, no_controlada: 0.02 };
/** Objetivos de diseno P usados por TG-108 / NCRP (uSv/semana). */
export const P_MN_USV_SEMANA: Record<ZonaProtegida, number> = { controlada: 100, no_controlada: 20 };

export type MaterialRx = "Plomo" | "Hormigon" | "Tablero de yeso" | "Acero" | "Vidrio plano";
export const MATERIALES_RX: { valor: MaterialRx; etiqueta: string }[] = [
  { valor: "Plomo", etiqueta: "Plomo" },
  { valor: "Hormigon", etiqueta: "Hormigón" },
  { valor: "Tablero de yeso", etiqueta: "Tablero de yeso" },
  { valor: "Acero", etiqueta: "Acero" },
  { valor: "Vidrio plano", etiqueta: "Vidrio plano (ventanas)" },
];

/** Preblindaje del receptor de imagen (NCRP 147, Tabla 4.6): espesor equivalente en mm. */
export type Preblindaje = "ninguno" | "bucky" | "lateral";
export const PREBLINDAJE_MM: Record<Exclude<Preblindaje, "ninguno">, Partial<Record<MaterialRx, number>>> = {
  bucky: { Plomo: 0.85, Hormigon: 72 },
  lateral: { Plomo: 0.3, Hormigon: 30 },
};

export type GeometriaSecundaria = "lateral" | "frontal";

// ----------------------------------------------------------------------------
// Medicina nuclear PET (TG-108)
// ----------------------------------------------------------------------------

export type TipoSalaMn = "captacion" | "imagen" | "lab_i131" | "desechos_i131";
export const TIPOS_SALA_MN: Record<TipoSalaMn, string> = {
  captacion: "PET: sala de captación (inyección y reposo)",
  imagen: "PET: sala del tomógrafo PET/CT",
  lab_i131: "I-131: laboratorio (fraccionamiento y preparación de dosis)",
  desechos_i131: "I-131: sala de desechos radiactivos",
};

export function esI131(t: TipoSalaMn): boolean {
  return t === "lab_i131" || t === "desechos_i131";
}

/** I-131: datos para fuente puntual (vial, jeringa o contenedor de desechos). */
export const I131 = {
  /** Semivida fisica: 8,02 dias, en minutos. */
  semividaMin: 8.02 * 24 * 60,
  /** Constante de tasa de dosis H*(10) de fuente puntual: uSv·m²/(MBq·h) (INRS, ficha ED 4300). */
  constanteUSvM2MBqH: 0.071,
  /** Capas decimorreductoras en haz ancho (mm). Plomo: INRS ED 4300; hormigon (2,3 g/cm³) y acero: simulacion GATE, J Appl Clin Med Phys 2025 (PMC12059296). */
  tvlMm: { plomo: 11, hormigon: 186, hierro: 50.2 } as Record<MaterialMn, number>,
  mBqPorMCi: 37,
};
export type MaterialMn = "plomo" | "hormigon" | "hierro";
export const MATERIALES_MN: { valor: MaterialMn; etiqueta: string }[] = [
  { valor: "plomo", etiqueta: "Plomo" },
  { valor: "hormigon", etiqueta: "Hormigón" },
  { valor: "hierro", etiqueta: "Acero / hierro" },
];

// ----------------------------------------------------------------------------
// Modelo de datos
// ----------------------------------------------------------------------------

export interface BarreraSala {
  id: string;
  nombre: string;
  ubicacion: UbicacionBarrera;
  recinto: string;
  zona: ZonaProtegida;
  factorT: number | null;
  /** Distancia fuente (tubo o paciente) al punto protegido, 0,3 m mas alla de la barrera (m). */
  distanciaM: number | null;
  /** Rx: recibe haz primario. */
  primaria: boolean;
  /** Rx: distribucion del haz primario que la alcanza. */
  haz: DistribucionCargaTrabajoNCRP147 | null;
  /** Rx: factor de uso del haz primario. */
  factorU: number | null;
  /** Rx: pacientes/semana con haz dirigido a esta barrera (vacio = todos). */
  pacientesHaz: number | null;
  /** Rx: distancia del haz primario (m); vacio = distanciaM. */
  distanciaPrimariaM: number | null;
  preblindaje: Preblindaje;
  geometria: GeometriaSecundaria;
  material: string;
  espesorProyectadoMm: number | null;
  /** TC, metodo isodosis: valor leido en el mapa en la posicion de esta barrera (uGy por rotacion). */
  isodosisUGy: number | null;
  /** Braquiterapia: objetivo P propio (uSv/semana); vacio = valor por zona. */
  pPersonalizado: number | null;
}

export interface MedicionSala {
  id: string;
  barreraId: string;
  punto: string;
  /** Dosis o kerma semanal medido (uSv o uGy por semana) en el punto. */
  medidoSemana: number | null;
}

export interface DisenoSala {
  version: 1;
  modalidad: ModalidadSala;
  general: { nombre: string; institucion: string; sala: string; equipo: string; fisicoMedico: string };
  rx: { tipoSala: TipoSalaRx; pacientesSemana: number | null; tc: DatosTc };
  mn: {
    tipoSala: TipoSalaMn;
    nuclido: string;
    actividadMBq: number | null;
    pacientesSemana: number | null;
    tiempoCaptacionMin: number | null;
    tiempoImagenMin: number | null;
    /** I-131: actividad manipulada por operacion (laboratorio) o almacenada (desechos), en mCi. */
    actividadMCi: number | null;
    /** I-131 laboratorio: operaciones por semana. */
    operacionesSemana: number | null;
    /** I-131 laboratorio: duracion de cada operacion (min). */
    tiempoOperacionMin: number | null;
    /** I-131 desechos: horas por semana que la actividad permanece almacenada (168 = continuo). */
    horasSemana: number | null;
    /** I-131 desechos: considerar el decaimiento durante la semana (si no se repone el inventario). */
    decaimientoDesechos: boolean;
  };
  braqui: {
    tipo: TipoBraqui;
    nuclido: NuclidoBraqui;
    /** Actividad total de las fuentes usada en cada tratamiento (GBq). */
    actividadGBq: number | null;
    /** Actividad maxima expuesta al mismo tiempo (GBq); vacio = actividadGBq. */
    actividadMaxGBq: number | null;
    tiempoTratamientoH: number | null;
    tratamientosSemana: number | null;
  };
  barreras: BarreraSala[];
  verificacion: { fecha: string; instrumentos: string; mediciones: MedicionSala[] };
  proceso: { colindancias: boolean; calculos: boolean; planos: boolean; construccion: boolean; verificacion: boolean; autorizacion: boolean };
  notas: string;
}

export function barreraSalaVacia(modalidad: ModalidadSala, ubicacion: UbicacionBarrera): BarreraSala {
  return {
    id: nuevoId("b"),
    nombre: etiquetaUbicacionSala(ubicacion),
    ubicacion,
    recinto: "",
    zona: "no_controlada",
    factorT: null,
    distanciaM: null,
    primaria: false,
    haz: null,
    factorU: null,
    pacientesHaz: null,
    distanciaPrimariaM: null,
    preblindaje: "ninguno",
    geometria: "lateral",
    material: modalidad === "rx" ? "Plomo" : modalidad === "mn" ? "plomo" : "hormigon",
    espesorProyectadoMm: null,
    isodosisUGy: null,
    pPersonalizado: null,
  };
}

export function etiquetaUbicacionSala(u: UbicacionBarrera): string {
  return { norte: "Muro norte", sur: "Muro sur", este: "Muro este", oeste: "Muro oeste", techo: "Techo", piso: "Piso" }[u];
}

export const NOMBRE_NUEVO: Record<ModalidadSala, string> = { rx: "Nueva sala de rayos X", mn: "Nueva sala de medicina nuclear", braqui: "Nueva sala de braquiterapia" };

export function disenoSalaVacio(modalidad: ModalidadSala): DisenoSala {
  return {
    version: 1,
    modalidad,
    general: { nombre: NOMBRE_NUEVO[modalidad], institucion: "", sala: "", equipo: "", fisicoMedico: "" },
    rx: {
      tipoSala: "general",
      pacientesSemana: null,
      tc: {
        metodo: "dlp",
        kvp: 120,
        protocolos: [protocoloTcVacio("Cabeza", "cabeza", 1200), protocoloTcVacio("Cuerpo (tórax, abdomen o pelvis)", "cuerpo", 550)],
        isodosis: { puntos: [], mAsReferencia: null, mAsSitio: null, rotacionesPorExamen: null, examenesSemana: null, fraccionContraste: 0 },
      },
    },
    braqui: { tipo: "hdr", nuclido: "Ir-192", actividadGBq: 370, actividadMaxGBq: null, tiempoTratamientoH: null, tratamientosSemana: null },
    mn: { tipoSala: "captacion", nuclido: "F-18", actividadMBq: null, pacientesSemana: null, tiempoCaptacionMin: 60, tiempoImagenMin: 30, actividadMCi: null, operacionesSemana: null, tiempoOperacionMin: null, horasSemana: 168, decaimientoDesechos: false },
    barreras: [],
    verificacion: { fecha: "", instrumentos: "", mediciones: [] },
    proceso: { colindancias: false, calculos: false, planos: false, construccion: false, verificacion: false, autorizacion: false },
    notas: "",
  };
}

export function normalizarDisenoSala(raw: unknown, modalidad: ModalidadSala): DisenoSala {
  const base = disenoSalaVacio(modalidad);
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<DisenoSala>;
  return {
    ...base,
    ...d,
    version: 1,
    modalidad,
    general: { ...base.general, ...(d.general || {}) },
    rx: {
      ...base.rx,
      ...(d.rx || {}),
      tc: {
        ...base.rx.tc,
        ...(d.rx?.tc || {}),
        protocolos: Array.isArray(d.rx?.tc?.protocolos) ? d.rx!.tc.protocolos : base.rx.tc.protocolos,
        isodosis: { ...base.rx.tc.isodosis, ...(d.rx?.tc?.isodosis || {}), puntos: Array.isArray(d.rx?.tc?.isodosis?.puntos) ? d.rx!.tc.isodosis.puntos : [] },
      },
    },
    braqui: { ...base.braqui, ...(d.braqui || {}) },
    mn: { ...base.mn, ...(d.mn || {}) },
    barreras: Array.isArray(d.barreras) ? d.barreras.map((b) => ({ ...barreraSalaVacia(modalidad, b.ubicacion || "norte"), ...b })) : [],
    verificacion: { ...base.verificacion, ...(d.verificacion || {}), mediciones: Array.isArray(d.verificacion?.mediciones) ? d.verificacion!.mediciones : [] },
    proceso: { ...base.proceso, ...(d.proceso || {}) },
  };
}

const esNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const positivo = (v: number | null | undefined): v is number => esNum(v) && v > 0;

// ----------------------------------------------------------------------------
// Rayos X (NCRP 147)
// ----------------------------------------------------------------------------

export interface ResultadoRxComponente {
  k1: number;
  n: number;
  d: number;
  kermaSinBlindajeMGy: number;
  b: number;
  espesorMm: number;
  preblindajeMm: number;
}

export interface ResultadoBarreraRx {
  primaria: ResultadoRxComponente | null;
  secundaria: ResultadoRxComponente;
  /** Espesor requerido del material elegido (mm), el mayor de primario y secundario. */
  espesorMm: number;
  pMGy: number;
  cumpleProyectado: boolean | null;
  aviso: string | null;
}

function coefRx(tabla: typeof TABLA_B1_TRANSMISION_PRIMARIA_POR_CARGA, dist: DistribucionCargaTrabajoNCRP147, material: string) {
  return tabla[dist]?.[material as MaterialNCRP147] ?? null;
}

function espesorPositivoMm(b: number, coef: { alfa: number; beta: number; gamma: number }): number {
  if (b >= 1) return 0;
  return Math.max(0, espesorArcherMm(b, coef));
}

export function calcularBarreraRx(b: BarreraSala, d: DisenoSala, cargaTc?: ResultadoCargaTc | null): ResultadoBarreraRx | null {
  const tipo = TIPOS_SALA_RX[d.rx.tipoSala];
  if (d.rx.tipoSala === "tc") return calcularBarreraTc(b, d, cargaTc === undefined ? calcularCargaTc(d) : cargaTc);
  if (!tipo || !tipo.secundaria || !positivo(d.rx.pacientesSemana) || !positivo(b.factorT) || !positivo(b.distanciaM)) return null;
  const p = P_RX_MGY_SEMANA[b.zona];
  const pt = p / b.factorT;
  let aviso: string | null = null;

  // Secundaria (fuga + dispersion), siempre presente (Ec. C.13 y C.15)
  const t47 = TABLA_4_7_KERMA_SECUNDARIO_NO_BLINDADO[tipo.secundaria];
  const k1s = b.geometria === "lateral" ? t47.fugaMasLateralMGyPorPaciente : t47.fugaMasFrontalTraseraMGyPorPaciente;
  const coefS = coefRx(TABLA_C1_TRANSMISION_SECUNDARIA_POR_CARGA, tipo.secundaria, b.material);
  if (!coefS) return null;
  const ks = (k1s * d.rx.pacientesSemana) / (b.distanciaM * b.distanciaM);
  const bs = pt / ks;
  const secundaria: ResultadoRxComponente = { k1: k1s, n: d.rx.pacientesSemana, d: b.distanciaM, kermaSinBlindajeMGy: ks, b: bs, espesorMm: espesorPositivoMm(bs, coefS), preblindajeMm: 0 };

  // Primaria (Ec. B.6 y B.8), con preblindaje del receptor (Tabla 4.6)
  let primaria: ResultadoRxComponente | null = null;
  if (b.primaria && b.haz) {
    const t45 = TABLA_4_5_KERMA_PRIMARIO_NO_BLINDADO[b.haz];
    const coefP = coefRx(TABLA_B1_TRANSMISION_PRIMARIA_POR_CARGA, b.haz, b.material);
    const u = positivo(b.factorU) ? b.factorU : null;
    const dp = positivo(b.distanciaPrimariaM) ? b.distanciaPrimariaM : b.distanciaM;
    const n = positivo(b.pacientesHaz) ? b.pacientesHaz : d.rx.pacientesSemana;
    if (t45 && coefP && u) {
      const kp = (t45.k1PmGyPorPacienteA1m * n * u) / (dp * dp);
      const bp = pt / kp;
      const pre = b.preblindaje === "ninguno" ? 0 : PREBLINDAJE_MM[b.preblindaje][b.material as MaterialRx] ?? 0;
      if (b.preblindaje !== "ninguno" && pre === 0) aviso = "NCRP 147 entrega preblindaje solo para plomo y hormigón; no se descontó.";
      primaria = { k1: t45.k1PmGyPorPacienteA1m, n, d: dp, kermaSinBlindajeMGy: kp, b: bp, espesorMm: Math.max(0, espesorPositivoMm(bp, coefP) - pre), preblindajeMm: pre };
    } else if (!u) {
      aviso = "Ingrese el factor de uso U del haz primario.";
    }
  }

  const espesorMm = Math.max(secundaria.espesorMm, primaria?.espesorMm ?? 0);
  return {
    primaria,
    secundaria,
    espesorMm,
    pMGy: p,
    cumpleProyectado: esNum(b.espesorProyectadoMm) ? b.espesorProyectadoMm >= espesorMm : null,
    aviso,
  };
}

// ----------------------------------------------------------------------------
// Tomografia computada
// ----------------------------------------------------------------------------

export interface ResultadoProtocoloTc {
  protocolo: ProtocoloTc;
  ctdiW: number | null;
  ctdiVol: number | null;
  dlp: number | null;
  /** Kerma secundario por examen a 1 m (mGy), incluidos factor de cuerpo y contraste. */
  k1PorExamen: number | null;
  /** Kerma secundario semanal a 1 m (mGy·m²/semana). */
  k1Semana: number | null;
}

export interface ResultadoCargaTc {
  metodo: MetodoTc;
  protocolos: ResultadoProtocoloTc[];
  /** Metodos CTDI y DLP: kerma secundario semanal a 1 m (mGy·m²/semana). */
  k1SemanaMGy: number | null;
  examenesSemana: number;
  /** Metodo isodosis: factor que lleva el valor del mapa (uGy/rotacion) a uGy por semana. */
  factorIsodosisSemana: number | null;
}

export function calcularProtocoloTc(p: ProtocoloTc, metodo: MetodoTc): ResultadoProtocoloTc {
  let ctdiW: number | null = null;
  let ctdiVol: number | null = null;
  let dlp: number | null = null;
  if (metodo === "ctdi") {
    if (esNum(p.ctdiCentroMGy) && esNum(p.ctdiPerifMGy) && positivo(p.pitch) && positivo(p.longitudCm)) {
      ctdiW = p.ctdiCentroMGy / 3 + (2 * p.ctdiPerifMGy) / 3;
      ctdiVol = ctdiW / p.pitch;
      dlp = ctdiVol * p.longitudCm;
    }
  } else if (positivo(p.dlpMGyCm)) {
    dlp = p.dlpMGyCm;
  }
  const contraste = esNum(p.fraccionContraste) ? Math.min(Math.max(p.fraccionContraste, 0), 1) : 0;
  const k1PorExamen = dlp !== null ? KAPPA_TC[p.region] * (p.region === "cuerpo" ? FACTOR_CUERPO_TC : 1) * dlp * (1 + contraste) : null;
  const k1Semana = k1PorExamen !== null && esNum(p.examenesSemana) ? k1PorExamen * p.examenesSemana : null;
  return { protocolo: p, ctdiW, ctdiVol, dlp, k1PorExamen, k1Semana };
}

export function calcularCargaTc(d: DisenoSala): ResultadoCargaTc | null {
  const tc = d.rx.tc;
  if (tc.metodo === "isodosis") {
    const iso = tc.isodosis;
    if (!positivo(iso.mAsReferencia) || !positivo(iso.mAsSitio) || !positivo(iso.rotacionesPorExamen) || !positivo(iso.examenesSemana)) return null;
    const contraste = esNum(iso.fraccionContraste) ? Math.min(Math.max(iso.fraccionContraste, 0), 1) : 0;
    const factor = (iso.mAsSitio / iso.mAsReferencia) * iso.rotacionesPorExamen * iso.examenesSemana * (1 + contraste);
    return { metodo: "isodosis", protocolos: [], k1SemanaMGy: null, examenesSemana: iso.examenesSemana, factorIsodosisSemana: factor };
  }
  const protocolos = tc.protocolos.map((p) => calcularProtocoloTc(p, tc.metodo));
  const validos = protocolos.filter((p) => p.k1Semana !== null);
  if (validos.length === 0) return null;
  return {
    metodo: tc.metodo,
    protocolos,
    k1SemanaMGy: validos.reduce((a, p) => a + (p.k1Semana as number), 0),
    examenesSemana: validos.reduce((a, p) => a + (p.protocolo.examenesSemana as number), 0),
    factorIsodosisSemana: null,
  };
}

/**
 * Valor del mapa de isodosis en la posicion de la barrera (uGy/rotacion): el
 * leido por el usuario o, si falta, la estimacion mas alta entre los puntos del
 * mapa llevados a la distancia de la barrera con el inverso del cuadrado
 * (conservador cuando el mapa trae puntos en varias direcciones).
 */
export function valorIsodosisBarrera(b: BarreraSala, puntos: PuntoIsodosis[]): { valor: number; origen: string } | null {
  if (positivo(b.isodosisUGy)) return { valor: b.isodosisUGy, origen: "leído en el mapa para esta barrera" };
  if (!positivo(b.distanciaM)) return null;
  const d = b.distanciaM;
  let mejor: { valor: number; dr: number } | null = null;
  for (const p of puntos) {
    if (!positivo(p.distanciaM) || !positivo(p.kermaUGy)) continue;
    const v = p.kermaUGy * (p.distanciaM / d) ** 2;
    if (!mejor || v > mejor.valor) mejor = { valor: v, dr: p.distanciaM };
  }
  if (!mejor) return null;
  return { valor: mejor.valor, origen: `punto del mapa a ${mejor.dr} m corregido por inverso del cuadrado (el más alto de los puntos)` };
}

function calcularBarreraTc(b: BarreraSala, d: DisenoSala, carga: ResultadoCargaTc | null): ResultadoBarreraRx | null {
  if (!carga || !positivo(b.factorT) || !positivo(b.distanciaM)) return null;
  const coef = TABLA_C1_TRANSMISION_SECUNDARIA_POR_KVP[KVP_TABLA_TC[d.rx.tc.kvp]]?.[b.material as MaterialNCRP147];
  if (!coef) return null;
  const p = P_RX_MGY_SEMANA[b.zona];
  let k: number;
  let k1: number;
  let aviso: string | null = null;
  if (carga.metodo === "isodosis") {
    const v = valorIsodosisBarrera(b, d.rx.tc.isodosis.puntos);
    if (!v || !carga.factorIsodosisSemana) return null;
    k = (v.valor * carga.factorIsodosisSemana) / 1000;
    k1 = k * b.distanciaM * b.distanciaM;
    aviso = `Mapa de isodosis: ${v.origen}.`;
  } else {
    k1 = carga.k1SemanaMGy as number;
    k = k1 / (b.distanciaM * b.distanciaM);
  }
  const bs = p / b.factorT / k;
  const secundaria: ResultadoRxComponente = { k1, n: carga.examenesSemana, d: b.distanciaM, kermaSinBlindajeMGy: k, b: bs, espesorMm: espesorPositivoMm(bs, coef), preblindajeMm: 0 };
  return {
    primaria: null,
    secundaria,
    espesorMm: secundaria.espesorMm,
    pMGy: p,
    cumpleProyectado: esNum(b.espesorProyectadoMm) ? b.espesorProyectadoMm >= secundaria.espesorMm : null,
    aviso,
  };
}

// ----------------------------------------------------------------------------
// Braquiterapia (SRS 47 Ec. 33, 35, 37)
// ----------------------------------------------------------------------------

export interface ResultadoCargaBraqui {
  rakr: number;
  /** Carga semanal W = RAKR × A × t × n (uGy·m²/semana). */
  wUGyM2Semana: number;
  /** Tasa a 1 m con la actividad maxima expuesta: D0 = RAKR × A_max (uGy·m²/h). */
  d0UGyM2H: number;
  horasSemana: number;
}

export function calcularCargaBraqui(d: DisenoSala): ResultadoCargaBraqui | null {
  const q = d.braqui;
  if (!positivo(q.actividadGBq) || !positivo(q.tiempoTratamientoH) || !positivo(q.tratamientosSemana)) return null;
  const rakr = rakrBraqui(q.nuclido);
  const aMax = positivo(q.actividadMaxGBq) ? q.actividadMaxGBq : q.actividadGBq;
  return {
    rakr,
    wUGyM2Semana: rakr * q.actividadGBq * 1000 * q.tiempoTratamientoH * q.tratamientosSemana,
    d0UGyM2H: rakr * aMax * 1000,
    horasSemana: q.tiempoTratamientoH * q.tratamientosSemana,
  };
}

export interface ResultadoBarreraBraqui {
  pUSvSemana: number;
  idrObjetivoUSvH: number;
  dosisSemanaSinBlindaje: number;
  idrSinBlindaje: number;
  bSemanal: number;
  bIdr: number;
  b: number;
  criterio: "semanal" | "instantaneo";
  nTvl: number;
  tvlMm: number | null;
  espesorMm: number | null;
  cumpleProyectado: boolean | null;
}

export function calcularBarreraBraqui(b: BarreraSala, d: DisenoSala, carga: ResultadoCargaBraqui | null): ResultadoBarreraBraqui | null {
  if (!carga || !positivo(b.factorT) || !positivo(b.distanciaM)) return null;
  const p = positivo(b.pPersonalizado) ? b.pPersonalizado : P_MN_USV_SEMANA[b.zona];
  const idr = IDR_BRAQUI_USV_H[b.zona];
  const d2 = b.distanciaM * b.distanciaM;
  const dosisSemana = (carga.wUGyM2Semana * b.factorT) / d2;
  const idrSin = carga.d0UGyM2H / d2;
  const bSemanal = p / dosisSemana;
  const bIdr = idr / idrSin;
  const bReq = Math.min(bSemanal, bIdr);
  const nTvl = bReq >= 1 ? 0 : Math.log10(1 / bReq);
  const mat = (["hormigon", "plomo", "acero"].includes(b.material) ? b.material : "hormigon") as MaterialBraqui;
  const tvl = tvlBraquiMm(d.braqui.nuclido, mat);
  const espesor = tvl !== null ? nTvl * tvl : null;
  return {
    pUSvSemana: p,
    idrObjetivoUSvH: idr,
    dosisSemanaSinBlindaje: dosisSemana,
    idrSinBlindaje: idrSin,
    bSemanal,
    bIdr,
    b: bReq,
    criterio: bSemanal <= bIdr ? "semanal" : "instantaneo",
    nTvl,
    tvlMm: tvl,
    espesorMm: espesor,
    cumpleProyectado: esNum(b.espesorProyectadoMm) && espesor !== null ? b.espesorProyectadoMm >= espesor : null,
  };
}

// ----------------------------------------------------------------------------
// Medicina nuclear PET (TG-108)
// ----------------------------------------------------------------------------

export interface ResultadoCargaMn {
  semividaMin: number;
  constantePaciente: number; // uSv m2 / (MBq h)
  rt: number;
  fu: number;
  tiempoH: number;
  /** Producto N * A0 * factor * t * Rt (uSv m2 / semana antes de dividir por d^2). */
  fuenteSemanal: number;
  detalle: string;
  /** "archer511" (PET) o "tvl_i131" (I-131, capas decimorreductoras). */
  metodo: "archer511" | "tvl_i131";
  /** Tasa de dosis a 1 m sin blindaje (uSv·m²/h), solo I-131. */
  tasaUSvM2H?: number;
}

function calcularCargaI131(m: DisenoSala["mn"]): ResultadoCargaMn | null {
  if (!positivo(m.actividadMCi)) return null;
  const aMBq = m.actividadMCi * I131.mBqPorMCi;
  const g = I131.constanteUSvM2MBqH;
  const tasa = g * aMBq;
  if (m.tipoSala === "lab_i131") {
    if (!positivo(m.operacionesSemana) || !positivo(m.tiempoOperacionMin)) return null;
    const tH = (m.operacionesSemana * m.tiempoOperacionMin) / 60;
    return {
      semividaMin: I131.semividaMin, constantePaciente: g, rt: 1, fu: 1, tiempoH: tH, fuenteSemanal: tasa * tH, metodo: "tvl_i131", tasaUSvM2H: tasa,
      detalle: `D·d² = ${g} × ${m.actividadMCi} mCi × 37 = ${tasa.toFixed(1)} µSv·m²/h × ${m.operacionesSemana} × ${m.tiempoOperacionMin} min = ${tH.toFixed(2)} h`,
    };
  }
  const horas = positivo(m.horasSemana) ? Math.min(m.horasSemana, 168) : 168;
  const rt = m.decaimientoDesechos ? calcularFactorReduccionDecaimiento(horas * 60, I131.semividaMin).valor : 1;
  return {
    semividaMin: I131.semividaMin, constantePaciente: g, rt, fu: 1, tiempoH: horas, fuenteSemanal: tasa * horas * rt, metodo: "tvl_i131", tasaUSvM2H: tasa,
    detalle: `D·d² = ${g} × ${m.actividadMCi} mCi × 37 = ${tasa.toFixed(1)} µSv·m²/h × ${horas} h${m.decaimientoDesechos ? ` × R_t ${rt.toFixed(3)}` : ""}`,
  };
}

/**
 * Constante de dosis del paciente: Gamma x (1 - absorcion corporal). Para F-18
 * resulta 0,092 uSv·m²/(MBq·h) (TG-108); se aplica la misma absorcion a otros emisores.
 */
export function calcularCargaMn(d: DisenoSala): ResultadoCargaMn | null {
  const m = d.mn;
  if (esI131(m.tipoSala)) return calcularCargaI131(m);
  const nuc = RADIONUCLIDOS_PET.find((x) => x.nuclido === m.nuclido);
  if (!nuc || !positivo(m.actividadMBq) || !positivo(m.pacientesSemana) || !positivo(m.tiempoCaptacionMin)) return null;
  const constantePaciente = m.nuclido === "F-18" ? 0.092 : nuc.constanteDosisSvM2MBqH * (1 - FACTOR_ABSORCION_CORPORAL_F18);
  if (m.tipoSala === "captacion") {
    const rt = calcularFactorReduccionDecaimiento(m.tiempoCaptacionMin, nuc.semividaMin).valor;
    const tH = m.tiempoCaptacionMin / 60;
    const fuente = constantePaciente * m.pacientesSemana * m.actividadMBq * tH * rt;
    return {
      semividaMin: nuc.semividaMin, constantePaciente, rt, fu: 1, tiempoH: tH, fuenteSemanal: fuente, metodo: "archer511",
      detalle: `D·d² = ${constantePaciente.toFixed(3)} × ${m.pacientesSemana} × ${m.actividadMBq} × ${tH.toFixed(2)} h × R_t ${rt.toFixed(3)}`,
    };
  }
  if (!positivo(m.tiempoImagenMin)) return null;
  const fu = Math.exp(-0.693 * (m.tiempoCaptacionMin / nuc.semividaMin));
  const rt = calcularFactorReduccionDecaimiento(m.tiempoImagenMin, nuc.semividaMin).valor;
  const tH = m.tiempoImagenMin / 60;
  const fuente = constantePaciente * m.pacientesSemana * m.actividadMBq * FACTOR_VACIADO_VESICAL * fu * tH * rt;
  return {
    semividaMin: nuc.semividaMin, constantePaciente, rt, fu, tiempoH: tH, fuenteSemanal: fuente, metodo: "archer511",
    detalle: `D·d² = ${constantePaciente.toFixed(3)} × ${m.pacientesSemana} × ${m.actividadMBq} × 0,85 × F_U ${fu.toFixed(3)} × ${tH.toFixed(2)} h × R_t ${rt.toFixed(3)}`,
  };
}

export interface ResultadoBarreraMn {
  dosisSinBlindajeUSv: number;
  pUSv: number;
  b: number;
  plomoMm: number;
  hormigonCm: number;
  hierroCm: number;
  /** Espesor del material elegido, en mm. */
  espesorMaterialMm: number;
  cumpleProyectado: boolean | null;
  /** I-131: numero de capas decimorreductoras y tasa de dosis instantanea sin/con blindaje (uSv/h). */
  nTvl?: number;
  tasaSinBlindajeUSvH?: number;
  tasaConBlindajeUSvH?: number;
}

function espesor511(b: number, material: MaterialMn): number {
  const prm = PARAMETROS_ARCHER_511KEV.find((x) => x.material === material)!;
  if (b >= 1) return 0;
  return Math.max(0, espesorArcher511Cm(b, prm));
}

export function calcularBarreraMn(b: BarreraSala, carga: ResultadoCargaMn | null): ResultadoBarreraMn | null {
  if (!carga || !positivo(b.factorT) || !positivo(b.distanciaM)) return null;
  const dosis = carga.fuenteSemanal / (b.distanciaM * b.distanciaM);
  const p = P_MN_USV_SEMANA[b.zona];
  const tr = p / (b.factorT * dosis);
  const mat = (["plomo", "hormigon", "hierro"].includes(b.material) ? b.material : "plomo") as MaterialMn;
  if (carga.metodo === "tvl_i131") {
    const nTvl = tr >= 1 ? 0 : Math.log10(1 / tr);
    const mm = (x: MaterialMn) => nTvl * I131.tvlMm[x];
    const esp = mm(mat);
    const tasaSin = (carga.tasaUSvM2H ?? 0) / (b.distanciaM * b.distanciaM);
    return {
      dosisSinBlindajeUSv: dosis, pUSv: p, b: tr,
      plomoMm: mm("plomo"), hormigonCm: mm("hormigon") / 10, hierroCm: mm("hierro") / 10,
      espesorMaterialMm: esp,
      cumpleProyectado: esNum(b.espesorProyectadoMm) ? b.espesorProyectadoMm >= esp : null,
      nTvl,
      tasaSinBlindajeUSvH: tasaSin,
      tasaConBlindajeUSvH: tasaSin * Math.pow(10, -(esNum(b.espesorProyectadoMm) ? b.espesorProyectadoMm : esp) / I131.tvlMm[mat]),
    };
  }
  const plomoCm = espesor511(tr, "plomo");
  const hormigonCm = espesor511(tr, "hormigon");
  const hierroCm = espesor511(tr, "hierro");
  const espesorMaterialMm = 10 * (mat === "plomo" ? plomoCm : mat === "hormigon" ? hormigonCm : hierroCm);
  return {
    dosisSinBlindajeUSv: dosis,
    pUSv: p,
    b: tr,
    plomoMm: plomoCm * 10,
    hormigonCm,
    hierroCm,
    espesorMaterialMm,
    cumpleProyectado: esNum(b.espesorProyectadoMm) ? b.espesorProyectadoMm >= espesorMaterialMm : null,
  };
}

// ----------------------------------------------------------------------------
// Verificacion
// ----------------------------------------------------------------------------

export interface ResultadoMedicionSala {
  objetivo: number; // P/T en uGy o uSv por semana
  adecuada: boolean;
}

export function calcularMedicionSala(m: MedicionSala, d: DisenoSala): ResultadoMedicionSala | null {
  const b = d.barreras.find((x) => x.id === m.barreraId);
  if (!b || !positivo(b.factorT) || !esNum(m.medidoSemana) || m.medidoSemana < 0) return null;
  const p =
    d.modalidad === "rx" ? P_RX_MGY_SEMANA[b.zona] * 1000 : d.modalidad === "braqui" && positivo(b.pPersonalizado) ? b.pPersonalizado : P_MN_USV_SEMANA[b.zona];
  const objetivo = p / b.factorT;
  return { objetivo, adecuada: m.medidoSemana <= objetivo };
}

// ----------------------------------------------------------------------------
// Resultado completo
// ----------------------------------------------------------------------------

export interface ResultadoSala {
  cargaMn: ResultadoCargaMn | null;
  cargaTc: ResultadoCargaTc | null;
  cargaBraqui: ResultadoCargaBraqui | null;
  barreras: {
    barrera: BarreraSala;
    rx: ResultadoBarreraRx | null;
    mn: ResultadoBarreraMn | null;
    braqui: ResultadoBarreraBraqui | null;
    espesorMm: number | null;
  }[];
  mediciones: { m: MedicionSala; r: ResultadoMedicionSala | null }[];
}

export function calcularDisenoSala(d: DisenoSala): ResultadoSala {
  const cargaMn = d.modalidad === "mn" ? calcularCargaMn(d) : null;
  const cargaTc = d.modalidad === "rx" && d.rx.tipoSala === "tc" ? calcularCargaTc(d) : null;
  const cargaBraqui = d.modalidad === "braqui" ? calcularCargaBraqui(d) : null;
  const barreras = d.barreras.map((b) => {
    if (d.modalidad === "rx") {
      const rx = calcularBarreraRx(b, d, cargaTc);
      return { barrera: b, rx, mn: null, braqui: null, espesorMm: rx ? rx.espesorMm : null };
    }
    if (d.modalidad === "braqui") {
      const bq = calcularBarreraBraqui(b, d, cargaBraqui);
      return { barrera: b, rx: null, mn: null, braqui: bq, espesorMm: bq ? bq.espesorMm : null };
    }
    const mn = calcularBarreraMn(b, cargaMn);
    return { barrera: b, rx: null, mn, braqui: null, espesorMm: mn ? mn.espesorMaterialMm : null };
  });
  const mediciones = d.verificacion.mediciones.map((m) => ({ m, r: calcularMedicionSala(m, d) }));
  return { cargaMn, cargaTc, cargaBraqui, barreras, mediciones };
}

export function etiquetaMaterial(material: string): string {
  return (
    MATERIALES_RX.find((m) => m.valor === material)?.etiqueta ||
    MATERIALES_MN.find((m) => m.valor === material)?.etiqueta ||
    MATERIALES_BRAQUI.find((m) => m.valor === material)?.etiqueta ||
    material
  );
}
