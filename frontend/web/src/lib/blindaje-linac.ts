import { sql } from "@/lib/db";

// Disenos de los asistentes guiados de blindaje (bunker LINAC, sala de rayos X
// y medicina nuclear PET). Cada diseno se guarda como
// un documento JSON (ver DisenoLinac en blindaje-linac-wizard.ts), opcionalmente
// asociado a un proyecto de blindaje existente.

let ensured = false;

export async function ensureBlindajeLinacDesignsTable() {
  if (ensured) return;
  await sql`
    CREATE TABLE IF NOT EXISTS blindaje_linac_designs (
      id SERIAL PRIMARY KEY,
      project_id INTEGER,
      name TEXT NOT NULL,
      energy_mv TEXT,
      status TEXT NOT NULL DEFAULT 'borrador',
      current_step INTEGER NOT NULL DEFAULT 1,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_by TEXT,
      updated_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;
  // Tipo de instalacion: linac (bunker), rx (sala de rayos X) o mn (medicina nuclear PET) o braqui (braquiterapia).
  await sql`ALTER TABLE blindaje_linac_designs ADD COLUMN IF NOT EXISTS modality TEXT NOT NULL DEFAULT 'linac'`;
  ensured = true;
}

export async function listBlindajeLinacDesigns() {
  await ensureBlindajeLinacDesignsTable();
  const { rows } = await sql`
    SELECT id, project_id, name, modality, energy_mv, status, current_step, created_by, updated_by, created_at, updated_at
    FROM blindaje_linac_designs
    ORDER BY updated_at DESC
  `;
  return rows;
}

export async function getBlindajeLinacDesign(id: number) {
  await ensureBlindajeLinacDesignsTable();
  const { rows } = await sql`SELECT * FROM blindaje_linac_designs WHERE id = ${id}`;
  return rows[0] ?? null;
}
