import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureTransportTables } from "@/lib/transport";

export const dynamic = "force-dynamic";

/**
 * Datos del panel de transporte (solo lectura): todos los envíos en formato
 * compacto, la autorización CCHEN vigente, las fechas con guía de despacho y
 * el personal registrado. Los indicadores se calculan en el cliente para
 * poder cambiar de período sin volver a consultar.
 */
function n(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}
function d(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

export async function GET() {
  try {
    await ensureTransportTables();
    const [envios, auth, guias, conductores, oprs] = await Promise.all([
      sql`
        SELECT s.id, s.transport_date, s.correlative_number, s.it_value, s.dose_contact, s.dose_1m, s.dose_vehicle,
               s.material_code, s.requested_activity_mci, s.driver_name, s.opr_name,
               s.signage_dosimeter, s.signage_radiactivo7, s.signage_nu2915,
               COALESCE(a.total, 0) AS i131_total, COALESCE(a.n, 0) AS i131_n
        FROM transport_shipments s
        LEFT JOIN (
          SELECT shipment_id, SUM(activity_mci) AS total, COUNT(*) AS n
          FROM transport_i131_activities GROUP BY shipment_id
        ) a ON a.shipment_id = s.id
        ORDER BY s.transport_date DESC, s.correlative_number DESC
        LIMIT 20000;
      `,
      sql`
        SELECT number, issued_date, expiry_date, file_name, version
        FROM transport_authorization_documents WHERE is_current = true
        ORDER BY version DESC LIMIT 1;
      `,
      sql`SELECT DISTINCT transport_date FROM transport_dispatch_documents WHERE is_current = true;`,
      sql`SELECT COUNT(*) AS n FROM transport_drivers;`,
      sql`SELECT COUNT(*) AS n FROM transport_oprs;`,
    ]);

    const a = auth.rows[0] as Record<string, unknown> | undefined;
    return NextResponse.json({
      ok: true,
      envios: (envios.rows as Record<string, unknown>[]).map((r) => {
        const esI131 = r.material_code === "I131";
        return {
          id: Number(r.id),
          fecha: d(r.transport_date) ?? "",
          numero: Number(r.correlative_number),
          it: n(r.it_value),
          contacto: n(r.dose_contact),
          unMetro: n(r.dose_1m),
          vehiculo: n(r.dose_vehicle),
          material: String(r.material_code),
          actividadMci: esI131 ? n(r.i131_total) : n(r.requested_activity_mci),
          capsulas: Number(r.i131_n ?? 0),
          conductor: (r.driver_name as string) || null,
          opr: (r.opr_name as string) || null,
          dosimetro: !!r.signage_dosimeter,
          rotulo7: !!r.signage_radiactivo7,
          panelNu: !!r.signage_nu2915,
        };
      }),
      autorizacion: a
        ? { numero: (a.number as string) || null, emision: d(a.issued_date), vencimiento: d(a.expiry_date), archivo: (a.file_name as string) || null }
        : null,
      fechasConGuia: (guias.rows as Record<string, unknown>[]).map((r) => d(r.transport_date)).filter(Boolean),
      conductores: Number(conductores.rows[0]?.n ?? 0),
      oprs: Number(oprs.rows[0]?.n ?? 0),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
