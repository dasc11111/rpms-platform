// ============================================================================
// EXTRACCION DE UN MAPA DE ISODOSIS DE TOMOGRAFO DESDE EL PDF DEL FABRICANTE
// ----------------------------------------------------------------------------
// El PDF se lee en el navegador (texto + imagen de las paginas relevantes) y un
// modelo de vision, via Vercel AI Gateway, devuelve los valores en JSON. Este
// archivo define el formato de ese JSON y lo valida/normaliza: nada de lo que
// devuelve el modelo se usa sin pasar por aqui y sin que el usuario lo revise.
// ============================================================================

export interface PuntoExtraido {
  distanciaM: number;
  /** Kerma disperso en uGy por rotacion (o por la unidad de referencia del mapa) a la tecnica de referencia. */
  kermaUGy: number;
  /** Direccion del punto respecto del isocentro, si el mapa la indica. */
  direccion: string;
  /** Texto original del valor en el mapa (por ejemplo "0,5 mR/scan"). */
  original: string;
}

export interface MapaExtraido {
  equipo: string;
  kvpReferencia: number | null;
  mAsReferencia: number | null;
  colimacionMm: number | null;
  tiempoRotacionS: number | null;
  ctdiVolMGy: number | null;
  dlpMGyCm: number | null;
  fantoma: "cabeza" | "cuerpo" | "";
  /** Unidad en que el fabricante expresa el mapa, tal como aparece. */
  unidadOriginal: string;
  /** A que corresponde cada valor: rotacion, examen o 100 mAs, etc. */
  baseValor: string;
  puntos: PuntoExtraido[];
  avisos: string[];
}

export const PROMPT_EXTRACCION_ISODOSIS = `Eres un fisico medico. Recibes paginas del manual de un tomografo computado que contienen el mapa de radiacion dispersa (en manuales de fabricantes suele estar en la seccion "Radiation scatter"; tambien "Scatter radiation", "isodose", "stray radiation"), su texto y la tecnica de referencia.
Extrae SOLO lo que se lee en el documento; no inventes valores. Si un dato no aparece, usa null.
Para cada curva o valor de isodosis, da la distancia al isocentro en metros y el valor del kerma (o dosis) disperso. Si el mapa es un diagrama con curvas, entrega para cada curva la distancia a la que cruza el eje lateral (perpendicular a la mesa) y, si se ve, la distancia en el eje de la mesa; un punto por cruce, con direccion "lateral" o "eje de la mesa" (o el angulo si el mapa lo indica).
Convierte cada valor a microgray (uGy): 1 mGy = 1000 uGy; 1 mR = 8,77 uGy de kerma en aire; 1 uSv ~ 1 uGy; 1 mrem ~ 10 uGy. Guarda el valor original en "original".
Indica a que corresponde cada valor (por rotacion, por examen/scan, por 100 mAs, por mAs) en "baseValor" y la tecnica de referencia (kV, mAs por rotacion, colimacion, tiempo de rotacion, CTDIvol, DLP, fantoma cabeza o cuerpo).
Responde UNICAMENTE con un JSON con esta forma:
{"equipo": string, "kvpReferencia": number|null, "mAsReferencia": number|null, "colimacionMm": number|null, "tiempoRotacionS": number|null, "ctdiVolMGy": number|null, "dlpMGyCm": number|null, "fantoma": "cabeza"|"cuerpo"|"", "unidadOriginal": string, "baseValor": string, "puntos": [{"distanciaM": number, "kermaUGy": number, "direccion": string, "original": string}], "avisos": [string]}
En "avisos" anota en espanol todo lo dudoso: valores leidos de una curva aproximada, escala ilegible, unidades no claras o mas de un mapa (cabeza y cuerpo).`;

const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(",", ".").replace(/[^0-9.eE+-]/g, ""));
    return Number.isFinite(n) && v.trim() !== "" ? n : null;
  }
  return null;
};
const txt = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Toma la respuesta de texto del modelo, busca el JSON y lo valida. */
export function normalizarMapaExtraido(respuesta: string): MapaExtraido {
  const inicio = respuesta.indexOf("{");
  const fin = respuesta.lastIndexOf("}");
  if (inicio < 0 || fin <= inicio) throw new Error("La respuesta no contiene datos del mapa.");
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(respuesta.slice(inicio, fin + 1));
  } catch {
    throw new Error("No se pudo interpretar la respuesta del lector de PDF.");
  }
  const avisos = Array.isArray(raw.avisos) ? raw.avisos.map((a) => txt(a, 300)).filter(Boolean) : [];
  const puntos: PuntoExtraido[] = [];
  if (Array.isArray(raw.puntos)) {
    for (const p of raw.puntos as Record<string, unknown>[]) {
      const d = num(p?.distanciaM);
      const k = num(p?.kermaUGy);
      if (d === null || k === null || d <= 0 || d > 20 || k < 0) continue;
      puntos.push({ distanciaM: d, kermaUGy: k, direccion: txt(p.direccion, 40), original: txt(p.original, 60) });
    }
  }
  puntos.sort((a, b) => a.distanciaM - b.distanciaM || b.kermaUGy - a.kermaUGy);
  if (puntos.length === 0) avisos.push("No se encontraron puntos del mapa de isodosis en las páginas enviadas.");
  const fantoma = raw.fantoma === "cabeza" || raw.fantoma === "cuerpo" ? raw.fantoma : "";
  const kvp = num(raw.kvpReferencia);
  return {
    equipo: txt(raw.equipo),
    kvpReferencia: kvp,
    mAsReferencia: num(raw.mAsReferencia),
    colimacionMm: num(raw.colimacionMm),
    tiempoRotacionS: num(raw.tiempoRotacionS),
    ctdiVolMGy: num(raw.ctdiVolMGy),
    dlpMGyCm: num(raw.dlpMGyCm),
    fantoma,
    unidadOriginal: txt(raw.unidadOriginal, 60),
    baseValor: txt(raw.baseValor, 80),
    puntos,
    avisos,
  };
}

/** Palabras que suelen aparecer en las paginas del mapa de radiacion dispersa. */
const CLAVES = /isodos|isodose|scatter|stray|dispers|radiaci[oó]n\s+(dispersa|de\s+fuga)|µ\s*Gy|uGy|mR\/|mGy\/|µSv|uSv|exposure\s+distribution|kerma/i;

/**
 * Elige las paginas a enviar: las que mencionan el mapa (por su texto), o las
 * primeras si el PDF no tiene texto (escaneado).
 */
export function elegirPaginas(textos: string[], max = 5): number[] {
  // Los títulos de sección del mapa ("Radiation scatter", "Scatter radiation", "Isodose") pesan mucho más que una mención suelta.
  const TITULOS = /radiation\s+scatter|scatter(ed)?\s+radiation|stray\s+radiation|isodos[ei]s?|radiaci[oó]n\s+dispersa/gi;
  const con = textos
    .map((t, i) => ({ i, n: (t.match(new RegExp(CLAVES, "gi")) || []).length + 10 * (t.match(TITULOS) || []).length }))
    .filter((x) => x.n > 0);
  con.sort((a, b) => b.n - a.n || a.i - b.i);
  const elegidas = con.slice(0, max).map((x) => x.i).sort((a, b) => a - b);
  if (elegidas.length) return elegidas;
  return textos.slice(0, max).map((_, i) => i);
}
