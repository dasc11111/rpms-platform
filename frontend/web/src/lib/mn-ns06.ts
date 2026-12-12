/**
 * Medicina Nuclear frente a CCHEN NS‑06.0 «Requerimientos de seguridad para
 * laboratorios de alta radiotoxicidad, con fines de medicina nuclear»
 * (REX DISNR N° 051/2021, D.O. 23‑07‑2021).
 *
 * Lógica pura (sin base de datos) para poder probarla:
 *  - Catálogo de normas y matriz de requisitos con la cláusula exacta y el
 *    lugar de RPMS donde ya se gestiona cada uno (para enlazar, no duplicar).
 *  - Dependencias exigidas por §2.1.1 a–l con su geometría para el plano.
 *  - Verificación diaria / mensual / anual de la instalación (§2.1.2, §2.3.2 c‑ii).
 *  - Anexo A (grupos de radiotoxicidad) y Anexo B (límites derivados de
 *    contaminación superficial, ICRP 57).
 *  - Límites primarios (§1.3.2.5–7) y límites de diseño (§1.3.6).
 *  - Egreso de pacientes con I‑131 (§2.3.2 d iii–v) con la metodología del
 *    OIEA Safety Reports Series N° 63 (2009), Anexo II.
 *  - Recepción de bultos (§2.3.2 a) e inventario con decaimiento (§2.3.2 b iii).
 *
 * El texto completo de la norma está en Ordenamiento N y R.
 */

// ───────────────────────────── Normas ─────────────────────────────

export type NormaId = "NS06" | "NS02" | "DS3" | "DS133" | "DS12" | "MPRO" | "REX015" | "TEC602" | "ICRP57" | "ISO7503" | "ISO16637" | "SRS63" | "SSR6" | "FORO" | "NCH";

export const NORMAS: Record<NormaId, { corta: string; titulo: string; vinculante: boolean }> = {
  NS06: { corta: "NS‑06.0", titulo: "CCHEN NS‑06.0 Requerimientos de seguridad para laboratorios de alta radiotoxicidad, con fines de medicina nuclear (REX DISNR 051/2021)", vinculante: true },
  NS02: { corta: "NS‑02.0", titulo: "CCHEN NS‑02.0 Criterios básicos de protección radiológica (REX DISNR 018/2018)", vinculante: true },
  DS3: { corta: "DS 3/1985", titulo: "Reglamento de protección radiológica de instalaciones radiactivas (MINSAL)", vinculante: true },
  DS133: { corta: "DS 133/1984", titulo: "Reglamento sobre autorizaciones para instalaciones radiactivas y su personal (MINSAL)", vinculante: true },
  DS12: { corta: "DS 12/1985", titulo: "Reglamento para el transporte seguro de materiales radiactivos (Minería)", vinculante: true },
  MPRO: { corta: "REX 034/2017", titulo: "NS‑GG‑DL‑11.0 Contenido del manual de protección radiológica (1ª categoría)", vinculante: true },
  REX015: { corta: "REX 015/2019", titulo: "Requisitos para la autorización especial en instalaciones de 1ª categoría", vinculante: true },
  TEC602: { corta: "TECDOC‑602", titulo: "OIEA Control de calidad de los instrumentos de medicina nuclear (1991), citado por NS‑06.0 §2.3.3 a", vinculante: false },
  ICRP57: { corta: "ICRP 57", titulo: "Radiological protection of the worker in medicine and dentistry (1990), Anexo B de NS‑06.0", vinculante: false },
  ISO7503: { corta: "ISO 7503‑1/3", titulo: "Measurement of radioactivity: surface contamination, citada por NS‑06.0 §2.3.5 b", vinculante: false },
  ISO16637: { corta: "ISO 16637", titulo: "Monitoreo y dosimetría interna de personal médico, citada por NS‑06.0 §2.3.4 b", vinculante: false },
  SRS63: { corta: "OIEA SRS 63", titulo: "Release of patients after radionuclide therapy (2009)", vinculante: false },
  SSR6: { corta: "OIEA SSR‑6", titulo: "Reglamento para el transporte seguro de materiales radiactivos (base del DS 12/1985)", vinculante: false },
  FORO: { corta: "FORO 2018", titulo: "Implementación de los criterios de dispensa (Foro Iberoamericano), citado por NS‑06.0 §2.3.2 e‑b", vinculante: false },
  NCH: { corta: "NCh 1410/1411", titulo: "Colores y señales de seguridad (o ISO 3864), exigidas por NS‑06.0 §1.3.4.4", vinculante: true },
};

export type Fuente = { norma: NormaId; ref: string };
export const citar = (f: Fuente[]) => f.map((x) => `${NORMAS[x.norma].corta}${x.ref ? ` ${x.ref}` : ""}`).join(" · ");

/** Fecha de hoy en Chile (YYYY-MM-DD). */
export function hoyChile(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta.slice(0, 10)) - Date.parse(desde.slice(0, 10))) / 86400000);
export function sumarMeses(iso: string, meses: number): string {
  const [y = 0, m = 1, dia = 1] = iso.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) + meses;
  const ny = Math.floor(total / 12), nm = total % 12;
  const ultimo = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

// ───────────────────────────── Límites de dosis ─────────────────────────────

/** Límites primarios, mSv/año (§1.3.2.5–1.3.2.7). */
export const LIMITES_PRIMARIOS = {
  poe: { efectiva: 20, efectivaAnioCualquiera: 50, efectiva5: 100, cristalino: 20, extremidades: 500 },
  publico: { efectiva: 1, cristalino: 15, piel: 50 },
  estudiantes: { efectiva: 6, cristalino: 20, extremidades: 150 },
} as const;

/** Límites de dosis de diseño para medicina nuclear, mSv/año (§1.3.6, numerado 1.3.5.1 en el texto). */
export const LIMITES_DISENO = { poe: { cuerpo: 5, extremidad: 125, cristalino: 5 }, publico: { cuerpo: 1 }, pacienteColindante: 1 } as const;

export type Semaforo = "verde" | "amarillo" | "rojo";

export interface DosisTrabajador { rut: string; nombre: string; cuerpo12: number; cristalino12: number; extremidad12: number; trimestres: number; ultimo: string | null }
export interface EvaluacionDosis { semaforo: Semaforo; superaDiseno: string[]; superaLimite: string[]; fraccionDiseno: number }

/**
 * Compara la dosis de 12 meses con el límite de diseño (5/125/5) y el límite
 * primario (20/500/20). Verde ≤ 50 % del diseño; amarillo sobre 50 % del diseño;
 * rojo sobre el diseño (la memoria de cálculo ya no representa la realidad) o el límite.
 */
export function evaluarDosisTrabajador(d: Pick<DosisTrabajador, "cuerpo12" | "cristalino12" | "extremidad12">): EvaluacionDosis {
  const fr = [d.cuerpo12 / LIMITES_DISENO.poe.cuerpo, d.cristalino12 / LIMITES_DISENO.poe.cristalino, d.extremidad12 / LIMITES_DISENO.poe.extremidad];
  const superaDiseno: string[] = [], superaLimite: string[] = [];
  if (d.cuerpo12 > LIMITES_DISENO.poe.cuerpo) superaDiseno.push("cuerpo entero");
  if (d.cristalino12 > LIMITES_DISENO.poe.cristalino) superaDiseno.push("cristalino");
  if (d.extremidad12 > LIMITES_DISENO.poe.extremidad) superaDiseno.push("extremidades");
  if (d.cuerpo12 > LIMITES_PRIMARIOS.poe.efectiva) superaLimite.push("dosis efectiva");
  if (d.cristalino12 > LIMITES_PRIMARIOS.poe.cristalino) superaLimite.push("cristalino");
  if (d.extremidad12 > LIMITES_PRIMARIOS.poe.extremidades) superaLimite.push("extremidades");
  const fraccionDiseno = Math.max(...fr.map((x) => (Number.isFinite(x) ? x : 0)));
  return { semaforo: superaDiseno.length || superaLimite.length ? "rojo" : fraccionDiseno > 0.5 ? "amarillo" : "verde", superaDiseno, superaLimite, fraccionDiseno };
}

// ───────────────────────────── Anexo A y Anexo B ─────────────────────────────

/**
 * Grupo de radiotoxicidad (Anexo A, Carter et al. 1993) de los radionúclidos de
 * uso en medicina nuclear, transcritos y verificados contra la tabla de la norma.
 * La norma aplica si se almacena o manipula alguno de los grupos 1 o 2 (Alcance B).
 */
export const GRUPO_RADIOTOXICIDAD: Record<string, 1 | 2 | 3 | 4> = {
  "Y-90": 1, "Sr-89": 1, "Ra-223": 1, "Ac-225": 1, "Sr-90": 1, "Se-75": 1, "Sm-145": 1, "Sr-82": 1, "Sr-85": 1, "Zn-65": 1,
  "I-131": 2, "I-125": 2, "I-124": 2, "Mo-99": 2, "Ge-68": 2, "Ho-166": 2, "P-32": 2, "Lu-177m": 2, "Co-57": 2, "Co-58": 2, "Co-60": 2,
  "Cs-137": 2, "Ba-133": 2, "Na-22": 2, "Au-198": 2, "Ag-111": 2, "At-211": 2, "Bi-213": 2, "Pb-212": 2, "Gd-153": 2,
  "Tc-99m": 3, "Ga-68": 3, "Ga-67": 3, "Lu-177": 3, "I-123": 3, "Tl-201": 3, "Cu-64": 3, "Cu-67": 3, "Cr-51": 3, "Er-169": 3,
  "F-18": 3, "In-111": 3, "Sm-153": 3, "Zr-89": 3, "Y-86": 3, "Sc-47": 3, "Tb-161": 1, "C-14": 3, "H-3": 3,
  "C-11": 4, "Xe-133": 4, "I-129": 4,
};

/** Normaliza «TC-99M», «Tc99m», «99mTc», «I131» → «Tc-99m», «I-131». */
export function normalizarNuclido(s: string | null | undefined): string {
  const t = String(s ?? "").trim().replace(/\s+/g, "");
  if (!t) return "";
  let m = t.match(/^([A-Za-z]{1,2})-?(\d{1,3})(m?)$/i);
  if (!m) { const r = t.match(/^(\d{1,3})(m?)([A-Za-z]{1,2})$/i); if (r) m = [r[0], r[3]!, r[1]!, r[2]!] as unknown as RegExpMatchArray; }
  if (!m) return t;
  const sim = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return `${sim}-${m[2]}${m[3] ? "m" : ""}`;
}

export function grupoRadiotoxicidad(nuclido: string): 1 | 2 | 3 | 4 | null {
  return GRUPO_RADIOTOXICIDAD[normalizarNuclido(nuclido)] ?? null;
}

/** ¿Aplica la NS‑06.0 al inventario de radionúclidos? (Alcance a y b). */
export function aplicaNs06(nuclidos: string[]): { aplica: boolean; motivo: string; grupos12: string[] } {
  const g12 = [...new Set(nuclidos.map(normalizarNuclido))].filter((n) => (grupoRadiotoxicidad(n) ?? 9) <= 2);
  return g12.length
    ? { aplica: true, grupos12: g12, motivo: `Se manipulan radionúclidos de los grupos 1 o 2 del Anexo A (${g12.join(", ")}): la instalación es un laboratorio de alta radiotoxicidad.` }
    : { aplica: false, grupos12: [], motivo: "Ningún radionúclido registrado pertenece a los grupos 1 o 2 del Anexo A." };
}

export type ClaseContaminacion = "A" | "B" | "C";
/** Anexo B Tabla 2: clasificación de radionúclidos (ICRP 57). */
export const CLASE_ICRP57: Record<string, ClaseContaminacion> = {
  "Se-75": "A", "Sr-89": "A", "I-125": "A", "I-131": "A",
  "C-11": "B", "N-13": "B", "O-15": "B", "F-18": "B", "Cr-51": "B", "Ga-67": "B", "Tc-99m": "B", "In-111": "B", "In-113m": "B", "I-129": "B", "Tl-201": "B",
  "H-3": "C", "C-14": "C", "Xe-127": "C", "Xe-133": "C",
};
export type SuperficieAnexoB = "controlada" | "cuerpo" | "supervisada";
/** Anexo B Tabla 1: límites derivados de contaminación superficial (Bq/cm²). Emisores alfa en piel: 1/10. */
export const LIMITE_SUPERFICIAL: Record<SuperficieAnexoB, Record<ClaseContaminacion, number>> = {
  controlada: { A: 30, B: 300, C: 3000 },
  cuerpo: { A: 3, B: 30, C: 300 },
  supervisada: { A: 3, B: 30, C: 300 },
};
export const SUPERFICIES_ANEXO_B: { id: SuperficieAnexoB; label: string }[] = [
  { id: "controlada", label: "Superficies y equipamiento en áreas controladas" },
  { id: "cuerpo", label: "Superficies del cuerpo" },
  { id: "supervisada", label: "Áreas supervisadas y de acceso público, vestimenta y ropa de cama" },
];
export function limiteSuperficial(nuclido: string, superficie: SuperficieAnexoB): { clase: ClaseContaminacion; bqcm2: number; supuesto: boolean } {
  const c = CLASE_ICRP57[normalizarNuclido(nuclido)];
  // Sin clase en la tabla: se adopta la más restrictiva (A) por prudencia.
  return { clase: c ?? "A", bqcm2: LIMITE_SUPERFICIAL[superficie][c ?? "A"], supuesto: !c };
}

// ───────────────────────────── Dependencias (§2.1.1) y plano ─────────────────────────────

export type Zona = "controlada" | "supervisada" | "publica";
export interface Dependencia {
  id: string; letra: string; nombre: string; zona: Zona; texto: string;
  /** Rectángulo de referencia (heredado; el plano real está en mn-ns06-plano.ts). */
  x: number; y: number; w: number; h: number;
}

/** Recintos exigidos por NS‑06.0 §2.1.1. El plano es esquemático, no la planta real del hospital. */
export const DEPENDENCIAS: Dependencia[] = [
  { id: "recepcion", letra: "a", nombre: "Recepción del servicio", zona: "publica", texto: "Fuera de zona controlada", x: 20, y: 400, w: 180, h: 140 },
  { id: "espera", letra: "e", nombre: "Sala de espera de pacientes inyectados", zona: "supervisada", texto: "Uso exclusivo (o sala de hospitalización)", x: 220, y: 400, w: 200, h: 140 },
  { id: "bano_pacientes", letra: "g", nombre: "Baño de pacientes inyectados", zona: "supervisada", texto: "Uso exclusivo", x: 440, y: 400, w: 110, h: 140 },
  { id: "imagenes", letra: "i", nombre: "Sistemas de adquisición de imágenes", zona: "supervisada", texto: "Gammacámara, SPECT, PET/CT", x: 570, y: 400, w: 220, h: 140 },
  { id: "bano_personal", letra: "h", nombre: "Baño del personal", zona: "supervisada", texto: "Uso exclusivo del servicio", x: 810, y: 400, w: 170, h: 140 },
  { id: "paso", letra: "f", nombre: "Zona de paso", zona: "controlada", texto: "Monitoreo de personas y objetos, demarcada en el piso", x: 220, y: 250, w: 150, h: 130 },
  { id: "laboratorio", letra: "b", nombre: "Laboratorio (almacenamiento y manipulación)", zona: "controlada", texto: "Módulo blindado, visor plomado, extracción", x: 390, y: 170, w: 300, h: 210 },
  { id: "administracion", letra: "c", nombre: "Sala de administración", zona: "controlada", texto: "Contigua al laboratorio", x: 710, y: 250, w: 140, h: 130 },
  { id: "aseo", letra: "k", nombre: "Material de aseo y descontaminación", zona: "controlada", texto: "Uso exclusivo en laboratorio y hospitalización", x: 870, y: 250, w: 110, h: 130 },
  { id: "desechos", letra: "d", nombre: "Bodega de desechos radiactivos", zona: "controlada", texto: "Exclusiva, acceso independiente y controlado", x: 20, y: 20, w: 200, h: 160 },
  { id: "aire", letra: "l", nombre: "Sistema de gestión del aire", zona: "controlada", texto: "Extracción con carbón activado, sin recirculación", x: 390, y: 20, w: 300, h: 130 },
  { id: "hospitalizacion", letra: "j", nombre: "Habitación de hospitalización I‑131", zona: "controlada", texto: "1 paciente, antesala, cámara y control de acceso", x: 710, y: 20, w: 270, h: 210 },
];

export const ZONA_UI: Record<Zona, { label: string; relleno: string; borde: string }> = {
  // Púrpura de radiación (NCh 1410 / ISO 361) para zona controlada; ámbar para supervisada.
  controlada: { label: "Zona controlada", relleno: "#f3e8f6", borde: "#7b2d8e" },
  supervisada: { label: "Zona supervisada", relleno: "#fdf4dc", borde: "#a86b00" },
  publica: { label: "Área pública", relleno: "#eef2f4", borde: "#5d7480" },
};

// ───────────────────────────── Verificación de la instalación ─────────────────────────────

export type Frecuencia = "diaria" | "mensual" | "anual";
export const FRECUENCIAS: { value: Frecuencia; label: string; corta: string; dias: number }[] = [
  { value: "diaria", label: "Diaria, antes de iniciar operaciones (§2.3.2 c‑ii)", corta: "Diaria", dias: 1 },
  { value: "mensual", label: "Mensual (incluye levantamiento a 30 cm, §2.3.4 f‑ii)", corta: "Mensual", dias: 31 },
  { value: "anual", label: "Anual o tras una modificación: diseño de la instalación (§1.3.5, §2.1)", corta: "Anual", dias: 366 },
];

export interface ItemVerificacion {
  id: string; dependencia: string; frecuencia: Frecuencia; texto: string; como: string;
  /** Si falla, no se inicia la manipulación hasta corregirlo (fallo seguro, §1.3.5.4). */
  bloquea: boolean; fuentes: Fuente[];
}

const ns = (ref: string): Fuente => ({ norma: "NS06", ref });

export const ITEMS_VERIFICACION: ItemVerificacion[] = [
  // ── Diaria: antes de iniciar operaciones
  { id: "d_extraccion", dependencia: "aire", frecuencia: "diaria", bloquea: true, texto: "Sistema de extracción funcionando y sin alarma de falla", como: "Encienda la extracción, confirme el indicador de funcionamiento y que no hay alarma visual o sonora.", fuentes: [ns("§2.1.2.1 e‑v"), ns("§2.3.2 c‑ii")] },
  { id: "d_presion", dependencia: "laboratorio", frecuencia: "diaria", bloquea: true, texto: "Presión negativa en el módulo blindado respecto al entorno", como: "Lea el manómetro o el indicador de flujo del módulo; registre el valor si lo tiene.", fuentes: [ns("§2.1.2.1 e‑iv")] },
  { id: "d_activimetro", dependencia: "laboratorio", frecuencia: "diaria", bloquea: true, texto: "Activímetro: fondo y constancia diaria dentro de tolerancia", como: "Haga las pruebas diarias del Anexo QA 08 en Control de calidad del activímetro antes de medir dosis.", fuentes: [ns("§2.3.3 a"), { norma: "TEC602", ref: "activímetro" }] },
  { id: "d_detector", dependencia: "paso", frecuencia: "diaria", bloquea: true, texto: "Monitor de contaminación de la zona de paso responde a la fuente de chequeo", como: "Mida el fondo y la fuente de chequeo; compare con la lectura habitual.", fuentes: [ns("§2.3.3 b"), ns("§2.1.2.2 a")] },
  { id: "d_blindajes", dependencia: "laboratorio", frecuencia: "diaria", bloquea: true, texto: "Blindajes del módulo y visor de vidrio plomado íntegros", como: "Revise el visor, ladrillos y protectores de jeringa y vial: sin grietas ni huecos.", fuentes: [ns("§2.1.2.1 a")] },
  { id: "d_contenedores", dependencia: "laboratorio", frecuencia: "diaria", bloquea: false, texto: "Contenedores blindados de desechos segregados disponibles y con espacio", como: "Confirme un contenedor por tipo de desecho (cortopunzante, sólido, por radionúclido).", fuentes: [ns("§2.1.2.1 a‑i"), ns("§2.3.2 e")] },
  { id: "d_kit", dependencia: "aseo", frecuencia: "diaria", bloquea: false, texto: "Kit de descontaminación completo", como: "Guantes, absorbente, bolsas, señalética, solución descontaminante y formulario de derrame.", fuentes: [{ norma: "NS06", ref: "Anexo C I‑11 f" }] },
  { id: "d_epp", dependencia: "laboratorio", frecuencia: "diaria", bloquea: false, texto: "Elementos de protección personal disponibles (guantes, pinzas, protectores de jeringa)", como: "Revise el stock y el estado del EPP de la jornada.", fuentes: [ns("§2.3.3 c"), ns("§2.3.4 c"), { norma: "NS06", ref: "Anexo C I‑11" }] },
  { id: "d_dosimetros", dependencia: "paso", frecuencia: "diaria", bloquea: false, texto: "Personal porta dosímetro personal y, si corresponde, de lectura directa", como: "Verifique al ingreso a zona controlada.", fuentes: [ns("§1.3.2.4"), ns("§2.3.4 c")] },
  { id: "d_hosp_comunicacion", dependencia: "hospitalizacion", frecuencia: "diaria", bloquea: false, texto: "Con paciente hospitalizado: cámara, intercomunicador y botón de emergencia operativos", como: "Pruebe la imagen, el audio y el botón desde la estación de enfermería. Marque «No aplica» si no hay paciente.", fuentes: [ns("§2.1.2.3 d")] },

  // ── Mensual
  { id: "m_senaletica", dependencia: "laboratorio", frecuencia: "mensual", bloquea: false, texto: "Señalética de zonas y trébol legibles en todos los accesos", como: "Recorra los accesos de zona controlada y supervisada.", fuentes: [ns("§1.3.4.4"), ns("§1.3.5.8"), { norma: "NCH", ref: "" }] },
  { id: "m_autorizacion", dependencia: "recepcion", frecuencia: "mensual", bloquea: false, texto: "Autorización CCHEN de la instalación exhibida en lugar visible", como: "Confirme que la copia vigente está a la entrada.", fuentes: [ns("§1.3.4.1")] },
  { id: "m_ventanilla", dependencia: "laboratorio", frecuencia: "mensual", bloquea: false, texto: "Ventanilla o compuerta bidireccional operativa (o procedimiento de recepción vigente)", como: "Abra y cierre por ambos lados; si no existe, confirme el procedimiento de recepción por personal autorizado.", fuentes: [ns("§2.1.2.1 d")] },
  { id: "m_lavatorio", dependencia: "laboratorio", frecuencia: "mensual", bloquea: false, texto: "Lavatorio del área sucia y lavamanos de la zona de paso operativos", como: "Abra la llave y revise el desagüe y el receptáculo de desechos.", fuentes: [ns("§2.1.2.1 c"), ns("§2.1.2.2 b")] },
  { id: "m_alarma_extraccion", dependencia: "aire", frecuencia: "mensual", bloquea: true, texto: "Alarma de falla de la extracción probada", como: "Simule la falla (o use el botón de prueba) y confirme la alarma visual o sonora.", fuentes: [ns("§2.1.2.1 e‑v"), ns("§1.3.5.4")] },
  { id: "m_filtros", dependencia: "aire", frecuencia: "mensual", bloquea: false, texto: "Filtros de carbón activado dentro de su vida útil (criterio de recambio)", como: "Revise la fecha de instalación, la pérdida de carga y el criterio de recambio del procedimiento.", fuentes: [ns("§2.1.2.1 e‑ii"), { norma: "NS06", ref: "Anexo C IV" }] },
  { id: "m_hosp_acceso", dependencia: "hospitalizacion", frecuencia: "mensual", bloquea: false, texto: "Control de acceso de la habitación: solo personal autorizado y salida del paciente en emergencia", como: "Pruebe el acceso y la apertura de emergencia desde dentro.", fuentes: [ns("§2.1.2.3 e")] },
  { id: "m_hosp_boton", dependencia: "hospitalizacion", frecuencia: "mensual", bloquea: false, texto: "Botón de emergencia del paciente llega a la estación de atención", como: "Accione el botón y confirme la recepción de la alarma.", fuentes: [ns("§2.1.2.3 d")] },
  { id: "m_bodega", dependencia: "desechos", frecuencia: "mensual", bloquea: false, texto: "Bodega de desechos: acceso controlado, estanterías ordenadas e inventario al día", como: "Compare lo almacenado con la Bodega de Residuos del sistema.", fuentes: [ns("§2.1.2.4 b‑c"), ns("§2.3.2 e‑d")] },
  { id: "m_aseo", dependencia: "aseo", frecuencia: "mensual", bloquea: false, texto: "Material de aseo exclusivo del laboratorio y de hospitalización, rotulado", como: "Confirme que no se comparte con otros servicios.", fuentes: [ns("§2.1.1 k")] },

  // ── Anual: diseño
  { id: "a_recepcion_fuera", dependencia: "recepcion", frecuencia: "anual", bloquea: false, texto: "Recepción del servicio fuera de zona controlada", como: "Revise el plano vigente.", fuentes: [ns("§2.1.1 a")] },
  { id: "a_modulo", dependencia: "laboratorio", frecuencia: "anual", bloquea: true, texto: "Módulo blindado con visor plomado, compartimientos de desechos y superficies lisas, impermeables y lavables", como: "Inspeccione el módulo y las terminaciones.", fuentes: [ns("§2.1.2.1 a i‑ii")] },
  { id: "a_corrientes", dependencia: "laboratorio", frecuencia: "anual", bloquea: false, texto: "Módulo alejado de puertas, ventanas, difusores y zonas de alto tráfico", como: "Verifique la ubicación respecto de corrientes de aire.", fuentes: [ns("§2.1.2.1 a‑iii")] },
  { id: "a_flujo_aire", dependencia: "aire", frecuencia: "anual", bloquea: false, texto: "Circulación de aire direccional, de menor a mayor contaminación", como: "Prueba de humo o medición de velocidades por el mantenedor.", fuentes: [ns("§2.1.2.1 e‑iii")] },
  { id: "a_descarga", dependencia: "aire", frecuencia: "anual", bloquea: true, texto: "Descarga independiente del resto de la ventilación y sin recirculación", como: "Revise el informe del mantenedor y el plano de ductos.", fuentes: [ns("§2.1.2.1 e vi‑vii")] },
  { id: "a_muestreo", dependencia: "aire", frecuencia: "anual", bloquea: false, texto: "Toma de muestra de aire en la descarga y accesos exteriores para mantención", como: "Confirme la existencia del punto de muestreo y el acceso.", fuentes: [ns("§2.1.2.1 e‑viii")] },
  { id: "a_administracion", dependencia: "administracion", frecuencia: "anual", bloquea: false, texto: "Sala de administración contigua al laboratorio (o medio de traslado seguro blindado)", como: "Revise el plano o el contenedor de traslado.", fuentes: [ns("§2.1.1 c"), { norma: "NS06", ref: "Anexo C V" }] },
  { id: "a_paso", dependencia: "paso", frecuencia: "anual", bloquea: false, texto: "Zona de paso bidireccional, demarcada en el piso, con lavamanos y receptáculo", como: "Inspeccione la demarcación y el equipamiento.", fuentes: [ns("§2.1.1 f"), ns("§2.1.2.2")] },
  { id: "a_espera", dependencia: "espera", frecuencia: "anual", bloquea: false, texto: "Sala de espera exclusiva para pacientes inyectados", como: "Confirme que no se mezcla con público ni acompañantes.", fuentes: [ns("§2.1.1 e")] },
  { id: "a_banos", dependencia: "bano_pacientes", frecuencia: "anual", bloquea: false, texto: "Baño exclusivo para pacientes inyectados y baño exclusivo para el personal", como: "Revise la señalización de uso exclusivo.", fuentes: [ns("§2.1.1 g‑h")] },
  { id: "a_bano_personal", dependencia: "bano_personal", frecuencia: "anual", bloquea: false, texto: "Baño del personal separado del de pacientes", como: "Confirme la separación física.", fuentes: [ns("§2.1.1 h")] },
  { id: "a_imagenes", dependencia: "imagenes", frecuencia: "anual", bloquea: false, texto: "Área de equipos de imágenes definida y blindada según memoria de cálculo", como: "Contraste con la memoria de cálculo.", fuentes: [ns("§2.1.1 i"), ns("§2.2.1 c‑v")] },
  { id: "a_hosp_colindancia", dependencia: "hospitalizacion", frecuencia: "anual", bloquea: false, texto: "Habitación no colindante con maternidad ni pediatría", como: "Revise los recintos vecinos en el plano de ubicación.", fuentes: [ns("§2.1.2.3 a")] },
  { id: "a_hosp_un_paciente", dependencia: "hospitalizacion", frecuencia: "anual", bloquea: false, texto: "Un paciente por habitación y antesala de ingreso", como: "Confirme la capacidad y la antesala.", fuentes: [ns("§2.1.2.3 b‑c")] },
  { id: "a_bodega_ubicacion", dependencia: "desechos", frecuencia: "anual", bloquea: false, texto: "Bodega distante de zonas de alta afluencia, con acceso independiente y unión piso‑muro redondeada", como: "Inspeccione la ubicación y las terminaciones.", fuentes: [ns("§2.1.2.4 a, d")] },
  { id: "a_bodega_refrigeracion", dependencia: "desechos", frecuencia: "anual", bloquea: false, texto: "Extracción o refrigeración si se almacenan desechos orgánicos", como: "Marque «No aplica» si no se almacenan desechos orgánicos.", fuentes: [ns("§2.1.2.4 e")] },
  { id: "a_flujos", dependencia: "laboratorio", frecuencia: "anual", bloquea: true, texto: "Flujo del material radiactivo independiente del flujo de público y áreas POE separadas del público", como: "Recorra la ruta del bulto desde el ingreso al hospital hasta el laboratorio.", fuentes: [ns("§1.3.5.7"), ns("§1.3.5.8"), ns("§2.3.2 a‑iii")] },
  { id: "a_barreras", dependencia: "recepcion", frecuencia: "anual", bloquea: false, texto: "Barreras físicas y señales que limitan el acceso del público", como: "Revise puertas, controles de acceso y señalética.", fuentes: [ns("§1.3.5.1")] },
  { id: "a_respaldo", dependencia: "aire", frecuencia: "anual", bloquea: false, texto: "Respaldo eléctrico para los sistemas críticos de seguridad (extracción, alarmas, control de acceso)", como: "Simule corte de red o revise la prueba del grupo electrógeno.", fuentes: [ns("§1.3.5.9")] },
  { id: "a_incendio", dependencia: "laboratorio", frecuencia: "anual", bloquea: false, texto: "Sistema de detección y extinción de incendios vigente", como: "Revise la certificación de detectores y extintores.", fuentes: [ns("§1.3.5.10")] },
];

export type EstadoItem = "conforme" | "no_conforme" | "no_aplica";
const ORDEN: Record<Frecuencia, number> = { diaria: 0, mensual: 1, anual: 2 };

/** Ítems de una verificación: la anual incluye la mensual y la diaria. */
export function itemsPara(f: Frecuencia): ItemVerificacion[] {
  return ITEMS_VERIFICACION.filter((i) => ORDEN[i.frecuencia] <= ORDEN[f]);
}

export interface ResultadoVerificacion { noConformes: ItemVerificacion[]; bloqueantes: ItemVerificacion[]; pendientes: ItemVerificacion[]; aptoParaOperar: boolean }

export function evaluarVerificacion(f: Frecuencia, r: Record<string, EstadoItem | undefined>): ResultadoVerificacion {
  const items = itemsPara(f);
  const noConformes = items.filter((i) => r[i.id] === "no_conforme");
  const pendientes = items.filter((i) => !r[i.id]);
  const bloqueantes = noConformes.filter((i) => i.bloquea);
  return { noConformes, bloqueantes, pendientes, aptoParaOperar: !bloqueantes.length && !pendientes.some((i) => i.bloquea) };
}

/** Estado de cada dependencia del plano según la última verificación. */
export function estadoDependencias(r: Record<string, EstadoItem | undefined>): Record<string, "ok" | "falla" | "bloquea" | "sin_dato"> {
  const out: Record<string, "ok" | "falla" | "bloquea" | "sin_dato"> = {};
  for (const d of DEPENDENCIAS) {
    const items = ITEMS_VERIFICACION.filter((i) => i.dependencia === d.id && r[i.id]);
    if (!items.length) { out[d.id] = "sin_dato"; continue; }
    const nc = items.filter((i) => r[i.id] === "no_conforme");
    out[d.id] = nc.some((i) => i.bloquea) ? "bloquea" : nc.length ? "falla" : "ok";
  }
  return out;
}

/** Una verificación diaria del viernes cubre sábado y domingo. */
export function verificacionVigente(f: Frecuencia, ultima: string | null, hoy: string): boolean {
  if (!ultima) return false;
  const d = diasEntre(ultima, hoy);
  if (d < 0) return true;
  if (f === "diaria") {
    const dow = new Date(hoy + "T12:00:00Z").getUTCDay();
    return d <= (dow === 0 ? 2 : dow === 6 ? 1 : 0);
  }
  return d <= FRECUENCIAS.find((x) => x.value === f)!.dias;
}

// ───────────────────────────── Levantamiento a 30 cm (§2.3.4 f‑ii) ─────────────────────────────

export type Poblacion = "poe" | "publico";
export interface Medicion30 { dependencia: string; punto: string; poblacion: Poblacion; tasaUsvH: number; fondoUsvH?: number; ocupacion: number; horasSemana: number }
export interface EvaluacionMedicion { netaUsvH: number; anualMsv: number; limiteMsv: number; fraccion: number; semaforo: Semaforo; cumple: boolean }

/** Semanas de trabajo por año (mismo criterio que NS‑02.0 §6). */
export const SEMANAS_ANIO = 50;

/**
 * Dosis anual estimada en un punto: (Ḣ − fondo) · horas con fuente presente por semana · T · 50,
 * contra el límite de dosis de diseño (5 mSv POE / 1 mSv público, §1.3.6).
 */
export function evaluarMedicion30(m: Medicion30): EvaluacionMedicion {
  const netaUsvH = Math.max(0, (m.tasaUsvH || 0) - (m.fondoUsvH || 0));
  const T = Math.min(1, Math.max(0, m.ocupacion || 0));
  const h = Math.max(0, m.horasSemana || 0);
  const anualMsv = (netaUsvH * h * T * SEMANAS_ANIO) / 1000;
  const limiteMsv = m.poblacion === "poe" ? LIMITES_DISENO.poe.cuerpo : LIMITES_DISENO.publico.cuerpo;
  const fraccion = anualMsv / limiteMsv;
  const cumple = fraccion <= 1;
  return { netaUsvH, anualMsv, limiteMsv, fraccion, cumple, semaforo: !cumple ? "rojo" : fraccion > 0.5 ? "amarillo" : "verde" };
}

// ───────────────────────────── Egreso de pacientes con I‑131 (§2.3.2 d iii–v) ─────────────────────────────

export const I131 = {
  tMedioDias: 8.0252,
  /** OIEA SRS 63 Anexo II, Tabla II‑2: 1,2 GBq ↔ 0,07 mSv/h a 1 m (paciente, con autoatenuación). */
  tasaPorMBq_uSvh: 70 / 1200,
  /** OIEA SRS 63 Anexo II, Tabla II‑1: actividad que produce 5 mSv / 1 mSv a la persona más expuesta. */
  mbqPara5mSv: 1200,
  mbqPara1mSv: 240,
};
/** Restricciones de dosis por evento (§2.3.2 d‑iii). */
export const RESTRICCION_EGRESO = { cuidador: 5, publico: 1 } as const;
/** Factor de ocupación de la persona más expuesta a 1 m (US NRC RG 8.39, base de SRS 63 Tabla II‑1). */
export const OCUPACION_REFERENCIA = 0.25;

/**
 * Factor de distancia respecto de 1 m. Bajo 3 m el inverso del cuadrado no es
 * fiable y se usa D = D₁·x^‑1,5 (SRS 63 Anexo II‑1); desde 3 m, inverso del cuadrado.
 */
export function factorDistancia(m: number): number {
  if (!(m > 0)) return NaN;
  return m < 3 ? Math.pow(m, -1.5) : Math.pow(3, -1.5) * Math.pow(3 / m, 2);
}

/** Lleva una tasa medida a x metros a su valor equivalente a 1 m. */
export const tasaA1m = (tasaUsvH: number, distanciaM: number) => tasaUsvH / factorDistancia(distanciaM);

/** Período efectivo (h) a partir de dos lecturas a la misma distancia. Nunca mayor que el físico. */
export function periodoEfectivoHoras(t1: { horas: number; tasa: number }, t2: { horas: number; tasa: number }): number | null {
  const dt = t2.horas - t1.horas;
  if (!(dt > 0) || !(t1.tasa > 0) || !(t2.tasa > 0) || t2.tasa >= t1.tasa) return null;
  const tef = (Math.LN2 * dt) / Math.log(t1.tasa / t2.tasa);
  return Math.min(tef, I131.tMedioDias * 24);
}

export interface EscenarioEgreso { distanciaM: number; ocupacion: number }
export interface EntradaEgreso {
  actividadAdministradaMBq: number;
  /** Tasa medida al alta y distancia de la medición. */
  tasaMedidaUsvH: number; distanciaMedicionM: number;
  /** Tasa a 1 m inmediatamente tras la administración (opcional; SRS 63 A_R = A₀·D/D₀). */
  tasaInicial1mUsvH?: number | null;
  /** Período efectivo (h) si se dispone de lecturas seriadas; si no, el físico (conservador). */
  periodoEfectivoH?: number | null;
  cuidador?: EscenarioEgreso; publico?: EscenarioEgreso;
}
export interface ResultadoGrupo { dosisMsv: number; restriccionMsv: number; cumple: boolean; diasRestriccion: number }
export interface ResultadoEgreso {
  tasa1mUsvH: number; retenidaMBq: number; metodoRetenida: "medicion_inicial" | "tasa_srs63";
  periodoH: number; periodoFisico: boolean;
  cuidador: ResultadoGrupo; publico: ResultadoGrupo;
  tabla: { cumple5: boolean; cumple1: boolean };
  egresoAutorizable: boolean; texto: string;
}

/**
 * Dosis integrada a una persona: D∞ = Ḋ(1 m) · f(r) · E · τ, con τ = T½ef / ln 2.
 * Con T½ físico y E = 0,25 a 1 m reproduce la Tabla II‑2 de SRS 63
 * (0,07 mSv/h → ≈ 5 mSv). Días de restricción para bajar a la restricción:
 * t = τ · ln(D∞ / restricción) (lo que queda tras t días es D∞·e^(−t/τ)).
 */
export function evaluarEgresoI131(e: EntradaEgreso): ResultadoEgreso {
  const tasa1m = tasaA1m(e.tasaMedidaUsvH, e.distanciaMedicionM);
  const periodoFisico = !(e.periodoEfectivoH && e.periodoEfectivoH > 0);
  const periodoH = periodoFisico ? I131.tMedioDias * 24 : Math.min(e.periodoEfectivoH!, I131.tMedioDias * 24);
  const tau = periodoH / Math.LN2;
  const usaInicial = !!(e.tasaInicial1mUsvH && e.tasaInicial1mUsvH > 0 && e.actividadAdministradaMBq > 0);
  const retenidaMBq = usaInicial ? (e.actividadAdministradaMBq * tasa1m) / e.tasaInicial1mUsvH! : tasa1m / I131.tasaPorMBq_uSvh;
  const grupo = (s: EscenarioEgreso, restriccionMsv: number): ResultadoGrupo => {
    const dosisMsv = (tasa1m * factorDistancia(s.distanciaM) * s.ocupacion * tau) / 1000;
    const cumple = dosisMsv <= restriccionMsv;
    const diasRestriccion = cumple ? 0 : Math.ceil((tau * Math.log(dosisMsv / restriccionMsv)) / 24);
    return { dosisMsv, restriccionMsv, cumple, diasRestriccion };
  };
  const cuidador = grupo(e.cuidador ?? { distanciaM: 1, ocupacion: OCUPACION_REFERENCIA }, RESTRICCION_EGRESO.cuidador);
  const publico = grupo(e.publico ?? { distanciaM: 1, ocupacion: OCUPACION_REFERENCIA }, RESTRICCION_EGRESO.publico);
  const tabla = { cumple5: retenidaMBq <= I131.mbqPara5mSv, cumple1: retenidaMBq <= I131.mbqPara1mSv };
  const egresoAutorizable = cuidador.cumple;
  const f2 = (v: number) => v.toLocaleString("es-CL", { maximumFractionDigits: 2 });
  const texto = !Number.isFinite(cuidador.dosisMsv)
    ? "Faltan datos para calcular."
    : !egresoAutorizable
      ? `No egresar: el cuidador recibiría ${f2(cuidador.dosisMsv)} mSv, sobre la restricción de 5 mSv por evento. Mantenga el aislamiento y vuelva a medir.`
      : publico.cumple
        ? `Egreso autorizable sin restricciones adicionales: cuidador ${f2(cuidador.dosisMsv)} mSv (≤ 5) y público ${f2(publico.dosisMsv)} mSv (≤ 1).`
        : `Egreso autorizable con instrucciones: cuidador ${f2(cuidador.dosisMsv)} mSv (≤ 5). Para que el público no supere 1 mSv, el paciente debe evitar el contacto cercano con terceros durante ${publico.diasRestriccion} día(s).`;
  return { tasa1mUsvH: tasa1m, retenidaMBq, metodoRetenida: usaInicial ? "medicion_inicial" : "tasa_srs63", periodoH, periodoFisico, cuidador, publico, tabla, egresoAutorizable, texto };
}

/** Instrucciones al paciente durante y después del aislamiento (§2.3.2 d‑iv; SRS 63 §4; ICRP 94). */
export function instruccionesPaciente(diasPublico: number, diasCuidador: number): string[] {
  const d = Math.max(diasPublico, 1);
  return [
    `Durante ${d} día(s): duerma solo y mantenga al menos 1 m de distancia de otras personas; evite lugares concurridos y el transporte público por trayectos largos.`,
    `Durante ${Math.max(d, 7)} día(s): evite el contacto cercano con embarazadas y niños menores de edad.`,
    diasCuidador > 0 ? `El cuidador debe limitar el contacto cercano durante ${diasCuidador} día(s) adicional(es).` : "El cuidador puede asistir al paciente manteniendo distancia cuando sea posible.",
    "Use un baño propio si es posible, descargue el inodoro dos veces y lávese bien las manos.",
    "Lave su ropa y utensilios por separado durante la primera semana.",
    "Suspenda la lactancia. Evite el embarazo según la indicación del médico tratante.",
    "Lleve consigo el certificado de tratamiento con I‑131 (controles en aeropuertos o fronteras).",
  ];
}

// ───────────────────────────── Recepción de bultos (§2.3.2 a) e inventario ─────────────────────────────

/** Semiperíodos físicos (días) para el decaimiento del inventario. */
export const T_MEDIO_DIAS: Record<string, number> = {
  "I-131": 8.0252, "Mo-99": 2.7479, "Tc-99m": 0.25025, "F-18": 0.07582, "Ga-68": 0.04695, "Ge-68": 270.95, "Lu-177": 6.647,
  "Y-90": 2.6684, "Ra-223": 11.43, "Sm-153": 1.9285, "I-123": 0.5493, "I-125": 59.4, "Tl-201": 3.0421, "Ga-67": 3.2617,
  "In-111": 2.8047, "Sr-89": 50.56, "Cr-51": 27.704, "Co-57": 271.74, "Cs-137": 10990, "Ba-133": 3848.7, "P-32": 14.268, "Ho-166": 1.1171,
};

export function decaer(actividad: number, nuclido: string, horas: number): number {
  const t = T_MEDIO_DIAS[normalizarNuclido(nuclido)];
  if (!t || !Number.isFinite(horas)) return actividad;
  return actividad * Math.exp((-Math.LN2 * horas) / (t * 24));
}

/** Tolerancia local para aceptar la actividad recibida frente a la declarada (igual a la exactitud del activímetro, Anexo QA 08). */
export const TOLERANCIA_RECEPCION_PCT = 10;
/** Contaminación removible máxima en la superficie externa del bulto, emisores beta/gamma (OIEA SSR‑6 §508). */
export const FROTIS_MAX_BQCM2 = 4;

/**
 * Conversión de la lectura del monitor de contaminación (CPS) a actividad superficial,
 * ISO 7503‑1: A_s = (R − R_B) / (ε · W). Valores por defecto iguales al resto de RPMS
 * (vigilancia de contaminación, alta de habitación, residuos): ε = 15 %, W = 15 cm²,
 * es decir Bq/cm² = (CPS − fondo) × (100/15) / 15.
 */
export const FROTIS_DEFECTO = { eficienciaPct: 15, areaCm2: 15 } as const;

/** Promedia una o varias lecturas escritas en una celda ("8 9 7,5"; coma = decimal). */
export function promedioLecturas(texto: string | number | null | undefined): { media: number; n: number } | null {
  if (texto == null) return null;
  if (typeof texto === "number") return Number.isFinite(texto) && texto >= 0 ? { media: texto, n: 1 } : null;
  const v = texto.split(/[\s;/]+/).map((x) => x.trim().replace(",", ".")).filter(Boolean).map(Number);
  if (!v.length || v.some((x) => !Number.isFinite(x) || x < 0)) return null;
  return { media: v.reduce((a, b) => a + b, 0) / v.length, n: v.length };
}

export interface LecturaFrotis { cps: number | null; fondoCps?: number | null; eficienciaPct?: number | null; areaCm2?: number | null }
export interface ResultadoFrotis { bqCm2: number; netoCps: number; eficienciaPct: number; areaCm2: number }

export function frotisDesdeCps(l: LecturaFrotis): ResultadoFrotis | null {
  if (l.cps == null || !Number.isFinite(l.cps) || l.cps < 0) return null;
  const eficienciaPct = l.eficienciaPct && l.eficienciaPct > 0 && l.eficienciaPct <= 100 ? l.eficienciaPct : FROTIS_DEFECTO.eficienciaPct;
  const areaCm2 = l.areaCm2 && l.areaCm2 > 0 ? l.areaCm2 : FROTIS_DEFECTO.areaCm2;
  const netoCps = Math.max(0, l.cps - (l.fondoCps && l.fondoCps > 0 ? l.fondoCps : 0));
  return { bqCm2: netoCps / ((eficienciaPct / 100) * areaCm2), netoCps, eficienciaPct, areaCm2 };
}

export interface EntradaRecepcion {
  nuclido: string; actividadDeclarada: number; fechaCalibracion: string | null; actividadMedida: number | null; fechaMedicion: string | null;
  limiteAutorizado?: number | null; integridad: boolean; frotisBqCm2?: number | null; contactoUsvH?: number | null; unMetroUsvH?: number | null;
}
export interface EvaluacionRecepcion {
  esperada: number | null; desviacionPct: number | null; dentroTolerancia: boolean | null; superaLimite: boolean;
  frotisOk: boolean | null; it: number | null; categoria: "I-BLANCA" | "II-AMARILLA" | "III-AMARILLA" | "Fuera de rango" | null;
  aceptable: boolean; observaciones: string[];
}

export function evaluarRecepcion(e: EntradaRecepcion): EvaluacionRecepcion {
  const obs: string[] = [];
  let esperada: number | null = null, desviacionPct: number | null = null, dentro: boolean | null = null;
  if (e.actividadDeclarada > 0 && e.fechaCalibracion && e.fechaMedicion) {
    const h = (Date.parse(e.fechaMedicion) - Date.parse(e.fechaCalibracion)) / 3600000;
    esperada = decaer(e.actividadDeclarada, e.nuclido, h);
    if (e.actividadMedida != null && e.actividadMedida > 0 && esperada > 0) {
      desviacionPct = ((e.actividadMedida - esperada) / esperada) * 100;
      dentro = Math.abs(desviacionPct) <= TOLERANCIA_RECEPCION_PCT;
      if (!dentro) obs.push(`La actividad medida difiere ${desviacionPct.toFixed(1)} % de la declarada corregida por decaimiento (tolerancia ±${TOLERANCIA_RECEPCION_PCT} %): verifique el activímetro y avise al proveedor.`);
    }
  }
  const actual = e.actividadMedida ?? esperada ?? e.actividadDeclarada;
  const superaLimite = !!(e.limiteAutorizado && actual > e.limiteAutorizado);
  if (superaLimite) obs.push("La actividad supera el máximo autorizado para la instalación (§2.3.2 a‑i): no se puede recibir sin autorización de CCHEN.");
  if (!e.integridad) obs.push("Contención o blindaje dañado: aplique el procedimiento de bulto dañado, aísle y mida contaminación (§2.3.2 a‑iv).");
  const frotisOk = e.frotisBqCm2 == null ? null : e.frotisBqCm2 <= FROTIS_MAX_BQCM2;
  if (frotisOk === false) obs.push(`Contaminación removible del bulto sobre ${FROTIS_MAX_BQCM2} Bq/cm² (SSR‑6 §508): descontamine y notifique al remitente.`);
  // IT = mSv/h a 1 m × 100 (= µSv/h ÷ 10); ≤ 0,05 se considera cero, si no se redondea al décimo superior (SSR‑6 §523).
  const itBruto = e.unMetroUsvH == null ? null : e.unMetroUsvH / 10;
  const it = itBruto == null ? null : itBruto <= 0.05 ? 0 : Math.ceil(itBruto * 10 - 1e-9) / 10;
  let categoria: EvaluacionRecepcion["categoria"] = null;
  if (it != null || e.contactoUsvH != null) {
    const pIt = it == null ? 0 : it <= 0.05 ? 0 : it <= 1 ? 1 : it <= 10 ? 2 : 3;
    const s = e.contactoUsvH;
    const pS = s == null ? 0 : s <= 5 ? 0 : s <= 500 ? 1 : s <= 2000 ? 2 : 3;
    categoria = (["I-BLANCA", "II-AMARILLA", "III-AMARILLA", "Fuera de rango"] as const)[Math.max(pIt, pS)]!;
  }
  return { esperada, desviacionPct, dentroTolerancia: dentro, superaLimite, frotisOk, it, categoria, observaciones: obs,
    aceptable: e.integridad && !superaLimite && frotisOk !== false && dentro !== false };
}

// ───────────────────────────── Matriz de requisitos ─────────────────────────────

export type Area =
  | "Titular y autorizaciones" | "Diseño de la instalación" | "Documentos para CCHEN" | "Personal"
  | "Procedimientos operacionales" | "Sistemas y equipos" | "Seguridad radiológica" | "Contaminación" | "Registros";

export const AREAS: { id: Area; clausula: string }[] = [
  { id: "Titular y autorizaciones", clausula: "§1.3.1, §1.3.3, §1.3.4" },
  { id: "Diseño de la instalación", clausula: "§1.3.5, §1.3.6, §2.1" },
  { id: "Documentos para CCHEN", clausula: "§2.2" },
  { id: "Personal", clausula: "§2.3.1, Anexo D" },
  { id: "Procedimientos operacionales", clausula: "§2.3.2" },
  { id: "Sistemas y equipos", clausula: "§2.3.3" },
  { id: "Seguridad radiológica", clausula: "§2.3.4, Anexo C" },
  { id: "Contaminación", clausula: "§2.3.5, Anexo B" },
  { id: "Registros", clausula: "§2.3.6" },
];

export type AutoId =
  | "autorizacion" | "operadores" | "desempeno" | "capacitacion" | "dosimetria" | "limites" | "diseno_dosis"
  | "verif_diaria" | "verif_mensual" | "verif_anual" | "levantamiento30" | "recepcion" | "inventario" | "egreso" | "residuos"
  | "activimetro" | "detectores" | "vigilancia_superficie" | "contaminacion_personal" | "dosimetria_interna" | "epp" | "simulacro"
  | "alta_habitacion" | "blindaje" | "incidentes";

export interface Enlace { href: string; label: string }
export interface Requisito {
  id: string; area: Area; texto: string; fuentes: Fuente[];
  /** Dónde se gestiona en RPMS (para enlazar y no duplicar). */
  donde?: Enlace[];
  auto?: AutoId;
  revisionMeses?: number;
  /** Requisito que solo aplica en una etapa (p. ej. cierre). */
  condicional?: string;
}

const L = {
  ns06: { href: "/nuclear-medicine/ns06", label: "Cumplimiento NS‑06.0" },
  inst: { href: "/nuclear-medicine/ns06/instalacion", label: "Instalación y verificación" },
  rec: { href: "/nuclear-medicine/ns06/recepcion", label: "Recepción e inventario" },
  egr: { href: "/nuclear-medicine/ns06/egreso", label: "Egreso I‑131" },
  equipos: { href: "/equipment", label: "Equipos y autorizaciones (CCHEN)" },
  workers: { href: "/workers", label: "Trabajadores POE" },
  aut: { href: "/encargado-pr", label: "Portal Encargado PR (autorizaciones)" },
  training: { href: "/training", label: "Capacitación" },
  dosim: { href: "/dosimetry/quarterly", label: "Dosimetría trimestral" },
  hist: { href: "/dosimetry/worker-history", label: "Historial de dosis" },
  interna: { href: "/internal-dosimetry", label: "Dosimetría interna" },
  epp: { href: "/ppe-radiation", label: "EPP radiológico" },
  act: { href: "/quality-control/activimetro", label: "Control de calidad del activímetro" },
  qc: { href: "/quality-control", label: "Control de calidad TECDOC‑602" },
  instr: { href: "/instruments", label: "Instrumentos y calibraciones" },
  cont: { href: "/contamination", label: "Vigilancia de área (contaminación)" },
  limites: { href: "/contamination/limits", label: "Límites por radionúclido" },
  pcont: { href: "/personal-contamination", label: "Contaminación personal" },
  salas: { href: "/room-clearance", label: "Liberación de salas" },
  alta: { href: "/room-release", label: "Alta de habitación I‑131" },
  i131: { href: "/i131", label: "Terapia I‑131" },
  res: { href: "/residuos", label: "Residuos radiactivos" },
  bod: { href: "/residuos/bodega", label: "Bodega de residuos" },
  trans: { href: "/transport", label: "Transporte" },
  blind: { href: "/blindaje", label: "Blindaje y diseño" },
  emer: { href: "/emergency", label: "Plan de emergencia" },
  sim: { href: "/emergency-drills", label: "Simulacros" },
  inc: { href: "/nuclear-medicine/incidents", label: "Incidentes MN" },
  derr: { href: "/spills", label: "Derrames" },
  insp: { href: "/cchen-inspections", label: "Inspecciones CCHEN" },
  com: { href: "/cchen-communications", label: "Comunicaciones CCHEN" },
  docs: { href: "/documents", label: "Documentos" },
  proc: { href: "/procedures", label: "Procedimientos" },
  zonas: { href: "/classified-zones", label: "Zonas clasificadas" },
  acceso: { href: "/zone-access", label: "Control de acceso a zonas" },
  ord: { href: "/ordenamiento", label: "Ordenamiento N y R" },
  mant: { href: "/instruments/maintenances", label: "Mantenciones" },
  dec: { href: "/nuclear-medicine/decaimiento", label: "Calculadora de decaimiento" },
  publico: { href: "/public-dose", label: "Dosis al público" },
};

export const REQUISITOS: Requisito[] = [
  // Titular y autorizaciones
  { id: "aut_instalacion", area: "Titular y autorizaciones", texto: "Autorización de operación CCHEN de la instalación vigente y condiciones cumplidas", fuentes: [ns("Intro 1–2"), ns("§1.3.1.1"), ns("§1.3.4.2"), { norma: "DS133", ref: "" }], donde: [L.equipos], auto: "autorizacion" },
  { id: "aut_visible", area: "Titular y autorizaciones", texto: "Autorización exhibida en lugar visible a la entrada de la instalación", fuentes: [ns("§1.3.4.1")], donde: [L.inst] },
  { id: "modificaciones", area: "Titular y autorizaciones", texto: "Cambios de estructura, flujo de material, carga de trabajo o inventario notificados y autorizados por CCHEN", fuentes: [ns("Intro 6"), ns("§1.3.1.8")], donde: [L.com] },
  { id: "notificacion_24h", area: "Titular y autorizaciones", texto: "Incidentes, accidentes y anomalías informados a CCHEN en máximo 24 horas", fuentes: [ns("§1.3.1.9")], donde: [L.inc, L.derr], auto: "incidentes" },
  { id: "evaluacion_seguridad", area: "Titular y autorizaciones", texto: "Evaluación de seguridad de la instalación desarrollada y actualizada", fuentes: [ns("§1.3.1.11"), ns("§1.3.5.2")], donde: [L.docs], revisionMeses: 36 },
  { id: "fuentes_autorizadas", area: "Titular y autorizaciones", texto: "Adquisición, uso, transferencia y transporte de material radiactivo solo con autorización (DS 12/1985)", fuentes: [ns("§1.3.3.1–1.3.3.5"), { norma: "DS12", ref: "" }], donde: [L.rec, L.trans] },
  { id: "alcance", area: "Titular y autorizaciones", texto: "Instalación dentro del alcance: almacena o manipula radionúclidos de los grupos 1 o 2 del Anexo A", fuentes: [ns("Alcance a–b"), ns("Anexo A")], donde: [{ href: "/radionuclides", label: "Catálogo de radionúclidos" }] },

  // Diseño
  { id: "dependencias", area: "Diseño de la instalación", texto: "Recintos exigidos (recepción, laboratorio, administración, bodega de desechos, espera, zona de paso, baños, imágenes, hospitalización, aseo, gestión del aire)", fuentes: [ns("§2.1.1 a–l")], donde: [L.inst], auto: "verif_anual" },
  { id: "laboratorio_diseno", area: "Diseño de la instalación", texto: "Laboratorio con módulo blindado y visor plomado, lavatorio de área sucia y ventanilla bidireccional", fuentes: [ns("§2.1.2.1 a–d")], donde: [L.inst] },
  { id: "aire", area: "Diseño de la instalación", texto: "Gestión del aire con carbón activado, presión negativa, flujo direccional, alarma, descarga independiente sin recirculación y toma de muestra", fuentes: [ns("§2.1.1 l"), ns("§2.1.2.1 e i–viii")], donde: [L.inst] },
  { id: "hospitalizacion", area: "Diseño de la instalación", texto: "Habitación I‑131: no colindante con maternidad o pediatría, 1 paciente, antesala, visualización y comunicación, botón de emergencia y control de acceso", fuentes: [ns("§2.1.2.3 a–e")], donde: [L.inst, L.alta] },
  { id: "bodega", area: "Diseño de la instalación", texto: "Bodega de desechos distante, con acceso independiente y controlado, mobiliario, superficies lisas y unión piso‑muro redondeada", fuentes: [ns("§2.1.2.4 a–e")], donde: [L.inst, L.bod] },
  { id: "seguridad_diseno", area: "Diseño de la instalación", texto: "Sistemas de seguridad con redundancia, fallo seguro y fiabilidad adecuada; respaldo eléctrico; detección y extinción de incendios", fuentes: [ns("§1.3.5.3–1.3.5.5"), ns("§1.3.5.9–1.3.5.10")], donde: [L.inst] },
  { id: "flujos", area: "Diseño de la instalación", texto: "Flujo de material radiactivo independiente del público; áreas delimitadas y señalizadas; separación POE/público", fuentes: [ns("§1.3.5.1"), ns("§1.3.5.6–1.3.5.8")], donde: [L.inst, L.zonas] },
  { id: "blindaje_diseno", area: "Diseño de la instalación", texto: "Memoria de cálculo de blindaje con límites de diseño 5 / 125 / 5 mSv (POE) y 1 mSv (público, externa + interna)", fuentes: [ns("§1.3.6"), ns("§2.2.1 c v–vi")], donde: [L.blind], auto: "blindaje" },
  { id: "levantamiento30", area: "Diseño de la instalación", texto: "Tasa de dosis medida a 30 cm de las estructuras compatible con los límites de diseño", fuentes: [ns("§2.3.4 f‑ii"), ns("§1.3.6")], donde: [L.inst], auto: "levantamiento30" },
  { id: "paciente_colindante", area: "Diseño de la instalación", texto: "Dosis a pacientes por pacientes colindantes ≤ 1 mSv por estadía", fuentes: [ns("§1.3.6 (1.3.5.2)"), ns("§2.1.2.3 b")], donde: [L.blind] },

  // Documentos CCHEN
  { id: "manual_operacion", area: "Documentos para CCHEN", texto: "Manual de operación y mantenimiento: flujos, procedimientos con responsables, uso del activímetro y medidas de PR según REX 034/2017", fuentes: [ns("§2.2.2 a i–iv"), { norma: "MPRO", ref: "" }], donde: [L.docs, L.proc], revisionMeses: 36 },
  { id: "plan_emergencia", area: "Documentos para CCHEN", texto: "Plan de emergencia: emergencias postuladas, organización, equipos y comunicaciones, registros e informes", fuentes: [ns("Intro 4"), ns("§2.2.2 b i–iv")], donde: [L.emer], revisionMeses: 12 },
  { id: "informe_seguridad", area: "Documentos para CCHEN", texto: "Informe de seguridad: análisis de riesgo, sucesos iniciadores, pruebas de equipos y calibraciones, evaluación dosimétrica, dotación y no conformidades", fuentes: [ns("§2.2.2 c i–viii")], donde: [L.docs], revisionMeses: 36 },
  { id: "programa_pr", area: "Documentos para CCHEN", texto: "Programa de protección radiológica con el contenido del Anexo C (zonas, reglas locales, vigilancia, niveles de investigación, emergencias, capacitación, servicios)", fuentes: [ns("§1.3.2.2"), ns("Anexo C I–II")], donde: [{ href: "/radiation-program", label: "Programa de protección radiológica" }], revisionMeses: 24 },
  { id: "plan_cierre", area: "Documentos para CCHEN", texto: "Plan de cierre (fundamento, cronograma, procedimientos, levantamiento y retiro de material y señalética)", fuentes: [ns("§2.2.3 a–c")], condicional: "Solo ante un cierre temporal o definitivo" },

  // Personal
  { id: "operadores", area: "Personal", texto: "Dotación mínima: 2 operadores con autorización especial (diagnóstico y terapia)", fuentes: [ns("§2.3.1.1 a"), { norma: "REX015", ref: "" }], donde: [L.workers, L.aut], auto: "operadores" },
  { id: "opr", area: "Personal", texto: "Oficial de Protección Radiológica con autorización especial, dependencia directa del titular y designación formal con funciones y horas", fuentes: [ns("§2.3.1.1 b"), ns("§2.3.1.2"), ns("Anexo D 3")], donde: [L.aut] },
  { id: "desempeno", area: "Personal", texto: "Todo el personal expuesto con autorización de desempeño vigente (SEREMI de Salud, DS 133/1984 art. 3 y 16)", fuentes: [ns("§2.3.1.3"), ns("§1.3.1.4"), { norma: "DS133", ref: "art. 3, 16" }], donde: [L.workers, L.aut], auto: "desempeno" },
  { id: "capacitacion", area: "Personal", texto: "Capacitación al menos anual en procedimientos operativos y de seguridad radiológica (incluye simulacros)", fuentes: [ns("§2.3.1.4"), ns("§1.3.1.6")], donde: [L.training], auto: "capacitacion" },
  { id: "toma_conocimiento", area: "Personal", texto: "Toma de conocimiento del Manual de Protección Radiológica firmada por cada persona", fuentes: [ns("§2.3.6 a‑iv")], donde: [L.docs] },

  // Procedimientos operacionales
  { id: "recepcion", area: "Procedimientos operacionales", texto: "Recepción del bulto fuera de zona controlada por personal autorizado, verificación de actividad e integridad, vía de traslado definida", fuentes: [ns("§2.3.2 a i–v")], donde: [L.rec], auto: "recepcion" },
  { id: "inventario", area: "Procedimientos operacionales", texto: "Inventario actualizado del material radiactivo en el módulo blindado; medición por operador con autorización especial", fuentes: [ns("§2.3.2 b ii–iii"), ns("§2.3.6 a‑xi")], donde: [L.rec, L.dec], auto: "inventario" },
  { id: "manipulacion", area: "Procedimientos operacionales", texto: "Procedimiento de manipulación (elución, medición, marcación, fraccionamiento) y pruebas al equipamiento y la extracción antes de operar", fuentes: [ns("§2.3.2 b‑i"), ns("§2.3.2 c i–ii")], donde: [L.inst, L.proc], auto: "verif_diaria" },
  { id: "administracion", area: "Procedimientos operacionales", texto: "Procedimiento de traslado y administración diagnóstica y terapéutica con insumos y protección del personal", fuentes: [ns("§2.3.2 d i–ii"), ns("Anexo C V")], donde: [L.i131, L.proc] },
  { id: "egreso", area: "Procedimientos operacionales", texto: "Egreso de pacientes con I‑131: demostrar ≤ 1 mSv por evento al público y ≤ 5 mSv a cuidadores, con metodología, supuestos e instrucciones", fuentes: [ns("§2.3.2 d iii–v"), { norma: "SRS63", ref: "Anexo II" }], donde: [L.egr, L.i131], auto: "egreso" },
  { id: "residuos", area: "Procedimientos operacionales", texto: "Gestión de desechos: recolección, segregación, medición, embalaje, etiquetado, almacenamiento y dispensa registrados; sin dilución; retiro de símbolos", fuentes: [ns("§2.3.2 e a–g"), { norma: "FORO", ref: "" }], donde: [L.res, L.bod], auto: "residuos" },

  // Sistemas y equipos
  { id: "activimetro", area: "Sistemas y equipos", texto: "Activímetro con calibración vigente trazable y programa de control de calidad con fuentes patrón", fuentes: [ns("§2.3.3 a"), ns("§2.3.6 a‑xvi"), { norma: "TEC602", ref: "" }], donde: [L.act], auto: "activimetro" },
  { id: "detectores", area: "Sistemas y equipos", texto: "Detectores de radiación con calibración vigente en laboratorio trazable y apropiados a la energía", fuentes: [ns("§2.3.3 b"), ns("§2.3.6 a‑viii")], donde: [L.instr], auto: "detectores" },
  { id: "manipulacion_distancia", area: "Sistemas y equipos", texto: "Elementos para manipular a distancia y proteger al personal (pinzas, protectores, contenedores blindados)", fuentes: [ns("§2.3.3 c"), ns("Anexo C I‑11")], donde: [L.epp] },
  { id: "mantencion", area: "Sistemas y equipos", texto: "Mantención según pauta del fabricante de equipos, sistemas y componentes, documentada", fuentes: [ns("§2.3.3 d"), ns("§2.3.6 a‑xvii")], donde: [L.mant, L.qc] },

  // Seguridad radiológica
  { id: "dosimetria", area: "Seguridad radiológica", texto: "Dosimetría personal para todo el POE con período ≤ 3 meses (DS 3/1985 art. 5)", fuentes: [ns("§1.3.1.7"), ns("§1.3.2.4"), ns("§2.3.4 a"), { norma: "DS3", ref: "art. 5" }], donde: [L.dosim], auto: "dosimetria" },
  { id: "limites", area: "Seguridad radiológica", texto: "Dosis del POE bajo los límites primarios (20 mSv efectiva, 20 mSv cristalino, 500 mSv extremidades)", fuentes: [ns("§1.3.2.5"), ns("§1.3.2.8")], donde: [L.hist], auto: "limites" },
  { id: "diseno_dosis", area: "Seguridad radiológica", texto: "Dosis reales del POE dentro de los límites de diseño (5 mSv cuerpo, 125 mSv extremidad, 5 mSv cristalino)", fuentes: [ns("§1.3.6"), ns("§1.3.2.1")], donde: [L.hist], auto: "diseno_dosis" },
  { id: "interna", area: "Seguridad radiológica", texto: "Evaluación de incorporación de material radiactivo cuando aplique (ISO 16637)", fuentes: [ns("§2.3.4 b"), { norma: "ISO16637", ref: "" }], donde: [L.interna], auto: "dosimetria_interna" },
  { id: "epp", area: "Seguridad radiológica", texto: "Elementos de protección personal y dosímetros de lectura directa para el POE y el personal de labores anexas", fuentes: [ns("§1.3.2.3"), ns("§2.3.4 c–d")], donde: [L.epp], auto: "epp" },
  { id: "vigilancia_personal", area: "Seguridad radiológica", texto: "Monitoreo de manos, pies y vestuario antes de cada receso y salida de zona controlada", fuentes: [ns("§2.3.4 e"), ns("Anexo C II‑7")], donde: [L.pcont], auto: "contaminacion_personal" },
  { id: "vigilancia_area", area: "Seguridad radiológica", texto: "Monitoreo periódico de contaminación superficial en áreas de manipulación", fuentes: [ns("§2.3.4 f‑i"), ns("Anexo C II‑5")], donde: [L.cont], auto: "vigilancia_superficie" },
  { id: "publico", area: "Seguridad radiológica", texto: "Vigilancia radiológica del público (1 mSv/año)", fuentes: [ns("§1.3.1.5"), ns("§1.3.2.6")], donde: [L.publico] },
  { id: "emergencias", area: "Seguridad radiológica", texto: "Simulacro de emergencia del servicio en los últimos 12 meses", fuentes: [ns("§2.2.2 b"), ns("§2.3.6 a‑xv")], donde: [L.sim], auto: "simulacro" },
  { id: "ventilacion_proc", area: "Seguridad radiológica", texto: "Procedimientos del sistema de ventilación: criterio y recambio de filtros considerando el decaimiento", fuentes: [ns("Anexo C IV 1–2")], donde: [L.inst, L.proc] },

  // Contaminación
  { id: "niveles_referencia", area: "Contaminación", texto: "Niveles de referencia de contaminación superficial adoptados (Anexo B / ICRP 57) y medidas de control", fuentes: [ns("§2.3.5 a"), ns("Anexo B"), { norma: "ICRP57", ref: "" }], donde: [L.limites] },
  { id: "metodo_contaminacion", area: "Contaminación", texto: "Procedimiento de detección y cuantificación (ISO 7503: eficiencia, área, fondo)", fuentes: [ns("§2.3.5 b"), { norma: "ISO7503", ref: "" }], donde: [L.cont, L.salas] },
  { id: "trazabilidad", area: "Contaminación", texto: "Trazabilidad de las mediciones en personas, instalaciones y objetos frente a los niveles adoptados", fuentes: [ns("§2.3.5 c")], donde: [L.cont, L.alta], auto: "alta_habitacion" },

  // Registros
  { id: "reg_autorizaciones", area: "Registros", texto: "Autorizaciones de la instalación y del personal; actas, informes y oficios de CCHEN", fuentes: [ns("§2.3.6 a i, v")], donde: [L.equipos, L.insp] },
  { id: "reg_material", area: "Registros", texto: "Fuentes, ingreso y retiro de material radiactivo, inventario y control de salida de objetos de zona controlada", fuentes: [ns("§2.3.6 a ii, iii, xi, xiv")], donde: [L.rec, L.salas] },
  { id: "reg_acceso", area: "Registros", texto: "Ingreso y salida de POE (incluye mantención y aseo) y de público", fuentes: [ns("§2.3.6 a ix–x")], donde: [L.acceso] },
  { id: "reg_vigilancia", area: "Registros", texto: "Historial dosimétrico, vigilancia del personal y de áreas, capacitaciones y simulacros", fuentes: [ns("§2.3.6 a vi, xiii, xv")], donde: [L.dosim, L.cont, L.training] },
  { id: "reg_equipos", area: "Registros", texto: "Manuales de equipos; mantención, verificación y calibración; control de calidad del activímetro; intervenciones a estructuras y sistemas", fuentes: [ns("§2.3.6 a vii, viii, xvi, xvii")], donde: [L.instr, L.act] },
  { id: "reg_eventos", area: "Registros", texto: "Accidentes e incidentes radiológicos e informes de investigación", fuentes: [ns("§2.3.6 a xix–xx")], donde: [L.inc, L.derr] },
  { id: "reg_residuos", area: "Registros", texto: "Inventario y gestión de desechos radiactivos", fuentes: [ns("§2.3.6 a‑xii")], donde: [L.bod] },
  { id: "retencion", area: "Registros", texto: "Registros conservados y accesibles durante toda la vida útil de la instalación", fuentes: [ns("§2.3.6 b")], donde: [L.docs] },
];

export type EstadoRequisito = "cumple" | "parcial" | "no_cumple" | "no_aplica" | "sin_evaluar";

export function porcentajeCumplimiento(estados: EstadoRequisito[]): number | null {
  const aplican = estados.filter((e) => e !== "no_aplica" && e !== "sin_evaluar");
  if (!aplican.length) return null;
  return Math.round((aplican.reduce((s, e) => s + (e === "cumple" ? 1 : e === "parcial" ? 0.5 : 0), 0) / aplican.length) * 100);
}

/** Correcciones de citas erróneas encontradas en pantallas antiguas (para el informe de revisión). */
export const CITAS_CORREGIDAS: { pantalla: string; antes: string; ahora: string }[] = [
  { pantalla: "/users", antes: "NS‑06.0 §4 (OPR)", ahora: "NS‑06.0 §2.3.1.1 b y §2.3.1.2" },
  { pantalla: "/indicators", antes: "NS‑06.0 §8.4 (indicadores)", ahora: "NS‑06.0 no define indicadores; se cita GSG‑7 / Anexo C" },
  { pantalla: "/radionuclides", antes: "NS‑06.0 §5", ahora: "NS‑06.0 §2.3.2 d iii–v (egreso de pacientes)" },
  { pantalla: "/management-report", antes: "Ley 20.936 (Seguridad Nuclear)", ahora: "Ley 18.302 de Seguridad Nuclear" },
  { pantalla: "/annual-report", antes: "Comité: mínimo 4 anuales NS‑06.0", ahora: "Criterio local (NS‑06.0 no lo exige)" },
  { pantalla: "/radiation-program", antes: "Licencia CCHEN‑INS‑2019‑0847 (ficticia)", ahora: "Se quitó; la autorización real se registra en Equipos › CCHEN" },
];
