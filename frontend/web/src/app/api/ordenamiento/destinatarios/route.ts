import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/ordenamiento/destinatarios — trabajadores con correo registrado (para "Enviar por correo"). */
export async function GET() {
  try {
    const { rows } = await sql`
      SELECT rut, name, service, role, email FROM workers
      WHERE email IS NOT NULL AND email <> '' AND coalesce(status, 'active') <> 'inactive'
      ORDER BY name ASC
    `;
    return NextResponse.json({ destinatarios: rows });
  } catch {
    return NextResponse.json({ destinatarios: [] });
  }
}
