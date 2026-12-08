import { sql } from "@/lib/db";

/**
 * Instalaciones radiactivas de 1ª categoría (medicina nuclear y radioterapia)
 * autorizadas por la Comisión Chilena de Energía Nuclear (CCHEN).
 * A diferencia de la SEREMI, la CCHEN autoriza la instalación completa
 * (laboratorio, salas, materiales), no cada equipo por separado.
 * Tabla nueva, sin datos de ejemplo.
 */
export async function ensureCchenInstallations() {
  await sql`
    CREATE TABLE IF NOT EXISTS cchen_installations (
      id                    SERIAL PRIMARY KEY,
      authorization_number  TEXT NOT NULL,
      practice              VARCHAR(10),
      installation_type     TEXT,
      installation_category VARCHAR(10) DEFAULT '1ª',
      clinical_service      TEXT,
      holder_name           TEXT,
      holder_rut            VARCHAR(20),
      legal_representative  TEXT,
      address               TEXT,
      comuna                TEXT,
      issue_date            DATE,
      expiry_date           DATE,
      superseded_number     TEXT,
      request_number        TEXT,
      authorized_materials  JSONB,
      description           TEXT,
      notes                 TEXT,
      status                VARCHAR(20) NOT NULL DEFAULT 'active',
      replaced_by_id        INT,
      active                BOOLEAN NOT NULL DEFAULT TRUE,
      created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
}
