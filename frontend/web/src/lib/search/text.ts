/**
 * Normalización de texto para el buscador del RPMS.
 *
 * - Insensible a mayúsculas, tildes y diéresis ("Dosimetría" = "dosimetria").
 * - Une isótopos escritos de distintas formas ("I-131", "I 131", "131I" -> "i131").
 * - Reduce plurales simples del español ("dosímetros" -> "dosimetro").
 * - Expande sinónimos y siglas del dominio de protección radiológica.
 */

/** Quita tildes/diacríticos y pasa a minúsculas. */
export function fold(input: string | null | undefined): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

// Palabras vacías (no aportan a la búsqueda).
const STOPWORDS = new Set([
  "de", "del", "la", "las", "el", "los", "y", "o", "e", "u", "en", "a", "al", "por", "para", "con", "sin",
  "un", "una", "unos", "unas", "que", "se", "su", "sus", "lo", "le", "les", "es", "son", "como", "mas",
  "the", "of", "and", "to", "in", "for",
]);

/** Une la notación de isótopos: "I-131", "i 131", "131i", "Tc-99m", "99mTc", "F-18", "Lu 177". */
function joinIsotopes(s: string): string {
  return s
    // 131i / 99mtc / 18f -> i131 / tc99m / f18
    .replace(/\b(\d{1,3}m?)\s*-?\s*([a-z]{1,2})\b/g, (m, num: string, sym: string) =>
      ISOTOPE_SYMBOLS.has(sym) ? `${sym}${num}` : m,
    )
    // i-131 / i 131 / tc-99m -> i131 / tc99m
    .replace(/\b([a-z]{1,2})\s*-\s*(\d{1,3}m?)\b/g, "$1$2")
    .replace(/\b([a-z]{1,2})\s+(\d{1,3}m?)\b/g, (m, sym: string, num: string) =>
      ISOTOPE_SYMBOLS.has(sym) ? `${sym}${num}` : m,
    );
}

const ISOTOPE_SYMBOLS = new Set([
  "i", "tc", "f", "lu", "ga", "y", "ra", "sm", "sr", "co", "cs", "ir", "am", "ba", "mo", "tl", "in", "cr", "c", "n", "o", "ge", "na", "p", "h", "pb", "se", "kr", "xe", "rb", "zr", "cu", "u", "th", "pu", "k",
]);

/** Reduce plurales y variantes frecuentes del español a una forma común. */
export function stem(token: string): string {
  let t = token;
  if (t.length <= 3 || /\d/.test(t)) return t;
  if (t.endsWith("ciones")) return t.slice(0, -6) + "cion";
  if (t.endsWith("siones")) return t.slice(0, -6) + "sion";
  if (t.endsWith("ces") && t.length > 4) return t.slice(0, -3) + "z"; // luces -> luz
  if (/[aeiou][rlnd]es$/.test(t)) return t.slice(0, -2); // trabajadores -> trabajador, unidades -> unidad
  if (t.endsWith("s") && !t.endsWith("ss")) t = t.slice(0, -1);
  return t;
}

/** Texto plegado y con isótopos unificados (para comparar frases completas). */
export function normalize(input: string | null | undefined): string {
  return joinIsotopes(fold(input).replace(/[‐‑‒–—]/g, "-"))
    .replace(/[^a-z0-9ñ\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Divide en palabras normalizadas, sin palabras vacías. */
export function tokenize(input: string | null | undefined, opts: { keepStopwords?: boolean } = {}): string[] {
  const n = normalize(input);
  if (!n) return [];
  const out: string[] = [];
  for (const raw of n.split(/[\s-]+/)) {
    if (!raw) continue;
    if (!opts.keepStopwords && STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

/**
 * Grupos de sinónimos del dominio (ya normalizados y reducidos con `stem`).
 * Una palabra de la consulta coincide con cualquier otra de su grupo.
 */
const SYNONYM_GROUPS: string[][] = [
  ["dosimetria", "dosimetro", "dosis", "tld", "osl", "dosimetrico"],
  ["poe", "trabajador", "personal", "funcionario", "ocupacional", "expuesto"],
  ["i131", "yodo", "iodo", "radioyodo"],
  ["tc99m", "tecnecio"],
  ["f18", "fluor", "fdg"],
  ["lu177", "lutecio"],
  ["ga68", "galio"],
  ["mo99", "molibdeno", "generador"],
  ["linac", "acelerador", "cml"],
  ["radioterapia", "rt", "teleterapia", "sigr"],
  ["braquiterapia", "hdr", "ldr", "ir192", "co60"],
  ["blindaje", "barrera", "shielding", "bunker", "plomo"],
  ["residuo", "desecho", "waste", "basura", "decaimiento"],
  ["contaminacion", "frotis", "superficial", "wipe", "contaminado"],
  ["calibracion", "calibrado", "calibrar", "certificado"],
  ["mantencion", "mantenimiento", "mantencione", "preventiva", "correctiva"],
  ["control", "calidad", "qc", "qa", "cc"],
  ["activimetro", "curiometro", "calibrador"],
  ["gammacamara", "gamma", "camara", "spect"],
  ["petct", "pet", "tomografia", "positron"],
  ["epp", "ppe", "delantal", "plomado", "chaleco", "protector", "tiroide", "gafa"],
  ["cchen", "comision"],
  ["autorizacion", "licencia", "permiso", "resolucion", "habilitacion"],
  ["seremi", "salud", "minsal"],
  ["transporte", "envio", "bulto", "embalaje", "despacho", "traslado"],
  ["incidente", "evento", "accidente", "suceso", "falla"],
  ["derrame", "spill", "fuga"],
  ["emergencia", "contingencia", "simulacro"],
  ["capacitacion", "curso", "formacion", "entrenamiento", "training", "charla"],
  ["procedimiento", "protocolo", "instructivo"],
  ["documento", "archivo", "pdf", "biblioteca", "normativa", "norma"],
  ["embarazo", "embarazada", "gestacion", "lactancia", "gestante"],
  ["fuente", "sellada", "radiactiva", "radioactiva"],
  ["radionuclido", "isotopo", "radioisotopo", "nuclido"],
  ["equipo", "rayo", "rx", "tomografo", "scanner", "angiografo", "arco", "fluoroscopio", "mamografo"],
  ["informe", "reporte", "report", "resumen"],
  ["auditoria", "inspeccion", "fiscalizacion", "revision"],
  ["riesgo", "peligro", "amenaza"],
  ["instrumento", "detector", "monitor", "contador", "geiger", "survey"],
  ["tasa", "usv", "msv", "microsievert", "milisievert"],
  ["vencimiento", "vence", "expira", "caducidad", "vigencia"],
  ["alerta", "aviso", "notificacion", "alarma"],
  ["paciente", "enfermo"],
  ["sala", "habitacion", "pieza", "box", "recinto"],
  ["liberacion", "alta", "despeje", "clearance"],
  ["aislamiento", "hospitalizacion", "aislado"],
  ["alara", "optimizacion"],
  ["comite", "acta", "sesion"],
  ["capa", "noconformidad", "nc"],
  ["etiqueta", "rotulo", "label", "qr"],
  ["bodega", "almacen", "deposito", "almacenamiento"],
  ["publico", "poblacion"],
  ["zona", "area", "zonificacion", "clasificada"],
  ["dashboard", "panel", "tablero", "indicador", "kpi"],
];

const SYNONYMS = new Map<string, Set<string>>();
for (const group of SYNONYM_GROUPS) {
  const stemmed = group.map((w) => stem(w));
  for (const w of stemmed) {
    const set = SYNONYMS.get(w) ?? new Set<string>();
    for (const o of stemmed) if (o !== w) set.add(o);
    SYNONYMS.set(w, set);
  }
}

/** true si a y b son sinónimos del dominio. */
export function areSynonyms(a: string, b: string): boolean {
  return SYNONYMS.get(a)?.has(b) ?? false;
}

/** Sinónimos de una palabra (sin incluirla). */
export function synonymsOf(token: string): string[] {
  return Array.from(SYNONYMS.get(token) ?? []);
}

/** Cuerpo numérico de un RUN chileno (sin puntos, guion ni DV) para comparar. */
export function rutKey(input: string): string {
  const clean = String(input ?? "").replace(/[^0-9kK]/g, "").toLowerCase();
  if (clean.length < 2) return clean;
  return clean.slice(0, -1).replace(/^0+/, "");
}

/** true si el texto parece un RUN o número de documento (4+ dígitos). */
export function looksNumeric(term: string): boolean {
  return term.replace(/[^0-9kK]/g, "").length >= 4;
}
