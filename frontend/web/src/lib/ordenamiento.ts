/**
 * Ordenamiento Nuclear y Radiológico: biblioteca de normativa (leyes,
 * decretos, normas técnicas, resoluciones y guías internacionales) con
 * buscador de texto completo.
 *
 * Tablas (se crean solas, no se modifica ninguna tabla existente):
 *   ord_carpetas    árbol de carpetas, en el orden de la carpeta original
 *   ord_documentos  un registro por documento y versión (vigente/reemplazado/eliminado)
 *   ord_paginas     texto de cada página, indexado (español, sin tildes)
 *   ord_vocab       vocabulario para corregir errores de tipeo
 *   ord_envios      registro de documentos enviados por correo
 */
import { sql } from "@/lib/db";
import { fragmento, normalizar, raiz, sinonimos, terminos, type Segmento } from "@/lib/ordenamiento-texto";

let esquemaListo: Promise<void> | null = null;

export function asegurarEsquema(): Promise<void> {
  if (!esquemaListo) {
    esquemaListo = crearEsquema().catch((e) => {
      esquemaListo = null;
      throw e;
    });
  }
  return esquemaListo;
}

async function crearEsquema() {
  await sql`CREATE EXTENSION IF NOT EXISTS unaccent`;
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`;
  await sql.query(`
    CREATE OR REPLACE FUNCTION ord_norm(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, $1)) $$
  `);
  await sql`
    CREATE TABLE IF NOT EXISTS ord_carpetas (
      id         SERIAL PRIMARY KEY,
      parent_id  INTEGER REFERENCES ord_carpetas(id) ON DELETE SET NULL,
      nombre     TEXT NOT NULL,
      orden      INTEGER NOT NULL DEFAULT 0,
      drive_id   TEXT UNIQUE,
      creado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS ord_documentos (
      id                 SERIAL PRIMARY KEY,
      carpeta_id         INTEGER REFERENCES ord_carpetas(id) ON DELETE SET NULL,
      titulo             TEXT NOT NULL,
      archivo_nombre     TEXT NOT NULL,
      orden              INTEGER NOT NULL DEFAULT 0,
      mime               TEXT NOT NULL DEFAULT 'application/pdf',
      size_bytes         BIGINT,
      paginas            INTEGER,
      blob_url           TEXT,
      blob_pathname      TEXT,
      drive_id           TEXT UNIQUE,
      origen             TEXT NOT NULL DEFAULT 'subido',
      estado             TEXT NOT NULL DEFAULT 'vigente',
      version            INTEGER NOT NULL DEFAULT 1,
      reemplaza_id       INTEGER,
      reemplazado_por_id INTEGER,
      notas              TEXT,
      subido_por         TEXT,
      indexado           BOOLEAN NOT NULL DEFAULT FALSE,
      archivo_pendiente  BOOLEAN NOT NULL DEFAULT FALSE,
      import_claim       TIMESTAMPTZ,
      creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      eliminado_en       TIMESTAMPTZ,
      titulo_norm        TEXT GENERATED ALWAYS AS (ord_norm(titulo || ' ' || archivo_nombre)) STORED
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_ord_doc_carpeta ON ord_documentos (carpeta_id, orden)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_ord_doc_titulo_trgm ON ord_documentos USING gin (titulo_norm gin_trgm_ops)`;
  await sql`
    CREATE TABLE IF NOT EXISTS ord_paginas (
      doc_id  INTEGER NOT NULL REFERENCES ord_documentos(id) ON DELETE CASCADE,
      pagina  INTEGER NOT NULL,
      texto   TEXT NOT NULL DEFAULT '',
      tsv     tsvector GENERATED ALWAYS AS (to_tsvector('spanish'::regconfig, ord_norm(left(texto, 200000)))) STORED,
      PRIMARY KEY (doc_id, pagina)
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_ord_pag_tsv ON ord_paginas USING gin (tsv)`;
  await sql`
    CREATE TABLE IF NOT EXISTS ord_vocab (
      palabra TEXT PRIMARY KEY,
      freq    INTEGER NOT NULL DEFAULT 1
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_ord_vocab_trgm ON ord_vocab USING gin (palabra gin_trgm_ops)`;
  await sql`
    CREATE TABLE IF NOT EXISTS ord_envios (
      id           SERIAL PRIMARY KEY,
      doc_id       INTEGER REFERENCES ord_documentos(id) ON DELETE SET NULL,
      titulo       TEXT,
      destinatario TEXT NOT NULL,
      nombre       TEXT,
      mensaje      TEXT,
      enviado_por  TEXT,
      ok           BOOLEAN NOT NULL DEFAULT TRUE,
      error        TEXT,
      enviado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

/* ─── Tipos ─────────────────────────────────────────────────────────────── */

export interface Carpeta {
  id: number;
  parent_id: number | null;
  nombre: string;
  orden: number;
}

export interface Documento {
  id: number;
  carpeta_id: number | null;
  titulo: string;
  archivo_nombre: string;
  orden: number;
  mime: string;
  size_bytes: number | null;
  paginas: number | null;
  origen: string;
  estado: "vigente" | "reemplazado" | "eliminado";
  version: number;
  reemplaza_id: number | null;
  reemplazado_por_id: number | null;
  notas: string | null;
  subido_por: string | null;
  indexado: boolean;
  archivo_pendiente: boolean;
  tiene_archivo: boolean;
  creado_en: string;
  actualizado_en: string;
  eliminado_en: string | null;
}

const COLUMNAS_DOC = `
  id, carpeta_id, titulo, archivo_nombre, orden, mime, size_bytes::float8 AS size_bytes, paginas, origen, estado, version,
  reemplaza_id, reemplazado_por_id, notas, subido_por, indexado, archivo_pendiente,
  (blob_url IS NOT NULL) AS tiene_archivo, creado_en, actualizado_en, eliminado_en
`;

export async function listarArbol(): Promise<{ carpetas: Carpeta[]; documentos: Documento[] }> {
  await asegurarEsquema();
  const carpetas = await sql.query<Carpeta>(`SELECT id, parent_id, nombre, orden FROM ord_carpetas ORDER BY orden, id`);
  const documentos = await sql.query<Documento>(`SELECT ${COLUMNAS_DOC} FROM ord_documentos ORDER BY orden, id`);
  return { carpetas: carpetas.rows, documentos: documentos.rows };
}

export async function obtenerDocumento(id: number): Promise<(Documento & { blob_url: string | null; blob_pathname: string | null }) | null> {
  await asegurarEsquema();
  const r = await sql.query(`SELECT ${COLUMNAS_DOC}, blob_url, blob_pathname FROM ord_documentos WHERE id = $1`, [id]);
  return (r.rows[0] as Documento & { blob_url: string | null; blob_pathname: string | null }) ?? null;
}

/** Ruta de carpetas ("1.-LEYES › LEY") para mostrar en resultados. */
export function rutaCarpeta(carpetas: Carpeta[], id: number | null): string[] {
  const out: string[] = [];
  let actual = carpetas.find((c) => c.id === id);
  let guard = 0;
  while (actual && guard++ < 20) {
    out.unshift(actual.nombre);
    actual = carpetas.find((c) => c.id === actual!.parent_id);
  }
  return out;
}

/* ─── Indexación ────────────────────────────────────────────────────────── */

/** Guarda el texto de un lote de páginas (reemplaza las existentes con el mismo número). */
export async function guardarPaginas(docId: number, paginas: { n: number; texto: string }[]) {
  if (!paginas.length) return;
  const nums = paginas.map((p) => p.n);
  const textos = paginas.map((p) => (p.texto ?? "").replace(/\u0000/g, "").slice(0, 200000));
  await sql.query(
    `INSERT INTO ord_paginas (doc_id, pagina, texto)
     SELECT $1, n, t FROM unnest($2::int[], $3::text[]) AS x(n, t)
     ON CONFLICT (doc_id, pagina) DO UPDATE SET texto = EXCLUDED.texto`,
    [docId, nums, textos],
  );
}

/** Agrega al vocabulario las palabras de un documento (título + páginas). */
export async function actualizarVocabulario(docId: number) {
  const id = Math.trunc(docId);
  await sql.query(`
    INSERT INTO ord_vocab (palabra, freq)
    SELECT word, nentry FROM ts_stat($q$
      SELECT to_tsvector('simple', ord_norm(texto)) FROM ord_paginas WHERE doc_id = ${id}
      UNION ALL
      SELECT to_tsvector('simple', titulo_norm) FROM ord_documentos WHERE id = ${id}
    $q$)
    WHERE length(word) BETWEEN 3 AND 32 AND word ~ '^[a-zñ][a-zñ0-9]*$'
    ON CONFLICT (palabra) DO UPDATE SET freq = ord_vocab.freq + EXCLUDED.freq
  `);
}

/* ─── Búsqueda ──────────────────────────────────────────────────────────── */

export interface ResultadoBusqueda {
  id: number;
  titulo: string;
  archivo_nombre: string;
  carpeta_id: number | null;
  ruta: string[];
  paginas: number | null;
  tiene_archivo: boolean;
  /** Coincidencia en el nombre del documento (0–1). */
  en_titulo: number;
  /** Páginas con coincidencias, la mejor primero. */
  paginas_coincidentes: number[];
  total_paginas_coincidentes: number;
  fragmento: Segmento[];
  pagina_fragmento: number | null;
  puntaje: number;
  /** false si el documento no contiene todas las palabras buscadas. */
  completo: boolean;
}

export interface RespuestaBusqueda {
  consulta: string;
  terminos: string[];
  /** Correcciones aplicadas por errores de tipeo: { escrito: sugerido } */
  correcciones: Record<string, string>;
  /** true si no hubo documentos con todas las palabras y se muestran parciales. */
  parcial: boolean;
  resultados: ResultadoBusqueda[];
  ms: number;
}

const SEGURO = /^[a-z0-9ñ]+$/;

function terminoTs(t: string): string {
  // Frases de varias palabras → operador de proximidad
  const partes = t.split(" ").filter((p) => SEGURO.test(p));
  if (!partes.length) return "";
  const p0 = partes[0]!;
  if (partes.length === 1) return /\d/.test(p0) ? p0 : `${p0}:*`;
  return `(${partes.join(" <-> ")})`;
}

export async function buscar(consulta: string, opciones: { carpetaId?: number | null; limite?: number } = {}): Promise<RespuestaBusqueda> {
  const t0 = Date.now();
  await asegurarEsquema();
  const lista = terminos(consulta);
  const vacia: RespuestaBusqueda = { consulta, terminos: lista, correcciones: {}, parcial: false, resultados: [], ms: 0 };
  if (!lista.length) return vacia;

  // 1) Corrección de errores de tipeo contra el vocabulario de los documentos
  const correcciones: Record<string, string> = {};
  const candidatos = lista.filter((t) => t.length >= 4 && !/\d/.test(t));
  if (candidatos.length) {
    const r = await sql.query<{ t: string; existe: boolean; sugerida: string | null }>(
      `SELECT t,
              EXISTS (SELECT 1 FROM ord_vocab v WHERE v.palabra LIKE t || '%') AS existe,
              (SELECT v.palabra FROM ord_vocab v
                 WHERE v.palabra % t
                 ORDER BY similarity(v.palabra, t) DESC, v.freq DESC LIMIT 1) AS sugerida
       FROM unnest($1::text[]) AS t`,
      [candidatos],
    );
    for (const row of r.rows) if (!row.existe && row.sugerida) correcciones[row.t] = row.sugerida;
  }

  // 2) Grupos: término + corrección + sinónimos
  // La última palabra puede estar a medio escribir: además del término (que el
  // diccionario español reduce a su raíz) se busca un prefijo más corto, para
  // que «radiactiv» encuentre «radiactivas» (raíz «radiact»).
  const escribiendo = !/\s$/.test(consulta);
  const grupos = lista.map((t, i) => {
    const corto = escribiendo && i === lista.length - 1 && t.length >= 6 && !/\d/.test(t) ? [t.slice(0, Math.max(5, t.length - 3))] : [];
    const alternativas = [t, ...corto, ...(correcciones[t] ? [correcciones[t]] : []), ...sinonimos(t)];
    return [...new Set(alternativas.map(terminoTs).filter(Boolean))];
  }).filter((g) => g.length);
  if (!grupos.length) return { ...vacia, ms: Date.now() - t0 };
  const tsAnd = grupos.map((g) => `(${g.join(" | ")})`).join(" & ");
  const tsOr = grupos.map((g) => `(${g.join(" | ")})`).join(" | ");
  const consultaNorm = normalizar(consulta).replace(/\s+/g, " ").trim();
  const carpeta = opciones.carpetaId ?? null;
  const limite = Math.min(Math.max(opciones.limite ?? 40, 1), 100);

  async function ejecutar(tsq: string) {
    return sql.query<{
      id: number; titulo: string; archivo_nombre: string; carpeta_id: number | null; paginas: number | null;
      tiene_archivo: boolean; en_titulo: number; total: number | null; n: number | null; mejores: number[] | null; puntaje: number;
    }>(
      `WITH q AS (SELECT to_tsquery('spanish', $1) AS tq, $2::text AS raw),
       docs AS (
         SELECT d.* FROM ord_documentos d
         WHERE d.estado = 'vigente'
           AND ($3::int IS NULL OR d.carpeta_id IN (
             WITH RECURSIVE sub AS (SELECT id FROM ord_carpetas WHERE id = $3::int
                                    UNION ALL SELECT c.id FROM ord_carpetas c JOIN sub ON c.parent_id = sub.id)
             SELECT id FROM sub))
       ),
       pag AS (
         SELECT p.doc_id, p.pagina, ts_rank_cd(p.tsv, q.tq, 1) AS r
         FROM ord_paginas p JOIN docs ON docs.id = p.doc_id, q
         WHERE p.tsv @@ q.tq
       ),
       agg AS (
         SELECT doc_id, sum(r) AS total, count(*) AS n,
                (array_agg(pagina ORDER BY r DESC, pagina))[1:6] AS mejores
         FROM pag GROUP BY doc_id
       ),
       tit AS (
         SELECT docs.id,
                GREATEST(
                  word_similarity(q.raw, docs.titulo_norm),
                  CASE WHEN to_tsvector('spanish', docs.titulo_norm) @@ q.tq THEN 1 ELSE 0 END
                ) AS s
         FROM docs, q
       )
       SELECT d.id, d.titulo, d.archivo_nombre, d.carpeta_id, d.paginas, (d.blob_url IS NOT NULL) AS tiene_archivo,
              t.s::float8 AS en_titulo, a.total::float8 AS total, a.n::int AS n, a.mejores,
              (t.s * 4 + ln(1 + coalesce(a.total, 0) * 10) + least(coalesce(a.n, 0), 20) * 0.05)::float8 AS puntaje
       FROM docs d JOIN tit t ON t.id = d.id LEFT JOIN agg a ON a.doc_id = d.id
       WHERE a.doc_id IS NOT NULL OR t.s >= 0.5
       ORDER BY puntaje DESC, d.orden
       LIMIT $4`,
      [tsq, consultaNorm, carpeta, limite],
    );
  }

  let filas = (await ejecutar(tsAnd)).rows.map((f) => ({ ...f, completo: true }));
  let parcial = false;
  if (filas.length < 5 && grupos.length > 1) {
    // Pocas coincidencias con todas las palabras: se agregan, más abajo, los
    // documentos que contienen solo algunas.
    const ya = new Set(filas.map((f) => f.id));
    const extra = (await ejecutar(tsOr)).rows.filter((f) => !ya.has(f.id)).map((f) => ({ ...f, completo: false }));
    parcial = !filas.length && extra.length > 0;
    filas = [...filas, ...extra].slice(0, limite);
  }

  // 3) Fragmento de la mejor página de cada documento
  const raices = [...new Set(lista.flatMap((t) => [t, correcciones[t], ...sinonimos(t)]).filter(Boolean).flatMap((t) => (t as string).split(" ")).map(raiz))];
  const pares = filas.filter((f) => f.mejores?.length).map((f) => [f.id, f.mejores![0]] as const);
  const textos = new Map<string, string>();
  if (pares.length) {
    const r = await sql.query<{ doc_id: number; pagina: number; texto: string }>(
      `SELECT p.doc_id, p.pagina, p.texto FROM ord_paginas p
       JOIN unnest($1::int[], $2::int[]) AS x(d, n) ON p.doc_id = x.d AND p.pagina = x.n`,
      [pares.map((p) => p[0]), pares.map((p) => p[1])],
    );
    for (const row of r.rows) textos.set(`${row.doc_id}:${row.pagina}`, row.texto);
  }
  const { rows: carpetas } = await sql.query<Carpeta>(`SELECT id, parent_id, nombre, orden FROM ord_carpetas`);

  const resultados: ResultadoBusqueda[] = filas.map((f) => {
    const mejor = f.mejores?.[0] ?? null;
    return {
      id: f.id,
      titulo: f.titulo,
      archivo_nombre: f.archivo_nombre,
      carpeta_id: f.carpeta_id,
      ruta: rutaCarpeta(carpetas, f.carpeta_id),
      paginas: f.paginas,
      tiene_archivo: f.tiene_archivo,
      en_titulo: Number(f.en_titulo) || 0,
      paginas_coincidentes: f.mejores ?? [],
      total_paginas_coincidentes: f.n ?? 0,
      fragmento: mejor != null ? fragmento(textos.get(`${f.id}:${mejor}`) ?? "", raices) : [],
      pagina_fragmento: mejor,
      puntaje: Number(f.puntaje) || 0,
      completo: f.completo,
    };
  });

  return { consulta, terminos: lista, correcciones, parcial, resultados, ms: Date.now() - t0 };
}

/**
 * Adaptador para la búsqueda global del sistema: devuelve resultados con la
 * misma forma que /api/search ({ id, type, title, subtitle, href, meta }).
 */
export async function buscarParaBusquedaGlobal(consulta: string, limite = 5) {
  const r = await buscar(consulta, { limite });
  return r.resultados.map((d) => ({
    id: `ordenamiento-${d.id}`,
    type: "ordenamiento" as const,
    title: d.titulo,
    subtitle: d.ruta.join(" › "),
    href: `/ordenamiento?doc=${d.id}${d.pagina_fragmento ? `&pag=${d.pagina_fragmento}` : ""}&q=${encodeURIComponent(consulta)}`,
    meta: d.total_paginas_coincidentes
      ? `${d.total_paginas_coincidentes} pág. con coincidencias`
      : "Coincide el nombre",
    snippet: d.fragmento.map((s) => s.t).join(""),
  }));
}
