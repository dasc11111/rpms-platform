/**
 * Evita registros duplicados de equipos y de instalaciones autorizadas, tanto si
 * los datos vienen de la lectura automática del PDF como si se ingresan a mano.
 *
 * Se comparan claves normalizadas (sin espacios, guiones, puntos ni tildes), de
 * modo que "F 22489", "F-22489" y "f22489" se consideran el mismo N° de serie.
 */

export const normKey = (s: unknown): string =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export interface EquipmentLike {
  id?: number | string | null;
  equipment_code?: string | null;
  name?: string | null;
  brand?: string | null;
  model?: string | null;
  serial_number?: string | null;
  authorization_number?: string | null;
}

export type DuplicateField = "equipment_code" | "serial_number" | "authorization_number";

export interface Duplicate<T> {
  field: DuplicateField;
  message: string;
  existing: T;
}

const sameBrand = (a?: string | null, b?: string | null) => {
  const x = normKey(a), y = normKey(b);
  return !x || !y || x === y || x.includes(y) || y.includes(x);
};

/** Registros existentes que chocan con `c` (se excluye el propio registro si tiene id). */
export function findEquipmentDuplicates<T extends EquipmentLike>(c: EquipmentLike, list: T[]): Duplicate<T>[] {
  const out: Duplicate<T>[] = [];
  const own = c.id != null && c.id !== "" ? String(c.id) : null;
  const code = normKey(c.equipment_code);
  const serial = normKey(c.serial_number);
  const auth = normKey(c.authorization_number);
  for (const e of list) {
    if (own && String(e.id) === own) continue;
    const label = `${e.equipment_code ?? ""} ${e.name ?? ""}`.trim();
    if (code && normKey(e.equipment_code) === code) {
      out.push({ field: "equipment_code", existing: e, message: `El código ${c.equipment_code} ya está asignado a ${label}.` });
    } else if (serial.length >= 3 && normKey(e.serial_number) === serial && sameBrand(c.brand, e.brand)) {
      out.push({ field: "serial_number", existing: e, message: `El N° de serie ${c.serial_number} ya está registrado en ${label}.` });
    } else if (auth.length >= 3 && normKey(e.authorization_number) === auth) {
      out.push({ field: "authorization_number", existing: e, message: `La resolución N° ${c.authorization_number} ya está registrada en ${label}.` });
    }
  }
  return out;
}

export interface InstallationLike {
  id?: number | string | null;
  authorization_number?: string | null;
  installation_type?: string | null;
  status?: string | null;
}

/** Instalaciones CCHEN con el mismo N° de autorización (excluye el propio registro). */
export function findInstallationDuplicates<T extends InstallationLike>(c: InstallationLike, list: T[]): Duplicate<T>[] {
  const own = c.id != null && c.id !== "" ? String(c.id) : null;
  const auth = normKey(c.authorization_number);
  if (auth.length < 3) return [];
  return list
    .filter((e) => !(own && String(e.id) === own) && normKey(e.authorization_number) === auth)
    .map((e) => ({
      field: "authorization_number" as const,
      existing: e,
      message: `La autorización N° ${c.authorization_number} ya está registrada${e.installation_type ? ` (${e.installation_type})` : ""}.`,
    }));
}
