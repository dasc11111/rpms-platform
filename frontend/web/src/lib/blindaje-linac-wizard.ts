// ============================================================================
// ASISTENTE DE DISENO DE BUNKER LINAC (7 pasos)
// ----------------------------------------------------------------------------
// Motor de calculo puro (sin acceso a BD ni a React) para el asistente guiado
// de blindaje de un acelerador lineal. Reutiliza las tablas y ecuaciones ya
// transcritas de NCRP 151 (2005) en:
//   - ncrp151-acelerador-barreras-references.ts (barreras primaria/secundaria)
//   - ncrp151-laberintos-puertas-references.ts  (laberinto, neutrones, puerta)
// y agrega solo lo que faltaba:
//   - Carga de trabajo de fuga W_L con factor IMRT (NCRP 151, Sec. 3.2.2)
//   - Ancho de la franja primaria (NCRP 151, Sec. 2.2.2)
//   - Verificacion por levantamiento radiometrico con tasa de dosis promediada
//     en el tiempo R_W (NCRP 151, Sec. 2.6 / 6.x; IAEA SRS 47, Sec. 6)
// Todos los resultados son de apoyo al Fisico Medico. Un diseno real debe ser
// verificado por un experto calificado y aprobado por la autoridad regulatoria.
// ============================================================================

import {
  calcularFactorTransmisionBarreraPrimaria,
  calcularNumeroTVL,
  calcularEspesorBarrera,
  calcularFactorTransmisionDispersionPaciente,
  combinarBarreraSecundariaDosFuentes,
  obtenerTVLBarreraPrimaria,
  obtenerTVLFugaHormigon,
  FRACCION_DISPERSION_PACIENTE_NCRP151,
  TVL_DISPERSION_PACIENTE_HORMIGON_NCRP151,
  type TVLDispersionHormigon,
} from "@/lib/ncrp151-acelerador-barreras-references";
import {
  calcularDispersionParedGLaberinto,
  calcularFugaDispersaCabezaLaberinto,
  calcularDispersionPacienteLaberinto,
  calcularFugaTransmitidaLaberinto,
  calcularDosisNeutronesKersey,
  calcularFluenciaNeutronesUbicacionA,
  calcularDosisGammaCapturaEnPuerta,
  NCRP151_K_GAMMA_CAPTURA_SV_M2,
  NCRP151_TVD_GAMMA_CAPTURA_M,
  TVL_PLOMO_GAMMA_CAPTURA_PUERTA_CM,
  TVL_BPE_RECOMENDADO_CONSERVADOR_DISENO_PUERTA_CM,
} from "@/lib/ncrp151-laberintos-puertas-references";

// ----------------------------------------------------------------------------
// Tipos del diseno (se guardan tal cual como JSON en blindaje_linac_designs)
// ----------------------------------------------------------------------------

export type EnergiaLinac = "6" | "10" | "15" | "18" | "20" | "25";
export type ZonaProtegida = "controlada" | "no_controlada";
export type UbicacionBarrera = "norte" | "sur" | "este" | "oeste" | "techo" | "piso";
export type TipoBarrera = "primaria" | "secundaria";
export type EjeGiroGantry = "norte_sur" | "este_oeste";

/** Objetivos de diseno P de NCRP 151 (Sec. 1.3): mSv/semana. */
export const OBJETIVO_P_MSV_SEMANA: Record<ZonaProtegida, number> = {
  controlada: 0.1,
  no_controlada: 0.02,
};

/** Factores de ocupacion T de NCRP 151 Tabla B.1 (pag. 160). */
export const OPCIONES_FACTOR_T: { valor: number; etiqueta: string }[] = [
  { valor: 1, etiqueta: "1 — ocupación total (oficinas, sala de control, espera atendida)" },
  { valor: 0.5, etiqueta: "1/2 — sala de tratamiento o examen adyacente" },
  { valor: 0.2, etiqueta: "1/5 — pasillos, salas de personal, baños de personal" },
  { valor: 0.125, etiqueta: "1/8 — puertas de bóveda de tratamiento" },
  { valor: 0.05, etiqueta: "1/20 — baños públicos, bodegas, espera desatendida" },
  { valor: 0.025, etiqueta: "1/40 — exterior con tránsito, escaleras, estacionamientos" },
];

export interface DatosGenerales {
  nombre: string;
  institucion: string;
  sala: string;
  fabricanteModelo: string;
  energiaMV: EnergiaLinac;
  ejeGiro: EjeGiroGantry;
  responsable: string;
  fisicoMedico: string;
}

export interface CargaTrabajo {
  pacientesDia: number | null;
  diasSemana: number | null;
  gyPorPaciente: number | null;
  /** Dosis adicional por QA, fisica, TBI, etc. (Gy/semana en isocentro). */
  gyAdicionalSemana: number | null;
  /** Fraccion de pacientes tratados con IMRT/VMAT (0-1). */
  fraccionIMRT: number | null;
  /** Factor IMRT C_I (relacion UM IMRT / UM convencional), tipicamente 2-10. */
  factorIMRT: number | null;
}

export interface Barrera {
  id: string;
  nombre: string;
  ubicacion: UbicacionBarrera;
  tipo: TipoBarrera;
  recinto: string;
  zona: ZonaProtegida;
  factorT: number | null;
  /** Distancia del blanco (target) al punto protegido, 0,3 m mas alla de la barrera (m). */
  distanciaM: number | null;
  /** Factor de uso U (solo barrera primaria). */
  factorU: number | null;
  /** Solo secundaria: distancia blanco (isocentro) al punto protegido para fuga (m). */
  distanciaFugaM: number | null;
  /** Solo secundaria: distancia blanco-paciente (m), normalmente 1. */
  distanciaScaM: number | null;
  /** Solo secundaria: distancia paciente-punto protegido (m). */
  distanciaSecM: number | null;
  /** Solo secundaria: angulo de dispersion (grados). */
  anguloDispersion: number | null;
  /** Solo secundaria: area de campo a 1 m (cm2), 400 = 20x20. */
  areaCampoCm2: number | null;
  /** Espesor realmente proyectado/construido (cm), opcional. */
  espesorProyectadoCm: number | null;
}

export interface LaberintoBajaEnergia {
  uG: number | null;
  f: number | null;
  // HS (Ec. 2.9)
  alfa0: number | null;
  a0M2: number | null;
  alfaZ: number | null;
  azM2: number | null;
  dhM: number | null;
  drM: number | null;
  dzM: number | null;
  // HLS (Ec. 2.10)
  alfa1Fuga: number | null;
  a1M2: number | null;
  dsecFugaM: number | null;
  dzzM: number | null;
  // Hps (Ec. 2.11)
  aTheta: number | null;
  alfa1Paciente: number | null;
  dscaM: number | null;
  dsecPacienteM: number | null;
  // HLT (Ec. 2.12)
  bParedZ: number | null;
  dLM: number | null;
}

export interface LaberintoAltaEnergia {
  /** Fuerza de fuente de neutrones Qn (neutrones/Gy), Tabla B.9 (x1e12). */
  qnX1e12: number | null;
  /** H0 a 1,41 m (mSv/Gy), Tabla B.9. */
  h0MSvGy: number | null;
  beta: number | null;
  d1M: number | null;
  d2M: number | null;
  s0M2: number | null;
  s1M2: number | null;
  srM2: number | null;
}

export type ModoLaberinto = "directo" | "ncrp151";

export interface LaberintoPuerta {
  tieneLaberinto: boolean;
  /** directo: el fisico ingresa la dosis estimada en la puerta; ncrp151: se calcula con las ecuaciones 2.9-2.22. */
  modo: ModoLaberinto;
  /** Modo directo, <= 10 MV: H_Tot en la puerta sin puerta (uSv/semana). */
  hTotDirectoMicroSv: number | null;
  /** Modo directo, > 10 MV: neutrones en la puerta sin puerta (uSv/semana). */
  hNeutronesDirectoMicroSv: number | null;
  /** Modo directo, > 10 MV: gamma de captura en la puerta sin puerta (uSv/semana). */
  hGammaDirectoMicroSv: number | null;
  ubicacionPuerta: UbicacionBarrera;
  recintoPuerta: string;
  zonaPuerta: ZonaProtegida;
  factorTPuerta: number | null;
  baja: LaberintoBajaEnergia;
  alta: LaberintoAltaEnergia;
  /** TVL del material de la puerta para fotones dispersos de baja energia (cm), lo ingresa el fisico. */
  tvlPuertaBajaEnergiaCm: number | null;
  ductoPorBarreraSecundaria: boolean;
  ductoConAnguloOCodos: boolean;
  ductoSobreTechoLaberinto: boolean;
}

export interface MedicionLevantamiento {
  id: string;
  punto: string;
  barreraId: string;
  /** Tasa de dosis instantanea medida (uSv/h) con haz dirigido a la barrera, maxima salida. */
  idrMicroSvH: number | null;
  /** Tasa de dosis de salida a 1 m (Gy/h). */
  d0GyH: number | null;
  factorU: number | null;
  factorT: number | null;
  /** Objetivo P (uSv/semana). */
  pMicroSvSemana: number | null;
}

export interface Levantamiento {
  fecha: string;
  instrumentos: string;
  instrumentoBarrido: boolean;
  camaraIonizacion: boolean;
  detectorNeutrones: boolean;
  condicionesMaximas: boolean;
  mediciones: MedicionLevantamiento[];
}

export interface ProcesoDiseno {
  sitio: boolean;
  equiposYCarga: boolean;
  colindancias: boolean;
  calculos: boolean;
  coordinacionArquitectura: boolean;
  sistemasSeguridad: boolean;
  construccionInspeccion: boolean;
  levantamientoInforme: boolean;
  autorizacion: boolean;
}

export interface DisenoLinac {
  version: 1;
  general: DatosGenerales;
  carga: CargaTrabajo;
  barreras: Barrera[];
  laberinto: LaberintoPuerta;
  levantamiento: Levantamiento;
  proceso: ProcesoDiseno;
  notas: string;
}

let contadorId = 0;
export function nuevoId(prefijo: string): string {
  contadorId += 1;
  return `${prefijo}-${Date.now().toString(36)}-${contadorId}`;
}

export function barreraVacia(ubicacion: UbicacionBarrera, tipo: TipoBarrera): Barrera {
  return {
    id: nuevoId("b"),
    nombre: `Muro ${ubicacion}`,
    ubicacion,
    tipo,
    recinto: "",
    zona: "no_controlada",
    factorT: null,
    distanciaM: null,
    factorU: tipo === "primaria" ? 0.25 : null,
    distanciaFugaM: null,
    distanciaScaM: tipo === "secundaria" ? 1 : null,
    distanciaSecM: null,
    anguloDispersion: tipo === "secundaria" ? 90 : null,
    areaCampoCm2: tipo === "secundaria" ? 400 : null,
    espesorProyectadoCm: null,
  };
}

export function disenoVacio(): DisenoLinac {
  return {
    version: 1,
    general: {
      nombre: "",
      institucion: "",
      sala: "",
      fabricanteModelo: "",
      energiaMV: "6",
      ejeGiro: "norte_sur",
      responsable: "",
      fisicoMedico: "",
    },
    carga: {
      pacientesDia: null,
      diasSemana: 5,
      gyPorPaciente: null,
      gyAdicionalSemana: 0,
      fraccionIMRT: 0,
      factorIMRT: 3,
    },
    barreras: [],
    laberinto: {
      tieneLaberinto: true,
      modo: "directo",
      hTotDirectoMicroSv: null,
      hNeutronesDirectoMicroSv: null,
      hGammaDirectoMicroSv: null,
      ubicacionPuerta: "sur",
      recintoPuerta: "Sala de control",
      zonaPuerta: "controlada",
      factorTPuerta: 1,
      baja: {
        uG: 0.25, f: 0.25,
        alfa0: null, a0M2: null, alfaZ: null, azM2: null, dhM: null, drM: null, dzM: null,
        alfa1Fuga: null, a1M2: null, dsecFugaM: null, dzzM: null,
        aTheta: null, alfa1Paciente: null, dscaM: 1, dsecPacienteM: null,
        bParedZ: null, dLM: null,
      },
      alta: { qnX1e12: null, h0MSvGy: null, beta: 1, d1M: null, d2M: null, s0M2: null, s1M2: null, srM2: null },
      tvlPuertaBajaEnergiaCm: null,
      ductoPorBarreraSecundaria: false,
      ductoConAnguloOCodos: false,
      ductoSobreTechoLaberinto: false,
    },
    levantamiento: {
      fecha: "",
      instrumentos: "",
      instrumentoBarrido: false,
      camaraIonizacion: false,
      detectorNeutrones: false,
      condicionesMaximas: false,
      mediciones: [],
    },
    proceso: {
      sitio: false,
      equiposYCarga: false,
      colindancias: false,
      calculos: false,
      coordinacionArquitectura: false,
      sistemasSeguridad: false,
      construccionInspeccion: false,
      levantamientoInforme: false,
      autorizacion: false,
    },
    notas: "",
  };
}

/** Completa un JSON guardado con los campos por defecto (compatibilidad hacia adelante). */
export function normalizarDiseno(raw: unknown): DisenoLinac {
  const base = disenoVacio();
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<DisenoLinac>;
  return {
    ...base,
    ...d,
    version: 1,
    general: { ...base.general, ...(d.general || {}) },
    carga: { ...base.carga, ...(d.carga || {}) },
    barreras: Array.isArray(d.barreras) ? d.barreras.map((b) => ({ ...barreraVacia(b.ubicacion || "norte", b.tipo || "secundaria"), ...b })) : [],
    laberinto: {
      ...base.laberinto,
      ...(d.laberinto || {}),
      baja: { ...base.laberinto.baja, ...(d.laberinto?.baja || {}) },
      alta: { ...base.laberinto.alta, ...(d.laberinto?.alta || {}) },
    },
    levantamiento: {
      ...base.levantamiento,
      ...(d.levantamiento || {}),
      mediciones: Array.isArray(d.levantamiento?.mediciones) ? d.levantamiento!.mediciones : [],
    },
    proceso: { ...base.proceso, ...(d.proceso || {}) },
  };
}

// ----------------------------------------------------------------------------
// Utilidades
// ----------------------------------------------------------------------------

const esNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const positivo = (v: number | null | undefined): v is number => esNum(v) && v > 0;

export function esAltaEnergia(energiaMV: EnergiaLinac): boolean {
  return Number(energiaMV) > 10;
}

/** P en Sv/semana a partir de la zona. */
export function objetivoPSvSemana(zona: ZonaProtegida): number {
  return OBJETIVO_P_MSV_SEMANA[zona] * 1e-3;
}

// ----------------------------------------------------------------------------
// PASO 1 - Carga de trabajo
// ----------------------------------------------------------------------------

export interface ResultadoCarga {
  wGySemana: number;
  wlGySemana: number;
  detalle: string;
}

/**
 * W = pacientes/dia x dias/semana x Gy/paciente + dosis adicional (QA, TBI...).
 * W_L = W x [(1 - f_IMRT) + f_IMRT x C_I]   (NCRP 151, Sec. 3.2.2: la fuga
 * escala con las UM, que en IMRT son C_I veces las de un tratamiento
 * convencional con la misma dosis en isocentro).
 */
export function calcularCargaTrabajo(c: CargaTrabajo): ResultadoCarga | null {
  if (!positivo(c.pacientesDia) || !positivo(c.diasSemana) || !positivo(c.gyPorPaciente)) return null;
  const adicional = esNum(c.gyAdicionalSemana) && c.gyAdicionalSemana > 0 ? c.gyAdicionalSemana : 0;
  const w = c.pacientesDia * c.diasSemana * c.gyPorPaciente + adicional;
  const f = esNum(c.fraccionIMRT) ? Math.min(Math.max(c.fraccionIMRT, 0), 1) : 0;
  const ci = positivo(c.factorIMRT) ? c.factorIMRT : 1;
  const wl = w * ((1 - f) + f * ci);
  return {
    wGySemana: w,
    wlGySemana: wl,
    detalle: `W = ${c.pacientesDia} × ${c.diasSemana} × ${c.gyPorPaciente}${adicional ? ` + ${adicional}` : ""} = ${fmt(w)} Gy/sem; W_L = W × [(1 − ${f}) + ${f} × ${ci}] = ${fmt(wl)} Gy/sem`,
  };
}

// ----------------------------------------------------------------------------
// PASO 2 - Colindancias: que barreras son primarias segun el eje de giro
// ----------------------------------------------------------------------------

/**
 * El haz rota en el plano perpendicular al eje de giro del gantry. Con eje
 * norte-sur, el haz apunta a los muros este y oeste, al techo y al piso: esos
 * son primarios. Con eje este-oeste, lo son norte, sur, techo y piso. El piso
 * solo requiere blindaje si hay un espacio ocupado bajo la sala.
 */
export function ubicacionesPrimarias(eje: EjeGiroGantry): UbicacionBarrera[] {
  return eje === "norte_sur" ? ["este", "oeste", "techo", "piso"] : ["norte", "sur", "techo", "piso"];
}

// ----------------------------------------------------------------------------
// PASO 3 - Barrera primaria
// ----------------------------------------------------------------------------

export interface ResultadoPrimaria {
  b: number;
  n: number;
  espesorCm: number;
  tvl1Cm: number;
  tvleCm: number;
  anchoFranjaM: number;
  aproximacionNMenorQueUno: boolean;
  cumpleProyectado: boolean | null;
}

/** Diagonal del campo maximo (40x40 cm girado 45°) a 1 m del blanco: 0,566 m. */
export const DIAGONAL_CAMPO_MAXIMO_1M = 0.4 * Math.SQRT2;
/** Margen de 0,3 m a cada lado de la franja por dispersion de angulo pequeno. */
export const MARGEN_FRANJA_M = 0.3;

/**
 * Ancho de la franja primaria: el haz mas grande proyectado hasta el lado
 * exterior de la barrera, mas 0,3 m a cada lado (NCRP 151, Sec. 2.2.2).
 * Se usa la distancia al punto protegido (conservador: 0,3 m mas alla de la cara exterior).
 */
export function calcularAnchoFranjaPrimaria(distanciaM: number): number {
  return DIAGONAL_CAMPO_MAXIMO_1M * distanciaM + 2 * MARGEN_FRANJA_M;
}

export function calcularPrimaria(barrera: Barrera, wGySemana: number, energiaMV: EnergiaLinac): ResultadoPrimaria | null {
  if (!positivo(barrera.factorT) || !positivo(barrera.distanciaM) || !positivo(barrera.factorU) || !positivo(wGySemana)) return null;
  const tvl = obtenerTVLBarreraPrimaria(energiaMV, "hormigon");
  if (!tvl) return null;
  const p = objetivoPSvSemana(barrera.zona);
  const b = calcularFactorTransmisionBarreraPrimaria(p, barrera.distanciaM, wGySemana, barrera.factorU, barrera.factorT);
  if (b >= 1) {
    return { b, n: 0, espesorCm: 0, tvl1Cm: tvl.tvl1Cm, tvleCm: tvl.tvleCm, anchoFranjaM: calcularAnchoFranjaPrimaria(barrera.distanciaM), aproximacionNMenorQueUno: false, cumpleProyectado: true };
  }
  const n = calcularNumeroTVL(b);
  const esp = calcularEspesorBarrera(n, tvl.tvl1Cm, tvl.tvleCm);
  return {
    b,
    n,
    espesorCm: esp.espesorCm,
    tvl1Cm: tvl.tvl1Cm,
    tvleCm: tvl.tvleCm,
    anchoFranjaM: calcularAnchoFranjaPrimaria(barrera.distanciaM),
    aproximacionNMenorQueUno: esp.aproximacionNMenorQueUno,
    cumpleProyectado: esNum(barrera.espesorProyectadoCm) ? barrera.espesorProyectadoCm >= esp.espesorCm : null,
  };
}

// ----------------------------------------------------------------------------
// PASO 4 - Barrera secundaria (fuga + dispersion del paciente)
// ----------------------------------------------------------------------------

export interface ResultadoSecundaria {
  bFuga: number;
  nFuga: number;
  espesorFugaCm: number;
  tvl1FugaCm: number;
  tvleFugaCm: number;
  bDispersion: number | null;
  nDispersion: number | null;
  espesorDispersionCm: number | null;
  tvlDispersionCm: number | null;
  aFraccion: number | null;
  espesorFinalCm: number;
  criterio: string;
  requiereRevision: boolean;
  cumpleProyectado: boolean | null;
}

function columnaEnergiaDispersion(energiaMV: EnergiaLinac): "a6MV" | "a10MV" | "a18MV" | "a24MV" {
  const e = Number(energiaMV);
  if (e <= 6) return "a6MV";
  if (e <= 10) return "a10MV";
  if (e <= 18) return "a18MV";
  return "a24MV";
}

function columnaTVLDispersion(energiaMV: EnergiaLinac): keyof TVLDispersionHormigon {
  const e = Number(energiaMV);
  if (e <= 4) return "mv4Cm";
  if (e <= 6) return "mv6Cm";
  if (e <= 10) return "mv10Cm";
  if (e <= 15) return "mv15Cm";
  if (e <= 18) return "mv18Cm";
  if (e <= 20) return "mv20Cm";
  return "mv24Cm";
}

/** Fraccion de dispersion a(theta) (Tabla B.4). Usa el angulo tabulado mas cercano por debajo (mayor a, conservador). */
export function fraccionDispersion(anguloGrados: number, energiaMV: EnergiaLinac): number | null {
  const col = columnaEnergiaDispersion(energiaMV);
  const filas = [...FRACCION_DISPERSION_PACIENTE_NCRP151].sort((x, y) => x.anguloGrados - y.anguloGrados);
  let elegido = filas[0];
  for (const f of filas) if (f.anguloGrados <= anguloGrados) elegido = f;
  return elegido ? elegido[col] : null;
}

/** TVL en hormigon para radiacion dispersada por el paciente (Tabla B.5a), angulo tabulado mas cercano por debajo (conservador). */
export function tvlDispersionHormigon(anguloGrados: number, energiaMV: EnergiaLinac): number | null {
  const col = columnaTVLDispersion(energiaMV);
  const filas = [...TVL_DISPERSION_PACIENTE_HORMIGON_NCRP151].sort((x, y) => x.anguloGrados - y.anguloGrados);
  let elegido = filas[0];
  for (const f of filas) if (f.anguloGrados <= anguloGrados) elegido = f;
  return elegido ? (elegido[col] as number) : null;
}

/** NCRP 151 Ec. 2.8 con factor de ocupacion: B_L = P d_L^2 / (1e-3 W_L T). */
export function calcularBFuga(pSvSemana: number, dLM: number, wlGySemana: number, t: number): number {
  return (pSvSemana * dLM * dLM) / (1e-3 * wlGySemana * t);
}

function espesorDesdeB(b: number, tvl1: number, tvle: number): { n: number; espesorCm: number } {
  if (b >= 1) return { n: 0, espesorCm: 0 };
  const n = calcularNumeroTVL(b);
  return { n, espesorCm: calcularEspesorBarrera(n, tvl1, tvle).espesorCm };
}

export function calcularSecundaria(barrera: Barrera, carga: ResultadoCarga, energiaMV: EnergiaLinac): ResultadoSecundaria | null {
  if (!positivo(barrera.factorT) || !positivo(barrera.distanciaFugaM)) return null;
  const tvlFuga = obtenerTVLFugaHormigon(energiaMV);
  if (!tvlFuga) return null;
  const p = objetivoPSvSemana(barrera.zona);
  const bFuga = calcularBFuga(p, barrera.distanciaFugaM, carga.wlGySemana, barrera.factorT);
  const fuga = espesorDesdeB(bFuga, tvlFuga.tvl1Cm, tvlFuga.tvleCm);

  let bDispersion: number | null = null;
  let nDispersion: number | null = null;
  let espesorDispersionCm: number | null = null;
  let tvlDisp: number | null = null;
  let aFraccion: number | null = null;
  if (positivo(barrera.distanciaScaM) && positivo(barrera.distanciaSecM) && positivo(barrera.anguloDispersion)) {
    aFraccion = fraccionDispersion(barrera.anguloDispersion, energiaMV);
    tvlDisp = tvlDispersionHormigon(barrera.anguloDispersion, energiaMV);
    if (aFraccion && tvlDisp) {
      bDispersion = calcularFactorTransmisionDispersionPaciente(
        p, barrera.distanciaScaM, barrera.distanciaSecM, aFraccion, carga.wGySemana, barrera.factorT,
        positivo(barrera.areaCampoCm2) ? barrera.areaCampoCm2 : 400,
      );
      const r = espesorDesdeB(bDispersion, tvlDisp, tvlDisp);
      nDispersion = r.n;
      espesorDispersionCm = r.espesorCm;
    }
  }

  let espesorFinalCm = fuga.espesorCm;
  let criterio = "Solo fuga (sin datos de dispersión del paciente)";
  let requiereRevision = false;
  if (espesorDispersionCm !== null) {
    const hvl = 0.301 * tvlFuga.tvleCm;
    const comb = combinarBarreraSecundariaDosFuentes(espesorDispersionCm, fuga.espesorCm, hvl, tvlFuga.tvleCm);
    if (comb.espesorFinalCm !== null) {
      espesorFinalCm = comb.espesorFinalCm;
      criterio = comb.criterio === "USAR_MAYOR_SIN_SUMA" ? "Difieren ≥ 1 TVL: se usa el mayor" : "Difieren ≤ 1 HVL: mayor + 1 HVL";
    } else {
      // Rango intermedio: se adopta el criterio conservador (mayor + 1 HVL) y se marca para revision experta.
      espesorFinalCm = Math.max(espesorDispersionCm, fuga.espesorCm) + hvl;
      criterio = "Diferencia entre 1 HVL y 1 TVL: se adopta mayor + 1 HVL (conservador, revisar)";
      requiereRevision = true;
    }
  }

  return {
    bFuga,
    nFuga: fuga.n,
    espesorFugaCm: fuga.espesorCm,
    tvl1FugaCm: tvlFuga.tvl1Cm,
    tvleFugaCm: tvlFuga.tvleCm,
    bDispersion,
    nDispersion,
    espesorDispersionCm,
    tvlDispersionCm: tvlDisp,
    aFraccion,
    espesorFinalCm,
    criterio,
    requiereRevision,
    cumpleProyectado: esNum(barrera.espesorProyectadoCm) ? barrera.espesorProyectadoCm >= espesorFinalCm : null,
  };
}

// ----------------------------------------------------------------------------
// PASO 5 - Laberinto y puerta
// ----------------------------------------------------------------------------

export interface ResultadoLaberintoBaja {
  hsSv: number;
  hlsSv: number;
  hpsSv: number;
  hltSv: number;
  hgSv: number;
  hTotSv: number;
}

/**
 * Laberinto <= 10 MV. NCRP 151 Ec. 2.13: H_G = f·H_S + H_LS + H_ps + H_LT
 * (f = fraccion del haz transmitida por el paciente, ~0,25, solo afecta a la
 * dispersion del haz primario en la pared G). Ec. 2.14: H_Tot = 2,64·H_G.
 */
export function calcularLaberintoBaja(l: LaberintoBajaEnergia, carga: ResultadoCarga): ResultadoLaberintoBaja | null {
  const req = [l.uG, l.f, l.alfa0, l.a0M2, l.alfaZ, l.azM2, l.dhM, l.drM, l.dzM, l.alfa1Fuga, l.a1M2, l.dsecFugaM, l.dzzM, l.aTheta, l.alfa1Paciente, l.dscaM, l.dsecPacienteM, l.bParedZ, l.dLM];
  if (!req.every(positivo)) return null;
  const hs = calcularDispersionParedGLaberinto({ wGySemana: carga.wGySemana, uG: l.uG!, alfa0: l.alfa0!, a0M2: l.a0M2!, alfaZ: l.alfaZ!, azM2: l.azM2!, dhM: l.dhM!, drM: l.drM!, dzM: l.dzM! });
  const hls = calcularFugaDispersaCabezaLaberinto({ wlGySemana: carga.wlGySemana, uG: l.uG!, alfa1: l.alfa1Fuga!, a1M2: l.a1M2!, dsecM: l.dsecFugaM!, dzzM: l.dzzM! });
  const hps = calcularDispersionPacienteLaberinto({ wGySemana: carga.wGySemana, uG: l.uG!, aTheta: l.aTheta!, alfa1: l.alfa1Paciente!, a1M2: l.a1M2!, dscaM: l.dscaM!, dsecM: l.dsecPacienteM!, dzzM: l.dzzM! });
  const hlt = calcularFugaTransmitidaLaberinto({ wlGySemana: carga.wlGySemana, uG: l.uG!, b: l.bParedZ!, dLM: l.dLM! });
  const hg = l.f! * hs + hls + hps + hlt;
  return { hsSv: hs, hlsSv: hls, hpsSv: hps, hltSv: hlt, hgSv: hg, hTotSv: 2.64 * hg };
}

export interface ResultadoLaberintoAlta {
  hnDSvPorGy: number;
  hnSv: number;
  phiA: number;
  hSvPorGy: number;
  hcgSv: number;
  tvdGammaM: number;
}

/**
 * Laberinto > 10 MV: neutrones (Kersey, Ec. 2.18 + 2.21) y rayos gamma de
 * captura (Ec. 2.15-2.17).
 */
export function calcularLaberintoAlta(a: LaberintoAltaEnergia, carga: ResultadoCarga, energiaMV: EnergiaLinac): ResultadoLaberintoAlta | null {
  if (![a.qnX1e12, a.h0MSvGy, a.beta, a.d1M, a.d2M, a.s0M2, a.s1M2, a.srM2].every(positivo)) return null;
  const hnDmSv = calcularDosisNeutronesKersey(a.h0MSvGy!, a.s0M2!, a.s1M2!, 1.41, a.d1M!, a.d2M!);
  const hnDSvPorGy = hnDmSv * 1e-3;
  const hnSv = carga.wlGySemana * hnDSvPorGy;
  const phiA = calcularFluenciaNeutronesUbicacionA(a.qnX1e12! * 1e12, a.beta!, a.d1M!, a.srM2!);
  const tvdGammaM = Number(energiaMV) <= 15 ? NCRP151_TVD_GAMMA_CAPTURA_M.de15MV : NCRP151_TVD_GAMMA_CAPTURA_M.de18a25MV;
  const hSvPorGy = calcularDosisGammaCapturaEnPuerta(NCRP151_K_GAMMA_CAPTURA_SV_M2, phiA, a.d2M!, tvdGammaM);
  const hcgSv = carga.wlGySemana * hSvPorGy;
  return { hnDSvPorGy, hnSv, phiA, hSvPorGy, hcgSv, tvdGammaM };
}

export interface ResultadoPuerta {
  objetivoSv: number;
  hSinPuertaSv: number;
  /** Baja energia */
  bPuerta: number | null;
  nPuerta: number | null;
  espesorPuertaCm: number | null;
  /** Alta energia */
  espesorBPECm: number | null;
  espesorPlomoCm: number | null;
  tvlBPECm: number;
  tvlPlomoCm: number;
  cumple: boolean;
}

/**
 * Puerta: objetivo semanal = P / T del recinto tras la puerta.
 * Baja energia: B = objetivo / H_Tot; espesor = n x TVL (material elegido).
 * Alta energia: el objetivo se reparte por igual entre neutrones y gamma de
 * captura; espesor = TVL x log10(H / objetivo_componente), con polietileno
 * borado (BPE) para neutrones y plomo para gamma de captura.
 */
export function calcularPuerta(
  l: LaberintoPuerta,
  energiaMV: EnergiaLinac,
  baja: ResultadoLaberintoBaja | null,
  alta: ResultadoLaberintoAlta | null,
): ResultadoPuerta | null {
  if (!positivo(l.factorTPuerta)) return null;
  const objetivoSv = objetivoPSvSemana(l.zonaPuerta) / l.factorTPuerta;
  const tvlBPECm = TVL_BPE_RECOMENDADO_CONSERVADOR_DISENO_PUERTA_CM;
  const tvlPlomoCm = TVL_PLOMO_GAMMA_CAPTURA_PUERTA_CM;
  if (esAltaEnergia(energiaMV)) {
    if (!alta) return null;
    const hTotFotones = baja ? baja.hTotSv : 0;
    const total = alta.hnSv + alta.hcgSv + hTotFotones;
    const objComp = objetivoSv / 2;
    const espBPE = alta.hnSv > objComp ? tvlBPECm * Math.log10(alta.hnSv / objComp) : 0;
    const espPb = alta.hcgSv > objComp ? tvlPlomoCm * Math.log10(alta.hcgSv / objComp) : 0;
    return {
      objetivoSv, hSinPuertaSv: total, bPuerta: null, nPuerta: null, espesorPuertaCm: null,
      espesorBPECm: espBPE, espesorPlomoCm: espPb, tvlBPECm, tvlPlomoCm, cumple: total <= objetivoSv,
    };
  }
  if (!baja) return null;
  const b = objetivoSv / baja.hTotSv;
  const n = b >= 1 ? 0 : calcularNumeroTVL(b);
  const esp = positivo(l.tvlPuertaBajaEnergiaCm) ? n * l.tvlPuertaBajaEnergiaCm : null;
  return {
    objetivoSv, hSinPuertaSv: baja.hTotSv, bPuerta: b, nPuerta: n, espesorPuertaCm: esp,
    espesorBPECm: null, espesorPlomoCm: null, tvlBPECm, tvlPlomoCm, cumple: baja.hTotSv <= objetivoSv,
  };
}

// ----------------------------------------------------------------------------
// PASO 6 - Levantamiento radiometrico
// ----------------------------------------------------------------------------

export interface ResultadoMedicion {
  rwMicroSvSemana: number;
  dosisSemanalMicroSv: number;
  adecuada: boolean;
}

/**
 * Tasa de dosis promediada en el tiempo semanal:
 * R_W = IDR x W x U / D0   (uSv/semana)   -> adecuada si R_W x T <= P.
 */
export function calcularMedicion(m: MedicionLevantamiento, wGySemana: number): ResultadoMedicion | null {
  if (!esNum(m.idrMicroSvH) || m.idrMicroSvH < 0 || !positivo(m.d0GyH) || !positivo(m.factorU) || !positivo(m.factorT) || !positivo(m.pMicroSvSemana) || !positivo(wGySemana)) return null;
  const rw = (m.idrMicroSvH * wGySemana * m.factorU) / m.d0GyH;
  const sem = rw * m.factorT;
  return { rwMicroSvSemana: rw, dosisSemanalMicroSv: sem, adecuada: sem <= m.pMicroSvSemana };
}

// ----------------------------------------------------------------------------
// Resultado completo (para el registro de diseno y la exportacion)
// ----------------------------------------------------------------------------

export interface ResultadoDiseno {
  carga: ResultadoCarga | null;
  primarias: { barrera: Barrera; r: ResultadoPrimaria | null }[];
  secundarias: { barrera: Barrera; r: ResultadoSecundaria | null }[];
  laberintoBaja: ResultadoLaberintoBaja | null;
  laberintoAlta: ResultadoLaberintoAlta | null;
  puerta: ResultadoPuerta | null;
  mediciones: { m: MedicionLevantamiento; r: ResultadoMedicion | null }[];
}

export function calcularDiseno(d: DisenoLinac): ResultadoDiseno {
  const carga = calcularCargaTrabajo(d.carga);
  const e = d.general.energiaMV;
  const primarias = d.barreras.filter((b) => b.tipo === "primaria").map((b) => ({ barrera: b, r: carga ? calcularPrimaria(b, carga.wGySemana, e) : null }));
  const secundarias = d.barreras.filter((b) => b.tipo === "secundaria").map((b) => ({ barrera: b, r: carga ? calcularSecundaria(b, carga, e) : null }));
  const lab = d.laberinto;
  let laberintoBaja: ResultadoLaberintoBaja | null = null;
  let laberintoAlta: ResultadoLaberintoAlta | null = null;
  if (lab.tieneLaberinto && lab.modo === "directo") {
    if (esAltaEnergia(e)) {
      if (esNum(lab.hNeutronesDirectoMicroSv) && esNum(lab.hGammaDirectoMicroSv)) {
        laberintoAlta = { hnDSvPorGy: NaN, hnSv: lab.hNeutronesDirectoMicroSv * 1e-6, phiA: NaN, hSvPorGy: NaN, hcgSv: lab.hGammaDirectoMicroSv * 1e-6, tvdGammaM: NaN };
      }
    } else if (positivo(lab.hTotDirectoMicroSv)) {
      const h = lab.hTotDirectoMicroSv * 1e-6;
      laberintoBaja = { hsSv: NaN, hlsSv: NaN, hpsSv: NaN, hltSv: NaN, hgSv: h / 2.64, hTotSv: h };
    }
  } else if (carga && lab.tieneLaberinto) {
    laberintoBaja = calcularLaberintoBaja(lab.baja, carga);
    laberintoAlta = esAltaEnergia(e) ? calcularLaberintoAlta(lab.alta, carga, e) : null;
  }
  const puerta = d.laberinto.tieneLaberinto ? calcularPuerta(d.laberinto, e, laberintoBaja, laberintoAlta) : null;
  const mediciones = d.levantamiento.mediciones.map((m) => ({ m, r: carga ? calcularMedicion(m, carga.wGySemana) : null }));
  return { carga, primarias, secundarias, laberintoBaja, laberintoAlta, puerta, mediciones };
}

// ----------------------------------------------------------------------------
// Formato numerico (es-CL)
// ----------------------------------------------------------------------------

export function fmt(v: number | null | undefined, dec = 2): string {
  if (!esNum(v)) return "—";
  if (v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6)) {
    return v.toExponential(dec).replace(".", ",");
  }
  return v.toLocaleString("es-CL", { maximumFractionDigits: dec, minimumFractionDigits: 0 });
}
