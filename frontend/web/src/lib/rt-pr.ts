/**
 * Protección radiológica en teleterapia con aceleradores lineales.
 *
 * Lógica pura (sin base de datos) para que sea verificable con pruebas:
 *  - Evaluación de levantamientos radiométricos contra las restricciones de
 *    diseño (CCHEN NS‑04.0 §1.2.1) con factores W·U·T (CCHEN NS‑02.0 §6).
 *  - Catálogo de verificación de barreras de seguridad (CCHEN NS‑04.0 §2.2,
 *    MINSAL DS 18/2015 B.5–B.6, NT N°51 Tabla 3, ARN AR 8.2.2).
 *  - Matriz de requisitos del programa de protección radiológica.
 *  - Clasificación de errores de dosis (ARPANSA RPS 14.3 §7) y plazos de
 *    notificación (CCHEN NS‑04.0 §1.3.10: 24 h).
 *
 * La norma vinculante en Chile es la de CCHEN; ARN (Argentina) y ARPANSA
 * (Australia) se muestran como referencia comparada.
 */

// ───────────────────────────── Fuentes normativas ─────────────────────────────

export type NormaId = "NS040" | "NS020" | "DS18" | "NT51" | "DS3" | "MPRO" | "AR822" | "RPS143";

export const NORMAS: Record<NormaId, { corta: string; titulo: string; pais: "Chile" | "Argentina" | "Australia"; vinculante: boolean }> = {
  NS040: { corta: "CCHEN NS‑04.0", titulo: "Requerimientos para la autorización de operación de instalaciones de teleterapia con aceleradores de partículas (2018)", pais: "Chile", vinculante: true },
  NS020: { corta: "CCHEN NS‑02.0", titulo: "Criterios básicos de protección radiológica", pais: "Chile", vinculante: true },
  DS18: { corta: "DS 18/2015 MINSAL", titulo: "Reglamento sanitario de establecimientos de radioterapia oncológica", pais: "Chile", vinculante: true },
  NT51: { corta: "NT N°51 MINSAL", titulo: "Norma General Técnica de Radioterapia Oncológica (Res. Ex. 597/2011)", pais: "Chile", vinculante: true },
  DS3: { corta: "DS 3/1985", titulo: "Reglamento de protección radiológica de instalaciones radiactivas", pais: "Chile", vinculante: true },
  MPRO: { corta: "REX DISNR 034/2017", titulo: "Contenido del Manual de Protección Radiológica Operacional (1ª categoría)", pais: "Chile", vinculante: true },
  AR822: { corta: "ARN AR 8.2.2", titulo: "Operación de aceleradores lineales de uso médico (Rev. 1)", pais: "Argentina", vinculante: false },
  RPS143: { corta: "ARPANSA RPS 14.3", titulo: "Safety Guide for Radiation Protection in Radiotherapy", pais: "Australia", vinculante: false },
};

export type Fuente = { norma: NormaId; ref: string };
export const citar = (f: Fuente[]) => f.map((x) => `${NORMAS[x.norma].corta} ${x.ref}`).join(" · ");

// ───────────────────────────── Restricciones de dosis ─────────────────────────────

export type Poblacion = "ocupacional" | "publico";

/** Semanas de operación por año usadas para pasar de semana a año (NS‑02.0 §6.2.1). */
export const SEMANAS_ANIO = 50;

/** Restricción de diseño CCHEN NS‑04.0 §1.2.1 (dosis efectiva, mSv/año). */
export const RESTRICCION_DISENO: Record<Poblacion, number> = { ocupacional: 5, publico: 1 };

/** Referencias comparadas (mSv/año). */
export const REFERENCIAS: { id: string; etiqueta: string; fuente: Fuente; mSvAnio: Record<Poblacion, number> }[] = [
  { id: "ns020", etiqueta: "¼ del límite (NS‑02.0)", fuente: { norma: "NS020", ref: "§6.2.1" }, mSvAnio: { ocupacional: 20 / 4, publico: 1 / 4 } },
  { id: "arn_opt", etiqueta: "ARN: sin optimización adicional", fuente: { norma: "AR822", ref: "§11" }, mSvAnio: { ocupacional: 6, publico: 0.2 } },
  { id: "arn_lim", etiqueta: "ARN: restricción de diseño", fuente: { norma: "AR822", ref: "§11" }, mSvAnio: { ocupacional: 10, publico: 0.5 } },
];

/** Zona prohibida durante la operación: tasa > 1 mSv/h (NS‑02.0 §4.2.1). */
export const ZONA_PROHIBIDA_USV_H = 1000;

/** Factores de ocupación de CCHEN NS‑02.0 §6.1.1 d). */
export const OCUPACION: { valor: number; etiqueta: string; ejemplos: string }[] = [
  { valor: 1, etiqueta: "1 · Permanente", ejemplos: "Sala de control, oficinas, consultas, sala de espera con recepción" },
  { valor: 1 / 2, etiqueta: "1/2 · No permanente colindante", ejemplos: "Sala de examen de pacientes" },
  { valor: 1 / 5, etiqueta: "1/5 · Parcial", ejemplos: "Corredores, zonas de descanso de trabajadores" },
  { valor: 1 / 8, etiqueta: "1/8 · Puerta de acceso", ejemplos: "Puerta de la zona controlada" },
  { valor: 1 / 20, etiqueta: "1/20 · Ocasional", ejemplos: "Espera sin recepción, baños públicos, bodegas, vestidores" },
  { valor: 1 / 40, etiqueta: "1/40 · Exterior de tránsito", ejemplos: "Estacionamiento, escaleras, ascensores sin operador" },
];

/** Carga de trabajo por defecto: NS‑02.0 exige demostrar valores menores a 40 h/semana. */
export const HORAS_SEMANA_REFERENCIA = 40;

// ───────────────────────────── Levantamiento radiométrico ─────────────────────────────

export interface CondicionesLevantamiento {
  /** Carga de trabajo en el isocentro, Gy/semana. */
  cargaGySemana: number;
  /** Tasa de dosis en el isocentro durante la medición, Gy/min. */
  tasaIsocentroGyMin: number;
}

export interface PuntoMedicion {
  punto: string;
  poblacion: Poblacion;
  ocupacion: number; // T
  uso: number; // U
  tasaUsvH: number; // medida con el haz encendido
  fondoUsvH?: number; // fondo con el haz apagado
}

export interface EvaluacionPunto {
  netaUsvH: number;
  horasHazSemana: number;
  semanalUsv: number;
  anualMsv: number;
  restriccionMsv: number;
  fraccion: number; // anual / restricción
  semaforo: "verde" | "amarillo" | "rojo";
  cumple: boolean;
  prohibida: boolean;
  referencias: { id: string; etiqueta: string; limite: number; cumple: boolean }[];
  texto: string;
}

const fmt = (v: number, d = 2) => v.toLocaleString("es-CL", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Horas de haz por semana = W / (Ḋ_iso · 60). */
export function horasHazSemana(c: CondicionesLevantamiento): number {
  if (!(c.cargaGySemana > 0) || !(c.tasaIsocentroGyMin > 0)) return NaN;
  return c.cargaGySemana / (c.tasaIsocentroGyMin * 60);
}

/**
 * Dosis semanal en el punto: H = (Ḣ_medida − Ḣ_fondo) · t_haz · U · T.
 * Verde ≤ 50 % de la restricción, amarillo ≤ 100 %, rojo sobre la restricción.
 */
export function evaluarPunto(p: PuntoMedicion, c: CondicionesLevantamiento): EvaluacionPunto {
  const netaUsvH = Math.max(0, (p.tasaUsvH || 0) - (p.fondoUsvH || 0));
  const horas = horasHazSemana(c);
  const U = clamp01(p.uso), T = clamp01(p.ocupacion);
  const semanalUsv = netaUsvH * horas * U * T;
  const anualMsv = (semanalUsv * SEMANAS_ANIO) / 1000;
  const restriccionMsv = RESTRICCION_DISENO[p.poblacion];
  const fraccion = anualMsv / restriccionMsv;
  const cumple = Number.isFinite(fraccion) && fraccion <= 1;
  const semaforo = !cumple ? "rojo" : fraccion > 0.5 ? "amarillo" : "verde";
  const prohibida = (p.tasaUsvH || 0) > ZONA_PROHIBIDA_USV_H;
  const referencias = REFERENCIAS.map((r) => ({ id: r.id, etiqueta: r.etiqueta, limite: r.mSvAnio[p.poblacion], cumple: anualMsv <= r.mSvAnio[p.poblacion] }));
  const quien = p.poblacion === "ocupacional" ? "personal ocupacionalmente expuesto" : "público";
  const texto = !Number.isFinite(anualMsv)
    ? "Faltan la carga de trabajo o la tasa en el isocentro para estimar la dosis."
    : `${fmt(anualMsv, 3)} mSv/año para ${quien}: ${fmt(fraccion * 100, 0)} % de la restricción de diseño de ${fmt(restriccionMsv)} mSv/año` +
      (cumple ? "." : ". Supera la restricción: el blindaje o el uso del área no corresponde a la memoria de cálculo.") +
      (prohibida ? " La tasa supera 1 mSv/h: zona prohibida durante la operación." : "");
  return { netaUsvH, horasHazSemana: horas, semanalUsv, anualMsv, restriccionMsv, fraccion, semaforo, cumple, prohibida, referencias, texto };
}

export interface ResumenLevantamiento {
  puntos: number;
  conformes: number;
  noConformes: number;
  peor: { punto: string; fraccion: number } | null;
  publicoComoControlada: string[]; // puntos de público que superan 1 mSv/año
  veredicto: "conforme" | "observaciones" | "no_conforme" | "incompleto";
}

export function resumirLevantamiento(puntos: PuntoMedicion[], c: CondicionesLevantamiento): ResumenLevantamiento {
  if (!puntos.length || !Number.isFinite(horasHazSemana(c))) return { puntos: puntos.length, conformes: 0, noConformes: 0, peor: null, publicoComoControlada: [], veredicto: "incompleto" };
  const ev = puntos.map((p) => ({ p, e: evaluarPunto(p, c) }));
  const noConformes = ev.filter((x) => !x.e.cumple).length;
  const peor = ev.reduce<{ punto: string; fraccion: number } | null>((m, x) => (!m || x.e.fraccion > m.fraccion ? { punto: x.p.punto, fraccion: x.e.fraccion } : m), null);
  const publicoComoControlada = ev.filter((x) => x.p.poblacion === "publico" && x.e.anualMsv > RESTRICCION_DISENO.publico).map((x) => x.p.punto);
  const amarillos = ev.some((x) => x.e.semaforo === "amarillo" || x.e.prohibida);
  return {
    puntos: puntos.length, conformes: puntos.length - noConformes, noConformes, peor, publicoComoControlada,
    veredicto: noConformes ? "no_conforme" : amarillos ? "observaciones" : "conforme",
  };
}

/** Requisitos de contenido del informe de levantamiento (CCHEN NS‑04.0 §3.3.5 a–g). */
export const CONTENIDO_INFORME: { id: string; texto: string }[] = [
  { id: "a", texto: "Parámetros de operación del acelerador para cada conjunto de medidas" },
  { id: "b", texto: "Métodos para obtener el equivalente de dosis (zonas controladas y sin restricción)" },
  { id: "c", texto: "Tablas de carga de trabajo, factor de uso y factores de ocupación" },
  { id: "d", texto: "Plantas y elevaciones con los puntos de medición" },
  { id: "e", texto: "Instrumentos: tipo, modelo, serie y certificado de calibración" },
  { id: "f", texto: "Tasa máxima fuera de cada barrera según ángulo de gantry y tasa en el isocentro" },
  { id: "g", texto: "Conclusiones: cumplimiento de la memoria de cálculo y recomendaciones" },
];

// ───────────────────────────── Verificación de barreras de seguridad ─────────────────────────────

export type Frecuencia = "diaria" | "mensual" | "anual";
export const FRECUENCIAS_PR: { value: Frecuencia; label: string; dias: number }[] = [
  { value: "diaria", label: "Diaria (antes del primer paciente)", dias: 1 },
  { value: "mensual", label: "Mensual", dias: 31 },
  { value: "anual", label: "Anual o tras mantención mayor", dias: 366 },
];

export type GrupoBarrera = "Enclavamientos de puerta" | "Enclavamientos del equipo" | "Paradas manuales" | "Señalización" | "Visualización y comunicación" | "Vigilancia radiológica" | "Respaldo y emergencia";

export interface ItemVerificacion {
  id: string;
  grupo: GrupoBarrera;
  texto: string;
  como: string;
  frecuencia: Frecuencia;
  /** Si falla, el equipo no puede tratar pacientes hasta repararlo (fallo seguro, NS‑04.0 §2.1.4). */
  bloquea: boolean;
  fuentes: Fuente[];
}

export const ITEMS_VERIFICACION: ItemVerificacion[] = [
  // Puerta — NS‑04.0 §2.2.2 b
  { id: "puerta_abierta_impide", grupo: "Enclavamientos de puerta", frecuencia: "diaria", bloquea: true,
    texto: "Con la puerta abierta el acelerador no puede generar haz", como: "Con la puerta abierta intente iniciar la irradiación desde consola: debe quedar inhibida.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 b‑i" }, { norma: "NT51", ref: "Tabla 3 diaria" }, { norma: "AR822", ref: "§15" }] },
  { id: "puerta_interrumpe", grupo: "Enclavamientos de puerta", frecuencia: "diaria", bloquea: true,
    texto: "Al abrir la puerta el haz se interrumpe", como: "Con haz encendido (sin paciente) abra la puerta: el haz debe cortarse y no reanudarse solo.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 b‑ii" }, { norma: "AR822", ref: "§15" }] },
  { id: "puerta_bloqueada_haz", grupo: "Enclavamientos de puerta", frecuencia: "mensual", bloquea: true,
    texto: "Con haz encendido o detectado por el monitor no se puede abrir la puerta", como: "Con haz encendido intente abrir la puerta; repita con el monitor de área indicando radiación.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 b‑iii/iv" }] },
  { id: "apertura_interna", grupo: "Enclavamientos de puerta", frecuencia: "mensual", bloquea: true,
    texto: "Apertura de la puerta desde el interior del búnker", como: "Desde dentro, accione la apertura interna (incluida la manual ante corte de energía).",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 e‑iii" }] },
  // Equipo — NS‑04.0 §2.2.2 a, c, d; §2.2.3
  { id: "llave_retiro", grupo: "Enclavamientos del equipo", frecuencia: "mensual", bloquea: true,
    texto: "Retirar la llave de consola interrumpe el haz y sin llave no enciende", como: "Retire la llave con haz encendido y luego intente encender sin llave.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 c" }] },
  { id: "energia_tasa", grupo: "Enclavamientos del equipo", frecuencia: "anual", bloquea: true,
    texto: "Corte por desviación de energía o de tasa de dosis sobre lo preseleccionado", como: "Prueba de servicio según el fabricante; registre el umbral efectivo.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 a‑i/ii" }, { norma: "AR822", ref: "§19" }] },
  { id: "orientacion_primaria", grupo: "Enclavamientos del equipo", frecuencia: "anual", bloquea: true,
    texto: "Sin haz cuando no apunta a una barrera primaria (si aplica)", como: "Verifique los límites angulares configurados contra la memoria de cálculo.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 a‑iii" }] },
  { id: "refrigeracion_blanco", grupo: "Enclavamientos del equipo", frecuencia: "anual", bloquea: true,
    texto: "Sin refrigeración del blanco el haz no enciende o se interrumpe", como: "Prueba de servicio con el ingeniero del fabricante.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 d" }] },
  { id: "monitores_dosis", grupo: "Enclavamientos del equipo", frecuencia: "diaria", bloquea: true,
    texto: "Cámaras monitoras principal y secundaria e interrupción por UM", como: "Irradie un número fijo de UM y confirme el corte en el valor programado y la concordancia de ambas cámaras.",
    fuentes: [{ norma: "NS040", ref: "§2.2.3" }, { norma: "NT51", ref: "Tabla 3 diaria" }, { norma: "AR822", ref: "§24" }] },
  { id: "temporizador", grupo: "Enclavamientos del equipo", frecuencia: "mensual", bloquea: true,
    texto: "Temporizador de respaldo", como: "Programe un tiempo de respaldo corto y confirme que corta el haz.",
    fuentes: [{ norma: "NS040", ref: "§2.2.3" }, { norma: "AR822", ref: "§24" }] },
  { id: "anticolision", grupo: "Enclavamientos del equipo", frecuencia: "diaria", bloquea: true,
    texto: "Sistemas anticolisión", como: "Toque los sensores del cabezal y del panel plano: el movimiento debe detenerse.",
    fuentes: [{ norma: "NT51", ref: "Tabla 3 diaria" }] },
  { id: "accesorios_codigos", grupo: "Enclavamientos del equipo", frecuencia: "mensual", bloquea: true,
    texto: "Enclavamientos y códigos de accesorios (aplicadores, cuñas, modos)", como: "Inserte cada accesorio y verifique que la consola lo reconoce e impide combinaciones inválidas.",
    fuentes: [{ norma: "NT51", ref: "Tabla 3 mensual" }] },
  { id: "todos_enclavamientos", grupo: "Enclavamientos del equipo", frecuencia: "anual", bloquea: true,
    texto: "Comprobación de todos los enclavamientos según el fabricante", como: "Lista completa del fabricante, firmada por físico médico e ingeniero.",
    fuentes: [{ norma: "NT51", ref: "Tabla 3 anual" }, { norma: "AR822", ref: "§24, §34" }] },
  // Paradas manuales — NS‑04.0 §2.2.2 e; DS 18 B.5.2
  { id: "ultima_persona", grupo: "Paradas manuales", frecuencia: "mensual", bloquea: true,
    texto: "Botón de última persona habilita la irradiación", como: "Sin presionarlo, la consola no debe permitir irradiar.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 e‑i" }] },
  { id: "parada_interior", grupo: "Paradas manuales", frecuencia: "mensual", bloquea: true,
    texto: "Paradas de emergencia dentro del búnker (cada pulsador)", como: "Accione cada pulsador con haz encendido; registre cuál.",
    fuentes: [{ norma: "NS040", ref: "§2.2.2 e‑ii" }, { norma: "AR822", ref: "§14" }, { norma: "NT51", ref: "Tabla 3 mensual" }] },
  { id: "parada_consola", grupo: "Paradas manuales", frecuencia: "diaria", bloquea: true,
    texto: "Interruptor de radiación en el panel de control", como: "Interrumpa una irradiación de prueba desde la consola.",
    fuentes: [{ norma: "DS18", ref: "B.5.2" }, { norma: "NT51", ref: "Tabla 3 diaria" }, { norma: "AR822", ref: "§13" }] },
  // Señalización — NS‑04.0 §2.2.4; DS 18 B.6
  { id: "luz_haz", grupo: "Señalización", frecuencia: "diaria", bloquea: false,
    texto: "Luz roja de haz sobre el dintel y señal de estado (encendido / listo / apagado)", como: "Observe la señal en cada estado del equipo.",
    fuentes: [{ norma: "NS040", ref: "§2.2.4 a" }, { norma: "DS18", ref: "B.6" }, { norma: "AR822", ref: "§16" }] },
  { id: "senal_puerta", grupo: "Señalización", frecuencia: "diaria", bloquea: false,
    texto: "Señal de puerta abierta en consola", como: "Abra la puerta y confirme la indicación en la sala de control.",
    fuentes: [{ norma: "NS040", ref: "§2.2.4 b" }] },
  { id: "senaletica", grupo: "Señalización", frecuencia: "mensual", bloquea: false,
    texto: "Señalética de zona controlada / supervisada y trébol legible", como: "Recorra los accesos; la señal debe estar visible y sin daño.",
    fuentes: [{ norma: "NS040", ref: "§2.1.7" }, { norma: "DS18", ref: "B.6" }] },
  // Visualización — NS‑04.0 §2.2.1 c; DS 18 B.5.2
  { id: "cctv", grupo: "Visualización y comunicación", frecuencia: "diaria", bloquea: true,
    texto: "CCTV: desde la consola se ve el acceso, el paciente y los movimientos del equipo", como: "Revise cada cámara y monitor.",
    fuentes: [{ norma: "NS040", ref: "§2.2.1 c" }, { norma: "DS18", ref: "B.5.2" }, { norma: "AR822", ref: "§17–18" }] },
  { id: "intercomunicador", grupo: "Visualización y comunicación", frecuencia: "diaria", bloquea: true,
    texto: "Comunicación operador‑paciente", como: "Hable desde la consola y escuche desde la camilla.",
    fuentes: [{ norma: "DS18", ref: "B.5.2" }, { norma: "NT51", ref: "Tabla 3 diaria" }] },
  // Vigilancia — NS‑04.0 §2.1.5/2.1.6
  { id: "monitor_area", grupo: "Vigilancia radiológica", frecuencia: "diaria", bloquea: true,
    texto: "Monitor de área fijo (exterior del búnker y consola) con lectura local y remota", como: "Con haz encendido confirme lectura y alarma; compare con el valor habitual.",
    fuentes: [{ norma: "NS040", ref: "§2.1.6" }] },
  { id: "monitor_neutrones", grupo: "Vigilancia radiológica", frecuencia: "mensual", bloquea: false,
    texto: "Vigilancia de neutrones (solo si la energía supera 10 MeV)", como: "Verifique el detector de neutrones o marque «No aplica» si la energía máxima es ≤ 10 MeV.",
    fuentes: [{ norma: "NS040", ref: "§2.1.5–2.1.6" }] },
  { id: "detector_portatil", grupo: "Vigilancia radiológica", frecuencia: "mensual", bloquea: false,
    texto: "Detector portátil disponible con calibración vigente (≤ 1 año)", como: "Revise el certificado y haga una prueba de respuesta con una fuente de chequeo.",
    fuentes: [{ norma: "NS040", ref: "§3.1.5" }] },
  // Respaldo — NS‑04.0 §2.1.8; DS 18
  { id: "respaldo_electrico", grupo: "Respaldo y emergencia", frecuencia: "anual", bloquea: false,
    texto: "Respaldo eléctrico de sistemas de seguridad e iluminación de emergencia", como: "Simule corte de red: enclavamientos, señales y luz de emergencia deben seguir operando.",
    fuentes: [{ norma: "NS040", ref: "§2.1.8" }, { norma: "DS18", ref: "B.6" }] },
  { id: "corte_electrico", grupo: "Respaldo y emergencia", frecuencia: "mensual", bloquea: false,
    texto: "Pulsadores de corte de energía eléctrica", como: "Verifique su accesibilidad y funcionamiento según el procedimiento.",
    fuentes: [{ norma: "NT51", ref: "Tabla 3 mensual" }] },
  { id: "documentos_consola", grupo: "Respaldo y emergencia", frecuencia: "mensual", bloquea: false,
    texto: "Manuales de PR, procedimientos de emergencia y bitácora disponibles en consola", como: "Confirme versión vigente y ubicación.",
    fuentes: [{ norma: "DS18", ref: "B.5.2" }, { norma: "AR822", ref: "§29" }] },
];

export type EstadoItem = "conforme" | "no_conforme" | "no_aplica";

/** Ítems que corresponden a una verificación de cierta frecuencia (las de mayor período incluyen a las menores). */
export function itemsPara(f: Frecuencia): ItemVerificacion[] {
  const orden: Record<Frecuencia, number> = { diaria: 0, mensual: 1, anual: 2 };
  return ITEMS_VERIFICACION.filter((i) => orden[i.frecuencia] <= orden[f]);
}

export interface ResultadoVerificacion {
  noConformes: ItemVerificacion[];
  bloqueantes: ItemVerificacion[];
  pendientes: ItemVerificacion[];
  aptoParaTratar: boolean;
}

export function evaluarVerificacion(f: Frecuencia, resultados: Record<string, EstadoItem | undefined>): ResultadoVerificacion {
  const items = itemsPara(f);
  const noConformes = items.filter((i) => resultados[i.id] === "no_conforme");
  const pendientes = items.filter((i) => !resultados[i.id]);
  const bloqueantes = noConformes.filter((i) => i.bloquea);
  return { noConformes, bloqueantes, pendientes, aptoParaTratar: bloqueantes.length === 0 && pendientes.filter((i) => i.bloquea).length === 0 };
}

// ───────────────────────────── Fechas ─────────────────────────────

export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);

/** Una verificación diaria del viernes cubre sábado y domingo. */
export function verificacionVigente(f: Frecuencia, ultima: string | null, hoy: string): boolean {
  if (!ultima) return false;
  const d = diasEntre(ultima, hoy);
  if (f === "diaria") {
    const dow = new Date(hoy + "T12:00:00Z").getUTCDay(); // 0 domingo
    const holgura = dow === 0 ? 2 : dow === 6 ? 1 : 0;
    return d <= holgura;
  }
  return d <= (FRECUENCIAS_PR.find((x) => x.value === f)!.dias);
}

// ───────────────────────────── Eventos de dosis ─────────────────────────────

export interface ClasificacionEvento {
  nivel: "registro" | "investigar" | "notificar";
  titulo: string;
  acciones: string[];
}

/**
 * Clasifica una diferencia entre dosis administrada y prescrita.
 * ARPANSA RPS 14.3 §7: <5 % registrar; 5–10 % en una fracción investigar
 * (si es sistemático puede requerir notificación); >10 % en la dosis total
 * notificar al regulador. En Chile todo evento anómalo se comunica a CCHEN
 * en ≤ 24 h con informe técnico posterior (NS‑04.0 §1.3.10).
 */
export function clasificarEventoDosis(desviacionPct: number, opts: { total: boolean; sistematico: boolean }): ClasificacionEvento {
  const a = Math.abs(desviacionPct);
  const base = ["Registrar en el libro de eventos adversos (DS 18 B.5.2).", "Analizar causa y acción correctiva (CAPA)."];
  if ((opts.total && a > 10) || (opts.sistematico && a >= 5)) {
    return { nivel: "notificar", titulo: "Evento anómalo: notificar a CCHEN dentro de 24 horas",
      acciones: ["Comunicar a CCHEN en ≤ 24 h y luego enviar informe técnico con causas, consecuencias y medidas (NS‑04.0 §1.3.10).",
        "Estimar la dosis recibida por las personas involucradas (NS‑04.0 §4.2.3 b).", "Informar al paciente y al médico tratante.", ...base] };
  }
  if (a >= 5) {
    return { nivel: "investigar", titulo: "Investigar (5–10 % en una fracción)", acciones: ["Investigación formal por el OPR y el físico médico.", "Si se repite o es sistemático, tratar como evento a notificar.", ...base] };
  }
  return { nivel: "registro", titulo: "Registrar (< 5 %, sin significancia clínica)", acciones: base };
}

// ───────────────────────────── Programa de protección radiológica ─────────────────────────────

export type AreaPrograma = "Autorizaciones y organización" | "Diseño y blindaje" | "Barreras de seguridad" | "Vigilancia radiológica" | "Personal" | "Garantía de calidad" | "Emergencias y eventos" | "Registros";

export interface Requisito {
  id: string;
  area: AreaPrograma;
  texto: string;
  fuentes: Fuente[];
  /** Si el sistema puede evaluarlo con sus propios datos. */
  auto?: "verif_diaria" | "verif_mensual" | "verif_anual" | "levantamiento" | "blindaje" | "detector_cal" | "simulacro" | "capacitacion" | "poe_dosimetria" | "personal_minimo" | "qc_programa";
  /** Período de revisión en meses para los requisitos documentales (0 = una vez). */
  revisionMeses?: number;
}

export const REQUISITOS: Requisito[] = [
  // Autorizaciones y organización
  { id: "aut_operacion", area: "Autorizaciones y organización", texto: "Autorización de operación CCHEN vigente (renovar ≥ 40 días hábiles antes del vencimiento)", fuentes: [{ norma: "NS040", ref: "§1.1.1" }, { norma: "DS3", ref: "" }], revisionMeses: 36 },
  { id: "informe_seguridad", area: "Autorizaciones y organización", texto: "Informe de funcionamiento y seguridad radiológica actualizado (máx. 3 años)", fuentes: [{ norma: "NS040", ref: "§1.1.2, §4.1.4" }], revisionMeses: 36 },
  { id: "mpro", area: "Autorizaciones y organización", texto: "Manual de Protección Radiológica Operacional con el contenido de la REX 034/2017", fuentes: [{ norma: "MPRO", ref: "§6" }, { norma: "NS040", ref: "§4.1.2" }], revisionMeses: 36 },
  { id: "sistema_gestion", area: "Autorizaciones y organización", texto: "Sistema de gestión para la seguridad: parámetros críticos, capacitación, recursos, auditorías y mejora", fuentes: [{ norma: "NS040", ref: "§1.3.2–1.3.5" }, { norma: "RPS143", ref: "§3 (Radiation Management Plan)" }], revisionMeses: 12 },
  { id: "modificaciones", area: "Autorizaciones y organización", texto: "Toda modificación de la instalación o del sistema de generación del haz informada y autorizada por CCHEN antes de implementarla", fuentes: [{ norma: "NS040", ref: "§1.2.4, §1.3.9" }, { norma: "AR822", ref: "§28" }] },
  { id: "procedimientos", area: "Autorizaciones y organización", texto: "Procedimientos de operación, mantenimiento y PR actualizados (máx. 3 años)", fuentes: [{ norma: "NS040", ref: "§4.1.2" }, { norma: "AR822", ref: "§29" }], revisionMeses: 36 },
  { id: "informe_anual", area: "Autorizaciones y organización", texto: "Informe anual de funcionamiento del equipo", fuentes: [{ norma: "NS040", ref: "§4.1.5" }], revisionMeses: 12 },
  // Diseño y blindaje
  { id: "memoria_calculo", area: "Diseño y blindaje", texto: "Memoria de cálculo de blindaje con restricciones de 5 mSv/año (POE) y 1 mSv/año (público), W, U, T y +1 HVL", fuentes: [{ norma: "NS040", ref: "§1.2.1–1.2.2" }, { norma: "NS020", ref: "§6" }], auto: "blindaje" },
  { id: "neutrones", area: "Diseño y blindaje", texto: "Blindaje y vigilancia de neutrones si la energía supera 10 MeV", fuentes: [{ norma: "NS040", ref: "§2.1.5–2.1.6" }, { norma: "AR822", ref: "§33" }] },
  { id: "zonas", area: "Diseño y blindaje", texto: "Zonas controladas y supervisadas delimitadas con barreras físicas y señalizadas", fuentes: [{ norma: "NS040", ref: "§2.1.7" }, { norma: "NS020", ref: "§4" }] },
  { id: "inventario_fuentes", area: "Diseño y blindaje", texto: "Inventario de fuentes de chequeo y calibración con procedimiento de gestión", fuentes: [{ norma: "NS040", ref: "§1.2.3" }] },
  // Barreras
  { id: "verif_diaria", area: "Barreras de seguridad", texto: "Verificación diaria de barreras de seguridad antes del primer paciente", fuentes: [{ norma: "NS040", ref: "§2.2" }, { norma: "NT51", ref: "Tabla 3" }], auto: "verif_diaria" },
  { id: "verif_mensual", area: "Barreras de seguridad", texto: "Verificación mensual de enclavamientos, paradas y señalización", fuentes: [{ norma: "NS040", ref: "§2.2.3" }, { norma: "NT51", ref: "Tabla 3" }], auto: "verif_mensual" },
  { id: "verif_anual", area: "Barreras de seguridad", texto: "Comprobación anual de todos los enclavamientos y del respaldo eléctrico", fuentes: [{ norma: "NT51", ref: "Tabla 3 anual" }, { norma: "NS040", ref: "§2.1.8" }], auto: "verif_anual" },
  // Vigilancia
  { id: "levantamiento", area: "Vigilancia radiológica", texto: "Levantamiento radiométrico: inicial (aviso a CCHEN 10 días antes), tras modificaciones y periódico", fuentes: [{ norma: "NS040", ref: "§3.3" }, { norma: "NT51", ref: "§3.4" }], auto: "levantamiento" },
  { id: "detector_cal", area: "Vigilancia radiológica", texto: "Detectores de radiación calibrados con trazabilidad y antigüedad ≤ 1 año", fuentes: [{ norma: "NS040", ref: "§3.1.5" }], auto: "detector_cal" },
  { id: "poe_dosimetria", area: "Vigilancia radiológica", texto: "Dosimetría personal de todo el POE con historial e informes", fuentes: [{ norma: "NS040", ref: "§4.3.1 c" }, { norma: "DS3", ref: "" }, { norma: "RPS143", ref: "§3 (monitoreo si > 1 mSv/año, período ≤ 3 meses)" }], auto: "poe_dosimetria" },
  // Personal
  { id: "personal_minimo", area: "Personal", texto: "Por equipo: operador con Autorización Especial CCHEN y profesional con Autorización de Desempeño; dos personas autorizadas para operar", fuentes: [{ norma: "NS040", ref: "§4.1.1, §4.1.7" }, { norma: "AR822", ref: "§39–42" }], auto: "personal_minimo" },
  { id: "opr", area: "Personal", texto: "Oficial de Protección Radiológica con Autorización Especial designado para el equipo", fuentes: [{ norma: "NS040", ref: "§4.1.8" }, { norma: "NT51", ref: "§3.4" }] },
  { id: "capacitacion", area: "Personal", texto: "Capacitación anual del POE (incluye personal auxiliar) en uso, procedimientos, PR y emergencias", fuentes: [{ norma: "NS040", ref: "§1.3.5, §4.3.1 h" }, { norma: "AR822", ref: "§43" }], auto: "capacitacion" },
  // GC
  { id: "qc_programa", area: "Garantía de calidad", texto: "Programa de garantía de calidad a cargo de físico médico con Autorización de OPR (aceptación, puesta en servicio, periódico, tras mantención o software)", fuentes: [{ norma: "NS040", ref: "§4.2.2" }, { norma: "NT51", ref: "Tabla 3" }, { norma: "RPS143", ref: "§6" }], auto: "qc_programa" },
  { id: "intercomparacion", area: "Garantía de calidad", texto: "Intercomparación dosimétrica cada 2 años", fuentes: [{ norma: "NS040", ref: "§4.2.2 e" }], revisionMeses: 24 },
  { id: "mantencion", area: "Garantía de calidad", texto: "Programa de mantención preventiva según fabricante y verificación antes de volver a tratar", fuentes: [{ norma: "NS040", ref: "§1.3.9, §4.2.1" }, { norma: "AR822", ref: "§32, §34" }] },
  // Emergencias
  { id: "plan_emergencia", area: "Emergencias y eventos", texto: "Procedimientos de emergencia actualizados anualmente", fuentes: [{ norma: "NS040", ref: "§1.3.9, §4.1.3" }], revisionMeses: 12 },
  { id: "simulacro", area: "Emergencias y eventos", texto: "Ejercicio de emergencia anual en la instalación", fuentes: [{ norma: "NS040", ref: "§1.3.9" }], auto: "simulacro" },
  { id: "eventos", area: "Emergencias y eventos", texto: "Procedimiento de investigación de incidentes: registro inicial, estimación de dosis, acciones correctivas; aviso a CCHEN en 24 h", fuentes: [{ norma: "NS040", ref: "§1.3.10, §4.2.3" }, { norma: "RPS143", ref: "§7" }] },
  // Registros
  { id: "registros", area: "Registros", texto: "Registros de autorizaciones, inspecciones, dosimetría, inventario, monitoreo, calibraciones, capacitación, CC, mantención, eventos, intercomparaciones y bitácora", fuentes: [{ norma: "NS040", ref: "§4.3.1 a–n" }, { norma: "AR822", ref: "§35–38" }] },
  { id: "retencion", area: "Registros", texto: "Calibraciones y CC durante toda la vida útil del equipo; resto mínimo 5 años", fuentes: [{ norma: "NS040", ref: "§4.3.2" }, { norma: "RPS143", ref: "§6" }] },
];

export const AREAS: AreaPrograma[] = ["Autorizaciones y organización", "Diseño y blindaje", "Barreras de seguridad", "Vigilancia radiológica", "Personal", "Garantía de calidad", "Emergencias y eventos", "Registros"];

export type EstadoRequisito = "cumple" | "parcial" | "no_cumple" | "no_aplica" | "sin_evaluar";

export function porcentajeCumplimiento(estados: EstadoRequisito[]): number | null {
  const aplican = estados.filter((e) => e !== "no_aplica" && e !== "sin_evaluar");
  if (!aplican.length) return null;
  const pts = aplican.reduce((s, e) => s + (e === "cumple" ? 1 : e === "parcial" ? 0.5 : 0), 0);
  return Math.round((pts / aplican.length) * 100);
}

/** Fecha ISO + meses → ISO. */
export function sumarMeses(iso: string, meses: number): string {
  const [y = 0, m = 1, dia = 1] = iso.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) + meses;
  const ny = Math.floor(total / 12), nm = total % 12;
  const ultimo = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

function clamp01(v: number) { return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; }
