/**
 * Entregas de dosímetros guardadas y servicios clínicos agregados por el usuario.
 */
import { sql } from "@/lib/db";
import { CLINICAL_SERVICES } from "@/lib/clinical-services";

let listo: Promise<void> | null = null;

export function asegurarTablasEntrega(): Promise<void> {
  listo ??= (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS dosimetry_deliveries (
        id SERIAL PRIMARY KEY,
        servicio TEXT NOT NULL,
        year INT NOT NULL,
        quarter INT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
        mes INT,
        cliente TEXT,
        codigo_cliente TEXT,
        archivo_origen TEXT,
        filas JSONB NOT NULL DEFAULT '[]'::jsonb,
        n_filas INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_dosimetry_deliveries_period ON dosimetry_deliveries(year, quarter)`;
    await sql`
      CREATE TABLE IF NOT EXISTS clinical_services_extra (
        id SERIAL PRIMARY KEY,
        nombre TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `;
  })().catch((e) => {
    listo = null;
    throw e;
  });
  return listo;
}

const clave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Catálogo del hospital + servicios creados en RPMS (sin duplicados por tildes o mayúsculas). */
export async function listarServicios(): Promise<{ nombre: string; catalogo: boolean }[]> {
  await asegurarTablasEntrega();
  const { rows } = await sql`SELECT nombre FROM clinical_services_extra ORDER BY nombre`;
  const out = CLINICAL_SERVICES.map((nombre) => ({ nombre: nombre as string, catalogo: true }));
  for (const r of rows) {
    const n = String(r.nombre);
    if (!out.some((s) => clave(s.nombre) === clave(n))) out.push({ nombre: n, catalogo: false });
  }
  return out;
}

export async function crearServicio(nombreRaw: string): Promise<string> {
  const nombre = nombreRaw.replace(/\s+/g, " ").trim().slice(0, 80);
  if (nombre.length < 2) throw new Error("Escriba el nombre del servicio.");
  const existentes = await listarServicios();
  const igual = existentes.find((s) => clave(s.nombre) === clave(nombre));
  if (igual) return igual.nombre;
  await sql`INSERT INTO clinical_services_extra (nombre) VALUES (${nombre}) ON CONFLICT (nombre) DO NOTHING`;
  return nombre;
}
