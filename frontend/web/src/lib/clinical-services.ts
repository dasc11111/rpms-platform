/**
 * Catálogo único de servicios clínicos del hospital que tienen equipos
 * generadores de radiaciones ionizantes o fuentes radiactivas.
 *
 * Se usa como opción en todos los formularios donde se indica un servicio
 * (equipos, instrumentos, POE, dosímetros, capacitación, vigilancia, etc.).
 * Los registros antiguos con texto libre se conservan tal cual: los
 * selectores muestran el valor existente aunque no esté en esta lista.
 */

export const CLINICAL_SERVICES = [
  "Angiógrafo Imagenología",
  "CR Odontológico",
  "Hemodinamia",
  "Pabellón Central",
  "Pabellón CMA",
  "Imagenología",
  "Medicina Nuclear",
  "Medicina Interna",
] as const;

export type ClinicalService = (typeof CLINICAL_SERVICES)[number];

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Devuelve el servicio del catálogo que coincide (sin tildes ni mayúsculas), o null. */
export function matchClinicalService(value: string | null | undefined): ClinicalService | null {
  if (!value) return null;
  const v = norm(value);
  return CLINICAL_SERVICES.find((s) => norm(s) === v) ?? null;
}

/** Une una lista de servicios para guardarla en una columna de texto. */
export function joinServices(list: string[]): string {
  return list.filter(Boolean).join("; ");
}

/** Separa el texto guardado con joinServices. */
export function splitServices(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
