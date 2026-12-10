/**
 * Lectura automática de la resolución de AUTORIZACIÓN DE DESEMPEÑO de un
 * trabajador (D.S. N° 133/84 MINSAL) a partir del texto del PDF.
 *
 * Formato de referencia: resolución exenta de la SEREMI de Salud emitida por
 * seremienlinea.minsal.cl ("RESOLUCIÓN EXENTA N° : …  FECHA : dd/mm/aaaa",
 * "AUTORÍZASE a don(ña) NOMBRE, RUN 12345678-9 para desempeñarse en
 * instalaciones radiactivas de 1°, 2° y 3° categoría", "vigencia hasta el día
 * dd/mm/aaaa"). Los patrones son tolerantes para aceptar también resoluciones
 * antiguas, escaneadas (OCR) o de la CCHEN.
 *
 * Funciones puras: el texto se extrae en el navegador (pdf.js y, si el PDF es
 * un escaneo, OCR) y aquí solo se interpreta. El resultado es una PROPUESTA
 * que el usuario revisa y corrige antes de guardar; nunca se guarda sola.
 */

import { findDates, addYears } from "@/lib/authorization-pdf";
import { cleanRut, formatRut, isValidRut } from "@/lib/rut";

/** De dónde salió cada valor: leído literalmente, deducido/calculado, o no encontrado. */
export type FieldSource = "leido" | "calculado";

export interface DesempenoFields {
  /** N° de la resolución (= N° de autorización en la ficha del trabajador). */
  authorization_number?: string;
  /** Fecha de la resolución, AAAA-MM-DD. */
  authorization_issue_date?: string;
  /** Vigencia hasta, AAAA-MM-DD. */
  authorization_expiry_date?: string;
  /** RUN formateado 12.345.678-9. */
  rut?: string;
  rut_valid?: boolean;
  /** Nombre completo tal como aparece en la resolución. */
  full_name?: string;
  last_name_1?: string;
  last_name_2?: string;
  first_names?: string;
  address?: string;
  /** "1ª, 2ª y 3ª" */
  authorization_categories?: string;
  /** Nueva o renovación. */
  authorization_kind?: "Nueva" | "Renovación";
  /** "SEREMI de Salud Región de La Araucanía" | "CCHEN" */
  authorization_entity?: string;
  /** N° de trámite + código de validación (seremienlinea.minsal.cl). */
  authorization_validation?: string;
  request_number?: string;
  request_date?: string;
  signer?: string;
  /** Restricción del alcance (p. ej. "no faculta para la operación directa…"). */
  scope_note?: string;
  /** Origen de cada campo, para mostrar "leído" / "calculado" al usuario. */
  sources: Partial<Record<keyof Omit<DesempenoFields, "sources" | "warnings">, FieldSource>>;
  /** Advertencias para el usuario (RUN inválido, fechas incoherentes, …). */
  warnings: string[];
}

/** Años de vigencia de la autorización de desempeño (D.S. 133/84, art. 11). */
export const DESEMPENO_VIGENCIA_ANOS = 3;

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

const REGIONES: [RegExp, string][] = [
  [/araucania/, "La Araucanía"], [/los rios/, "Los Ríos"], [/los lagos/, "Los Lagos"], [/biobio|bio bio/, "Biobío"],
  [/nuble/, "Ñuble"], [/maule/, "Maule"], [/o.?higgins/, "O'Higgins"], [/metropolitana/, "Metropolitana"],
  [/valparaiso/, "Valparaíso"], [/coquimbo/, "Coquimbo"], [/atacama/, "Atacama"], [/antofagasta/, "Antofagasta"],
  [/tarapaca/, "Tarapacá"], [/arica/, "Arica y Parinacota"], [/aysen/, "Aysén"], [/magallanes/, "Magallanes"],
];

/** Partículas que forman parte de un apellido compuesto ("DE LA FUENTE", "DEL RÍO"). */
const PARTICULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "VAN", "VON", "DER", "DEN", "DA", "DI", "MC"]);

/** Pasa "DIEGO ARMANDO" a "Diego Armando" (los apellidos se guardan en mayúsculas). */
export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (PARTICULAS.has(w.toUpperCase()) && w.length <= 3 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Separa un nombre chileno escrito "NOMBRES APELLIDO_PATERNO APELLIDO_MATERNO"
 * (orden de las resoluciones) en sus partes. Agrupa partículas de apellidos
 * compuestos. Es una propuesta: el usuario puede corregirla.
 */
export function splitChileanName(full: string): { first_names: string; last_name_1: string; last_name_2: string } {
  const tokens = full.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  // Agrupa partículas con la palabra siguiente, de derecha a izquierda.
  const groups: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const tok = tokens[i]!;
    if (groups.length && PARTICULAS.has(strip(tok).toUpperCase()) && groups.length <= 2 && i > 0) {
      groups[0] = `${tok} ${groups[0]}`;
    } else {
      groups.unshift(tok);
    }
  }
  if (groups.length <= 1) return { first_names: groups[0] ?? "", last_name_1: "", last_name_2: "" };
  if (groups.length === 2) return { first_names: groups[0]!, last_name_1: groups[1]!, last_name_2: "" };
  const last_name_2 = groups.pop()!;
  const last_name_1 = groups.pop()!;
  return { first_names: groups.join(" "), last_name_1, last_name_2 };
}

function normalizeCategories(raw: string): string | undefined {
  const t = strip(raw).toLowerCase();
  const set = new Set<number>();
  for (const m of t.matchAll(/\b([123])\s*(?:°|º|ª|a\b|era|da|ra)?/g)) set.add(Number(m[1]));
  if (/primera/.test(t)) set.add(1);
  if (/segunda/.test(t)) set.add(2);
  if (/tercera/.test(t)) set.add(3);
  const list = [...set].filter((n) => n >= 1 && n <= 3).sort().map((n) => `${n}ª`);
  if (!list.length) return undefined;
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")} y ${list[list.length - 1]}`;
}

/** Limpia el nombre leído (quita "don(ña)", comas, "Sr.", espacios dobles). */
function cleanName(s: string): string {
  return s
    .replace(/\b(?:don\s*\(\s*[ñn]a\s*\)|don[ñn]a|don|sr[a]?\.?|se[ñn]or[a]?)\s+/gi, "")
    .replace(/[,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseDesempenoText(raw: string, today: Date = new Date()): DesempenoFields {
  const out: DesempenoFields = { sources: {}, warnings: [] };
  const set = <K extends keyof Omit<DesempenoFields, "sources" | "warnings">>(k: K, v: DesempenoFields[K], src: FieldSource = "leido") => {
    if (v === undefined || v === null || v === "") return;
    out[k] = v;
    out.sources[k] = src;
  };

  // NFC: así quitar tildes no cambia la longitud y los índices de `t` sirven sobre `text`.
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  // Texto sin tildes y en minúsculas, de la MISMA longitud que `text`.
  const t = strip(text).toLowerCase();
  const T = strip(text); // conserva mayúsculas, sin tildes, mismos índices que t
  const dates = findDates(text);
  const dateAfter = (pos: number, ventana = 60) => dates.find((d) => d.index >= pos && d.index - pos <= ventana) ?? null;

  // ── N° de resolución ──
  const numPatterns: RegExp[] = [
    /resolucion\s+(?:exenta|ex\.?)\s*(?:n|no|nro|numero)?\s*[°º.]?\s*[:.]?\s*([a-z0-9][a-z0-9\-\/]*\d[a-z0-9\-\/]*)/,
    /res\.?\s*ex(?:enta|\.)?\s*(?:n|no|nro)?\s*[°º.]?\s*[:.]?\s*([a-z0-9][a-z0-9\-\/]*\d[a-z0-9\-\/]*)/,
    /autorizacion\s+de\s+desempeno\s*(?:n|no|nro|numero)\s*[°º.]?\s*[:.]?\s*([a-z0-9][a-z0-9\-\/]*\d[a-z0-9\-\/]*)/,
    /resolucion\s*(?:n|no|nro|numero)\s*[°º.]?\s*[:.]?\s*([a-z0-9][a-z0-9\-\/]*\d[a-z0-9\-\/]*)/,
  ];
  let numIdx = -1;
  for (const re of numPatterns) {
    const m = re.exec(t);
    if (m?.[1]) {
      set("authorization_number", m[1].replace(/[.\-\/]+$/, "").toUpperCase());
      numIdx = m.index;
      break;
    }
  }

  // ── Fecha de la resolución ──
  const fechaKeys: RegExp[] = [/\bfecha\s*[:.]/, /fecha\s+de\s+(?:la\s+)?(?:resolucion|emision|otorgamiento)/, /\b(?:temuco|santiago|angol|villarrica|concepcion|valdivia|puerto montt)\s*,/];
  for (const k of fechaKeys) {
    const re = new RegExp(k.source, "g");
    // Preferimos la palabra clave más cercana DESPUÉS del N° de resolución.
    let best: RegExpExecArray | null = null;
    for (const m of t.matchAll(re)) {
      if (numIdx >= 0 && m.index! < numIdx) continue;
      best = m as unknown as RegExpExecArray;
      break;
    }
    if (!best) best = re.exec(t);
    if (best) {
      const d = dateAfter(best.index, 40);
      if (d) {
        set("authorization_issue_date", d.iso);
        break;
      }
    }
  }
  if (!out.authorization_issue_date) {
    // Firma electrónica: "Firmado por … Fecha 15/07/2025 10:52:17".
    const m = /firmado\s+por[^]{0,80}?fecha/.exec(t);
    const d = m ? dateAfter(m.index + m[0].length - 6, 30) : null;
    if (d) set("authorization_issue_date", d.iso, "calculado");
  }

  // ── Vigencia hasta ──
  const vencKeys: RegExp[] = [
    /vigencia\s+hasta(?:\s+el)?(?:\s+dia)?/,
    /(?:valida|vigente)\s+hasta(?:\s+el)?(?:\s+dia)?/,
    /fecha\s+de\s+(?:vencimiento|expiracion|termino)/,
    /vence(?:\s+el)?(?:\s+dia)?/,
    /vencimiento/,
  ];
  for (const k of vencKeys) {
    const m = k.exec(t);
    if (m) {
      const d = dateAfter(m.index, 50);
      if (d) {
        set("authorization_expiry_date", d.iso);
        break;
      }
    }
  }
  if (!out.authorization_expiry_date && out.authorization_issue_date) {
    const plazo = t.match(/(?:vigencia|plazo|duracion)[^.]{0,60}?\b(\d{1,2}|un|uno|dos|tres|cuatro|cinco)\s*(?:\(\s*\d{1,2}\s*\)\s*)?anos?\b/);
    const PAL: Record<string, number> = { un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 };
    const anos = plazo?.[1] ? (/^\d+$/.test(plazo[1]) ? Number(plazo[1]) : PAL[plazo[1]]) : undefined;
    const y = anos && anos > 0 && anos <= 10 ? anos : DESEMPENO_VIGENCIA_ANOS;
    set("authorization_expiry_date", addYears(out.authorization_issue_date, y), "calculado");
    out.warnings.push(
      anos
        ? `La vigencia se calculó como fecha de resolución + ${y} años (plazo indicado en el texto).`
        : `El PDF no indica la fecha de vigencia; se propone fecha de resolución + ${y} años (D.S. 133/84). Verifíquela.`,
    );
  }
  if (out.authorization_issue_date && out.authorization_expiry_date && out.authorization_expiry_date <= out.authorization_issue_date) {
    out.warnings.push("La vigencia leída es anterior a la fecha de la resolución; revise ambas fechas.");
  }
  if (out.authorization_expiry_date) {
    const exp = new Date(out.authorization_expiry_date + "T00:00:00");
    if (exp.getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) {
      out.warnings.push("Según el PDF, esta autorización ya está vencida.");
    }
  }

  // ── RUN ──
  const runRe = /\b(?:run|rut|r\.u\.n\.?|r\.u\.t\.?|cedula de identidad|c\.i\.)\s*(?:n|no|nro)?\s*[°º.:]?\s*((?:\d{1,2}\.?\d{3}\.?\d{3}|\d{7,8})\s*-\s*[\dk])/g;
  const runs = [...t.matchAll(runRe)];
  if (runs.length) {
    // Si hay varios, se prefiere el que aparece en la parte resolutiva ("AUTORÍZASE").
    const resIdx = t.search(/autorizase|se autoriza/);
    const pick = runs.find((m) => resIdx >= 0 && m.index! > resIdx) ?? runs[0]!;
    const rut = formatRut(cleanRut(pick[1]!));
    set("rut", rut);
    out.rut_valid = isValidRut(rut);
    if (!out.rut_valid) out.warnings.push(`El RUN leído (${rut}) no tiene un dígito verificador válido; revíselo.`);
  }

  // ── Nombre ──
  // 1) Parte resolutiva: "AUTORÍZASE a don(ña) NOMBRE, RUN …"
  // 2) Considerando: "presentada por NOMBRE, RUN …"
  const namePatterns: RegExp[] = [
    /autorizase\s+a\s+(?:don\s*\(\s*na\s*\)|dona|don|la\s+senora|el\s+senor|sr\.?|sra\.?)?\s*([a-z][a-z .'\-]{3,80}?)\s*,?\s*(?:run|rut|c\.i\.|cedula)/,
    /presentad[ao]\s+por\s+(?:don\s*\(\s*na\s*\)|dona|don)?\s*([a-z][a-z .'\-]{3,80}?)\s*,?\s*(?:run|rut|c\.i\.|cedula)/,
    /(?:se\s+autoriza|otorgase)\s+a\s+(?:don\s*\(\s*na\s*\)|dona|don)?\s*([a-z][a-z .'\-]{3,80}?)\s*,?\s*(?:run|rut|c\.i\.|cedula)/,
  ];
  for (const re of namePatterns) {
    const m = re.exec(t);
    if (m?.[1]) {
      const start = m.index + m[0].indexOf(m[1]);
      const original = cleanName(text.slice(start, start + m[1].length));
      if (original.split(" ").length >= 2) {
        const full = original.toUpperCase();
        set("full_name", full);
        const parts = splitChileanName(full);
        set("first_names", titleCase(parts.first_names), "calculado");
        set("last_name_1", parts.last_name_1, "calculado");
        set("last_name_2", parts.last_name_2, "calculado");
        break;
      }
    }
  }

  // ── Domicilio ──
  const dom = /con\s+domicilio\s+en\s+(.{3,120}?)\s*,?\s*(?:mediante|quien|y\s+que|solicita|;)/.exec(t);
  if (dom?.[1]) {
    const start = dom.index + dom[0].indexOf(dom[1]);
    set("address", text.slice(start, start + dom[1].length).replace(/\s+,/g, ",").replace(/[,\s]+$/, "").trim());
  }

  // ── Categorías ──
  const catM =
    /desempenarse\s+en\s+instalaciones\s+radiactivas\s+de\s+((?:[123]\s*[°ºª]?\s*(?:,|y)?\s*)+|(?:(?:primera|segunda|tercera)\s*(?:,|y)?\s*)+)\s*categoria/.exec(t) ??
    /instalaciones\s+radiactivas\s+de\s+((?:[123]\s*[°ºª]?\s*(?:,|y)?\s*)+|(?:(?:primera|segunda|tercera)\s*(?:,|y)?\s*)+)\s*categoria/.exec(t) ??
    /((?:[123]\s*[°ºª]\s*(?:,|y)?\s*)+)\s*categoria/.exec(t);
  if (catM?.[1]) set("authorization_categories", normalizeCategories(catM[1]));

  // ── Tipo: nueva o renovación ──
  if (/solicita\s+renovar|renovacion\s+de\s+(?:la|su)\s+autorizacion|renuevase|la\s+renovacion\s+de\s+la\s+autorizacion/.test(t)) {
    set("authorization_kind", "Renovación");
  } else if (/autorizase|se\s+autoriza|otorgase/.test(t)) {
    set("authorization_kind", "Nueva", "calculado");
  }

  // ── Entidad ──
  if (/secretaria regional ministerial de salud|\bseremi\b|seremienlinea/.test(t)) {
    const i = t.search(/(?:secretaria regional ministerial de salud|seremi de salud)\s+region/);
    const near = i >= 0 ? t.slice(i, i + 120) : t;
    const region = REGIONES.find(([re]) => re.test(near))?.[1] ?? "";
    set("authorization_entity", region ? `SEREMI de Salud Región de ${region}` : "SEREMI de Salud");
  } else if (/comision chilena de energia nuclear|\bcchen\b/.test(t)) {
    set("authorization_entity", "CCHEN");
  }

  // ── Validación electrónica ──
  const tram = /numero\s+de\s+tramite\s*[:.]?\s*(\d{6,})/.exec(t);
  const cod = /codigo\s+de\s+validacion\s*[:.]?\s*([a-z0-9]{4,12})/.exec(t);
  if (tram || cod) {
    const parts = [tram ? `Trámite ${tram[1]}` : "", cod ? `código ${cod[1]!.toUpperCase()}` : ""].filter(Boolean);
    set("authorization_validation", parts.join(" · "));
  }

  // ── Solicitud ──
  const sol = /la\s+solicitud\s+(?:n|no|nro)\s*[°º.]?\s*[:.]?\s*(\d+)/.exec(t);
  if (sol?.[1]) {
    set("request_number", sol[1]);
    const d = dateAfter(sol.index + sol[0].length, 40);
    if (d) set("request_date", d.iso);
  }

  // ── Alcance / restricción ──
  const nofac = /no\s+faculta\s+para\s+(.{10,200}?)\./.exec(t);
  if (nofac) {
    const back = t.slice(Math.max(0, nofac.index - 40), nofac.index);
    const pres = back.search(/(?:la\s+presente\s+)?(?:autorizacion|resolucion)\s+$/);
    const start = pres >= 0 ? nofac.index - (back.length - pres) : nofac.index;
    set("scope_note", text.slice(start, nofac.index + nofac[0].length).trim().replace(/^./, (c) => c.toUpperCase()));
  }

  // ── Firmante ──
  const firm = /firmado\s+por\s+([A-Za-zÁÉÍÓÚÑáéíóúñ .]{5,80}?)\s+fecha/i.exec(text);
  if (firm?.[1]) {
    set("signer", firm[1].trim().toUpperCase());
  } else {
    // Nombre en mayúsculas justo antes del cargo, al pie de la resolución (última aparición).
    const all = [...T.matchAll(/([A-Z][A-Z .]{8,80}?)\s+(?:SECRETARI[OA]\s+REGIONAL\s+MINISTERIAL|DIRECTOR[A]?\s+EJECUTIV[OA])/g)];
    const m = all[all.length - 1];
    if (m?.[1]) {
      const words = m[1].trim().split(/\s+/).slice(-5);
      const STOP = new Set(["SEREMI", "SALUD", "REGION", "ORDEN", "DE", "LA", "NOTIFIQUESE", "ANOTESE", "Y"]);
      while (words.length && STOP.has(words[0]!)) words.shift();
      if (words.length >= 2) {
        const name = words.join(" ");
        const end = m.index! + m[0].indexOf(m[1]) + m[1].trim().length;
        set("signer", text.slice(end - name.length, end).trim());
      }
    }
  }

  return out;
}

/** Campos que se escriben en la ficha del trabajador al guardar. */
export const DESEMPENO_WORKER_FIELDS = [
  "authorization_number",
  "authorization_issue_date",
  "authorization_expiry_date",
  "authorization_categories",
  "authorization_kind",
  "authorization_entity",
  "authorization_validation",
] as const;

export type DesempenoWorkerField = (typeof DESEMPENO_WORKER_FIELDS)[number];

export const DESEMPENO_LABELS: Record<string, string> = {
  authorization_number: "N° de resolución",
  authorization_issue_date: "Fecha de resolución",
  authorization_expiry_date: "Vigente hasta",
  authorization_categories: "Categorías de instalación",
  authorization_kind: "Tipo de trámite",
  authorization_entity: "Organismo que autoriza",
  authorization_validation: "Validación electrónica",
  rut: "RUN",
  full_name: "Nombre en la resolución",
  first_names: "Nombres",
  last_name_1: "Apellido paterno",
  last_name_2: "Apellido materno",
  address: "Domicilio",
  request_number: "N° de solicitud",
  request_date: "Fecha de solicitud",
  signer: "Firmado por",
  scope_note: "Alcance",
};

/** AAAA-MM-DD → dd-mm-aaaa (formato chileno de la app). */
export const fmtFecha = (v: string | null | undefined) =>
  v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10).split("-").reverse().join("-") : v ?? "";
