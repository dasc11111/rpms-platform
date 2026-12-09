/**
 * Motor de coincidencia difusa del buscador RPMS.
 *
 * Puntúa cada documento contra la consulta combinando, por palabra:
 *   exacta (1.0) > prefijo mientras se escribe (0.9) > sinónimo del dominio (0.8)
 *   > error de tipeo (Damerau‑Levenshtein acotado, 0.55–0.75) > subcadena (0.5).
 * Cada campo tiene un peso (título > palabras clave > ruta > detalle) y se
 * exige que la mayoría de las palabras de la consulta aparezcan.
 */
import { areSynonyms, normalize, tokenize } from "./text";

/** Distancia de edición máxima tolerada según el largo de la palabra. */
export function maxEdits(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  return 3;
}

/**
 * Distancia Damerau‑Levenshtein (transposición de vecinos) con corte temprano:
 * devuelve `limit + 1` en cuanto se sabe que la distancia supera `limit`.
 */
export function editDistance(a: string, b: string, limit: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > limit) return limit + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;
  let prevPrev = new Array<number>(lb + 1).fill(0);
  let prev = new Array<number>(lb + 1);
  let cur = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) {
        v = Math.min(v, prevPrev[j - 2]! + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1;
    const t = prevPrev;
    prevPrev = prev;
    prev = cur;
    cur = t;
  }
  return prev[lb]!;
}

export type MatchKind = "exact" | "prefix" | "synonym" | "typo" | "partial";

/** Puntaje (0–1) de una palabra de la consulta contra una palabra del documento. */
export function tokenSimilarity(q: string, d: string, isLast = false): { score: number; kind: MatchKind } | null {
  if (q === d) return { score: 1, kind: "exact" };
  // Prefijo: la palabra que se está escribiendo (o cualquiera de 3+ letras).
  if (d.startsWith(q) && (q.length >= 3 || (isLast && q.length >= 1) || /\d/.test(q))) {
    return { score: 0.9 - Math.min(0.15, (d.length - q.length) * 0.01), kind: "prefix" };
  }
  if (areSynonyms(q, d)) return { score: 0.8, kind: "synonym" };
  const lim = maxEdits(q.length);
  if (lim > 0 && !/^\d+$/.test(q)) {
    const dist = editDistance(q, d, lim);
    if (dist <= lim) return { score: 0.75 - (dist - 1) * 0.1, kind: "typo" };
    // Error de tipeo dentro de una palabra aún incompleta: "dosimte" ~ "dosimetria".
    if (d.length > q.length && q.length >= 4) {
      const pd = editDistance(q, d.slice(0, q.length), Math.max(1, lim - 1));
      if (pd <= Math.max(1, lim - 1)) return { score: 0.6, kind: "typo" };
    }
  }
  if (q.length >= 3 && d.includes(q)) return { score: 0.5, kind: "partial" };
  return null;
}

export interface SearchField {
  text: string | null | undefined;
  /** Peso relativo del campo (1 = título). */
  weight: number;
}

/** Documento indexado (página del sistema o registro de la base de datos). */
export interface IndexedDoc<T = unknown> {
  item: T;
  fields: { tokens: string[]; weight: number; norm: string }[];
}

export function indexDoc<T>(item: T, fields: SearchField[]): IndexedDoc<T> {
  return {
    item,
    fields: fields
      .filter((f) => f.text)
      .map((f) => ({ tokens: tokenize(f.text), weight: f.weight, norm: normalize(f.text) })),
  };
}

export interface PreparedQuery {
  raw: string;
  norm: string;
  tokens: string[];
}

export function prepareQuery(raw: string): PreparedQuery {
  return { raw, norm: normalize(raw), tokens: tokenize(raw) };
}

export interface ScoreResult {
  score: number;
  /** Palabras de la consulta que encontraron coincidencia. */
  matched: number;
  /** true si alguna coincidencia fue sólo por error de tipeo/sinónimo. */
  approximate: boolean;
}

/** Puntúa un documento contra la consulta. Devuelve null si no coincide. */
export function scoreDoc(doc: IndexedDoc, q: PreparedQuery): ScoreResult | null {
  if (q.tokens.length === 0) return null;
  let total = 0;
  let matched = 0;
  let approximate = false;
  q.tokens.forEach((qt, idx) => {
    const isLast = idx === q.tokens.length - 1;
    let best = 0;
    let bestKind: MatchKind | null = null;
    for (const f of doc.fields) {
      for (const dt of f.tokens) {
        const s = tokenSimilarity(qt, dt, isLast);
        if (s) {
          const v = s.score * f.weight;
          if (v > best) {
            best = v;
            bestKind = s.kind;
          }
        }
      }
    }
    if (best > 0) {
      matched++;
      total += best;
      if (bestKind === "typo" || bestKind === "synonym") approximate = true;
    }
  });
  const n = q.tokens.length;
  // Exige todas las palabras si son 1–2; permite que falte 1 de cada 3 si son más.
  const required = n <= 2 ? n : Math.ceil(n * 0.66);
  if (matched < required) return null;
  let score = total / n;
  // Bonos: frase completa contenida en el título / comienzo del título.
  const title = doc.fields[0]?.norm ?? "";
  if (q.norm.length >= 3 && title.includes(q.norm)) score += 0.25;
  if (q.norm.length >= 2 && title.startsWith(q.norm)) score += 0.1;
  return { score, matched, approximate };
}

/** Busca en una lista indexada y devuelve los mejores resultados ordenados. */
export function rank<T>(
  docs: IndexedDoc<T>[],
  query: string | PreparedQuery,
  opts: { limit?: number; minScore?: number; boost?: (item: T) => number } = {},
): { item: T; score: number; approximate: boolean }[] {
  const q = typeof query === "string" ? prepareQuery(query) : query;
  if (q.tokens.length === 0) return [];
  const out: { item: T; score: number; approximate: boolean }[] = [];
  for (const d of docs) {
    const r = scoreDoc(d, q);
    if (!r) continue;
    const score = r.score * (opts.boost ? opts.boost(d.item) : 1);
    if (score >= (opts.minScore ?? 0.3)) out.push({ item: d.item, score, approximate: r.approximate });
  }
  out.sort((a, b) => b.score - a.score);
  return opts.limit ? out.slice(0, opts.limit) : out;
}

/**
 * "¿Quisiste decir…?": corrige cada palabra de la consulta que no existe en
 * el vocabulario por la más parecida. Devuelve null si no hay corrección.
 */
export function suggestCorrection(query: string, vocabulary: Iterable<string>): string | null {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return null;
  const vocab = Array.from(vocabulary);
  const vocabSet = new Set(vocab);
  let changed = false;
  const fixed = words.map((w) => {
    if (w.length < 4 || /\d/.test(w) || vocabSet.has(w)) return w;
    if (vocab.some((v) => v.startsWith(w))) return w;
    const lim = maxEdits(w.length);
    let best: string | null = null;
    let bestD = lim + 1;
    for (const v of vocab) {
      if (Math.abs(v.length - w.length) > lim) continue;
      const d = editDistance(w, v, lim);
      if (d < bestD) {
        bestD = d;
        best = v;
        if (d === 1) break;
      }
    }
    if (best && bestD <= lim) {
      changed = true;
      return best;
    }
    return w;
  });
  return changed ? fixed.join(" ") : null;
}

/** Comprueba rápidamente si un texto coincide (difuso) con la consulta. */
export function fuzzyMatch(query: string, ...texts: (string | null | undefined)[]): boolean {
  const q = prepareQuery(query);
  if (q.tokens.length === 0) return true;
  const doc = indexDoc(null, [{ text: texts.filter(Boolean).join(" "), weight: 1 }]);
  return scoreDoc(doc, q) !== null;
}

/**
 * Parte un texto en segmentos marcando las palabras que coinciden con la
 * consulta (para resaltar en la lista de resultados).
 */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const qTokens = tokenize(query);
  if (!text || qTokens.length === 0) return [{ text, hit: false }];
  const parts: { text: string; hit: boolean }[] = [];
  const re = /([\p{L}\p{N}]+(?:[-‑][\p{L}\p{N}]+)*)|([^\p{L}\p{N}]+)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const seg = m[0];
    if (m[1]) {
      const toks = tokenize(seg, { keepStopwords: true });
      const hit = toks.some((t) =>
        qTokens.some((qt, i) => {
          const s = tokenSimilarity(qt, t, i === qTokens.length - 1);
          return !!s && s.kind !== "synonym" && s.score >= 0.55;
        }),
      );
      parts.push({ text: seg, hit });
    } else {
      parts.push({ text: seg, hit: false });
    }
  }
  return parts;
}

/**
 * Crea un filtro difuso reutilizable para listas/tablas locales: prepara la
 * consulta una sola vez y devuelve una función que evalúa cada fila.
 * Acepta primero coincidencias literales (rápido) y luego aproximadas.
 */
export function makeFuzzyFilter(query: string): (...texts: (string | number | null | undefined)[]) => boolean {
  const q = prepareQuery(query);
  const plain = normalize(query);
  if (q.tokens.length === 0 && !plain) return () => true;
  return (...texts) => {
    const joined = texts.filter((t) => t !== null && t !== undefined && t !== "").join(" ");
    if (!joined) return false;
    if (plain && normalize(joined).includes(plain)) return true;
    if (q.tokens.length === 0) return false;
    return scoreDoc(indexDoc(null, [{ text: joined, weight: 1 }]), q) !== null;
  };
}
