/**
 * Entrega de dosímetros: lectura de la "LISTA DE ENVIO" del laboratorio
 * (Sievert Dosimetría OSL) y armado de la planilla de entrega del servicio.
 *
 * Módulo puro (sin base de datos ni navegador): lo usan la interfaz, la API y
 * las pruebas.
 *
 * Formato de la lista de envío (PDF con capa de texto):
 *   AÑO MES PAG. / 2026 10 1
 *   LISTA DE ENVIO  T4 - 2026
 *   CODIGO CLIENTE / 0908 MEDICINA NUCLEAR / 0908 HOSP. DR. HERNAN HENRIQUEZ ARAVENA
 *   CODIGO PARTICIPANTE | NOMBRE PARTICIPANTE | DOCUMENTO | TIPO | DOSÍMETRO | FIRMA | FECHA
 *   06103  APELLIDO APELLIDO,Nombre  17880981-4  I1  XA04400483L
 */
import { computeDv } from "@/lib/rut";
import type { Trimestre } from "@/lib/trimestres";

export interface ItemTexto {
  str: string;
  x: number;
  y: number;
  /** Página (desde 1). */
  page: number;
}

export interface FilaEntrega {
  /** Código de participante del laboratorio (5 dígitos). */
  codigo: string;
  /** Nombre en mayúsculas, apellidos primero: "PEREZ SOTO JUAN". */
  nombre: string;
  /** Cuerpo del RUN sin puntos. */
  run: string;
  dv: string;
  /** I1 cuerpo entero, I5 extremidad, etc. (tal como viene del laboratorio). */
  tipo: string;
  dosimetro: string;
}

/** Personas de un servicio (una o más hojas del PDF con el mismo CLIENTE). */
export interface GrupoServicio {
  servicio: string | null;
  cliente: string | null;
  codigoCliente: string | null;
  paginas: number[];
  filas: FilaEntrega[];
}

export interface ListaEnvio {
  servicio: string | null;
  cliente: string | null;
  codigoCliente: string | null;
  year: number | null;
  quarter: Trimestre | null;
  mes: number | null;
  filas: FilaEntrega[];
  /** Advertencias de lectura (RUT con DV inválido, filas duplicadas...). */
  avisos: string[];
  /** Un grupo por servicio cuando el PDF trae varias hojas/servicios. */
  grupos?: GrupoServicio[];
}

export const TIPOS_DOSIMETRO: Record<string, string> = {
  I1: "Cuerpo entero",
  I5: "Extremidad",
};

export function etiquetaTipo(tipo: string): string {
  return TIPOS_DOSIMETRO[tipo.toUpperCase()] ?? tipo;
}

/**
 * Reconstruye las líneas de la página a partir de las posiciones de pdf.js:
 * agrupa por altura (y) y ordena de izquierda a derecha.
 */
export function lineasDesdeItems(items: ItemTexto[], tolerancia = 3): string[] {
  return lineasPorPagina(items, tolerancia).flat();
}

/** Igual que lineasDesdeItems, pero separado por hoja del PDF. */
export function lineasPorPagina(items: ItemTexto[], tolerancia = 3): string[][] {
  const porPagina = new Map<number, ItemTexto[]>();
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const l = porPagina.get(it.page) ?? [];
    l.push(it);
    porPagina.set(it.page, l);
  }
  const paginas: string[][] = [];
  for (const page of [...porPagina.keys()].sort((a, b) => a - b)) {
    const lineas: string[] = [];
    const orden = porPagina.get(page)!.sort((a, b) => b.y - a.y || a.x - b.x);
    let fila: ItemTexto[] = [];
    let yRef = Number.NaN;
    const cerrar = () => {
      if (!fila.length) return;
      lineas.push(fila.sort((a, b) => a.x - b.x).map((i) => i.str.trim()).join(" ").replace(/\s+/g, " ").trim());
      fila = [];
    };
    for (const it of orden) {
      if (fila.length && Math.abs(it.y - yRef) > tolerancia) cerrar();
      if (!fila.length) yRef = it.y;
      fila.push(it);
    }
    cerrar();
    paginas.push(lineas);
  }
  return paginas;
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Nombre como en la lista de envío y la planilla: "APELLIDOS,Nombres".
 * "PALMA  PALMA ,Loreto Andrea" → "PALMA PALMA,Loreto Andrea".
 */
export function nombrePlanilla(raw: string): string {
  return raw
    .replace(/[\t\u00a0]/g, " ")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

// Fila de participante: código (4-6 dígitos), nombre, RUN-DV, tipo, código XA.
// El nombre no lleva dígitos; el RUN puede venir con o sin puntos.
const RE_FILA =
  /(?:^|\s)(\d{4,6})\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ'´`.\-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'´`.,\-\s]*?)\s+(\d{1,2}\.?\d{3}\.?\d{3})\s*-\s*([\dkK])\s+([A-Z]{1,2}\d{1,2})\s+(XA[\s-]?[0-9A-Z]{6,12})(?=\s|$)/g;

const RE_FILA_UNA = new RegExp(RE_FILA.source);

const RE_PERIODO = /\bT\s*([1-4])\s*[-–]\s*(20\d{2})\b/;

/** Lee la lista de envío desde sus líneas de texto (una línea por fila de la tabla). */
export function parsearListaEnvio(lineas: string[]): ListaEnvio {
  const avisos: string[] = [];
  const filas: FilaEntrega[] = [];
  const vistos = new Set<string>();
  let year: number | null = null;
  let quarter: Trimestre | null = null;
  let mes: number | null = null;
  let servicio: string | null = null;
  let cliente: string | null = null;
  let codigoCliente: string | null = null;

  let enCliente = false;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]!;
    const plano = sinTildes(l).toUpperCase();

    // Bloque "CODIGO | CLIENTE": la primera fila es el servicio ("0908 MEDICINA NUCLEAR"),
    // la segunda el establecimiento ("0908 HOSP. DR. ...").
    if (/PARTICIPANTE/.test(plano)) enCliente = false;
    else if (/\bCLIENTE\b/.test(plano) && !filas.length) { enCliente = true; continue; }
    else if (enCliente && !RE_FILA_UNA.test(l)) {
      const m = l.match(/^(\d{3,5})?\s*(.*?)\s*$/)!;
      const texto = (m[2] ?? "").replace(/\s+/g, " ").trim();
      if (texto && /[A-ZÁÉÍÓÚÜÑ]{3}/i.test(texto) && !/^C[OÓ]DIGO$/i.test(texto)) {
        if (/\b(HOSP|HOSPITAL|CLINICA|CLÍNICA|CESFAM|CENTRO)\b/i.test(texto)) cliente ??= texto;
        else servicio ??= texto;
        if (m[1]) codigoCliente ??= m[1];
      }
      continue;
    }

    if (quarter == null) {
      const m = plano.match(RE_PERIODO);
      if (m) {
        quarter = Number(m[1]) as Trimestre;
        year = Number(m[2]);
      }
    }

    // "AÑO MES PAG." y los valores "2026 10 1" (en la misma línea o en las siguientes).
    if (mes == null && /\bANO\b.*\bMES\b/.test(plano)) {
      const resto = [plano.slice(plano.search(/\bMES\b/)), lineas[i + 1] ?? "", lineas[i + 2] ?? ""].join(" ");
      const sig = resto.match(/\b(20\d{2})\s+(\d{1,2})\s+\d{1,3}\b/);
      if (sig) {
        const mm = Number(sig[2]);
        if (mm >= 1 && mm <= 12) mes = mm;
        if (year == null) year = Number(sig[1]);
      }
    }

    // Bloque CLIENTE: líneas "0908 TEXTO" antes del encabezado de participantes.
    if (!filas.length && /^\d{3,5}\s+[A-ZÁÉÍÓÚÜÑ]/.test(l) && !RE_FILA_UNA.test(l) && !/PARTICIPANTE/.test(plano)) {
      const m = l.match(/^(\d{3,5})\s+(.+)$/)!;
      const texto = m[2]!.replace(/\s+/g, " ").trim();
      if (/\b(HOSP|HOSPITAL|CLINICA|CLÍNICA|CESFAM|CENTRO)\b/i.test(texto)) {
        cliente ??= texto;
      } else {
        servicio ??= texto;
      }
      codigoCliente ??= m[1]!;
    }

    for (const m of l.matchAll(RE_FILA)) {
      const run = m[3]!.replace(/\./g, "");
      const dv = m[4]!.toUpperCase();
      const dosimetro = m[6]!.replace(/[\s-]/g, "").toUpperCase();
      const nombre = nombrePlanilla(m[2]!);
      if (vistos.has(dosimetro)) {
        avisos.push(`El dosímetro ${dosimetro} aparece más de una vez; se dejó una sola fila.`);
        continue;
      }
      vistos.add(dosimetro);
      if (computeDv(run) !== dv) avisos.push(`RUN ${run}-${dv} (${nombre}): el dígito verificador no calza; revíselo.`);
      filas.push({ codigo: m[1]!, nombre, run, dv, tipo: m[5]!.toUpperCase(), dosimetro });
    }
  }

  if (!filas.length) avisos.push("No se encontraron filas de participantes (código, nombre, RUN, tipo y dosímetro XA).");
  if (quarter == null) avisos.push("No se encontró el trimestre (ej.: «T4 - 2026»); selecciónelo a mano.");
  // Respaldo: "CODIGO CLIENTE 0908 MEDICINA NUCLEAR 0908 HOSP. ..." en el texto corrido
  // (cuando el PDF parte las celdas en líneas distintas).
  if (!servicio) {
    const corrido = lineas.join(" ").replace(/\s+/g, " ");
    const c = corrido.match(/CLIENTE\s+(\d{3,5})\s+(.+?)\s+\1\s+(.+?)\s+C[OÓ]DIGO\s+PARTICIPANTE/i);
    if (c) {
      codigoCliente ??= c[1]!;
      const [a, b] = [c[2]!.trim(), c[3]!.trim()];
      const esHosp = (t: string) => /\b(HOSP|HOSPITAL|CLINICA|CLÍNICA|CESFAM|CENTRO)\b/i.test(t);
      servicio = esHosp(a) ? b : a;
      cliente ??= esHosp(a) ? a : b;
    }
  }
  if (!servicio) avisos.push("No se encontró el servicio en el encabezado del PDF; selecciónelo a mano.");
  return { servicio, cliente, codigoCliente, year, quarter, mes, filas, avisos };
}

/**
 * Servicio de la lista de envío llevado a un servicio de la lista del sistema
 * (sin tildes ni mayúsculas, y con los alias del laboratorio: ANGIOGRAFIA,
 * DENTAL, CMA...). Devuelve null si no hay coincidencia.
 */
export function servicioDeLista(detectado: string | null, servicios: string[], alias: (s: string) => string | null): string | null {
  if (!detectado) return null;
  const clave = (s: string) => sinTildes(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const candidatos = [detectado, alias(detectado) ?? ""].filter(Boolean).map(clave);
  for (const c of candidatos) {
    const hit = servicios.find((s) => clave(s) === c);
    if (hit) return hit;
  }
  return null;
}

/** Lectura desde texto plano (OCR o PDF sin posiciones): todo en una línea. */
export function parsearTextoPlano(texto: string): ListaEnvio {
  const t = texto.replace(/\s+/g, " ");
  const base = parsearListaEnvio([t]);
  // CODIGO CLIENTE 0908 MEDICINA NUCLEAR 0908 HOSP. DR. ... CODIGO PARTICIPANTE
  const c = t.match(/CLIENTE\s+(\d{3,5})\s+(.+?)\s+\1\s+(.+?)\s+C[OÓ]DIGO\s+PARTICIPANTE/i);
  if (c) {
    base.codigoCliente ??= c[1]!;
    base.servicio ??= c[2]!.trim();
    base.cliente ??= c[3]!.trim();
  }
  return base;
}

/** 4, 2024 → "DOSIMETRIA TRIMESTRE 4-2024" (título de la planilla). */
export function tituloEntrega(quarter: number, year: number): string {
  return `DOSIMETRIA TRIMESTRE ${quarter}-${year}`;
}

/** Nombre de archivo seguro: "entrega-dosimetros-T4-2026-medicina-nuclear". */
export function archivoEntrega(servicio: string, quarter: number, year: number): string {
  const s = sinTildes(servicio).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `entrega-dosimetros-T${quarter}-${year}${s ? `-${s}` : ""}`;
}

/** Valida y limpia las filas que llegan desde la interfaz. */
export function limpiarFilas(raw: unknown): FilaEntrega[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const s = (k: string, max = 120) => String(o[k] ?? "").trim().slice(0, max);
      return {
        codigo: s("codigo", 12),
        nombre: nombrePlanilla(s("nombre")),
        run: s("run", 12).replace(/[^0-9]/g, ""),
        dv: s("dv", 1).toUpperCase(),
        tipo: s("tipo", 6).toUpperCase(),
        dosimetro: s("dosimetro", 20).toUpperCase().replace(/[^0-9A-Z]/g, ""),
      };
    })
    .filter((f) => f.nombre || f.dosimetro)
    .slice(0, 500);
}

const claveServicio = (s: string | null) => (s ? sinTildes(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim() : "");

/**
 * Lee el PDF hoja por hoja: cada hoja trae su bloque CLIENTE con el servicio
 * ("0908 MEDICINA NUCLEAR") y sus personas. Las personas se asignan al
 * servicio de su hoja; una hoja sin bloque CLIENTE continúa el servicio de la
 * anterior. Hojas del mismo servicio se juntan en un solo grupo.
 */
export function parsearPaginas(paginas: string[][]): ListaEnvio {
  const grupos: GrupoServicio[] = [];
  const avisos: string[] = [];
  const vistos = new Set<string>();
  let year: number | null = null;
  let quarter: Trimestre | null = null;
  let mes: number | null = null;
  let actual: GrupoServicio | null = null;

  paginas.forEach((lineas, i) => {
    const p = parsearListaEnvio(lineas);
    year ??= p.year;
    quarter ??= p.quarter;
    mes ??= p.mes;
    for (const a of p.avisos) if (!/^No se encontr/.test(a) && !avisos.includes(a)) avisos.push(a);
    if (!p.filas.length && !p.servicio) return;
    if (p.servicio || !actual) {
      const k = claveServicio(p.servicio);
      actual = grupos.find((g) => claveServicio(g.servicio) === k) ?? null;
      if (!actual) {
        actual = { servicio: p.servicio, cliente: p.cliente, codigoCliente: p.codigoCliente, paginas: [], filas: [] };
        grupos.push(actual);
      }
    }
    const g = actual as GrupoServicio;
    if (!g.paginas.includes(i + 1)) g.paginas.push(i + 1);
    for (const f of p.filas) {
      if (vistos.has(f.dosimetro)) {
        avisos.push(`El dosímetro ${f.dosimetro} aparece más de una vez; se dejó una sola fila.`);
        continue;
      }
      vistos.add(f.dosimetro);
      g.filas.push(f);
    }
  });

  const conFilas = grupos.filter((g) => g.filas.length);
  const filas = conFilas.flatMap((g) => g.filas);
  if (!filas.length) avisos.push("No se encontraron filas de participantes (código, nombre, RUN, tipo y dosímetro XA).");
  if (quarter == null) avisos.push("No se encontró el trimestre (ej.: «T4 - 2026»); selecciónelo a mano.");
  if (conFilas.some((g) => !g.servicio)) avisos.push("Una o más hojas no traen el servicio en el encabezado; selecciónelo a mano.");
  const primero = conFilas[0];
  return {
    servicio: primero?.servicio ?? null, cliente: primero?.cliente ?? null, codigoCliente: primero?.codigoCliente ?? null,
    year, quarter, mes, filas, avisos, grupos: conFilas,
  };
}
