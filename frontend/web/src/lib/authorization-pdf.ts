/**
 * Lectura automática de la autorización de operación a partir del texto del PDF:
 *  - Resolución de la SEREMI de Salud (equipos generadores de 2ª y 3ª categoría):
 *    N° y fecha del encabezado, equipo individualizado en la RESOLUCIÓN y datos
 *    del hospital en el CONSIDERANDO.
 *  - Autorización de operación de la CCHEN (instalaciones de 1ª categoría de
 *    medicina nuclear o radioterapia): N°, "válida hasta", explotador, tipo de
 *    instalación, autorización que deja sin efecto y materiales autorizados.
 *
 * Funciones puras: el texto se extrae en el navegador (pdf.js y, si el PDF es
 * un escaneo, OCR) y aquí solo se interpreta. El resultado es una propuesta
 * que el usuario confirma antes de guardar.
 */

/** Autoridad que otorga la autorización. */
export type Regulator = "seremi" | "cchen";

export interface AuthorizedMaterial {
  nuclide: string;
  form?: string;
  activity_gbq?: number;
  activity_mci?: number;
}

export interface AuthorizationFields {
  /** SEREMI de Salud (equipos de 2ª/3ª categoría) o CCHEN (instalaciones de 1ª categoría). */
  regulator?: Regulator;
  authorization_number?: string;
  authorization_date?: string; // AAAA-MM-DD
  authorization_expiry?: string; // AAAA-MM-DD
  authorizing_entity?: string;
  installation_category?: string; // "1ª" | "2ª" | "3ª"
  validity_years?: number;
  /** La resolución se prorroga automática y sucesivamente por períodos iguales. */
  auto_renewal?: boolean;
  /** N° de trámite / solicitud que originó la autorización. */
  request_number?: string;

  // ── Equipo individualizado (resolución SEREMI) ──
  equipment_type?: string;
  brand?: string;
  model?: string;
  serial_number?: string;
  manufacture_year?: number;
  tube_serial?: string;
  kvp_max?: number;
  ma_max?: number;
  installed_address?: string;

  // ── Titular / explotador (CONSIDERANDO o ficha CCHEN) ──
  holder_name?: string;
  holder_rut?: string;
  legal_representative?: string;
  legal_representative_rut?: string;
  holder_address?: string;
  holder_comuna?: string;

  // ── Instalación de 1ª categoría (CCHEN) ──
  practice?: "mn" | "rt";
  installation_type?: string;
  superseded_number?: string;
  authorized_materials?: AuthorizedMaterial[];
  description?: string;

  /** Qué se leyó y de dónde, para mostrarlo al usuario. */
  notes: string[];
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

const NUM_PALABRA: Record<string, number> = {
  un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

export function addYears(isoDate: string, years: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC((y ?? 2000) + years, (m ?? 1) - 1, d ?? 1));
  // 29-feb → 28-feb
  if (dt.getUTCDate() !== d) dt.setUTCDate(0);
  return dt.toISOString().slice(0, 10);
}

interface FoundDate {
  iso: string;
  index: number;
}

/** Todas las fechas del texto, en orden de aparición (texto sin tildes, minúsculas). */
export function findDates(text: string): FoundDate[] {
  const t = strip(text).toLowerCase();
  const out: FoundDate[] = [];
  const reLarga = /(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s*(?:de|del)?\s*(\d{4})/g;
  for (const m of t.matchAll(reLarga)) {
    const v = iso(Number(m[3]), MESES[m[2]!]!, Number(m[1]));
    if (v) out.push({ iso: v, index: m.index ?? 0 });
  }
  const reNum = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})\b/g;
  for (const m of t.matchAll(reNum)) {
    const v = iso(Number(m[3]), Number(m[2]), Number(m[1]));
    if (v) out.push({ iso: v, index: m.index ?? 0 });
  }
  const reIso = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  for (const m of t.matchAll(reIso)) {
    const v = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) out.push({ iso: v, index: m.index ?? 0 });
  }
  return out.sort((a, b) => a.index - b.index);
}

/** Primera fecha que aparece dentro de `ventana` caracteres después de la posición dada. */
function dateAfter(dates: FoundDate[], pos: number, ventana = 120): FoundDate | null {
  return dates.find((d) => d.index >= pos && d.index - pos <= ventana) ?? null;
}

/** Minúsculas y sin tildes, carácter por carácter: conserva las posiciones del texto original. */
function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const f = strip(ch).toLowerCase();
    out += f.length === ch.length ? f : ch.length === 1 ? (f[0] ?? ch) : ch;
  }
  return out;
}

const clean = (s: string | undefined) =>
  s?.replace(/\s+/g, " ").replace(/^[\s,;:.\-]+|[\s,;:\-]+$/g, "").replace(/\s+\.$/, "").trim() || undefined;

const toNum = (s: string | undefined) => {
  if (!s) return undefined;
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

/** RUT chileno normalizado: 61.602.232-6 */
export function formatRut(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = raw.replace(/[^0-9kK]/g, "").toUpperCase().match(/^(\d{7,8})([0-9K])$/);
  if (!m) return clean(raw);
  const body = m[1]!.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${body}-${m[2]}`;
}

const RUT_RE = String.raw`(\d{1,2}\.?\d{3}\.?\d{3}\s*-\s*[\dk])`;

const REGIONES: [RegExp, string][] = [
  [/araucania/, "La Araucanía"], [/los rios/, "Los Ríos"], [/los lagos/, "Los Lagos"], [/biobio|bio bio/, "Biobío"],
  [/nuble/, "Ñuble"], [/maule/, "Maule"], [/o.?higgins/, "O'Higgins"], [/metropolitana/, "Metropolitana"],
  [/valparaiso/, "Valparaíso"], [/coquimbo/, "Coquimbo"], [/atacama/, "Atacama"], [/antofagasta/, "Antofagasta"],
  [/tarapaca/, "Tarapacá"], [/arica/, "Arica y Parinacota"], [/aysen/, "Aysén"], [/magallanes/, "Magallanes"],
];

/** Decide si el documento es de la SEREMI de Salud o de la CCHEN. */
export function detectRegulator(raw: string): Regulator | undefined {
  const t = fold(raw.replace(/\s+/g, " "));
  const count = (re: RegExp) => (t.match(re) ?? []).length;
  const seremi = count(/seremi|secretari[ao] regional ministerial de salud|minsal/g);
  const cchen =
    count(/comision chilena de energia nuclear|\bcchen\b/g) * 2 +
    count(/ley n\W{0,3}\s*18\.302/g) +
    count(/\bexplotador\b/g) +
    (/autorizacion de operacion\s*n\W{0,3}\s*(?:mn|rt)\s*\d/.test(t) ? 3 : 0);
  if (!seremi && !cchen) return undefined;
  return cchen > seremi ? "cchen" : "seremi";
}

export function parseAuthorizationText(raw: string): AuthorizationFields {
  const notes: string[] = [];
  const out: AuthorizationFields = { notes };
  const text = raw.replace(/\s+/g, " ");
  const t = fold(text);
  const dates = findDates(text);

  /** Ejecuta `re` sobre el texto sin tildes y devuelve el grupo en el texto original (con tildes y mayúsculas). */
  const grab = (re: RegExp, from = 0, to = t.length, group = 1): string | undefined => {
    const seg = t.slice(from, to);
    const m = re.exec(seg);
    if (!m || m[group] === undefined) return undefined;
    const off = m[0].indexOf(m[group]!);
    const start = from + (m.index ?? 0) + Math.max(0, off);
    return clean(text.slice(start, start + m[group]!.length));
  };

  const regulator = detectRegulator(text);
  if (regulator) {
    out.regulator = regulator;
    notes.push(regulator === "cchen" ? "Documento de la Comisión Chilena de Energía Nuclear (CCHEN)" : "Resolución de la SEREMI de Salud");
  }

  // ── N° y fecha en el encabezado de la resolución SEREMI ──
  // "RESOLUCIÓN N° : 2309663529 FECHA : 23/01/2024" (al inicio del documento; se ignoran las
  // resoluciones citadas en VISTOS).
  const head = /resolucion(?:\s+exenta)?\s*n\s*[°º.]?\s*:?\s*([0-9][0-9a-z\-\/.]*?)\s*,?\s*(?:de\s+)?fecha\s*:?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}\s+de\s+[a-z]+\s+de\s+\d{4})/.exec(t);
  if (head) {
    out.authorization_number = head[1]!.replace(/[.]+$/, "").toUpperCase();
    const d = findDates(text.slice(head.index + head[0].length - head[2]!.length, head.index + head[0].length))[0];
    if (d) out.authorization_date = d.iso;
    notes.push(`N° de resolución y fecha leídos del encabezado`);
  }

  // ── N° de autorización CCHEN: "AUTORIZACIÓN DE OPERACIÓN Nº MN 038-062-042" ──
  if (!out.authorization_number) {
    const m = /autorizacion de operacion\s*n\s*[°º.]?\s*:?\s*([a-z]{1,4}\s*\d{2,4}(?:\s*-\s*\d{2,4}){1,3})/.exec(t);
    if (m && !/dejar sin efecto\s+(?:la\s+)?$/.test(t.slice(Math.max(0, m.index - 25), m.index))) {
      out.authorization_number = m[1]!.toUpperCase().replace(/\s*-\s*/g, "-").replace(/^([A-Z]+)\s*/, "$1 ");
      notes.push(`N° de autorización: ${out.authorization_number}`);
    }
  }

  // ── Otros formatos de N° ──
  if (!out.authorization_number) {
    const numPatterns: [RegExp, string][] = [
      [/autorizacion\s+(?:sanitaria\s+)?(?:de\s+operacion\s+)?(?:n|no|nro|numero)\s*[°º.:]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/, "N° de autorización"],
      [/(?:n|no|nro|numero)\s*[°º.]?\s*(?:de\s+)?autorizacion\s*[:.]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/, "N° de autorización"],
      [/licencia\s+(?:de\s+operacion\s+)?(?:n|no|nro|numero)\s*[°º.:]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/, "N° de licencia"],
      [/res(?:olucion|\.)?\s*(?:exenta|ex\.?)?\s*(?:n|no|nro|numero)\s*[°º.:]?\s*([0-9][0-9\-\/.]*)/, "N° de resolución"],
    ];
    for (const [re, label] of numPatterns) {
      const m = t.match(re);
      if (m && m[1]) {
        const v = m[1].replace(/[.]+$/, "").toUpperCase();
        if (v.length >= 2) {
          out.authorization_number = v;
          notes.push(`${label}: ${v}`);
          break;
        }
      }
    }
  }

  // ── Entidad que autoriza ──
  if (regulator === "cchen" || (!regulator && /comision chilena de energia nuclear|\bcchen\b/.test(t))) {
    out.authorizing_entity = "CCHEN";
  } else if (regulator === "seremi" || /secretaria regional ministerial de salud|\bseremi\b/.test(t)) {
    let region = "";
    for (const m of t.matchAll(/seremi(?!enlinea)|secretari[ao] regional ministerial de salud/g)) {
      const near = t.slice(m.index ?? 0, (m.index ?? 0) + 90);
      region = REGIONES.find(([re]) => re.test(near))?.[1] ?? "";
      if (region) break;
    }
    out.authorizing_entity = region ? `SEREMI de Salud Región de ${region}` : "SEREMI de Salud";
  }
  if (out.authorizing_entity) notes.push(`Entidad: ${out.authorizing_entity}`);

  // ── Categoría de instalación ──
  const cat = t.match(/(primera|segunda|tercera|1\s*[aª°]|2\s*[aª°]|3\s*[aª°])\s*categoria/);
  if (cat?.[1]) {
    const c = cat[1];
    out.installation_category = /primera|1/.test(c) ? "1ª" : /segunda|2/.test(c) ? "2ª" : "3ª";
    notes.push(`Instalación de ${out.installation_category} categoría`);
  }

  // ── Fecha de emisión (si no vino en el encabezado) ──
  if (!out.authorization_date) {
    const emisionKeys = [/fecha\s+de\s+(?:emision|resolucion|otorgamiento)/, /emitid[ao]\s+(?:el|con fecha)/, /otorgad[ao]\s+(?:el|con fecha)/, /\b(?:temuco|santiago|angol|villarrica|concepcion)\s*,/, /con\s+fecha/];
    for (const k of emisionKeys) {
      const m = k.exec(t);
      if (m) {
        const d = dateAfter(dates, m.index, 60);
        if (d) {
          out.authorization_date = d.iso;
          break;
        }
      }
    }
  }

  // ── Vencimiento explícito ──
  const vencKeys = [/(?:valida|vigente|vigencia)\s+hasta(?:\s+el)?/, /fecha\s+de\s+(?:vencimiento|expiracion|termino)/, /vence(?:\s+el)?/, /vencimiento/, /expira(?:\s+el)?/];
  for (const k of vencKeys) {
    const m = k.exec(t);
    if (m) {
      const d = dateAfter(dates, m.index, 60);
      if (d) {
        out.authorization_expiry = d.iso;
        notes.push("Vigencia leída del texto");
        break;
      }
    }
  }

  // ── Plazo en años y prórroga automática ──
  const plazo = t.match(/(?:vigencia|plazo|periodo|duracion|valida|vigente)[^.]{0,60}?\b(\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s*(?:\(\s*\d{1,2}\s*\)\s*)?anos?\b/);
  if (plazo?.[1]) {
    const y = /^\d+$/.test(plazo[1]) ? Number(plazo[1]) : NUM_PALABRA[plazo[1]];
    if (y && y > 0 && y <= 15) {
      out.validity_years = y;
      notes.push(`Plazo de vigencia: ${y} año${y > 1 ? "s" : ""}`);
    }
  }
  if (/(?:automatica y sucesivamente|automaticamente) prorrogad|prorroga automatica|renovacion automatica/.test(t)) {
    out.auto_renewal = true;
    notes.push("Se prorroga automáticamente por períodos iguales");
  }

  // Sin fecha de emisión explícita, la SEREMI usa la primera fecha del documento; en la CCHEN
  // las primeras fechas son de decretos citados, así que no se adivina.
  if (!out.authorization_date && dates.length && regulator !== "cchen") {
    const d = dates.find((x) => x.iso !== out.authorization_expiry);
    if (d) out.authorization_date = d.iso;
  }
  if (out.authorization_date) notes.push(`Fecha de emisión: ${out.authorization_date}`);

  if (!out.authorization_expiry && out.authorization_date && out.validity_years) {
    out.authorization_expiry = addYears(out.authorization_date, out.validity_years);
    notes.push(`Vigencia calculada: emisión + ${out.validity_years} años`);
  }
  if (out.authorization_expiry && out.authorization_date && out.authorization_expiry <= out.authorization_date) {
    delete out.authorization_expiry;
  }

  if (regulator === "cchen") parseCchen(t, text, grab, out);
  else parseSeremi(t, grab, out);

  // ── Datos del equipo rotulados ("Marca: … Modelo: … N° de serie: …") en otros formatos ──
  const campo = (re: RegExp) => clean(text.match(re)?.[1]?.replace(/[,;.]+$/, ""));
  out.brand ??= campo(/marca\s*[:\-]\s*([A-Za-z0-9][\w .\-&]{1,40}?)(?=\s+(?:modelo|n[°º]|serie|a[nñ]o)\b|[,;\n]|$)/i);
  out.model ??= campo(/modelo\s*[:\-]\s*([A-Za-z0-9][\w .\-\/]{1,40}?)(?=\s+(?:marca|n[°º]|serie|a[nñ]o)\b|[,;\n]|$)/i);
  out.serial_number ??= campo(/(?:n[°º]?\s*(?:de\s+)?serie|serial)\s*[:\-]\s*([A-Za-z0-9][\w\-\/]{2,30})/i);

  return out;
}

type Grab = (re: RegExp, from?: number, to?: number, group?: number) => string | undefined;

function parseSeremi(t: string, grab: Grab, out: AuthorizationFields) {
  const { notes } = out;
  // ── CONSIDERANDO: datos del hospital (titular) ──
  const cIni = t.search(/considerando/);
  const cFin = cIni >= 0 ? t.slice(cIni).search(/\bresolucion\b|\bresuelvo\b|autorizase/) : -1;
  const from = cIni >= 0 ? cIni : 0;
  const to = cIni >= 0 && cFin > 0 ? cIni + cFin : t.length;
  out.request_number = grab(/(?:tramite|solicitud)\s*n\s*[°º.]?\s*:?\s*(\d{4,})/, from, to);
  out.holder_name = grab(/presentada por\s+(?:el\s+|la\s+)?(.+?)\s*,?\s*rut\b/, from, to);
  out.holder_rut = formatRut(grab(new RegExp(String.raw`rut\s*n?\s*[°º.]?\s*:?\s*` + RUT_RE), from, to));
  out.legal_representative = grab(/representad[oa]\s+(?:legalmente\s+)?por\s+(?:(?:d|don|dona|sr|sra|dr|dra)\.?\s+)?(.+?)\s*,?\s*(?:run|rut|c\.?i\.?|cedula)\b/, from, to);
  out.legal_representative_rut = formatRut(grab(new RegExp(String.raw`(?:run|c\.?i\.?|cedula)\s*n?\s*[°º.]?\s*:?\s*` + RUT_RE), from, to));
  out.holder_address = grab(/domicilio en\s+(.+?)\s*,?\s*(?:de\s+)?la comuna|domicilio en\s+(.+?)(?=,|\s+mediante)/, from, to) ?? grab(/domicilio en\s+(.+?)(?=,|\s+mediante)/, from, to);
  out.holder_comuna = grab(/comuna de\s+([a-z ]+?)\s*(?:,|\s+mediante|\s+region|\.|$)/, from, to);
  if (out.holder_name || out.holder_rut) notes.push("Datos del titular leídos del CONSIDERANDO");

  // ── RESOLUCIÓN: equipo individualizado ──
  const rIni = Math.max(t.search(/autorizase/), cIni >= 0 && cFin > 0 ? cIni + cFin : 0);
  const rEnd = (() => {
    const i = t.slice(rIni).search(/\s2\s*\.\s*-|ya individualizad/);
    return i > 0 ? rIni + i : Math.min(t.length, rIni + 900);
  })();
  const g = (re: RegExp) => grab(re, rIni, rEnd);
  const stop = String.raw`(?=\s*,|\s+(?:marca|serie|modelo|ano\s+(?:de\s+)?fabricacion|n\s*[°º]|con\s+un|instalad))`;
  out.equipment_type = g(new RegExp(String.raw`del tipo\s+(.+?)` + stop));
  out.brand = g(new RegExp(String.raw`marca\s*:?\s+(.+?)` + stop));
  out.serial_number = g(new RegExp(String.raw`(?:n\s*[°º]?\s*(?:de\s+)?)?serie(?!\s+(?:de(?:l)?\s+)?tubo)\s*(?:n\s*[°º]\s*)?:?\s+(.+?)` + stop));
  out.model = g(new RegExp(String.raw`modelo\s*:?\s+(.+?)` + stop));
  out.manufacture_year = toNum(g(/ano\s+(?:de\s+)?fabricacion\s*:?\s*(\d{4})/));
  out.tube_serial = g(/serie\s+(?:de(?:l)?\s+)?tubo\s*(?:n\s*[°º]\s*)?:?\s*([a-z0-9][a-z0-9\-\/]*)/);
  out.kvp_max = toNum(g(/(?:kilovoltaje|kvp)[^0-9]{0,30}?(\d+(?:[.,]\d+)?)\s*k\s*v/));
  out.ma_max = toNum(g(/corriente[^0-9]{0,30}?(\d+(?:[.,]\d+)?)\s*m\s*a\b/));
  out.installed_address = g(/instalad[oa]\s+en\s+(.+?)(?=\s+de propiedad|\s*,\s*ya individualizad|$)/);
  if (out.equipment_type || out.brand || out.serial_number) notes.push("Equipo individualizado leído de la resolución");
  if (!out.holder_name) out.holder_name = g(/de propiedad de\s+(.+?)(?=\s*,|$)/);
}

function parseCchen(t: string, text: string, grab: Grab, out: AuthorizationFields) {
  const { notes } = out;
  const sup = /dejar sin efecto\s+(?:la\s+)?autorizacion de operacion\s*n\s*[°º.]?\s*:?\s*([a-z]{1,4}\s*\d{2,4}(?:\s*-\s*\d{2,4}){1,3})/.exec(t);
  if (sup) {
    out.superseded_number = sup[1]!.toUpperCase().replace(/\s*-\s*/g, "-").replace(/^([A-Z]+)\s*/, "$1 ");
    notes.push(`Reemplaza a la autorización N° ${out.superseded_number}`);
  }
  out.request_number = grab(/solicitud(?:\s+de\s+servicio)?\s*n\s*[°º.]?\s*:?\s*(\d{3,})/);
  // Ficha de la instalación: TIPO DE INSTALACIÓN · EXPLOTADOR · RUT · REPRESENTANTE LEGAL · DIRECCIÓN
  const fIni = Math.max(0, t.search(/tipo de instalacion|\bexplotador\s+[a-z]/));
  const fFin = (() => {
    const i = t.slice(fIni).search(/\bdescripcion\b|condiciones y exigencias/);
    return i > 0 ? fIni + i + 12 : Math.min(t.length, fIni + 800);
  })();
  const f = (re: RegExp) => grab(re, fIni, fFin);
  out.installation_type = f(/tipo de instalacion\s*:?\s+(.+?)\s*\.?\s+explotador\b/);
  out.holder_name = f(/explotador\s*:?\s+(.+?)\s*\.?\s+rut\b/);
  out.holder_rut = formatRut(f(new RegExp(String.raw`rut\s*n?\s*[°º.]?\s*:?\s*` + RUT_RE)));
  out.legal_representative = f(/representante legal\s*:?\s+(.+?)\s+(?:direccion|domicilio|rut)\b/);
  out.holder_address = f(/(?:direccion|domicilio)\s*:?\s+(.+?)\s*\.?\s+(?:descripcion|condiciones)\b/);
  if (out.holder_address) {
    out.holder_comuna = clean(out.holder_address.match(/comuna\s+de\s+([^,.]+)/i)?.[1]);
  }
  if (out.holder_name) notes.push("Datos del explotador leídos");

  const num = out.authorization_number ?? "";
  if (/^MN\b/.test(num) || (!/^RT\b/.test(num) && /medicina nuclear/.test(t) && !/radioterapia|teleterapia|acelerador lineal|braquiterapia/.test(t))) out.practice = "mn";
  else if (/^RT\b/.test(num) || /radioterapia|teleterapia|acelerador lineal|braquiterapia|cobaltoterapia/.test(t)) out.practice = "rt";

  const dIni = t.search(/\bdescripcion\b/);
  if (dIni >= 0) {
    const dFin = t.slice(dIni).search(/condiciones y exigencias/);
    const desc = text.slice(dIni + "descripcion".length, dFin > 0 ? dIni + dFin : dIni + 1500).trim();
    out.description = clean(desc)?.slice(0, 1500);
  }

  // Tabla "Material radiactivo · Forma · Actividad [GBq] · Actividad [mCi]"
  const mIni = t.search(/material radiactivo\s+forma\s+actividad/);
  if (mIni >= 0) {
    const hdr = /actividad\s*\[\s*m\s*ci\s*\]/.exec(t.slice(mIni));
    const sIni = hdr ? mIni + (hdr.index ?? 0) + hdr[0].length : mIni;
    const sFin = (() => {
      const i = t.slice(sIni).search(/\s[b-z]\s*[.)]\s|\ssala\b|\scondiciones\b/);
      return i > 0 ? sIni + i : sIni + 400;
    })();
    const segT = t.slice(sIni, sFin);
    const segO = text.slice(sIni, sFin);
    const re = /\s*(.+?)\s+(capsula|capsulas|solucion|solido|liquido|gas|fuente sellada|sellada|polvo)\s+(\d+(?:[.,]\d+)?)\s+(\d{1,3}(?:[ .]\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)(?=\s+[a-z]|\s*$)/g;
    const mats: AuthorizedMaterial[] = [];
    for (const m of segT.matchAll(re)) {
      const i = m.index ?? 0;
      const orig = segO.slice(i, i + m[0].length);
      const nuclide = clean(segO.slice(i, i + m[0].indexOf(m[2]!)))!.replace(/\s*-\s*/g, "-").replace(/\s*\/\s*/g, "/");
      const form = clean(orig.slice(m[0].indexOf(m[2]!), m[0].indexOf(m[2]!) + m[2]!.length));
      mats.push({ nuclide, form, activity_gbq: toNum(m[3]), activity_mci: toNum(m[4]!.replace(/[ .](?=\d{3}\b)/g, "")) });
    }
    if (mats.length) {
      out.authorized_materials = mats;
      notes.push(`${mats.length} material${mats.length > 1 ? "es" : ""} radiactivo${mats.length > 1 ? "s" : ""} autorizado${mats.length > 1 ? "s" : ""}`);
    }
  }
}

/**
 * Vigencia efectiva: si la resolución se prorroga automáticamente por períodos
 * iguales (p. ej. 3 años, art. 7° del Código Sanitario), el vencimiento se
 * corre en ese plazo hasta quedar en el futuro.
 */
export function effectiveExpiry(expiry: string | null | undefined, years: number | null | undefined, autoRenewal: boolean | null | undefined, today = new Date()): string | null {
  if (!expiry) return null;
  let e = String(expiry).slice(0, 10);
  const y = Number(years);
  if (!autoRenewal || !y || y <= 0) return e;
  const hoy = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  for (let i = 0; i < 50 && e < hoy; i++) e = addYears(e, y);
  return e;
}

/** Estado de vigencia de una autorización. */
export type AuthState = "vigente" | "por_vencer" | "vencida" | "sin_fecha" | "sin_autorizacion";

export function authorizationState(number: string | null | undefined, expiry: string | null | undefined, today = new Date()): { state: AuthState; days: number | null } {
  if (!number && !expiry) return { state: "sin_autorizacion", days: null };
  if (!expiry) return { state: "sin_fecha", days: null };
  const e = new Date(String(expiry).slice(0, 10) + "T00:00:00");
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((e.getTime() - t0.getTime()) / 86400000);
  if (days < 0) return { state: "vencida", days };
  if (days <= 90) return { state: "por_vencer", days };
  return { state: "vigente", days };
}

export const AUTH_STATE_LABEL: Record<AuthState, string> = {
  vigente: "Autorización vigente",
  por_vencer: "Autorización por vencer",
  vencida: "Autorización vencida",
  sin_fecha: "Autorización sin vigencia",
  sin_autorizacion: "Sin autorización",
};

export const AUTH_STATE_CLASS: Record<AuthState, string> = {
  vigente: "bg-green-100 text-green-800",
  por_vencer: "bg-amber-100 text-amber-800",
  vencida: "bg-red-100 text-red-800",
  sin_fecha: "bg-muted text-muted-foreground",
  sin_autorizacion: "bg-red-50 text-red-700",
};
