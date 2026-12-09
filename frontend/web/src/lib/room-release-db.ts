import { sql } from "@/lib/db";

/** Agrega (idempotente) la columna con las características del detector usado en el acta. */
let listo: Promise<void> | null = null;
export function ensureRoomReleaseSchema(): Promise<void> {
  if (!listo) {
    listo = (async () => {
      await sql`ALTER TABLE room_release_records ADD COLUMN IF NOT EXISTS detector JSONB`;
    })().catch((e) => {
      listo = null;
      throw e;
    });
  }
  return listo;
}
