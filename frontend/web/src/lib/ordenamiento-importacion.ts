/**
 * Importación inicial de la carpeta de Drive "Ordenamiento Nuclear y
 * Radiológico" (52 documentos, dic. 2026). Los PDF y su texto por página
 * (extraído con pdftotext y OCR en las páginas escaneadas) vienen en
 * seed/ordenamiento/ y se copian a Vercel Blob (privado) por tandas, para no
 * superar el tiempo máximo de una función. Es idempotente: cada documento se
 * identifica por su id de Drive y solo se procesa una vez.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { sql } from "@/lib/db";
import { actualizarVocabulario, asegurarEsquema, guardarPaginas } from "@/lib/ordenamiento";

interface SeedCarpeta { key: string; parent: string | null; nombre: string; orden: number }
interface SeedDocumento {
  drive_id: string; carpeta: string | null; archivo: string; titulo: string; orden: number;
  archivo_local: string | null; paginas: number; textos: string[]; mime: string; size: number;
}
interface Seed { carpetas: SeedCarpeta[]; documentos: SeedDocumento[] }

const DIR = path.join(process.cwd(), "seed", "ordenamiento");
let cache: Seed | null = null;

async function leerSeed(): Promise<Seed> {
  if (!cache) cache = JSON.parse(await readFile(path.join(DIR, "indice.json"), "utf8")) as Seed;
  return cache;
}

export interface EstadoImportacion {
  total: number;
  completos: number;
  pendientes_archivo: string[];
  terminado: boolean;
}

export async function estadoImportacion(): Promise<EstadoImportacion> {
  await asegurarEsquema();
  const seed = await leerSeed().catch(() => null);
  const total = seed?.documentos.length ?? 0;
  const r = await sql.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ord_documentos
     WHERE origen = 'drive' AND (indexado OR archivo_pendiente) AND (blob_url IS NOT NULL OR archivo_pendiente)`,
  );
  const completos = r.rows[0]?.n ?? 0;
  const pendientes = seed?.documentos.filter((d) => !d.archivo_local).map((d) => d.titulo) ?? [];
  return { total, completos, pendientes_archivo: pendientes, terminado: completos >= total };
}

/** Procesa documentos hasta agotar el presupuesto de tiempo. */
export async function importarTanda(presupuestoMs = 25000): Promise<EstadoImportacion & { procesados: string[] }> {
  const t0 = Date.now();
  await asegurarEsquema();
  const seed = await leerSeed();

  // Carpetas (el índice viene en orden: el padre siempre antes que el hijo)
  const ids = new Map<string, number>();
  const existentes = await sql.query<{ id: number; drive_id: string }>(`SELECT id, drive_id FROM ord_carpetas WHERE drive_id IS NOT NULL`);
  for (const c of existentes.rows) ids.set(c.drive_id, c.id);
  for (const c of seed.carpetas) {
    if (ids.has(c.key)) continue;
    const parent = c.parent ? ids.get(c.parent) ?? null : null;
    const r = await sql.query<{ id: number }>(
      `INSERT INTO ord_carpetas (parent_id, nombre, orden, drive_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (drive_id) DO UPDATE SET nombre = ord_carpetas.nombre RETURNING id`,
      [parent, c.nombre, c.orden, c.key],
    );
    ids.set(c.key, r.rows[0]!.id);
  }

  // Registros de documentos (sin archivo todavía)
  const yaDocs = await sql.query<{ drive_id: string }>(`SELECT drive_id FROM ord_documentos WHERE drive_id IS NOT NULL`);
  const conocidos = new Set(yaDocs.rows.map((d) => d.drive_id));
  for (const d of seed.documentos) {
    if (conocidos.has(d.drive_id)) continue;
    await sql.query(
      `INSERT INTO ord_documentos (carpeta_id, titulo, archivo_nombre, orden, mime, size_bytes, paginas, drive_id, origen, archivo_pendiente, subido_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'drive', $9, 'Importación carpeta Drive')
       ON CONFLICT (drive_id) DO NOTHING`,
      [d.carpeta ? ids.get(d.carpeta) ?? null : null, d.titulo, d.archivo, d.orden, d.mime, d.size || null, d.paginas || null, d.drive_id, !d.archivo_local],
    );
  }

  // Archivos + texto, por tandas
  const procesados: string[] = [];
  const porHacer = await sql.query<{ id: number; drive_id: string; blob_url: string | null; indexado: boolean }>(
    `SELECT id, drive_id, blob_url, indexado FROM ord_documentos
     WHERE origen = 'drive' AND NOT archivo_pendiente AND (blob_url IS NULL OR NOT indexado)
     ORDER BY id`,
  );
  for (const fila of porHacer.rows) {
    if (Date.now() - t0 > presupuestoMs) break;
    const d = seed.documentos.find((x) => x.drive_id === fila.drive_id);
    if (!d || !d.archivo_local) continue;
    // Reclamar el documento (evita que dos pestañas lo suban a la vez)
    const claim = await sql.query(
      `UPDATE ord_documentos SET import_claim = NOW()
       WHERE id = $1 AND (import_claim IS NULL OR import_claim < NOW() - INTERVAL '3 minutes') RETURNING id`,
      [fila.id],
    );
    if (!claim.rows.length) continue;

    if (!fila.blob_url) {
      const buf = await readFile(path.join(DIR, "archivos", d.archivo_local));
      const seguro = d.archivo.replace(/[^a-zA-Z0-9._-]/g, "_");
      const blob = await put(`ordenamiento/drive/${d.drive_id}-${seguro}`, buf, {
        access: "private",
        contentType: "application/pdf",
        allowOverwrite: true,
      });
      await sql.query(`UPDATE ord_documentos SET blob_url = $2, blob_pathname = $3, size_bytes = $4 WHERE id = $1`, [fila.id, blob.url, blob.pathname, buf.length]);
    }
    if (!fila.indexado) {
      const paginas = d.textos.map((texto, i) => ({ n: i + 1, texto }));
      for (let i = 0; i < paginas.length; i += 150) await guardarPaginas(fila.id, paginas.slice(i, i + 150));
      await actualizarVocabulario(fila.id);
      await sql.query(`UPDATE ord_documentos SET indexado = TRUE, actualizado_en = NOW() WHERE id = $1`, [fila.id]);
    }
    await sql.query(`UPDATE ord_documentos SET import_claim = NULL WHERE id = $1`, [fila.id]);
    procesados.push(d.titulo);
  }

  return { ...(await estadoImportacion()), procesados };
}
