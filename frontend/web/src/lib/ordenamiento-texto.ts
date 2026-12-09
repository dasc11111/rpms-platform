/**
 * Utilidades de texto del buscador de Ordenamiento Nuclear y Radiológico.
 * Se usan en el servidor (armado de la consulta y fragmentos) y en el
 * navegador (resaltado), por eso no dependen de la base de datos.
 */

/** Minúsculas y sin tildes, conservando la longitud carácter a carácter. */
export function normalizar(texto: string): string {
  let out = "";
  for (const ch of texto) {
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    // ñ → n, ü → u; si la descomposición cambia la longitud se conserva el original
    out += (base.length === ch.length ? base : ch).toLowerCase();
  }
  return out;
}

/** Palabras vacías que no aportan a la búsqueda. */
const VACIAS = new Set(
  "a al ante bajo con contra de del desde durante e el en entre hacia hasta la las lo los mediante o para por que se segun sin so sobre tras u un una unas uno unos y the of and to in for on with by".split(" "),
);

/** Separa la consulta en términos útiles (normalizados, sin palabras vacías). */
export function terminos(consulta: string): string[] {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const t of normalizar(consulta).split(/[^a-z0-9ñ]+/)) {
    if (!t) continue;
    if (VACIAS.has(t)) continue;
    if (t.length < 2 && !/\d/.test(t)) continue;
    if (vistos.has(t)) continue;
    vistos.add(t);
    out.push(t);
  }
  return out.slice(0, 8);
}

/**
 * Sinónimos y siglas del área: al escribir una se buscan también las otras.
 * Las expresiones de varias palabras se buscan como frase.
 */
const GRUPOS: string[][] = [
  ["cchen", "comision chilena de energia nuclear"],
  ["disnr", "division de seguridad nuclear y radiologica"],
  ["iaea", "oiea", "organismo internacional de energia atomica"],
  ["icrp", "comision internacional de proteccion radiologica"],
  ["poe", "personal ocupacionalmente expuesto", "trabajador ocupacionalmente expuesto", "toe"],
  ["mn", "medicina nuclear"],
  ["rt", "radioterapia"],
  ["tc", "tac", "tomografia computada", "scanner"],
  ["rx", "rayos x"],
  ["pr", "proteccion radiologica"],
  ["seremi", "secretaria regional ministerial"],
  ["minsal", "ministerio de salud"],
  ["isp", "instituto de salud publica"],
  ["dto", "ds", "decreto"],
  ["rex", "resolucion exenta"],
  ["nt", "norma tecnica"],
  ["ns", "norma de seguridad"],
  ["linac", "acelerador lineal", "aceleradores"],
  ["dosimetro", "dosimetria", "tld"],
  ["embarazo", "embarazada", "gestacion", "feto"],
  ["i131", "yodo 131", "iodo 131", "radioyodo"],
  ["yodo", "iodo", "radioyodo", "iodine"],
  ["mamografia", "mamografo"],
  ["fluoroscopia", "fluoroscopicas", "hemodinamia", "intervencionismo"],
  ["residuos", "desechos"],
  ["licencia", "autorizacion"],
  ["blindaje", "barrera"],
];

/** Alternativas (sinónimos) para un término normalizado. */
export function sinonimos(termino: string): string[] {
  const out = new Set<string>();
  for (const g of GRUPOS) {
    if (g.includes(termino)) for (const s of g) if (s !== termino) out.add(s);
  }
  return [...out];
}

export interface Segmento {
  t: string;
  /** true si el segmento coincide con lo buscado (se resalta). */
  hit?: boolean;
}

/**
 * Fragmento del texto alrededor de la zona con más coincidencias.
 * `raices` son prefijos normalizados (por ejemplo "radiact" de "radiactivas").
 */
export function fragmento(texto: string, raices: string[], largo = 260): Segmento[] {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (!limpio) return [];
  const norm = normalizar(limpio);
  const marcas: { i: number; f: number }[] = [];
  const raicesUtiles = raices.filter((r) => r.length >= 2);
  if (raicesUtiles.length) {
    const re = new RegExp(`(?<![a-z0-9ñ])(${raicesUtiles.map(escapar).join("|")})[a-z0-9ñ]*`, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(norm)) && marcas.length < 400) marcas.push({ i: m.index, f: m.index + m[0].length });
  }
  // Ventana con más coincidencias distintas
  let inicio = 0;
  if (marcas.length) {
    let mejor = -1;
    for (const m of marcas) {
      const desde = Math.max(0, m.i - 60);
      const dentro = marcas.filter((x) => x.i >= desde && x.f <= desde + largo);
      const distintas = new Set(dentro.map((x) => norm.slice(x.i, x.f))).size * 10 + dentro.length;
      if (distintas > mejor) {
        mejor = distintas;
        inicio = desde;
      }
    }
  }
  // Ajustar a límites de palabra
  if (inicio > 0) {
    const sp = limpio.indexOf(" ", inicio);
    if (sp > 0 && sp - inicio < 20) inicio = sp + 1;
  }
  let fin = Math.min(limpio.length, inicio + largo);
  if (fin < limpio.length) {
    const sp = limpio.lastIndexOf(" ", fin);
    if (sp > inicio + largo / 2) fin = sp;
  }
  const out: Segmento[] = [];
  if (inicio > 0) out.push({ t: "… " });
  let cursor = inicio;
  for (const m of marcas) {
    if (m.i < cursor || m.f > fin) continue;
    if (m.i > cursor) out.push({ t: limpio.slice(cursor, m.i) });
    out.push({ t: limpio.slice(m.i, m.f), hit: true });
    cursor = m.f;
  }
  if (cursor < fin) out.push({ t: limpio.slice(cursor, fin) });
  if (fin < limpio.length) out.push({ t: " …" });
  return out;
}

function escapar(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Raíz aproximada de una palabra en español (para resaltar variantes). */
export function raiz(palabra: string): string {
  if (palabra.length <= 4 || /\d/.test(palabra)) return palabra;
  const sufijos = ["aciones", "acion", "amente", "mente", "ciones", "cion", "idades", "idad", "ivos", "ivas", "ivo", "iva", "icos", "icas", "ico", "ica", "ales", "al", "es", "os", "as", "s", "o", "a", "e"];
  for (const s of sufijos) {
    if (palabra.endsWith(s) && palabra.length - s.length >= 4) return palabra.slice(0, -s.length);
  }
  return palabra;
}
