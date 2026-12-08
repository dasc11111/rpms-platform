/**
 * Lectura automática de la autorización sanitaria de operación de un equipo
 * generador de radiaciones ionizantes (resolución de la SEREMI de Salud o
 * licencia CCHEN) a partir del texto del PDF.
 *
 * Funciones puras: el texto se extrae en el navegador (pdf.js y, si el PDF es
 * un escaneo, OCR) y aquí solo se interpreta. El resultado es una propuesta
 * que el usuario confirma antes de guardar.
 */

export interface AuthorizationFields {
  authorization_number?: string;
  authorization_date?: string; // AAAA-MM-DD
  authorization_expiry?: string; // AAAA-MM-DD
  authorizing_entity?: string;
  installation_category?: string; // "1ª" | "2ª" | "3ª"
  validity_years?: number;
  brand?: string;
  model?: string;
  serial_number?: string;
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

export function parseAuthorizationText(raw: string): AuthorizationFields {
  const notes: string[] = [];
  const out: AuthorizationFields = { notes };
  const text = raw.replace(/\s+/g, " ");
  const t = strip(text).toLowerCase();
  const dates = findDates(text);

  // ── N° de autorización / resolución ──
  const numPatterns: [RegExp, string][] = [
    [/autorizacion\s+(?:sanitaria\s+)?(?:de\s+operacion\s+)?(?:n|no|nro|numero)\s*[°º.:]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/i, "N° de autorización"],
    [/(?:n|no|nro|numero)\s*[°º.]?\s*(?:de\s+)?autorizacion\s*[:.]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/i, "N° de autorización"],
    [/licencia\s+(?:de\s+operacion\s+)?(?:n|no|nro|numero)\s*[°º.:]?\s*([a-z0-9][a-z0-9\-\/.]*\d[a-z0-9\-\/]*)/i, "N° de licencia"],
    [/res(?:olucion|\.)?\s*(?:exenta|ex\.?)?\s*(?:n|no|nro|numero)\s*[°º.:]?\s*([0-9][0-9\-\/.]*)/i, "N° de resolución"],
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

  // ── Entidad que autoriza ──
  if (/comision chilena de energia nuclear|\bcchen\b/.test(t)) {
    out.authorizing_entity = "CCHEN";
  }
  if (/secretaria regional ministerial de salud|\bseremi\b/.test(t)) {
    const REGIONES: [RegExp, string][] = [
      [/araucania/, "La Araucanía"], [/los rios/, "Los Ríos"], [/los lagos/, "Los Lagos"], [/biobio|bio bio/, "Biobío"],
      [/nuble/, "Ñuble"], [/maule/, "Maule"], [/o.?higgins/, "O'Higgins"], [/metropolitana/, "Metropolitana"],
      [/valparaiso/, "Valparaíso"], [/coquimbo/, "Coquimbo"], [/atacama/, "Atacama"], [/antofagasta/, "Antofagasta"],
      [/tarapaca/, "Tarapacá"], [/arica/, "Arica y Parinacota"], [/aysen/, "Aysén"], [/magallanes/, "Magallanes"],
    ];
    const near = t.slice(Math.max(0, t.search(/secretaria regional ministerial de salud|\bseremi\b/)), undefined).slice(0, 300);
    const region = REGIONES.find(([re]) => re.test(near))?.[1] ?? "";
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

  // ── Fecha de emisión ──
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

  // ── Plazo en años ──
  const plazo = t.match(/(?:vigencia|plazo|periodo|duracion|valida|vigente)[^.]{0,60}?\b(\d{1,2}|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s*(?:\(\s*\d{1,2}\s*\)\s*)?anos?\b/);
  if (plazo?.[1]) {
    const y = /^\d+$/.test(plazo[1]) ? Number(plazo[1]) : NUM_PALABRA[plazo[1]];
    if (y && y > 0 && y <= 15) {
      out.validity_years = y;
      notes.push(`Plazo de vigencia: ${y} año${y > 1 ? "s" : ""}`);
    }
  }

  if (!out.authorization_date && dates.length) {
    // Si no hay palabra clave, la primera fecha que no sea el vencimiento.
    const d = dates.find((x) => x.iso !== out.authorization_expiry);
    if (d) out.authorization_date = d.iso;
  }
  if (out.authorization_date) notes.push(`Fecha de emisión: ${out.authorization_date}`);

  if (!out.authorization_expiry && out.authorization_date && out.validity_years) {
    out.authorization_expiry = addYears(out.authorization_date, out.validity_years);
    notes.push(`Vigencia calculada: emisión + ${out.validity_years} años`);
  }
  if (out.authorization_expiry && out.authorization_date && out.authorization_expiry <= out.authorization_date) {
    // Fecha incoherente: no la proponemos.
    delete out.authorization_expiry;
  }

  // ── Datos del equipo (solo si aparecen rotulados) ──
  const campo = (re: RegExp) => {
    const m = text.match(re);
    return m?.[1]?.trim().replace(/[,;.]+$/, "") || undefined;
  };
  out.brand = campo(/marca\s*[:\-]\s*([A-Za-z0-9][\w .\-&]{1,40}?)(?=\s+(?:modelo|n[°º]|serie|a[nñ]o)\b|[,;\n]|$)/i);
  out.model = campo(/modelo\s*[:\-]\s*([A-Za-z0-9][\w .\-\/]{1,40}?)(?=\s+(?:marca|n[°º]|serie|a[nñ]o)\b|[,;\n]|$)/i);
  out.serial_number = campo(/(?:n[°º]?\s*(?:de\s+)?serie|serial)\s*[:\-]?\s*([A-Za-z0-9][\w\-\/]{2,30})/i);
  if (out.brand || out.model || out.serial_number) notes.push("Datos del equipo leídos del documento");

  return out;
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
