import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";

export const dynamic = "force-dynamic";

// DS 3/1985 Art. 7 — Límites de dosis ocupacional
const ANNUAL_LIMIT_MSV = 20; // mSv/año trabajador ocupacional
const FIVE_YEAR_LIMIT_MSV = 100; // mSv en 5 años consecutivos
const INVESTIGATION_THRESHOLD = 15; // mSv — acción de investigación

type Status = "normal" | "elevated" | "investigation" | "exceeded";

function statusFor(heff: number): Status {
  if (heff >= ANNUAL_LIMIT_MSV) return "exceeded";
  if (heff >= INVESTIGATION_THRESHOLD) return "investigation";
  if (heff >= ANNUAL_LIMIT_MSV * 0.5) return "elevated";
  return "normal";
}

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "0"));
  return Number.isFinite(n) ? n : 0;
};
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Historial de dosis por trabajador.
 *
 * Las dosis se leen de dosimetry_quarterly (lecturas reales del laboratorio),
 * normalizadas a una dosis de cuerpo entero por trabajador y trimestre
 * (ver lib/dosimetry-doses.ts). Antes se leía dosimetry_records, que está
 * vacía y no tiene columna `year`, por lo que la ruta fallaba en producción.
 *
 *   ?rut=…        detalle de un trabajador (historial anual + resumen)
 *   ?worker_id=…  igual, buscando el RUT en la tabla workers
 *   ?year=…       resumen de todos los trabajadores con lecturas ese año
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const workerId = searchParams.get("worker_id");
  const rutParam = searchParams.get("rut");
  const year = searchParams.get("year");
  const currentYear = new Date().getFullYear();

  try {
    if (workerId || rutParam) {
      let rut = rutParam?.trim() ?? "";
      if (!rut && workerId) {
        const id = parseInt(workerId, 10);
        if (!Number.isFinite(id)) {
          return NextResponse.json({ error: "worker_id inválido" }, { status: 400 });
        }
        const { rows } = await sql`SELECT rut FROM workers WHERE id = ${id}`;
        rut = rows[0]?.rut ?? "";
      }
      if (!rut) {
        return NextResponse.json({ error: "Trabajador no encontrado" }, { status: 404 });
      }

      const { rows: workerRows } = await sql`
        SELECT id, name, rut, role, service, authorization_number, authorization_expiry_date
        FROM workers WHERE rut = ${rut}
        ORDER BY (status = 'active') DESC, id
        LIMIT 1
      `;

      const { rows: annualRows } = await sql.query(
        `WITH wq AS (${WORKER_QUARTER_CTE})
         SELECT year,
                SUM(dose) AS heff_msv,
                COUNT(*)::int AS periods,
                SUM(dose) FILTER (WHERE quarter = 1) AS t1,
                SUM(dose) FILTER (WHERE quarter = 2) AS t2,
                SUM(dose) FILTER (WHERE quarter = 3) AS t3,
                SUM(dose) FILTER (WHERE quarter = 4) AS t4,
                MAX(worker_name) AS worker_name,
                (ARRAY_AGG(departamento ORDER BY quarter DESC) FILTER (WHERE departamento IS NOT NULL))[1] AS departamento
         FROM wq
         WHERE worker_rut = $1
         GROUP BY year
         ORDER BY year DESC`,
        [rut],
      );

      const w = workerRows[0];
      if (!w && annualRows.length === 0) {
        return NextResponse.json({ error: "Trabajador no encontrado" }, { status: 404 });
      }

      const history = annualRows.map((r) => {
        const heff = round2(num(r.heff_msv));
        return {
          year: Number(r.year),
          heff_msv: heff,
          periods: Number(r.periods),
          quarters: [r.t1, r.t2, r.t3, r.t4].map((v) => (v == null ? null : round2(num(v)))),
          limit_pct: Math.round((heff / ANNUAL_LIMIT_MSV) * 100),
          status: statusFor(heff),
        };
      });

      const heffYtd = history.find((h) => h.year === currentYear)?.heff_msv ?? 0;
      const total5y = round2(
        history
          .filter((h) => h.year >= currentYear - 4 && h.year <= currentYear)
          .reduce((s, h) => s + h.heff_msv, 0),
      );
      const latestDept = annualRows.find((r) => r.departamento)?.departamento ?? null;

      return NextResponse.json({
        worker: {
          id: w?.id ?? null,
          name: w?.name || annualRows[0]?.worker_name || rut,
          rut,
          role: w?.role ?? null,
          department: (w?.service && String(w.service).trim()) || latestDept,
          authorization_number: w?.authorization_number ?? null,
          authorization_expiry_date: w?.authorization_expiry_date ?? null,
        },
        annual_history: history.slice(0, 10),
        summary: {
          heff_ytd: heffYtd,
          total_5y: total5y,
          annual_limit: ANNUAL_LIMIT_MSV,
          five_year_limit: FIVE_YEAR_LIMIT_MSV,
          investigation_threshold: INVESTIGATION_THRESHOLD,
          ytd_pct: Math.round((heffYtd / ANNUAL_LIMIT_MSV) * 100),
          five_year_pct: Math.round((total5y / FIVE_YEAR_LIMIT_MSV) * 100),
          status: statusFor(heffYtd),
        },
      });
    }

    // Sin trabajador: resumen de todos los trabajadores con lecturas en el año
    const parsedYear = year ? parseInt(year, 10) : NaN;
    const targetYear = Number.isFinite(parsedYear) ? parsedYear : currentYear;

    const { rows: summaryRows } = await sql.query(
      `WITH wq AS (${WORKER_QUARTER_CTE}),
       yr AS (
         SELECT worker_rut,
                SUM(dose) AS heff_msv,
                COUNT(*)::int AS periods,
                MAX(worker_name) AS worker_name,
                (ARRAY_AGG(departamento ORDER BY quarter DESC) FILTER (WHERE departamento IS NOT NULL))[1] AS departamento
         FROM wq WHERE year = $1
         GROUP BY worker_rut
       ),
       fy AS (
         SELECT worker_rut, SUM(dose) AS total_5y
         FROM wq WHERE year BETWEEN $2 AND $3
         GROUP BY worker_rut
       )
       SELECT yr.worker_rut AS rut,
              w.id,
              COALESCE(NULLIF(TRIM(w.name), ''), yr.worker_name, yr.worker_rut) AS name,
              COALESCE(NULLIF(TRIM(w.service), ''), yr.departamento) AS department,
              w.role,
              yr.heff_msv,
              yr.periods,
              COALESCE(fy.total_5y, 0) AS total_5y
       FROM yr
       LEFT JOIN fy ON fy.worker_rut = yr.worker_rut
       LEFT JOIN LATERAL (
         SELECT id, name, service, role FROM workers
         WHERE rut = yr.worker_rut
         ORDER BY (status = 'active') DESC, id
         LIMIT 1
       ) w ON true
       ORDER BY yr.heff_msv DESC, name
       LIMIT 1000`,
      [targetYear, targetYear - 4, targetYear],
    );

    const workers = summaryRows.map((r) => {
      const heff = round2(num(r.heff_msv));
      const fiveY = round2(num(r.total_5y));
      return {
        id: r.id ?? null,
        name: r.name,
        rut: r.rut,
        department: r.department ?? null,
        role: r.role ?? null,
        heff_msv: heff,
        periods: Number(r.periods ?? 0),
        total_5y: fiveY,
        ytd_pct: Math.round((heff / ANNUAL_LIMIT_MSV) * 100),
        five_year_pct: Math.round((fiveY / FIVE_YEAR_LIMIT_MSV) * 100),
        status: statusFor(heff),
      };
    });

    return NextResponse.json({
      year: targetYear,
      workers,
      stats: {
        exceeded: workers.filter((w) => w.status === "exceeded").length,
        investigation: workers.filter((w) => w.status === "investigation").length,
        elevated: workers.filter((w) => w.status === "elevated").length,
        total: workers.length,
      },
      limits: {
        annual: ANNUAL_LIMIT_MSV,
        five_year: FIVE_YEAR_LIMIT_MSV,
        investigation: INVESTIGATION_THRESHOLD,
      },
    });
  } catch (err) {
    console.error("[dosimetry/worker-history GET]", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
