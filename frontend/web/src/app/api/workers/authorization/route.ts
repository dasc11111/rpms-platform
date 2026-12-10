import { NextRequest, NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { sql } from "@/lib/db";
import { cleanRut } from "@/lib/rut";

export const dynamic = "force-dynamic";

/**
 * Autorización de desempeño del trabajador (resolución SEREMI / CCHEN).
 *
 * GET  ?rut=…   → datos de autorización del trabajador + resoluciones PDF (más reciente primero)
 * GET  (sin rut) → RUTs que tienen al menos una resolución PDF cargada (para la tabla)
 * POST multipart: data (JSON con los campos revisados por el usuario) + file (PDF, opcional)
 *      Actualiza la ficha del trabajador y guarda el PDF en module_pdfs
 *      (module "workers", owner_type "worker_authorization", owner_id = RUT).
 *      Si ya había un PDF con el mismo N° de resolución para ese trabajador, se
 *      reemplaza (nunca se duplica una autorización).
 */

const MODULE = "workers";
const OWNER_TYPE = "worker_authorization";

async function ensureSchema() {
  await sql`ALTER TABLE workers ADD COLUMN IF NOT EXISTS authorization_categories TEXT`;
  await sql`ALTER TABLE workers ADD COLUMN IF NOT EXISTS authorization_kind TEXT`;
  await sql`ALTER TABLE workers ADD COLUMN IF NOT EXISTS authorization_entity TEXT`;
  await sql`ALTER TABLE workers ADD COLUMN IF NOT EXISTS authorization_validation TEXT`;
  await sql`
    CREATE TABLE IF NOT EXISTS module_pdfs (
      id            SERIAL PRIMARY KEY,
      module        VARCHAR(60)  NOT NULL,
      owner_type    VARCHAR(60)  NOT NULL DEFAULT 'module',
      owner_id      VARCHAR(120),
      original_name TEXT         NOT NULL,
      blob_url      TEXT         NOT NULL,
      blob_pathname TEXT         NOT NULL,
      size_bytes    BIGINT,
      mime_type     VARCHAR(80),
      description   TEXT,
      uploaded_by   VARCHAR(120) NOT NULL DEFAULT 'Usuario RPMS',
      uploaded_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    )
  `;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max = 300) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const date = (v: unknown) => {
  const s = str(v, 10);
  return s && ISO.test(s) ? s : null;
};

/** Descripción del PDF: empieza con el N° para detectar duplicados. */
function resolutionDescription(number: string | null, expiry: string | null) {
  const n = number ? `Res. N° ${number}` : "Resolución de desempeño";
  const v = expiry ? ` · vigente hasta ${expiry.split("-").reverse().join("-")}` : "";
  return `${n}${v}`;
}

async function findWorker(rut: string) {
  const key = cleanRut(rut);
  const { rows } = await sql`
    SELECT rut, name, last_name_1, last_name_2, first_names, address, status,
      authorization_number, authorization_issue_date, authorization_expiry_date,
      authorization_categories, authorization_kind, authorization_entity, authorization_validation
    FROM workers
    WHERE rut = ${rut} OR regexp_replace(UPPER(rut), '[^0-9K]', '', 'g') = ${key}
    ORDER BY (rut = ${rut}) DESC
    LIMIT 1
  `;
  return rows[0] as Record<string, string | null> | undefined;
}

async function listDocs(rut: string) {
  const { rows } = await sql`
    SELECT id, original_name, size_bytes, mime_type, description, uploaded_by, uploaded_at
    FROM module_pdfs
    WHERE module = ${MODULE} AND owner_type = ${OWNER_TYPE} AND owner_id = ${rut}
    ORDER BY uploaded_at DESC, id DESC
  `;
  return rows;
}

export async function GET(request: NextRequest) {
  try {
    await ensureSchema();
    const rut = new URL(request.url).searchParams.get("rut");
    if (!rut) {
      const { rows } = await sql`
        SELECT owner_id AS rut, COUNT(*)::int AS n, MAX(id) AS last_id
        FROM module_pdfs WHERE module = ${MODULE} AND owner_type = ${OWNER_TYPE}
        GROUP BY owner_id
      `;
      return NextResponse.json({ ok: true, withResolution: rows });
    }
    const worker = await findWorker(rut);
    if (!worker) return NextResponse.json({ ok: false, error: "Trabajador no encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true, worker, documents: await listDocs(String(worker.rut)) });
  } catch (err) {
    console.error("[workers/authorization GET]", err);
    return NextResponse.json({ ok: false, error: "No se pudo leer la autorización." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const form = await request.formData();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(String(form.get("data") ?? "{}"));
    } catch {
      return NextResponse.json({ ok: false, error: "Datos inválidos." }, { status: 400 });
    }
    const file = form.get("file");
    const pdf = file instanceof File && file.size > 0 ? file : null;
    if (pdf && !(pdf.type === "application/pdf" || /\.pdf$/i.test(pdf.name))) {
      return NextResponse.json({ ok: false, error: "Solo se aceptan archivos PDF." }, { status: 400 });
    }

    const rutIn = str(data.rut, 20);
    if (!rutIn) return NextResponse.json({ ok: false, error: "Falta el RUT del trabajador." }, { status: 400 });
    const worker = await findWorker(rutIn);
    if (!worker) return NextResponse.json({ ok: false, error: "No existe un trabajador con ese RUT. Créelo primero." }, { status: 404 });
    const rut = String(worker.rut);

    const number = str(data.authorization_number, 60);
    const issue = date(data.authorization_issue_date);
    const expiry = date(data.authorization_expiry_date);
    if (!number && !expiry) {
      return NextResponse.json({ ok: false, error: "Indique al menos el N° de resolución o la fecha de vigencia." }, { status: 400 });
    }
    if (issue && expiry && expiry <= issue) {
      return NextResponse.json({ ok: false, error: "La vigencia debe ser posterior a la fecha de la resolución." }, { status: 400 });
    }

    // Solo se actualiza la ficha si esta resolución es la más reciente (no se
    // pisa una autorización vigente con una resolución antigua que se archiva).
    const currentExpiry = worker.authorization_expiry_date && ISO.test(String(worker.authorization_expiry_date).slice(0, 10))
      ? String(worker.authorization_expiry_date).slice(0, 10)
      : null;
    const isCurrent = !currentExpiry || !expiry || expiry >= currentExpiry || data.force_current === true;

    if (isCurrent) {
      await sql`
        UPDATE workers SET
          authorization_number = ${number},
          authorization_issue_date = ${issue},
          authorization_expiry_date = ${expiry},
          authorization_categories = ${str(data.authorization_categories, 60)},
          authorization_kind = ${str(data.authorization_kind, 30)},
          authorization_entity = ${str(data.authorization_entity, 120)},
          authorization_validation = ${str(data.authorization_validation, 120)},
          address = COALESCE(NULLIF(address, ''), ${data.fill_address ? str(data.address, 200) : null}),
          updated_at = NOW()
        WHERE rut = ${rut}
      `;
    }

    let document: Record<string, unknown> | null = null;
    let replaced = 0;
    if (pdf) {
      if (pdf.size > 4.4 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: "El PDF supera 4,4 MB." }, { status: 413 });
      }
      const description = resolutionDescription(number, expiry);
      const safeName = pdf.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const pathname = `module-pdfs/${MODULE}/${OWNER_TYPE}/${cleanRut(rut)}/${Date.now()}-${safeName}`;
      const blob = await put(pathname, pdf, { access: "private" });
      const { rows } = await sql`
        INSERT INTO module_pdfs (module, owner_type, owner_id, original_name, blob_url, blob_pathname, size_bytes, mime_type, description, uploaded_by)
        VALUES (${MODULE}, ${OWNER_TYPE}, ${rut}, ${pdf.name}, ${blob.url}, ${blob.pathname}, ${pdf.size}, ${"application/pdf"}, ${description}, ${"Lectura automática RPMS"})
        RETURNING id, original_name, size_bytes, mime_type, description, uploaded_by, uploaded_at
      `;
      document = rows[0] as Record<string, unknown>;
      if (number) {
        // Misma resolución cargada antes para este trabajador: se reemplaza.
        const prefix = `Res. N° ${number}`;
        const { rows: dups } = await sql`
          SELECT id, blob_url FROM module_pdfs
          WHERE module = ${MODULE} AND owner_type = ${OWNER_TYPE} AND owner_id = ${rut}
            AND id <> ${document.id as number}
            AND (description = ${prefix} OR description LIKE ${prefix + " ·%"})
        `;
        for (const d of dups as { id: number; blob_url: string }[]) {
          try { await del(d.blob_url); } catch { /* el blob puede no existir */ }
          await sql`DELETE FROM module_pdfs WHERE id = ${d.id}`;
          replaced++;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      rut,
      updatedWorker: isCurrent,
      replaced,
      document,
      worker: await findWorker(rut),
      documents: await listDocs(rut),
    });
  } catch (err) {
    console.error("[workers/authorization POST]", err);
    return NextResponse.json({ ok: false, error: "No se pudo guardar la autorización." }, { status: 500 });
  }
}
