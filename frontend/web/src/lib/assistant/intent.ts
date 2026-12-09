/**
 * Detección de intención del Asistente IA (pura, sin base de datos).
 *
 * Traduce una pregunta en español a una herramienta de consulta y sus
 * argumentos, para responder al instante sin depender de un modelo de IA.
 * Si la intención no es clara, devuelve `null` (se usa el buscador global o
 * el modelo de IA si está configurado).
 */
import { fold } from "@/lib/search/text";

export interface Intent {
  tool: string;
  args: Record<string, unknown>;
  /** "alta": dato concreto, responder al instante aunque haya modelo de IA. */
  confidence: "alta" | "media";
}

const RUT_RE = /\b(\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]?)\b/;
const DOSIMETRO_RE = /\b(XA\d{5,}[A-Z]?)\b/i;

/** Palabras que no forman parte del nombre de una persona. */
const RUIDO_NOMBRE = new Set(
  (
    "busca buscar buscame muestrame muestra mostrar dame dime ver quiero necesito saber informacion info datos ficha " +
    "trabajador trabajadora funcionario funcionaria poe persona personal del de la el los las al a y en sobre para por con " +
    "dosis dosimetria dosimetro historial cual cuales es son que quien tiene tuvo ha recibido recibio acumulada acumulado " +
    "ultima ultimo trimestre anual año ano anio su sus mi me favor porfa por favor rapido hola oye sr sra dr dra don dona " +
    "run rut cuanto cuanta cuantos lectura lecturas autorizacion vence vencimiento examen capacitacion servicio cargo"
  ).split(" "),
);

/** Minúsculas sin tildes ni signos de pregunta/exclamación. */
function plegar(texto: string): string {
  return fold(texto).replace(/[¿?¡!]/g, " ").replace(/\s+/g, " ").trim();
}

export function extraerNombre(texto: string): string {
  return fold(texto)
    .replace(/[^a-zñ0-9.\-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !RUIDO_NOMBRE.has(w) && !/^\d+$/.test(w))
    .join(" ")
    .trim();
}

function extraerAnio(t: string): number | undefined {
  const m = /\b(20\d{2})\b/.exec(t);
  return m ? Number(m[1]) : undefined;
}

function extraerTrimestre(t: string): number | undefined {
  const m =
    /\b([1-4])\s*(?:t|°?\s*trim(?:estre)?|er trimestre|do trimestre|ro trimestre|to trimestre)\b/.exec(t) ||
    /\btrimestre\s*([1-4])\b/.exec(t) ||
    /\bt([1-4])\b/.exec(t);
  if (m) return Number(m[1]);
  const pal: Record<string, number> = { primer: 1, primero: 1, segundo: 2, tercer: 3, tercero: 3, cuarto: 4 };
  const p = /\b(primer|primero|segundo|tercer|tercero|cuarto)\s+trimestre\b/.exec(t);
  return p ? pal[p[1]!] : undefined;
}

function extraerDias(t: string): number | undefined {
  const d = /\b(\d{1,3})\s*dias?\b/.exec(t);
  if (d) return Number(d[1]);
  const m = /\b(\d{1,2})\s*mes(?:es)?\b/.exec(t);
  if (m) return Number(m[1]) * 30;
  if (/\beste mes\b|\bmes\b/.test(t)) return 30;
  if (/\bsemana\b/.test(t)) return 7;
  if (/\b(este )?ano\b|\banual\b/.test(t)) return 365;
  return undefined;
}

const SERVICIOS = [
  "medicina nuclear", "imagenologia", "hemodinamia", "pabellon central", "pabellon cma", "angiografo",
  "odontologico", "medicina interna", "radioterapia", "electrofisiologia", "cardiologia", "urgencia", "traumatologia",
];

function extraerServicio(t: string): string | undefined {
  return SERVICIOS.find((s) => t.includes(s));
}

/** Quita fórmulas de cortesía y verbos de búsqueda al inicio. */
export function limpiarConsulta(texto: string): string {
  return texto
    .replace(/^\s*(hola|oye|buen(?:os|as)? (?:dias|tardes|noches))[,!.\s]*/i, "")
    .replace(/^\s*(por favor|porfa)[,\s]*/i, "")
    .replace(/^\s*(me\s+)?(puedes|podrias|podría|podrías)\s+/i, "")
    .replace(/^\s*(busca(?:r|me)?|encuentra(?:me)?|muestra(?:me)?|dame|dime|necesito|quiero)\s+/i, "")
    .replace(/[?¿!¡]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectarIntencion(texto: string): Intent | null {
  const original = texto.trim();
  if (!original) return null;
  const t = plegar(original);

  // Dosímetro por código
  const dm = DOSIMETRO_RE.exec(original);
  if (dm) return { tool: "dosimetro", args: { codigo: dm[1]!.toUpperCase() }, confidence: "alta" };

  // Vencimientos
  if (/\b(venc\w*|caduc\w*|expir\w*|por vencer|al dia|renovar|renovacion)\b/.test(t)) {
    const ambito =
      /\b(calibra\w*|instrument\w*|detector\w*)\b/.test(t) ? "calibraciones"
      : /\b(fuente\w*|fuga\w*|frotis de fuente)\b/.test(t) ? "fuentes"
      : /\b(examen\w*|medico\w*|salud)\b/.test(t) ? "examenes"
      : /\b(capacitac\w*|curso\w*|certificad\w*)\b/.test(t) ? "capacitacion"
      : /\bcchen\b|\binstalacion\w*\b/.test(t) ? "cchen"
      : /\b(equipo\w*|seremi|rayos|tomograf\w*|angiograf\w*|resolucion\w*)\b/.test(t) ? "equipos"
      : /\b(autorizac\w*|licencia\w*|desempeno)\b/.test(t) ? "autorizaciones"
      : "todo";
    // Si nombra a una persona (RUT), mejor su ficha
    if (RUT_RE.test(original)) return { tool: "ficha_trabajador", args: { q: RUT_RE.exec(original)![1] }, confidence: "alta" };
    return { tool: "vencimientos", args: { dias: extraerDias(t) ?? 90, ambito }, confidence: "alta" };
  }

  // Indicadores / desempeño
  if (/\b(indicador\w*|kpi\w*|desempeno|indice global|semaforo\w*|puntaje del programa|como estamos)\b/.test(t)) {
    return { tool: "indicadores_pr", args: {}, confidence: "alta" };
  }

  // Ranking / estadística de dosis
  const rankingDosis =
    /\b(mayor(?:es)? dosis|mas dosis|dosis mas alta\w*|dosis maxima|maxima dosis|ranking|top\s*\d*|quien(?:es)? (?:tiene|tienen|recibio|recibieron) mas|dosis (?:media|promedio|colectiva)|promedio de dosis|estadistica\w* de dosis|resumen de dosis|nivel de investigacion|sobre (?:el )?(?:nivel|umbral|limite))\b/.test(
      t,
    );
  if (rankingDosis) {
    const top = /\btop\s*(\d{1,2})\b/.exec(t)?.[1];
    return {
      tool: "resumen_dosis",
      args: { year: extraerAnio(t), quarter: extraerTrimestre(t), servicio: extraerServicio(t), top: top ? Number(top) : undefined },
      confidence: "alta",
    };
  }

  // Trabajador por RUT
  const rut = RUT_RE.exec(original);
  if (rut && rut[1]!.replace(/[^0-9]/g, "").length >= 7) {
    return { tool: "ficha_trabajador", args: { q: rut[1] }, confidence: "alta" };
  }

  // Resumen general / conteos
  if (/\b(cuant[oa]s?|total|cantidad|numero de)\b/.test(t) && /\b(trabajador\w*|poe|funcionari\w*|personal|equipos?|dosimetros?|normas?|documentos?|pacientes?|residuos?)\b/.test(t)) {
    if (/\bequipos?\b/.test(t)) return { tool: "equipos", args: {}, confidence: "alta" };
    return { tool: "resumen_sistema", args: {}, confidence: "alta" };
  }
  if (/\b(resumen (?:general|del sistema)|estado del sistema|panorama)\b/.test(t)) return { tool: "resumen_sistema", args: {}, confidence: "alta" };

  // Normativa
  if (
    /\b(normativ\w*|norma|normas|decreto|ds\s?\d+|ley\s?\d*|reglamento|articulo|art\.|que dice|segun la|oiea|iaea|icrp|tecdoc|gsr|nch|resolucion exenta|ordenamiento|guia de seguridad)\b/.test(t)
  ) {
    const q = limpiarConsulta(original)
      .replace(/^(que dice|qué dice)\s+(la|el)?\s*/i, "")
      .replace(/\b(normativa|en la normativa|segun la normativa)\b/gi, "")
      .trim();
    return { tool: "normativa", args: { q: q || original }, confidence: "media" };
  }

  // ¿Dónde / cómo …? (navegación)
  if (/^(donde|como (?:registro|ingreso|cargo|importo|agrego|creo|veo|encuentro|hago|subo|imprimo|exporto)|en que (?:modulo|pantalla|parte)|que modulos?)\b/.test(t) || /\b(modulos?|pantallas?|menu)\b/.test(t)) {
    if (/\b(que|cuales) modulos\b|\bmodulos (?:hay|tiene)\b/.test(t)) return { tool: "mapa_modulos", args: {}, confidence: "alta" };
    const q = plegar(limpiarConsulta(original))
      .replace(/^(donde|como|en que (?:modulo|pantalla|parte)|que modulo)\s+/, "")
      .replace(/^(se|puedo|esta|estan|queda|quedan|hay)\s+/, "")
      .replace(/^(registro|registrar|ingreso|ingresar|cargo|cargar|veo|ver|encuentro|encontrar|hago|hacer|subo|subir|importo|importar|exporto|exportar|imprimo|imprimir|agrego|agregar|creo|crear)\s+/, "")
      .replace(/^(el|la|los|las|un|una)\s+/, "");
    return { tool: "donde_esta", args: { q: q || original }, confidence: "alta" };
  }

  // Equipos
  if (/\b(equipos?|rayos x|tomograf\w*|angiograf\w*|arco en c|arco c|mamograf\w*|densitometr\w*|panoramic\w*|gammacamara|spect|pet\/?ct|linac|acelerador)\b/.test(t) && !/\bdosis\b/.test(t)) {
    const q = extraerServicio(t) ?? limpiarConsulta(original).replace(/\b(equipos?|los|las|de|del|que hay en|hay en|lista(?:do)?( de)?)\b/gi, " ").replace(/\s+/g, " ").trim();
    return { tool: "equipos", args: { q: q.length >= 3 ? q : undefined }, confidence: "media" };
  }

  // Persona: "dosis de X", "ficha de X", "trabajador X", "quién es X"
  if (/\b(dosis de|ficha de|datos de|informacion de|historial de|trabajador\w*|funcionari\w*|quien es|autorizacion de)\b/.test(t)) {
    const nombre = extraerNombre(original);
    if (nombre.length >= 3) return { tool: "ficha_trabajador", args: { q: nombre }, confidence: "alta" };
  }

  return null;
}

/** ¿Parece una pregunta conceptual (qué es, cómo se calcula, límite…) más que una búsqueda? */
export function esPreguntaConceptual(texto: string): boolean {
  const t = plegar(texto);
  return /^(que es|que son|que significa|como se calcula|como calculo|por que|cual es el limite|cuales son los limites|explica|define|diferencia entre)\b/.test(t) || /\blimite\w* de dosis\b/.test(t);
}
