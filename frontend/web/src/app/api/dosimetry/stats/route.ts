import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Estadísticas de dosimetría de un año, desde dosimetry_quarterly (lecturas
 * reales), con una dosis de cuerpo entero por trabajador y trimestre (ver
 * lib/dosimetry-doses.ts). Antes leía dosimetry_readings, casi vacía.
 *
 * Una "lectura" es un trabajador-trimestre. La dosis individual del año es la
 * suma de sus trimestres. La tendencia es trimestral (últimos 4 trimestres
 * con datos); el campo `month` se mantiene como "AAAA-nT" por compatibilidad.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const parsed = parseInt(searchParams.get("year") ?? "", 10);
  const year = Number.isFinite(parsed) ? parsed : new Date().getFullYear();

  // Trabajador → servicio (workers.service, o el último departamento informado)
  const BASE = `
    wq AS (${WORKER_QUARTER_CTE}),
    yr AS (
      SELECT worker_rut,
             MAX(worker_name) AS worker_name,
             (ARRAY_AGG(departamento ORDER BY quarter DESC) FILTER (WHERE departamento IS NOT NULL))[1] AS departamento,
             SUM(dose) AS annual_dose,
             MAX(dose) AS max_quarter,
             COUNT(*)::int AS readings
      FROM wq WHERE year = $1
      GROUP BY worker_rut
    ),
    ann AS (
      SELECT yr.*,
             COALESCE(NULLIF(TRIM(w.name), ''), yr.worker_name, yr.worker_rut) AS name,
             COALESCE(NULLIF(TRIM(w.service), ''), yr.departamento, 'Sin servicio') AS service,
             COALESCE(NULLIF(TRIM(w.category), ''), 'B') AS category
      FROM yr
      LEFT JOIN LATERAL (
        SELECT name, service, category FROM workers
        WHERE rut = yr.worker_rut
        ORDER BY (status = 'active') DESC, id
        LIMIT 1
      ) w ON true
    )`;

  try {
    // 1. Dosis colectiva y estadísticas por servicio para el año
    const { rows: byService } = await sql.query(
      `WITH ${BASE}
       SELECT service,
              COUNT(*)::int AS workers,
              ROUND(SUM(annual_dose)::numeric, 2) AS collective_dose,
              ROUND(AVG(annual_dose)::numeric, 3) AS avg_dose,
              ROUND(MAX(annual_dose)::numeric, 3) AS max_dose,
              COUNT(*) FILTER (WHERE annual_dose > 20)::int AS above_20msv,
              COUNT(*) FILTER (WHERE annual_dose > 50)::int AS above_50msv
       FROM ann
       GROUP BY service
       ORDER BY collective_dose DESC
       LIMIT 20`,
      [year],
    );

    // 2. Tendencia trimestral de dosis colectiva (últimos 4 trimestres hasta el año)
    const { rows: trendDesc } = await sql.query(
      `WITH wq AS (${WORKER_QUARTER_CTE})
       SELECT year || '-' || quarter || 'T' AS month,
              ROUND(SUM(dose)::numeric, 2) AS collective_dose,
              COUNT(*)::int AS workers_monitored
       FROM wq
       WHERE year <= $1
       GROUP BY year, quarter
       ORDER BY year DESC, quarter DESC
       LIMIT 4`,
      [year],
    );
    const trend = [...trendDesc].reverse();

    // 3. Dosis acumulada anual por trabajador — top riesgo (≥ 5 mSv)
    const { rows: atRisk } = await sql.query(
      `WITH ${BASE}
       SELECT name AS worker_name,
              worker_rut,
              category,
              service,
              ROUND(annual_dose::numeric, 3) AS annual_dose,
              CASE category WHEN 'A' THEN 50 ELSE 15 END AS limit_msv,
              ROUND((100.0 * annual_dose / CASE category WHEN 'A' THEN 50 ELSE 15 END)::numeric, 1) AS pct_of_limit
       FROM ann
       WHERE annual_dose >= 5
       ORDER BY pct_of_limit DESC
       LIMIT 20`,
      [year],
    );

    // 4. Distribución por rango de dosis anual (histograma)
    const { rows: histogram } = await sql.query(
      `WITH ${BASE}
       SELECT
         CASE
           WHEN annual_dose < 1  THEN '< 1 mSv'
           WHEN annual_dose < 5  THEN '1–5 mSv'
           WHEN annual_dose < 10 THEN '5–10 mSv'
           WHEN annual_dose < 15 THEN '10–15 mSv'
           WHEN annual_dose < 20 THEN '15–20 mSv'
           WHEN annual_dose < 50 THEN '20–50 mSv'
           ELSE '≥ 50 mSv'
         END AS range,
         COUNT(*)::int AS workers,
         CASE
           WHEN annual_dose < 1  THEN 1
           WHEN annual_dose < 5  THEN 2
           WHEN annual_dose < 10 THEN 3
           WHEN annual_dose < 15 THEN 4
           WHEN annual_dose < 20 THEN 5
           WHEN annual_dose < 50 THEN 6
           ELSE 7
         END AS sort_order
       FROM ann
       GROUP BY 1, 3
       ORDER BY 3`,
      [year],
    );

    // 5. Resumen global del año
    const { rows: summary } = await sql.query(
      `WITH ${BASE}
       SELECT COUNT(*)::int AS total_workers,
              COALESCE(ROUND(SUM(annual_dose)::numeric, 2), 0) AS total_collective_dose,
              COALESCE(ROUND(AVG(annual_dose)::numeric, 3), 0) AS mean_individual_dose,
              COALESCE(ROUND(MAX(annual_dose)::numeric, 3), 0) AS max_individual_dose,
              COUNT(*) FILTER (WHERE annual_dose > 20)::int AS above_20msv,
              COUNT(*) FILTER (WHERE annual_dose > 50)::int AS above_50msv,
              COALESCE(SUM(readings), 0)::int AS total_readings
       FROM ann`,
      [year],
    );

    return NextResponse.json({
      year,
      summary: summary[0] ?? {
        total_workers: 0,
        total_collective_dose: 0,
        mean_individual_dose: 0,
        max_individual_dose: 0,
        above_20msv: 0,
        above_50msv: 0,
        total_readings: 0,
      },
      by_service: byService,
      trend,
      at_risk: atRisk,
      histogram,
    });
  } catch (err) {
    console.error("[dosimetry/stats GET]", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
