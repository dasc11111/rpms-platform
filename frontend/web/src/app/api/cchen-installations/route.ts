import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureCchenInstallations } from "@/lib/cchen-installations";
import { findInstallationDuplicates, normKey, type InstallationLike } from "@/lib/equipment-dedupe";

// Instalaciones de medicina nuclear y radioterapia autorizadas por la CCHEN
// (Ley 18.302 · DS 133/1984 · instalaciones radiactivas de 1ª categoría).

export const dynamic = "force-dynamic";

const FIELDS = [
  "authorization_number", "practice", "installation_type", "installation_category", "clinical_service",
  "holder_name", "holder_rut", "legal_representative", "address", "comuna", "issue_date", "expiry_date",
  "superseded_number", "request_number", "authorized_materials", "description", "notes", "status",
] as const;

const v = (x: unknown) => (x === "" || x === undefined ? null : x);
const json = (x: unknown) => (x == null || x === "" ? null : JSON.stringify(x));

async function duplicates(c: InstallationLike) {
  const list = await sql`SELECT id, authorization_number, installation_type, status FROM cchen_installations WHERE active = TRUE`;
  return findInstallationDuplicates(c, list as unknown as (InstallationLike & { id: number })[]);
}

function dupResponse(d: Awaited<ReturnType<typeof duplicates>>) {
  return NextResponse.json(
    {
      error: `Esta autorización ya está registrada. ${d.map((x) => x.message).join(" ")}`,
      duplicates: d.map((x) => ({ id: x.existing.id, message: x.message, authorization_number: x.existing.authorization_number })),
    },
    { status: 409 },
  );
}

export async function GET() {
  try {
    await ensureCchenInstallations();
    const installations = await sql`
      SELECT i.*,
             (SELECT COUNT(*)::int FROM equipment e WHERE e.active AND e.cchen_installation_id = i.id) AS equipment_count
      FROM cchen_installations i
      WHERE i.active = TRUE
      ORDER BY (i.status = 'active') DESC, i.practice NULLS LAST, i.expiry_date NULLS LAST
    `.catch(() => sql`SELECT *, 0 AS equipment_count FROM cchen_installations WHERE active = TRUE ORDER BY expiry_date NULLS LAST`);
    return NextResponse.json({ installations });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureCchenInstallations();
    const b = await req.json();
    if (!b.authorization_number) return NextResponse.json({ error: "N° de autorización requerido" }, { status: 400 });
    const d = await duplicates({ authorization_number: b.authorization_number });
    if (d.length) return dupResponse(d);
    const [row] = await sql`
      INSERT INTO cchen_installations (authorization_number, practice, installation_type, installation_category, clinical_service,
        holder_name, holder_rut, legal_representative, address, comuna, issue_date, expiry_date, superseded_number, request_number,
        authorized_materials, description, notes, status)
      VALUES (${String(b.authorization_number).trim()}, ${v(b.practice)}, ${v(b.installation_type)}, ${v(b.installation_category) ?? "1ª"}, ${v(b.clinical_service)},
        ${v(b.holder_name)}, ${v(b.holder_rut)}, ${v(b.legal_representative)}, ${v(b.address)}, ${v(b.comuna)}, ${v(b.issue_date)}, ${v(b.expiry_date)},
        ${v(b.superseded_number)}, ${v(b.request_number)}, ${json(b.authorized_materials)}::jsonb, ${v(b.description)}, ${v(b.notes)}, 'active')
      RETURNING *
    `;
    // La nueva autorización deja sin efecto la anterior: se conserva como historial
    // (no se borra) y sus equipos pasan a la nueva.
    let replaced: unknown = null;
    if (b.superseded_number && normKey(b.superseded_number).length >= 3) {
      const olds = await sql`SELECT id, authorization_number FROM cchen_installations WHERE active = TRUE AND status = 'active' AND id <> ${row!.id}`;
      const old = (olds as unknown as { id: number; authorization_number: string }[]).find((o) => normKey(o.authorization_number) === normKey(b.superseded_number));
      if (old) {
        await sql`UPDATE cchen_installations SET status = 'superseded', replaced_by_id = ${row!.id}, updated_at = now() WHERE id = ${old.id}`;
        await sql`UPDATE equipment SET cchen_installation_id = ${row!.id}, updated_at = now() WHERE cchen_installation_id = ${old.id}`.catch(() => null);
        replaced = old;
      }
    }
    return NextResponse.json({ ...row, replaced }, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureCchenInstallations();
    const { id, ...b } = await req.json();
    if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
    if ("authorization_number" in b) {
      if (!b.authorization_number) return NextResponse.json({ error: "N° de autorización requerido" }, { status: 400 });
      const d = await duplicates({ id, authorization_number: b.authorization_number });
      if (d.length) return dupResponse(d);
    }
    const entries = Object.entries(b)
      .filter(([k]) => (FIELDS as readonly string[]).includes(k))
      .map(([k, val]) => [k, k === "authorized_materials" ? json(val) : val === "" ? null : val] as [string, unknown]);
    if (!entries.length) return NextResponse.json({ error: "Sin campos" }, { status: 400 });
    const set = entries.map(([k], i) => `${k} = $${i + 2}${k === "authorized_materials" ? "::jsonb" : ""}`).join(", ");
    const rows = await sql.unsafe(`UPDATE cchen_installations SET ${set}, updated_at = now() WHERE id = $1 AND active = TRUE RETURNING *`, [id, ...entries.map(([, x]) => x)]);
    return NextResponse.json(rows[0] ?? null);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureCchenInstallations();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
    await sql`UPDATE cchen_installations SET active = FALSE, updated_at = now() WHERE id = ${Number(id)}`;
    await sql`UPDATE equipment SET cchen_installation_id = NULL, updated_at = now() WHERE cchen_installation_id = ${Number(id)}`.catch(() => null);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
