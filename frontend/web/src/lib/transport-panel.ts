/**
 * Cálculos del panel de transporte de material radiactivo.
 *
 * Categoría de bulto según los criterios de OIEA SSR-6 (Rev. 1, 2018)
 * (recogida en el DS N° 12/1985 del Ministerio de Minería):
 *   I-BLANCA     IT = 0            y nivel máx. en superficie ≤ 5 µSv/h
 *   II-AMARILLA  0 < IT ≤ 1        y superficie ≤ 500 µSv/h
 *   III-AMARILLA 1 < IT ≤ 10       y superficie ≤ 2 000 µSv/h
 *   III-AMARILLA (uso exclusivo)   IT > 10 o superficie > 2 000 µSv/h (≤ 10 000)
 * Si el IT y el nivel en superficie indican categorías distintas, se asigna la
 * más alta. Un IT ≤ 0,05 puede considerarse 0.
 *
 * El IT equivale a la tasa de dosis máxima a 1 m en mSv/h × 100, es decir,
 * IT = µSv/h a 1 m ÷ 10.
 */

export type CategoriaBulto = "I-BLANCA" | "II-AMARILLA" | "III-AMARILLA" | "III-AMARILLA (uso exclusivo)";

export const CATEGORIAS: { id: CategoriaBulto; color: string; criterio: string }[] = [
  { id: "I-BLANCA", color: "#94a3b8", criterio: "IT 0 · superficie ≤ 5 µSv/h" },
  { id: "II-AMARILLA", color: "#eab308", criterio: "IT ≤ 1 · superficie ≤ 0,5 mSv/h" },
  { id: "III-AMARILLA", color: "#d97706", criterio: "IT ≤ 10 · superficie ≤ 2 mSv/h" },
  { id: "III-AMARILLA (uso exclusivo)", color: "#b91c1c", criterio: "IT > 10 o superficie > 2 mSv/h" },
];

export function categoriaBulto(it: number | null, superficieUsvH: number | null): CategoriaBulto | null {
  if (it == null && superficieUsvH == null) return null;
  const porIt = it == null ? 0 : it <= 0.05 ? 0 : it <= 1 ? 1 : it <= 10 ? 2 : 3;
  const s = superficieUsvH;
  const porSup = s == null ? 0 : s <= 5 ? 0 : s <= 500 ? 1 : s <= 2000 ? 2 : 3;
  return CATEGORIAS[Math.max(porIt, porSup)]!.id;
}

/** Requisitos verificados en cada envío (los mismos que registra el formulario). */
export const REQUISITOS = [
  { k: "dosimetro", falta: "Sin dosímetro", label: "Dosímetro del conductor", detalle: "Dosímetro personal durante el traslado" },
  { k: "rotulo7", falta: "Sin rótulo clase 7", label: "Rótulo clase 7 en el vehículo", detalle: "Rótulo «Radiactivo 7» en laterales y parte posterior" },
  { k: "panelNu", falta: "Sin panel UN 2915", label: "Panel naranja UN 2915", detalle: "Número ONU del bulto Tipo A visible" },
  { k: "conductor", falta: "Sin conductor", label: "Conductor identificado", detalle: "Conductor registrado en el envío" },
  { k: "opr", falta: "Sin OPR", label: "OPR responsable", detalle: "Oficial de protección radiológica que libera el envío" },
] as const;
export type Requisito = (typeof REQUISITOS)[number]["k"];

export interface EnvioPanel {
  id: number;
  fecha: string; // YYYY-MM-DD
  numero: number;
  it: number | null;
  contacto: number | null;
  unMetro: number | null;
  vehiculo: number | null;
  material: string;
  actividadMci: number | null;
  capsulas: number;
  conductor: string | null;
  opr: string | null;
  dosimetro: boolean;
  rotulo7: boolean;
  panelNu: boolean;
}

export const LIMITE_1M = 100; // µSv/h — equivale a IT 10, máximo para uso no exclusivo
export const LIMITE_SUPERFICIE = 2000; // µSv/h — superficie del bulto, uso no exclusivo
export const LIMITE_VEHICULO = 2000; // µSv/h — superficie externa del vehículo

export function cumple(e: EnvioPanel, r: Requisito): boolean {
  switch (r) {
    case "dosimetro": return e.dosimetro;
    case "rotulo7": return e.rotulo7;
    case "panelNu": return e.panelNu;
    case "conductor": return !!e.conductor;
    case "opr": return !!e.opr;
  }
}

export function excedeLimite(e: EnvioPanel): string[] {
  const out: string[] = [];
  if (e.unMetro != null && e.unMetro > LIMITE_1M) out.push(`1 m: ${e.unMetro} µSv/h`);
  if (e.contacto != null && e.contacto > LIMITE_SUPERFICIE) out.push(`Contacto: ${e.contacto} µSv/h`);
  if (e.vehiculo != null && e.vehiculo > LIMITE_VEHICULO) out.push(`Vehículo: ${e.vehiculo} µSv/h`);
  return out;
}

export function observaciones(e: EnvioPanel): string[] {
  const obs = excedeLimite(e).map((x) => `Sobre límite (${x})`);
  for (const r of REQUISITOS) if (!cumple(e, r.k)) obs.push(r.falta);
  return obs;
}

/** Coherencia IT ↔ tasa a 1 m (IT ≈ µSv/h a 1 m ÷ 10). Devuelve true si difiere más de 50 %. */
export function itIncoherente(e: EnvioPanel): boolean {
  if (e.it == null || e.unMetro == null || e.it <= 0.05) return false;
  const esperado = e.unMetro / 10;
  return Math.abs(e.it - esperado) > Math.max(0.15, esperado * 0.5);
}

export const MATERIAL_INFO: Record<string, { nombre: string; corto: string; color: string }> = {
  MO_TC99: { nombre: "Generador Mo-99/Tc-99m", corto: "Mo-99/Tc-99m", color: "#007481" },
  I131: { nombre: "Yodo-131 (cápsulas)", corto: "I-131", color: "#7c3aed" },
};
export function materialInfo(code: string) {
  return MATERIAL_INFO[code] ?? { nombre: code, corto: code, color: "#64748b" };
}
