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

// ============================================================================
// LECTURA GRATUITA (SIN IA): TEXTO DEL PDF CON POSICIONES
// ----------------------------------------------------------------------------
// Muchos manuales traen el mapa "Radiation scatter" con rotulos de texto
// (valores de las curvas, tablas distancia/kerma, tecnica de referencia). Aqui
// se leen esos textos con su posicion en la pagina, sin enviar nada fuera del
// navegador. Lo que no se pueda leer del texto se completa con el digitalizador.
// ============================================================================

export interface TextoPdf {
  pagina: number;
  str: string;
  x: number;
  y: number;
}

export interface EtiquetaIsodosis {
  pagina: number;
  kermaUGy: number;
  original: string;
  x: number;
  y: number;
}

/** Factor para convertir cada unidad de dosis a uGy de kerma en aire. */
const UNIDADES_DOSIS: { re: RegExp; factor: number; nombre: string }[] = [
  { re: /^n\s*Gy/i, factor: 0.001, nombre: "nGy" },
  { re: /^(µ|μ|u)\s*Gy/i, factor: 1, nombre: "µGy" },
  { re: /^m\s*Gy/, factor: 1000, nombre: "mGy" },
  { re: /^(µ|μ|u)\s*Sv/i, factor: 1, nombre: "µSv" },
  { re: /^m\s*Sv/, factor: 1000, nombre: "mSv" },
  { re: /^(µ|μ|u)\s*R\b/i, factor: 0.00877, nombre: "µR" },
  { re: /^m\s*R\b/, factor: 8.77, nombre: "mR" },
  { re: /^m\s*rem/i, factor: 10, nombre: "mrem" },
];

const NUM = String.raw`(\d+(?:[.,]\d+)?(?:\s*[eE×x]\s*10\s*\^?\s*[-−]?\d+)?)`;

function aNumero(s: string): number | null {
  const t = s.replace(/\s+/g, "").replace(",", ".").replace("−", "-");
  const m = t.match(/^(\d+(?:\.\d+)?)(?:[eE×x]10\^?(-?\d+))?$/);
  if (!m) return null;
  const v = Number(m[1]) * (m[2] ? Math.pow(10, Number(m[2])) : 1);
  return Number.isFinite(v) ? v : null;
}

/** Busca "numero + unidad de dosis" en un texto. */
export function valoresDosis(texto: string): { valorUGy: number; original: string; unidad: string }[] {
  const out: { valorUGy: number; original: string; unidad: string }[] = [];
  const re = new RegExp(NUM + String.raw`\s*((?:n|µ|μ|u|m)\s*(?:Gy|Sv|R\b|rem))`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const v = aNumero(m[1]!);
    const u = UNIDADES_DOSIS.find((x) => x.re.test(m![2]!));
    if (v === null || !u || v <= 0) continue;
    out.push({ valorUGy: v * u.factor, original: m[0].trim(), unidad: u.nombre });
  }
  return out;
}

/** Agrupa los textos en renglones (misma pagina y altura). */
function renglones(items: TextoPdf[], tol = 3): { pagina: number; y: number; texto: string; items: TextoPdf[] }[] {
  const orden = [...items].filter((i) => i.str.trim()).sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x);
  const filas: { pagina: number; y: number; texto: string; items: TextoPdf[] }[] = [];
  for (const it of orden) {
    const f = filas.find((r) => r.pagina === it.pagina && Math.abs(r.y - it.y) <= tol);
    if (f) f.items.push(it);
    else filas.push({ pagina: it.pagina, y: it.y, texto: "", items: [it] });
  }
  for (const f of filas) {
    f.items.sort((a, b) => a.x - b.x);
    f.texto = f.items.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();
  }
  return filas;
}

const DIST_RE = new RegExp(NUM + String.raw`\s*(m|cm)\b(?!\s*(?:Gy|Sv|R\b|rem|A|As))`, "g");

/**
 * Lee el mapa desde el texto de las paginas elegidas: tablas distancia/kerma,
 * renglones "1 m ... 2,3 µGy", rotulos de las curvas y la tecnica de referencia.
 */
export function extraerMapaDesdeTexto(items: TextoPdf[], paginas: number[]): { mapa: MapaExtraido; etiquetas: EtiquetaIsodosis[] } {
  const sel = items.filter((i) => paginas.includes(i.pagina));
  const filas = renglones(sel);
  const todo = filas.map((f) => f.texto).join("\n");
  const avisos: string[] = [];
  const puntos: PuntoExtraido[] = [];
  const unidades = new Set<string>();

  // 1) Renglones con una distancia y un valor de dosis.
  for (const f of filas) {
    const dosis = valoresDosis(f.texto);
    const dists = [...f.texto.matchAll(DIST_RE)].map((m) => ({ v: aNumero(m[1]!), u: m[2]! })).filter((d) => d.v !== null);
    if (dosis.length && dists.length) {
      const n = Math.min(dosis.length, dists.length);
      for (let i = 0; i < n; i++) {
        const dm = dists[i]!.u === "cm" ? dists[i]!.v! / 100 : dists[i]!.v!;
        if (dm <= 0 || dm > 20) continue;
        puntos.push({ distanciaM: dm, kermaUGy: dosis[i]!.valorUGy, direccion: "", original: `${dists[i]!.v} ${dists[i]!.u}: ${dosis[i]!.original}` });
        unidades.add(dosis[i]!.unidad);
      }
    }
  }

  // 2) Tablas con encabezado de distancia y columna de dosis (numeros sin unidad en cada fila).
  if (puntos.length === 0) {
    for (let i = 0; i < filas.length; i++) {
      const h = filas[i]!.texto;
      if (!/(distanc|distance|abstand)/i.test(h)) continue;
      const cm = /\(\s*cm\s*\)|\bcm\b/i.test(h);
      const uDosis = UNIDADES_DOSIS.find((u) => new RegExp(String.raw`[\s(\[/]` + u.re.source.slice(1), u.re.flags).test(" " + h));
      if (!uDosis) continue;
      for (let j = i + 1; j < Math.min(filas.length, i + 30); j++) {
        if (filas[j]!.pagina !== filas[i]!.pagina) break;
        const nums = [...filas[j]!.texto.matchAll(new RegExp(NUM, "g"))].map((m) => aNumero(m[1]!)).filter((v): v is number => v !== null);
        if (nums.length < 2) {
          if (j > i + 2) break;
          continue;
        }
        const d = cm ? nums[0]! / 100 : nums[0]!;
        if (d <= 0 || d > 20) continue;
        puntos.push({ distanciaM: d, kermaUGy: nums[1]! * uDosis.factor, direccion: "", original: filas[j]!.texto.slice(0, 60) });
        unidades.add(uDosis.nombre);
      }
      if (puntos.length) {
        avisos.push("Valores leídos de una tabla del PDF: revise que la columna de dosis corresponda al mapa (y no a otra magnitud).");
        break;
      }
    }
  }

  // 3) Rotulos de las curvas (valor + unidad sueltos), para usarlos en el digitalizador.
  const etiquetas: EtiquetaIsodosis[] = [];
  for (const it of sel) {
    for (const v of valoresDosis(it.str)) {
      etiquetas.push({ pagina: it.pagina, kermaUGy: v.valorUGy, original: v.original, x: it.x, y: it.y });
      unidades.add(v.unidad);
    }
  }
  const unicas = new Map<string, EtiquetaIsodosis>();
  for (const e of etiquetas) if (!unicas.has(e.original)) unicas.set(e.original, e);

  // 4) Tecnica de referencia.
  const kv = todo.match(/(\d{2,3})\s*kV(?!p?\s*\/)/i);
  const mas = todo.match(new RegExp(NUM + String.raw`\s*mA\s*[·.]?\s*s\b`, "i"));
  const ctdi = todo.match(new RegExp(String.raw`CTDI\s*vol[^0-9]{0,25}` + NUM + String.raw`\s*mGy`, "i"));
  const dlp = todo.match(new RegExp(String.raw`DLP[^0-9]{0,25}` + NUM + String.raw`\s*mGy\s*[·.]?\s*cm`, "i"));
  const col = todo.match(new RegExp(NUM + String.raw`\s*mm\b`, "i"));
  const rot = todo.match(new RegExp(NUM + String.raw`\s*s\s*(?:\/|per\s+)?\s*rot`, "i"));
  const base = /per\s+(scan|rotation|rot\.?)|\/\s*(scan|rot)/i.exec(todo)?.[0] || /per\s+100\s*mAs|\/\s*100\s*mAs/i.exec(todo)?.[0] || /per\s+mAs|\/\s*mAs/i.exec(todo)?.[0] || "";
  const fantoma = /head|cabeza|kopf/i.test(todo) && !/body|cuerpo|k[öo]rper/i.test(todo) ? "cabeza" : /body|cuerpo|k[öo]rper/i.test(todo) && !/head|cabeza/i.test(todo) ? "cuerpo" : "";
  if (/head|cabeza/i.test(todo) && /body|cuerpo/i.test(todo)) avisos.push("Las páginas mencionan fantoma de cabeza y de cuerpo: verifique a cuál corresponden los valores.");
  if (/\bmR\b/.test(todo)) avisos.push("Valores en mR convertidos a µGy con 1 mR = 8,77 µGy.");

  const vistos = new Set<string>();
  const finales = puntos
    .filter((p) => {
      const k = `${p.distanciaM}|${p.kermaUGy}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .sort((a, b) => a.distanciaM - b.distanciaM || b.kermaUGy - a.kermaUGy);

  if (finales.length === 0)
    avisos.push(
      unicas.size
        ? `El mapa es un dibujo: se encontraron ${unicas.size} rótulos de curvas pero no sus distancias. Use el digitalizador para marcarlas sobre la imagen.`
        : "No se encontraron valores de dosis en el texto de estas páginas (puede ser una imagen escaneada). Use el digitalizador sobre la imagen.",
    );

  return {
    mapa: {
      equipo: "",
      kvpReferencia: kv ? Number(kv[1]) : null,
      mAsReferencia: mas ? aNumero(mas[1]!) : null,
      colimacionMm: col ? aNumero(col[1]!) : null,
      tiempoRotacionS: rot ? aNumero(rot[1]!) : null,
      ctdiVolMGy: ctdi ? aNumero(ctdi[1]!) : null,
      dlpMGyCm: dlp ? aNumero(dlp[1]!) : null,
      fantoma,
      unidadOriginal: [...unidades].join(", "),
      baseValor: base,
      puntos: finales,
      avisos,
    },
    etiquetas: [...unicas.values()].sort((a, b) => b.kermaUGy - a.kermaUGy),
  };
}

/** Distancia en metros desde el isocentro a un punto marcado sobre la imagen, con la escala px/m. */
export function distanciaDigitalizada(iso: { x: number; y: number }, p: { x: number; y: number }, pxPorM: number): number {
  return Math.hypot(p.x - iso.x, p.y - iso.y) / pxPorM;
}
