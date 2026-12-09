import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { TIPOS_EPP, tipoEpp, intervaloSugerido, sumarMeses, codigoDesdeQr } from "@/lib/epp-radiologico";

export const dynamic = "force-dynamic";

// EPP radiológico: inventario, control de integridad y vínculo con QR.
// DS 3/1985 Art. 12 — el empleador provee y mantiene los elementos de
// protección personal. Criterios de rechazo: Lambert & McKeon (2001).
// No se cargan datos de ejemplo: la tabla parte vacía en producción.

let esquemaListo = false;

async function ensureTables() {
  if (esquemaListo) return;
  await sql`
    CREATE TABLE IF NOT EXISTS ppe_radiation_items (
      id                   SERIAL PRIMARY KEY,
      ppe_code             TEXT        NOT NULL UNIQUE,
      ppe_type             TEXT        NOT NULL DEFAULT 'apron',
      description          TEXT        NOT NULL,
      brand                TEXT,
      model                TEXT,
      serial_number        TEXT,
      lead_equivalent      NUMERIC(4,2),
      size_category        TEXT,
      location             TEXT,
      status               TEXT        NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active','in_repair','decommissioned','lost')),
      condition            TEXT        NOT NULL DEFAULT 'good'
                           CHECK (condition IN ('excellent','good','acceptable','needs_inspection','damaged')),
      assigned_to_worker   INTEGER,
      assigned_to_name     TEXT,
      assigned_date        DATE,
      purchase_date        DATE,
      expected_life_years  NUMERIC(4,1) DEFAULT 10,
      last_inspection_date DATE,
      next_inspection_date DATE,
      inspection_result    TEXT,
      fluoroscopy_tested   BOOLEAN DEFAULT false,
      fluoroscopy_date     DATE,
      fluoroscopy_result   TEXT,
      notes                TEXT,
      active               BOOLEAN     DEFAULT true,
      created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  // Nuevos tipos (chaleco+falda, gorro, faldón, mampara de techo): el tipo se valida en la app.
  await sql`ALTER TABLE ppe_radiation_items DROP CONSTRAINT IF EXISTS ppe_radiation_items_ppe_type_check`;
  await sql`ALTER TABLE ppe_radiation_items ADD COLUMN IF NOT EXISTS service TEXT`;
  await sql`ALTER TABLE ppe_radiation_items ADD COLUMN IF NOT EXISTS qr_code TEXT`;
  await sql`ALTER TABLE ppe_radiation_items ADD COLUMN IF NOT EXISTS design TEXT`;
  await sql`ALTER TABLE ppe_radiation_items ADD COLUMN IF NOT EXISTS inspection_interval_months INTEGER`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS ppe_radiation_items_qr_uq ON ppe_radiation_items (lower(qr_code)) WHERE qr_code IS NOT NULL AND active`;

  await sql`
    CREATE TABLE IF NOT EXISTS ppe_assignments (
      id              SERIAL PRIMARY KEY,
      item_id         INTEGER     NOT NULL REFERENCES ppe_radiation_items(id) ON DELETE CASCADE,
      worker_id       INTEGER,
      worker_name     TEXT        NOT NULL,
      assigned_date   DATE        NOT NULL DEFAULT CURRENT_DATE,
      returned_date   DATE,
      reason          TEXT,
      notes           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS ppe_inspections (
      id              SERIAL PRIMARY KEY,
      item_id         INTEGER     NOT NULL REFERENCES ppe_radiation_items(id) ON DELETE CASCADE,
      inspection_date DATE        NOT NULL DEFAULT CURRENT_DATE,
      inspector       TEXT        NOT NULL,
      method          TEXT        NOT NULL DEFAULT 'visual'
                      CHECK (method IN ('visual','fluoroscopy','both')),
      result          TEXT        NOT NULL DEFAULT 'pass'
                      CHECK (result IN ('pass','conditional','fail')),
      findings        TEXT,
      action_taken    TEXT,
      next_due        DATE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE ppe_inspections ADD COLUMN IF NOT EXISTS defect_area_mm2 NUMERIC(8,1)`;
  await sql`ALTER TABLE ppe_inspections ADD COLUMN IF NOT EXISTS defect_zone TEXT`;
  esquemaListo = true;
}

const err = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

const s = (v: unknown): string | null => {
  if (v == null) return null;
  const t = String(v).trim();
  return t === "" ? null : t;
};
const n = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const x = Number(String(v).replace(",", "."));
  return Number.isFinite(x) ? x : null;
};
const fecha = (v: unknown): string | null => {
  const t = s(v);
  return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
};

const SELECT_ITEM = `
  id, ppe_code, ppe_type, description, design, brand, model, serial_number, qr_code,
  lead_equivalent, size_category, service, location, status, condition,
  assigned_to_name, to_char(assigned_date,'YYYY-MM-DD') AS assigned_date,
  to_char(purchase_date,'YYYY-MM-DD') AS purchase_date, expected_life_years, inspection_interval_months,
  to_char(last_inspection_date,'YYYY-MM-DD') AS last_inspection_date,
  to_char(next_inspection_date,'YYYY-MM-DD') AS next_inspection_date,
  inspection_result, notes, created_at`;

/** Campos editables del EPP y su tipo. */
const CAMPOS: Record<string, "s" | "n" | "f" | "i"> = {
  ppe_type: "s", description: "s", design: "s", brand: "s", model: "s", serial_number: "s", qr_code: "s",
  lead_equivalent: "n", size_category: "s", service: "s", location: "s", status: "s", condition: "s",
  assigned_to_name: "s", assigned_date: "f", purchase_date: "f", expected_life_years: "n",
  inspection_interval_months: "i", next_inspection_date: "f", notes: "s",
};
const ESTADOS = ["active", "in_repair", "decommissioned", "lost"];
const CONDICIONES = ["excellent", "good", "acceptable", "needs_inspection", "damaged"];

function limpiar(body: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  for (const [k, t] of Object.entries(CAMPOS)) {
    if (!(k in body)) continue;
    const v = body[k];
    out[k] = t === "s" ? s(v) : t === "n" ? n(v) : t === "f" ? fecha(v) : n(v) == null ? null : Math.round(n(v)!);
  }
  if ("ppe_type" in out && !TIPOS_EPP.some((t) => t.id === out.ppe_type)) return "Tipo de EPP no válido.";
  if ("status" in out && !ESTADOS.includes(String(out.status))) return "Estado no válido.";
  if ("condition" in out && !CONDICIONES.includes(String(out.condition))) return "Condición no válida.";
  if (out.lead_equivalent != null && (Number(out.lead_equivalent) <= 0 || Number(out.lead_equivalent) > 10)) return "La equivalencia en plomo debe estar entre 0 y 10 mm Pb.";
  return out;
}

async function qrOcupado(qr: string | null | undefined, exceptoId?: number): Promise<string | null> {
  if (!qr) return null;
  const { rows } = await sql.unsafe(
    `SELECT ppe_code FROM ppe_radiation_items WHERE active AND lower(qr_code)=lower($1) AND id <> $2 LIMIT 1`,
    [qr, exceptoId ?? 0],
  );
  return rows[0]?.ppe_code ?? null;
}

async function siguienteCodigo(tipo: string): Promise<string> {
  const p = tipoEpp(tipo).prefijo;
  const { rows } = await sql.unsafe(
    `SELECT COALESCE(MAX(NULLIF(regexp_replace(ppe_code, '^' || $1 || '-', ''), ppe_code)::int), 0) AS m
       FROM ppe_radiation_items WHERE ppe_code ~ ('^' || $1 || '-[0-9]+$')`,
    [p],
  );
  return `${p}-${String(Number(rows[0]?.m ?? 0) + 1).padStart(3, "0")}`;
}

export async function GET(req: NextRequest) {
  try {
    await ensureTables();
    const qr = req.nextUrl.searchParams.get("qr");
    if (qr != null) {
      const code = codigoDesdeQr(qr);
      const { rows } = await sql.unsafe(
        `SELECT ${SELECT_ITEM} FROM ppe_radiation_items
          WHERE active AND (lower(qr_code)=lower($1) OR lower(ppe_code)=lower($1) OR lower(serial_number)=lower($1))
          ORDER BY (lower(qr_code)=lower($1)) DESC NULLS LAST LIMIT 1`,
        [code],
      );
      return NextResponse.json({ item: rows[0] ?? null, codigo: code });
    }

    const [{ rows: items }, { rows: inspecciones }, { rows: asignaciones }] = await Promise.all([
      sql.unsafe(`SELECT ${SELECT_ITEM} FROM ppe_radiation_items WHERE active ORDER BY ppe_code`),
      sql.unsafe(`
        SELECT i.id, i.item_id, p.ppe_code, p.ppe_type, p.service,
               to_char(i.inspection_date,'YYYY-MM-DD') AS inspection_date, i.inspector, i.method, i.result,
               i.defect_area_mm2, i.defect_zone, i.findings, i.action_taken, to_char(i.next_due,'YYYY-MM-DD') AS next_due
          FROM ppe_inspections i JOIN ppe_radiation_items p ON p.id=i.item_id
         WHERE p.active ORDER BY i.inspection_date DESC, i.id DESC LIMIT 3000`),
      sql.unsafe(`
        SELECT a.id, a.item_id, a.worker_name, to_char(a.assigned_date,'YYYY-MM-DD') AS assigned_date,
               to_char(a.returned_date,'YYYY-MM-DD') AS returned_date, a.reason
          FROM ppe_assignments a JOIN ppe_radiation_items p ON p.id=a.item_id
         WHERE p.active ORDER BY a.assigned_date DESC, a.id DESC LIMIT 1000`),
    ]);
    return NextResponse.json({ items, inspecciones, asignaciones });
  } catch (e) {
    return err(String(e), 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTables();
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const accion = String(body.accion ?? "crear");

    if (accion === "inspeccion") {
      const itemId = n(body.item_id);
      if (!itemId) return err("Falta el EPP.");
      const { rows: its } = await sql.unsafe(`SELECT id, service, inspection_interval_months, condition FROM ppe_radiation_items WHERE id=$1 AND active`, [itemId]);
      const it = its[0];
      if (!it) return err("EPP no encontrado.", 404);
      const fechaInsp = fecha(body.inspection_date) ?? new Date().toISOString().slice(0, 10);
      const inspector = s(body.inspector);
      if (!inspector) return err("Indique quién realizó la inspección.");
      const method = ["visual", "fluoroscopy", "both"].includes(String(body.method)) ? String(body.method) : "visual";
      const result = ["pass", "conditional", "fail"].includes(String(body.result)) ? String(body.result) : "pass";
      const intervalo = it.inspection_interval_months || intervaloSugerido(it.service);
      const nextDue = result === "fail" ? null : fecha(body.next_due) ?? sumarMeses(fechaInsp, result === "conditional" ? Math.min(6, intervalo) : intervalo);
      const { rows } = await sql.unsafe(
        `INSERT INTO ppe_inspections (item_id, inspection_date, inspector, method, result, defect_area_mm2, defect_zone, findings, action_taken, next_due)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [itemId, fechaInsp, inspector, method, result, n(body.defect_area_mm2), s(body.defect_zone), s(body.findings), s(body.action_taken), nextDue],
      );
      // Solo actualiza el resumen del EPP si es la inspección más reciente.
      const nuevaCondicion =
        result === "fail" ? "damaged" : result === "conditional" ? "needs_inspection" : ["damaged", "needs_inspection"].includes(it.condition) ? "good" : it.condition;
      const nuevoEstado = result === "fail" && body.retirar ? "in_repair" : null;
      await sql.unsafe(
        `UPDATE ppe_radiation_items SET
           last_inspection_date=$1, next_inspection_date=$2, inspection_result=$3, condition=$4,
           status=COALESCE($5, status),
           fluoroscopy_tested = fluoroscopy_tested OR $6 IN ('fluoroscopy','both'),
           fluoroscopy_date = CASE WHEN $6 IN ('fluoroscopy','both') THEN $1::date ELSE fluoroscopy_date END,
           updated_at=now()
         WHERE id=$7 AND (last_inspection_date IS NULL OR last_inspection_date <= $1::date)`,
        [fechaInsp, nextDue, result, nuevaCondicion, nuevoEstado, method, itemId],
      );
      return NextResponse.json({ ok: true, id: rows[0]?.id, next_due: nextDue }, { status: 201 });
    }

    if (accion === "asignar") {
      const itemId = n(body.item_id);
      const nombre = s(body.worker_name);
      if (!itemId) return err("Falta el EPP.");
      const hoy = fecha(body.assigned_date) ?? new Date().toISOString().slice(0, 10);
      await sql.unsafe(`UPDATE ppe_assignments SET returned_date=$2 WHERE item_id=$1 AND returned_date IS NULL`, [itemId, hoy]);
      if (nombre) {
        await sql.unsafe(`INSERT INTO ppe_assignments (item_id, worker_name, assigned_date, reason) VALUES ($1,$2,$3,$4)`, [itemId, nombre, hoy, s(body.reason)]);
      }
      await sql.unsafe(`UPDATE ppe_radiation_items SET assigned_to_name=$1, assigned_date=$2, updated_at=now() WHERE id=$3`, [nombre, nombre ? hoy : null, itemId]);
      return NextResponse.json({ ok: true });
    }

    if (accion === "vincular_qr") {
      const id = n(body.id);
      const qr = s(body.qr_code);
      if (!id || !qr) return err("Faltan el EPP o el código QR.");
      const ocupado = await qrOcupado(qr, id);
      if (ocupado) return err(`Ese QR ya está vinculado a ${ocupado}.`, 409);
      await sql.unsafe(`UPDATE ppe_radiation_items SET qr_code=$1, updated_at=now() WHERE id=$2`, [qr, id]);
      return NextResponse.json({ ok: true });
    }

    // Crear EPP
    const datos = limpiar(body);
    if (typeof datos === "string") return err(datos);
    if (!datos.ppe_type) datos.ppe_type = "apron";
    if (!datos.description) datos.description = tipoEpp(String(datos.ppe_type)).nombre;
    const ocupado = await qrOcupado(datos.qr_code as string | null);
    if (ocupado) return err(`Ese QR ya está vinculado a ${ocupado}.`, 409);
    let code = s(body.ppe_code);
    if (code) {
      const { rows } = await sql.unsafe(`SELECT 1 FROM ppe_radiation_items WHERE lower(ppe_code)=lower($1)`, [code]);
      if (rows.length) return err(`El código ${code} ya existe.`, 409);
    } else {
      code = await siguienteCodigo(String(datos.ppe_type));
    }
    const campos = { ppe_code: code, ...datos };
    const keys = Object.keys(campos);
    const { rows } = await sql.unsafe(
      `INSERT INTO ppe_radiation_items (${keys.join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")}) RETURNING id, ppe_code`,
      Object.values(campos),
    );
    if (datos.assigned_to_name) {
      await sql.unsafe(`INSERT INTO ppe_assignments (item_id, worker_name, assigned_date) VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE))`, [rows[0]?.id, datos.assigned_to_name, datos.assigned_date ?? null]);
    }
    return NextResponse.json({ ok: true, item: rows[0] }, { status: 201 });
  } catch (e) {
    return err(String(e), 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureTables();
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const id = n(body.id);
    if (!id) return err("id requerido");
    const datos = limpiar(body);
    if (typeof datos === "string") return err(datos);
    delete datos.assigned_to_name; // la asignación se cambia con accion=asignar (deja historial)
    delete datos.assigned_date;
    if ("qr_code" in datos) {
      const ocupado = await qrOcupado(datos.qr_code as string | null, id);
      if (ocupado) return err(`Ese QR ya está vinculado a ${ocupado}.`, 409);
    }
    const keys = Object.keys(datos);
    if (!keys.length) return err("Sin cambios.");
    const { rows } = await sql.unsafe(
      `UPDATE ppe_radiation_items SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(",")}, updated_at=now() WHERE id=$${keys.length + 1} RETURNING id`,
      [...Object.values(datos), id],
    );
    if (!rows[0]) return err("EPP no encontrado.", 404);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return err(String(e), 500);
  }
}

/** Oculta el EPP (registro mal ingresado). No borra la fila ni su historial. */
export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const id = n(body.id ?? req.nextUrl.searchParams.get("id"));
    if (!id) return err("id requerido");
    await sql.unsafe(`UPDATE ppe_radiation_items SET active=false, updated_at=now() WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return err(String(e), 500);
  }
}
