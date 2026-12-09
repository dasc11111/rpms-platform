import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { filtrosI131 } from "@/lib/i131-db";
import { analizarI131, type RegistroAnalisis } from "@/lib/i131-analitica";

export const dynamic = "force-dynamic";

// Panel de terapia con I-131: indicadores clínicos y de protección radiológica
// calculados en cada llamada desde el libro de administraciones, con los mismos
// filtros que la búsqueda avanzada.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const { where, params } = filtrosI131(searchParams);
    const { rows } = await sql.query(
      `SELECT id, admin_date::text AS admin_date, admin_year, admin_month, paciente_nombre, paciente_run, diagnostico,
              dosis_administrada::float8 AS dosis_administrada, cantidad_solicitada::float8 AS cantidad_solicitada, tasa_dosis,
              identidad_confirmada, embarazo_descartado, lactancia_consultada, segunda_verificacion_responsable,
              actividad_dentro_tolerancia, informacion_radioproteccion_entregada
         FROM i131_administrations ${where}
        ORDER BY admin_date`,
      params,
    );
    return NextResponse.json(analizarI131(rows as RegistroAnalisis[]));
  } catch (err) {
    console.error("GET /api/i131/stats", err);
    return NextResponse.json({ error: "No se pudieron calcular los indicadores de I-131." }, { status: 500 });
  }
}
