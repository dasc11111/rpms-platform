// ============================================================================
// OCR GRATUITO DE LA GRILLA "RADIATION SCATTER" (PLANOS DE FABRICANTE)
// ----------------------------------------------------------------------------
// Los planos de instalacion (por ejemplo Siemens SOMATOM, generados en AutoCAD)
// traen el texto dibujado como lineas: pdf.js no encuentra texto. Se hace OCR
// en el navegador (tesseract.js) y aqui se interpreta el resultado:
//   1. ubicar los titulos "RADIATION SCATTER" y el marco de cada grilla
//      (rotulos "INCHES" del eje vertical y del eje horizontal);
//   2. leer la grilla: rotulos de los ejes (pulgadas o metros) y valores
//      (por ejemplo .027 = 0,027 uGy por mAs) en cada nodo;
//   3. convertir cada nodo en un punto (distancia al isocentro, valor).
// Todo es puro y se prueba sin navegador.
// ============================================================================

import type { MapaExtraido, PuntoExtraido } from "./blindaje-isodosis-extraccion";

export interface CajaOcr {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface PalabraOcr {
  t: string;
  b: CajaOcr;
}

export interface TablaScatter {
  caja: CajaOcr;
  /** Texto cercano al titulo (vista, unidad, tecnica), para los avisos. */
  contexto: string;
}

const cy = (b: CajaOcr) => (b.y0 + b.y1) / 2;
const cx = (b: CajaOcr) => (b.x0 + b.x1) / 2;
const alto = (b: CajaOcr) => b.y1 - b.y0;

/** Busca los titulos "RADIATION SCATTER" (o "SCATTER RADIATION", "STREUSTRAHLUNG") y el marco de cada grilla. */
export function ubicarTablasScatter(palabras: PalabraOcr[]): TablaScatter[] {
  const titulos: CajaOcr[] = [];
  for (let i = 0; i < palabras.length; i++) {
    const p = palabras[i]!;
    if (/^scatter(ed)?$/i.test(p.t.replace(/[^a-z]/gi, ""))) {
      const vecino = palabras.find(
        (q) => q !== p && /^radiation$/i.test(q.t.replace(/[^a-z]/gi, "")) && Math.abs(cy(q.b) - cy(p.b)) < alto(p.b) * 0.6 && Math.abs(q.b.x1 - p.b.x0) < alto(p.b) * 3,
      );
      if (vecino) titulos.push({ x0: Math.min(vecino.b.x0, p.b.x0), y0: Math.min(vecino.b.y0, p.b.y0), x1: Math.max(vecino.b.x1, p.b.x1), y1: Math.max(vecino.b.y1, p.b.y1) });
    }
    if (/^streustrahlung$/i.test(p.t.replace(/[^a-z]/gi, ""))) titulos.push(p.b);
  }
  // Los rotulos de unidades de los ejes.
  const ejes = palabras.filter((p) => /^\(?(inches|inch|meters?|metros?|cm|mm|m)\)?$/i.test(p.t));
  const superiores = new Set<PalabraOcr>();
  const tablas: TablaScatter[] = [];
  const usados = new Set<PalabraOcr>();
  const marcos = titulos.map((t) => {
    const w = t.x1 - t.x0;
    const h = alto(t);
    // rotulo del eje vertical: justo debajo del titulo, a su izquierda
    const sup = ejes
      .filter((e) => e.b.y0 >= t.y1 - h && e.b.y0 <= t.y1 + 4 * h && e.b.x0 < t.x0 && e.b.x0 > t.x0 - 2.5 * w)
      .sort((a, b) => a.b.y0 - b.b.y0)[0];
    if (sup) {
      superiores.add(sup);
      usados.add(sup);
    }
    return { t, sup, w, h };
  });
  for (const { t, sup, w, h } of marcos) {
    const arriba = sup ? sup.b.y0 : t.y1;
    // rotulo del eje horizontal: debajo, a la derecha del centro del titulo, que no sea el superior de otra grilla
    const unidad = (e: PalabraOcr) => e.t.replace(/[^a-z]/gi, "").toLowerCase().replace(/s$/, "");
    const inf = ejes
      .filter((e) => !superiores.has(e) && (!sup || unidad(e) === unidad(sup)) && e.b.y0 > arriba + 4 * h && e.b.x1 > cx(t) - w * 0.2 && e.b.x0 < t.x1 + 2.5 * w && e.b.y0 < arriba + 6 * w)
      .sort((a, b) => a.b.y0 - b.b.y0)[0];
    if (inf) usados.add(inf);
    const x0 = sup ? sup.b.x0 - h : t.x0 - 1.5 * w;
    const x1 = inf ? inf.b.x1 + h : t.x1 + 1.5 * w;
    const y1 = inf ? inf.b.y1 + h * 0.6 : t.y1 + 3 * w;
    const caja = { x0, y0: t.y1, x1, y1 };
    const contexto = palabras
      .filter((p) => p.b.x0 >= x0 - w && p.b.x1 <= x1 + w && p.b.y0 >= t.y0 && p.b.y0 <= y1 + 8 * h)
      .sort((a, b) => a.b.y0 - b.b.y0 || a.b.x0 - b.b.x0)
      .map((p) => p.t)
      .join(" ");
    tablas.push({ caja, contexto });
  }
  // Grillas cuyo titulo el OCR no leyo: un rotulo de eje arriba a la izquierda y
  // otro igual abajo a la derecha (por ejemplo "INCHES" ... "INCHES").
  const libres = ejes.filter((e) => !usados.has(e) && !/^\(/.test(e.t));
  for (const a of libres) {
    if (usados.has(a)) continue;
    const h = alto(a.b);
    const b = libres
      .filter((e) => e !== a && !usados.has(e) && e.t.toLowerCase() === a.t.toLowerCase() && e.b.y0 > a.b.y1 + 15 * h && e.b.y0 < a.b.y1 + 90 * h && e.b.x0 > a.b.x1 && e.b.x0 < a.b.x1 + 90 * h)
      .sort((p, q) => p.b.y0 - q.b.y0)[0];
    if (!b) continue;
    usados.add(a);
    usados.add(b);
    const caja = { x0: a.b.x0 - h, y0: a.b.y0 - h, x1: b.b.x1 + h, y1: b.b.y1 + h * 0.6 };
    const contexto = palabras
      .filter((p) => p.b.x0 >= caja.x0 - 10 * h && p.b.x1 <= caja.x1 + 10 * h && p.b.y0 >= caja.y0 - 4 * h && p.b.y0 <= caja.y1 + 10 * h)
      .sort((p, q) => p.b.y0 - q.b.y0 || p.b.x0 - q.b.x0)
      .map((p) => p.t)
      .join(" ");
    tablas.push({ caja, contexto });
  }
  return tablas;
}

/** Borra las lineas largas horizontales y verticales (marcos, ejes, dibujos) de una imagen RGBA antes del OCR. */
export function quitarLineas(d: Uint8ClampedArray | Uint8Array, w: number, h: number, largoMin: number): void {
  const oscuro = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) oscuro[i] = (d[i * 4]! + d[i * 4 + 1]! + d[i * 4 + 2]!) / 3 < 140 ? 1 : 0;
  const borrar = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = -1;
    for (let x = 0; x <= w; x++) {
      const v = x < w && oscuro[y * w + x];
      if (v && s < 0) s = x;
      if (!v && s >= 0) {
        if (x - s >= largoMin) for (let k = s; k < x; k++) borrar[y * w + k] = 1;
        s = -1;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = -1;
    for (let y = 0; y <= h; y++) {
      const v = y < h && oscuro[y * w + x];
      if (v && s < 0) s = y;
      if (!v && s >= 0) {
        if (y - s >= largoMin) for (let k = s; k < y; k++) borrar[k * w + x] = 1;
        s = -1;
      }
    }
  }
  for (let i = 0; i < w * h; i++) if (borrar[i]) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
}

interface Pieza {
  texto: string;
  x: number;
  y: number;
  h: number;
  /** Posicion de la pieza dentro del texto de la palabra. */
  i0: number;
  i1: number;
}

/** Separa una palabra del OCR en piezas segun un patron, ubicando cada una en proporcion a su posicion en el texto. */
function piezas(p: PalabraOcr, re: RegExp): Pieza[] {
  const out: Pieza[] = [];
  const t = p.t;
  const n = Math.max(1, t.length);
  for (const m of t.matchAll(re)) {
    const i = m.index ?? 0;
    const centro = (i + m[0].length / 2) / n;
    out.push({ texto: m[0], x: p.b.x0 + centro * (p.b.x1 - p.b.x0), y: cy(p.b), h: alto(p.b), i0: i, i1: i + m[0].length });
  }
  return out;
}

/** Ajuste lineal por minimos cuadrados: px = a + b * valor. */
function ajuste(pares: { px: number; v: number }[]): { a: number; b: number } | null {
  if (pares.length < 2) return null;
  const n = pares.length;
  const mx = pares.reduce((s, p) => s + p.v, 0) / n;
  const my = pares.reduce((s, p) => s + p.px, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pares) {
    sxx += (p.v - mx) ** 2;
    sxy += (p.v - mx) * (p.px - my);
  }
  if (sxx === 0) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}

/**
 * Ajuste robusto (consenso entre pares): prueba la recta de cada par de rotulos,
 * se queda con la que explica mas rotulos y la reajusta con ellos. Asi un rotulo
 * mal leido (signo perdido, digito de mas) no desplaza la grilla.
 */
function ajusteRobusto(pares: { px: number; v: number }[]): { a: number; b: number } | null {
  if (pares.length < 2) return null;
  let mejor: { px: number; v: number }[] = [];
  for (let i = 0; i < pares.length; i++) {
    for (let j = i + 1; j < pares.length; j++) {
      const p = pares[i]!;
      const q = pares[j]!;
      if (p.v === q.v) continue;
      const b = (q.px - p.px) / (q.v - p.v);
      if (!Number.isFinite(b) || b === 0) continue;
      const a = p.px - b * p.v;
      const tol = Math.max(6, 0.3 * Math.abs(b) * 19.685);
      const inl = pares.filter((r) => Math.abs(r.px - (a + b * r.v)) <= tol);
      if (inl.length > mejor.length) mejor = inl;
    }
  }
  return ajuste(mejor.length >= 2 ? mejor : pares);
}

// Rotulos de eje: "-19.7", "118.1", "0". Sin exigir separacion, para poder partir rotulos pegados ("19.739.459.1").
const RE_EJE = /[-−—–]?\d{1,3}\.\d|(?<![\d.])0(?![\d.])/g;
const num = (s: string) => Number(s.replace(/[−—–]/g, "-"));

export interface NodoGrilla {
  /** Posicion del nodo respecto del isocentro, en la unidad de los ejes. */
  x: number;
  y: number;
  valor: number;
  original: string;
}

export interface ResultadoGrilla {
  nodos: NodoGrilla[];
  /** Paso de la grilla detectado (en la unidad de los ejes). */
  paso: number | null;
  avisos: string[];
}

/**
 * Lee una grilla de valores ya reconocida por OCR (palabras con su caja) dentro
 * del marco de la tabla. Los ejes se reconocen por sus rotulos (columna de la
 * izquierda y fila inferior) y se ajustan con una recta, asi un rotulo mal
 * leido no desplaza la grilla.
 */
export function parsearGrillaScatter(palabras: PalabraOcr[]): ResultadoGrilla {
  const avisos: string[] = [];
  const ps = palabras.filter((p) => p.t.trim());
  if (ps.length === 0) return { nodos: [], paso: null, avisos: ["El OCR no encontró números en la grilla."] };
  const hMed = ps.map((p) => alto(p.b)).sort((a, b) => a - b)[Math.floor(ps.length / 2)] || 20;

  // Eje vertical: rotulos en la columna mas a la izquierda.
  const candIzq = ps.flatMap((p) => piezas(p, RE_EJE).map((q) => ({ ...q, p })));
  const xMin = Math.min(...candIzq.map((q) => q.p.b.x0));
  const izq = candIzq.filter((q) => q.p.b.x0 <= xMin + hMed * 3);
  // Eje horizontal: la fila mas baja con varios rotulos.
  const filas = new Map<number, typeof candIzq>();
  for (const q of candIzq) {
    if (izq.includes(q)) continue;
    const k = Math.round(q.y / hMed);
    filas.set(k, [...(filas.get(k) || []), q]);
  }
  const filaInf = [...filas.entries()].filter(([, v]) => v.length >= 3).sort((a, b) => b[0] - a[0])[0];
  const inf = filaInf ? filaInf[1] : [];

  const fy = ajusteRobusto(izq.map((q) => ({ px: q.y, v: num(q.texto) })));
  const fx = ajusteRobusto(inf.map((q) => ({ px: q.x, v: num(q.texto) })));
  if (!fx || !fy) return { nodos: [], paso: null, avisos: ["No se pudieron leer los rótulos de los ejes de la grilla."] };

  // Paso de la grilla: diferencia mas comun entre rotulos consecutivos.
  const valoresEje = [...new Set([...izq, ...inf].map((q) => Math.abs(num(q.texto))).filter((v) => v > 0))].sort((a, b) => a - b);
  const paso = valoresEje.length ? valoresEje[0]! : null;

  // Rango de la grilla segun los rotulos que siguen la recta del eje.
  const enRecta = (qs: typeof izq, f: { a: number; b: number }, eje: "x" | "y") =>
    qs.map((q) => num(q.texto)).filter((v, i) => Math.abs((eje === "x" ? qs[i]!.x : qs[i]!.y) - (f.a + f.b * v)) <= Math.max(8, 0.5 * Math.abs(f.b) * 19.685));
  const vx = enRecta(inf, fx, "x");
  const vy = enRecta(izq, fy, "y");
  const xsEje = [Math.min(...vx), Math.max(...vx)];
  const ysEje = [Math.min(...vy), Math.max(...vy)];

  // Partes de cada palabra que ya son rotulos de eje (no se leen como valores).
  const rangos = new Map<PalabraOcr, [number, number][]>();
  for (const e of [...izq, ...inf]) rangos.set(e.p, [...(rangos.get(e.p) || []), [e.i0, e.i1]]);
  const nodos = new Map<string, NodoGrilla>();
  for (const p of ps) {
    const r = rangos.get(p) || [];
    for (const q of piezas(p, /\.?\d{3}(?!\d)/g)) {
      if (r.some(([a, b]) => q.i0 < b && q.i1 > a)) continue;
      // fuera del marco: a la izquierda del eje vertical o bajo el eje horizontal
      if (izq.some((e) => e.p === p) && q.i0 === 0 && !r.length) continue;
      if (inf.length && q.y > Math.min(...inf.map((e) => e.y)) - hMed * 0.5) continue;
      const digitos = q.texto.replace(".", "");
      const valor = Number(digitos) / 1000;
      let x = (q.x - fx.a) / fx.b;
      let y = (q.y - fy.a) / fy.b;
      if (paso) {
        x = Math.round(x / paso) * paso;
        y = Math.round(y / paso) * paso;
      }
      // fuera del rango de los rotulos: basura del borde (otras tablas, notas)
      const margen = (paso ?? 0) * 0.6;
      if (x < xsEje[0]! - margen || x > xsEje[1]! + margen || y < ysEje[0]! - margen || y > ysEje[1]! + margen) continue;
      const clave = `${x.toFixed(2)}|${y.toFixed(2)}`;
      const previo = nodos.get(clave);
      if (!previo || valor > previo.valor) nodos.set(clave, { x, y, valor, original: `.${digitos}` });
    }
  }
  if (nodos.size === 0) avisos.push("No se encontraron valores dentro de la grilla.");
  return { nodos: [...nodos.values()], paso, avisos };
}

/** Pasa a metros segun la unidad de los ejes. */
export function factorUnidadEjes(contexto: string): { aM: number; unidad: string } {
  if (/inch/i.test(contexto)) return { aM: 0.0254, unidad: "pulgadas" };
  if (/\bmm\b/i.test(contexto)) return { aM: 0.001, unidad: "mm" };
  if (/\bcm\b/i.test(contexto)) return { aM: 0.01, unidad: "cm" };
  return { aM: 1, unidad: "m" };
}

/** Une las grillas leidas en un mapa para la tabla de revision. */
export function mapaDesdeGrillas(grillas: { resultado: ResultadoGrilla; contexto: string; pagina: number }[], textoPaginas: string): MapaExtraido {
  const puntos: PuntoExtraido[] = [];
  const avisos: string[] = [];
  const todo = `${textoPaginas} ${grillas.map((g) => g.contexto).join(" ")}`;
  let unidadValor = "µGy";
  let factorValor = 1;
  if (/mGy/i.test(todo) && !/[uµ]Gy/i.test(todo)) {
    unidadValor = "mGy";
    factorValor = 1000;
  }
  for (const [i, g] of grillas.entries()) {
    const { aM, unidad } = factorUnidadEjes(g.contexto);
    const vista = /vertical/i.test(g.contexto) ? "vista lateral" : /horizontal/i.test(g.contexto) ? "vista superior" : `grilla ${i + 1}`;
    for (const n of g.resultado.nodos) {
      const d = Math.hypot(n.x, n.y) * aM;
      if (d < 0.2 || d > 20) continue;
      puntos.push({
        distanciaM: Math.round(d * 100) / 100,
        kermaUGy: Math.round(n.valor * factorValor * 10000) / 10000,
        direccion: `${vista}: x ${(n.x * aM).toFixed(2)} m, y ${(n.y * aM).toFixed(2)} m`,
        original: `${n.original} (pág. ${g.pagina})`,
      });
    }
    avisos.push(...g.resultado.avisos.map((a) => `Grilla ${i + 1} (pág. ${g.pagina}): ${a}`));
    if (unidad === "pulgadas") avisos.push(`Grilla ${i + 1}: ejes en pulgadas convertidos a metros (1 in = 0,0254 m).`);
  }
  const porMas = /[uµ]?Gy\s*\/\s*1?\s*mAs|per\s+mAs/i.test(todo);
  const kv = todo.match(/(\d{2,3})\s*kV\b/i);
  if (porMas) avisos.push("Los valores son por mA·s: el mA·s de referencia se fija en 1. En el cálculo ingrese el mA·s por rotación de su protocolo.");
  avisos.push("Valores leídos por OCR: compárelos con el PDF (pueden faltar o confundirse números cerca de las líneas del dibujo).");
  puntos.sort((a, b) => a.distanciaM - b.distanciaM || b.kermaUGy - a.kermaUGy);
  return {
    equipo: (todo.match(/SOMATOM\s+[\w.]+(?:\s*&\s*[\w.]+)?/i)?.[0] || "").trim().slice(0, 60),
    kvpReferencia: kv ? Number(kv[1]) : null,
    mAsReferencia: porMas ? 1 : null,
    colimacionMm: null,
    tiempoRotacionS: null,
    ctdiVolMGy: null,
    dlpMGyCm: null,
    fantoma: /32\s*cm|body|cuerpo/i.test(todo) ? "cuerpo" : /16\s*cm|head|cabeza/i.test(todo) ? "cabeza" : "",
    unidadOriginal: porMas ? `${unidadValor}/mAs` : unidadValor,
    baseValor: porMas ? "por mA·s" : "",
    puntos,
    avisos,
  };
}
