import { NextRequest, NextResponse } from "next/server";
import { sql, SEED_DEMO } from "@/lib/db";
import { findEquipmentDuplicates, type EquipmentLike } from "@/lib/equipment-dedupe";
import { authorizationState, effectiveExpiry } from "@/lib/authorization-pdf";
import { ensureCchenInstallations } from "@/lib/cchen-installations";

// §54 — Gestión de Equipos y Mantenimiento
// DS 3/1985 Art. 18 — equipos bajo norma técnica
// IAEA TECDOC-1040 — control calidad equipos medicina nuclear

export const dynamic = "force-dynamic";

async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS equipment (
      id               SERIAL PRIMARY KEY,
      equipment_code   VARCHAR(50) UNIQUE NOT NULL,
      name             TEXT NOT NULL,
      category         VARCHAR(50) NOT NULL DEFAULT 'gamma_camera',
      model            TEXT,
      brand            TEXT,
      serial_number    VARCHAR(100),
      acquisition_date DATE,
      installation_date DATE,
      location         TEXT,
      responsible      TEXT,
      vendor_id        INT,
      maintenance_type VARCHAR(30) DEFAULT 'preventive',
      last_maintenance DATE,
      next_maintenance DATE,
      maintenance_freq_months INT DEFAULT 6,
      last_calibration DATE,
      next_calibration DATE,
      calibration_freq_months INT DEFAULT 12,
      last_qa          DATE,
      next_qa          DATE,
      qa_freq_months   INT DEFAULT 3,
      warranty_expiry  DATE,
      status           VARCHAR(30) NOT NULL DEFAULT 'operational',
      observations     TEXT,
      references_norm  TEXT,
      notes            TEXT,
      active           BOOLEAN NOT NULL DEFAULT TRUE,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS equipment_events (
      id            SERIAL PRIMARY KEY,
      equipment_id  INT NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
      event_type    VARCHAR(30) NOT NULL DEFAULT 'maintenance',
      event_date    DATE NOT NULL,
      end_date      DATE,
      performed_by  TEXT,
      entity        TEXT,
      description   TEXT,
      findings      TEXT,
      result        VARCHAR(20) DEFAULT 'approved',
      next_due      DATE,
      cost          NUMERIC(12,2),
      order_number  VARCHAR(50),
      notes         TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;

  // Servicio clínico, antecedentes técnicos y autorización sanitaria de
  // operación (migración aditiva: no modifica ni borra datos existentes).
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS clinical_service TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS tube_serial TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS manufacture_year INT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS kvp_max NUMERIC(8,2)`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS ma_max NUMERIC(8,2)`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS installation_category VARCHAR(10)`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS authorization_number TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS authorization_date DATE`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS authorization_expiry DATE`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS authorizing_entity TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS authorization_holder TEXT`;
  // Autoridad reguladora y datos leídos de la resolución (SEREMI) o ligados a la
  // instalación autorizada por la CCHEN (MN / RT). Migración aditiva.
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS regulator VARCHAR(10)`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS cchen_installation_id INT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS equipment_type_label TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS installed_address TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS holder_rut VARCHAR(20)`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS legal_representative TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS holder_address TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS holder_comuna TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS request_number TEXT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS validity_years INT`;
  await sql`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS auto_renewal BOOLEAN`;
  await ensureCchenInstallations();

  const count = await sql`SELECT COUNT(*) FROM equipment`;
  if (SEED_DEMO && parseInt(count[0]?.count ?? "0") === 0) {
    await sql`
      INSERT INTO equipment (equipment_code, name, category, model, brand, serial_number, acquisition_date, installation_date, location, responsible, maintenance_freq_months, last_maintenance, next_maintenance, calibration_freq_months, last_calibration, next_calibration, qa_freq_months, last_qa, next_qa, status, references_norm)
      VALUES
        ('EQ-MN-001', 'Gammacámara SPECT/CT', 'gamma_camera', 'Discovery NM/CT 670', 'GE Healthcare', 'SN-GE-MN-2019-001', '2019-03-15', '2019-04-20', 'Sala Gammacámara, Medicina Nuclear piso 2', 'Tecnólogo Médico Encargado', 6, '2025-05-10', '2025-11-10', 12, '2025-01-15', '2026-01-15', 3, '2025-09-01', '2025-12-01', 'operational', 'DS 3/1985 Art. 18; IAEA TECDOC-1040; NEMA NU1-2018'),
        ('EQ-RF-001', 'Calibrador de dosis (Curiemeter)', 'dose_calibrator', 'CRC-55tR', 'Capintec', 'SN-CAP-RF-2020-002', '2020-08-01', '2020-08-15', 'Radiofarmacia, piso 3', 'Radiofarmacéutica', 12, '2025-06-01', '2026-06-01', 12, '2025-01-10', '2026-01-10', 1, '2025-10-15', '2025-11-15', 'operational', 'DS 3/1985 Art. 42; IAEA TECDOC-602; NRC Reg. Guide 10.8'),
        ('EQ-MN-002', 'Sistema PET/CT', 'pet_ct', 'Biograph mCT 128', 'Siemens Healthineers', 'SN-SIE-MN-2021-001', '2021-05-20', '2021-06-15', 'Sala PET/CT, Medicina Nuclear piso 2', 'Físico Médico', 6, '2025-07-20', '2026-01-20', 12, '2025-02-28', '2026-02-28', 3, '2025-09-15', '2025-12-15', 'operational', 'DS 3/1985 Art. 18; IAEA TECDOC-1040; NEMA NU2-2018'),
        ('EQ-RP-001', 'Contador de pozo (Well counter)', 'survey_meter', 'Wizard2 2480', 'PerkinElmer', 'SN-PE-RP-2018-001', '2018-11-01', '2018-11-20', 'Laboratorio Protección Radiológica', 'Encargado Protección Radiológica', 12, '2025-04-10', '2026-04-10', 12, '2025-04-10', '2026-04-10', 6, '2025-07-01', '2026-01-01', 'operational', 'DS 3/1985; IAEA Safety Reports Series No.16'),
        ('EQ-RP-002', 'Monitor de área (Geiger-Müller)', 'survey_meter', 'FH 40 GL', 'Thermo Scientific', 'SN-TS-RP-2022-003', '2022-02-14', '2022-02-28', 'Sala de espera terapia I-131', 'Encargado Protección Radiológica', 12, '2025-02-28', '2026-02-28', 12, '2025-02-28', '2026-02-28', 6, '2025-08-15', '2026-02-15', 'maintenance', 'DS 3/1985 Art. 50; IEC 60846-1')
    `;
  }
}

/** Busca equipos activos que choquen con el candidato (código, N° de serie o N° de resolución). */
async function duplicatesOf(c: EquipmentLike) {
  const list = await sql`
    SELECT id, equipment_code, name, brand, model, serial_number, authorization_number, clinical_service
    FROM equipment WHERE active = TRUE
  `;
  const dups = findEquipmentDuplicates(c, list as unknown as (EquipmentLike & { id: number })[]);
  // El código interno es único también entre equipos dados de baja.
  if (c.equipment_code && !dups.some((d) => d.field === "equipment_code")) {
    const [old] = await sql`SELECT id, equipment_code, name FROM equipment WHERE active = FALSE AND upper(equipment_code) = upper(${String(c.equipment_code).trim()}) AND id <> ${Number(c.id ?? 0)}`;
    if (old) dups.push({ field: "equipment_code", existing: old as EquipmentLike & { id: number }, message: `El código ${c.equipment_code} pertenece a un equipo dado de baja (${old.name}). Use otro código.` });
  }
  return dups;
}

function duplicateResponse(dups: Awaited<ReturnType<typeof duplicatesOf>>) {
  return NextResponse.json(
    {
      error: `Este equipo ya está registrado. ${dups.map((d) => d.message).join(" ")}`,
      duplicates: dups.map((d) => ({ field: d.field, message: d.message, id: d.existing.id, equipment_code: d.existing.equipment_code, name: d.existing.name })),
    },
    { status: 409 },
  );
}

export async function GET(req: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(req.url);
    const id       = searchParams.get("id");
    const category = searchParams.get("category");
    const status   = searchParams.get("status");
    const service  = searchParams.get("service");

    if (id) {
      const [eq] = await sql`SELECT * FROM equipment WHERE id = ${id} AND active = TRUE`;
      if (!eq) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
      const events = await sql`SELECT * FROM equipment_events WHERE equipment_id = ${id} ORDER BY event_date DESC`;
      return NextResponse.json({ equipment: eq, events });
    }

    const where: string[] = ["active = TRUE"];
    const params: unknown[] = [];
    if (category) { params.push(category); where.push(`category = $${params.length}`); }
    if (status)   { params.push(status);   where.push(`status = $${params.length}`); }
    const regulator = searchParams.get("regulator");
    if (regulator === "cchen") where.push(`regulator = 'cchen'`);
    else if (regulator === "seremi") where.push(`COALESCE(regulator, 'seremi') <> 'cchen'`);
    if (service === "__none__") where.push(`COALESCE(clinical_service, '') = ''`);
    else if (service) { params.push(service); where.push(`clinical_service = $${params.length}`); }
    const equipment = await sql.unsafe(
      `SELECT * FROM equipment WHERE ${where.join(" AND ")} ORDER BY clinical_service NULLS LAST, name`,
      params,
    );

    const [base] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE active)                                                   AS total,
        COUNT(*) FILTER (WHERE active AND status='operational')                           AS operational,
        COUNT(*) FILTER (WHERE active AND status='maintenance')                           AS maintenance,
        COUNT(*) FILTER (WHERE active AND status='out_of_service')                        AS out_of_service,
        COUNT(*) FILTER (WHERE active AND next_maintenance <= CURRENT_DATE + INTERVAL '30 days' AND status='operational') AS maintenance_due,
        COUNT(*) FILTER (WHERE active AND next_calibration <= CURRENT_DATE + INTERVAL '30 days' AND status='operational') AS calibration_due,
        COUNT(*) FILTER (WHERE active AND next_qa <= CURRENT_DATE AND status='operational') AS qa_overdue
      FROM equipment
    `;
    // Vigencia de la autorización: los equipos SEREMI con prórroga automática se
    // renuevan por períodos iguales; los equipos CCHEN dependen de su instalación.
    const authRows = await sql`
      SELECT e.authorization_number, e.authorization_expiry::text AS authorization_expiry, e.validity_years, e.auto_renewal,
             e.regulator, i.authorization_number AS inst_number, i.expiry_date::text AS inst_expiry
      FROM equipment e
      LEFT JOIN cchen_installations i ON i.id = e.cchen_installation_id AND i.active
      WHERE e.active AND COALESCE(e.status, '') <> 'retired'
    `.catch(() => sql`
      SELECT authorization_number, authorization_expiry::text AS authorization_expiry, validity_years, auto_renewal, regulator,
             NULL AS inst_number, NULL AS inst_expiry
      FROM equipment WHERE active AND COALESCE(status, '') <> 'retired'
    `);
    const auth = { auth_expired: 0, auth_expiring: 0, auth_valid: 0, auth_missing: 0 };
    for (const r of authRows as Record<string, unknown>[]) {
      const cchen = r.regulator === "cchen";
      const num = (cchen ? r.inst_number : r.authorization_number) as string | null;
      const exp = cchen ? (r.inst_expiry as string | null) : effectiveExpiry(r.authorization_expiry as string | null, r.validity_years as number | null, r.auto_renewal as boolean | null);
      const st = authorizationState(num, exp).state;
      if (st === "vencida") auth.auth_expired++;
      else if (st === "por_vencer") auth.auth_expiring++;
      else if (st === "vigente") auth.auth_valid++;
      else auth.auth_missing++;
    }
    const stats = { ...base, ...Object.fromEntries(Object.entries(auth).map(([k, v]) => [k, String(v)])) };

    return NextResponse.json({ equipment, stats });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const body = await req.json();
    // Handle equipment_event sub-creation
    if (body._type === "event") {
      const { equipment_id, event_type, event_date, end_date, performed_by, entity, description, findings, result, next_due, cost, order_number, notes } = body;
      if (!equipment_id || !event_date) return NextResponse.json({ error: "equipment_id y event_date requeridos" }, { status: 400 });
      const [row] = await sql`
        INSERT INTO equipment_events (equipment_id, event_type, event_date, end_date, performed_by, entity, description, findings, result, next_due, cost, order_number, notes)
        VALUES (${equipment_id}, ${event_type ?? "maintenance"}, ${event_date}, ${end_date ?? null}, ${performed_by ?? null}, ${entity ?? null}, ${description ?? null}, ${findings ?? null}, ${result ?? "approved"}, ${next_due ?? null}, ${cost ?? null}, ${order_number ?? null}, ${notes ?? null})
        RETURNING *
      `;
      // Update last/next dates on equipment based on event type
      if (event_type === "maintenance" && next_due) {
        await sql`UPDATE equipment SET last_maintenance=${event_date}, next_maintenance=${next_due}, updated_at=now() WHERE id=${equipment_id}`;
      } else if (event_type === "calibration" && next_due) {
        await sql`UPDATE equipment SET last_calibration=${event_date}, next_calibration=${next_due}, updated_at=now() WHERE id=${equipment_id}`;
      } else if (event_type === "qa" && next_due) {
        await sql`UPDATE equipment SET last_qa=${event_date}, next_qa=${next_due}, updated_at=now() WHERE id=${equipment_id}`;
      }
      return NextResponse.json(row, { status: 201 });
    }

    const { equipment_code, name, category = "gamma_camera", model, brand, serial_number, acquisition_date, installation_date, location, responsible, maintenance_freq_months = 6, last_maintenance, next_maintenance, calibration_freq_months = 12, last_calibration, next_calibration, qa_freq_months = 3, last_qa, next_qa, warranty_expiry, status = "operational", references_norm, notes } = body;
    if (!equipment_code || !name) return NextResponse.json({ error: "Código y nombre requeridos" }, { status: 400 });
    const dups = await duplicatesOf({ equipment_code, name, brand, model, serial_number, authorization_number: body.regulator === "cchen" ? null : body.authorization_number });
    if (dups.length) return duplicateResponse(dups);
    const v = (x: unknown) => (x === "" || x === undefined ? null : x);
    const num = (x: unknown) => (x === "" || x === null || x === undefined || Number.isNaN(Number(x)) ? null : Number(x));
    const [row] = await sql`
      INSERT INTO equipment (equipment_code, name, category, model, brand, serial_number, acquisition_date, installation_date, location, responsible, maintenance_freq_months, last_maintenance, next_maintenance, calibration_freq_months, last_calibration, next_calibration, qa_freq_months, last_qa, next_qa, warranty_expiry, status, references_norm, notes,
        clinical_service, tube_serial, manufacture_year, kvp_max, ma_max, installation_category, authorization_number, authorization_date, authorization_expiry, authorizing_entity, authorization_holder,
        regulator, cchen_installation_id, equipment_type_label, installed_address, holder_rut, legal_representative, holder_address, holder_comuna, request_number, validity_years, auto_renewal)
      VALUES (${equipment_code}, ${name}, ${category}, ${v(model)}, ${v(brand)}, ${v(serial_number)}, ${v(acquisition_date)}, ${v(installation_date)}, ${v(location)}, ${v(responsible)}, ${maintenance_freq_months}, ${v(last_maintenance)}, ${v(next_maintenance)}, ${calibration_freq_months}, ${v(last_calibration)}, ${v(next_calibration)}, ${qa_freq_months}, ${v(last_qa)}, ${v(next_qa)}, ${v(warranty_expiry)}, ${status}, ${v(references_norm)}, ${v(notes)},
        ${v(body.clinical_service)}, ${v(body.tube_serial)}, ${num(body.manufacture_year)}, ${num(body.kvp_max)}, ${num(body.ma_max)}, ${v(body.installation_category)}, ${v(body.authorization_number)}, ${v(body.authorization_date)}, ${v(body.authorization_expiry)}, ${v(body.authorizing_entity)}, ${v(body.authorization_holder)},
        ${body.regulator === "cchen" ? "cchen" : "seremi"}, ${num(body.cchen_installation_id)}, ${v(body.equipment_type_label)}, ${v(body.installed_address)}, ${v(body.holder_rut)}, ${v(body.legal_representative)}, ${v(body.holder_address)}, ${v(body.holder_comuna)}, ${v(body.request_number)}, ${num(body.validity_years)}, ${typeof body.auto_renewal === "boolean" ? body.auto_renewal : null})
      RETURNING *
    `;
    return NextResponse.json(row, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureTable();
    const body = await req.json();
    const { id, ...fields } = body;
    if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
    const allowed = ["name","category","model","brand","serial_number","acquisition_date","installation_date","location","responsible","maintenance_freq_months","last_maintenance","next_maintenance","calibration_freq_months","last_calibration","next_calibration","qa_freq_months","last_qa","next_qa","warranty_expiry","status","observations","references_norm","notes",
      "clinical_service","tube_serial","manufacture_year","kvp_max","ma_max","installation_category","authorization_number","authorization_date","authorization_expiry","authorizing_entity","authorization_holder",
      "regulator","cchen_installation_id","equipment_type_label","installed_address","holder_rut","legal_representative","holder_address","holder_comuna","request_number","validity_years","auto_renewal"];
    // Campos vacíos de fecha o número se guardan como NULL.
    const entries = Object.entries(fields)
      .filter(([k]) => allowed.includes(k))
      .map(([k, val]) => [k, val === "" ? null : val] as [string, unknown]);
    if (!entries.length) return NextResponse.json({ error: "Sin campos" }, { status: 400 });
    if (["serial_number", "authorization_number", "brand"].some((k) => k in fields)) {
      const [cur] = await sql`SELECT * FROM equipment WHERE id = ${id}`;
      if (cur) {
        const merged = { ...cur, ...fields, id };
        const dups = (await duplicatesOf({ ...merged, equipment_code: null, authorization_number: merged.regulator === "cchen" ? null : merged.authorization_number }))
          .filter((d) => d.field !== "equipment_code");
        if (dups.length) return duplicateResponse(dups);
      }
    }
    const setClauses = entries.map(([k], i) => `${k} = $${i + 2}`).join(", ");
    const values = [id, ...entries.map(([, v]) => v)];
    const rows = await sql.unsafe(`UPDATE equipment SET ${setClauses}, updated_at=now() WHERE id=$1 AND active=TRUE RETURNING *`, values);
    return NextResponse.json(rows[0] ?? null);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
    await sql`UPDATE equipment SET active=FALSE, updated_at=now() WHERE id=${id}`;
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
