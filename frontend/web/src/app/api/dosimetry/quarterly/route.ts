/**
 * Registros trimestrales de dosimetría (GET).
 *
 * Lee dosimetry_quarterly, la tabla que contiene las lecturas reales del
 * laboratorio (importación CCHEN/PDF o ingreso manual). La pantalla antigua
 * leía dosimetry_readings, que solo tiene unas pocas filas de prueba, y por eso
 * no mostraba la base cargada ni filtraba por trimestre.
 *
 * Parámetros:
 *   view=readings (defecto) | summary | years
 *   year=2026 | all
 *   quarter=1..4 (vacío = todos)
 *   q=texto (nombre, RUT, departamento o N° de dosímetro)
 *   level=registro|investigacion|intervencion
 *   page, pageSize (solo readings)
 */
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";

export const dynamic = "force-dynamic";

/** Límite de dosis efectiva: 20 mSv/año promediado en 5 años (DS 3/1985, GSR Part 3). */
const ANNUAL_LIMIT_MSV = 20;
/** Referencia de categoría B (3/10 del límite). */
const CAT_B_MSV = 6;

function semaphore(dose: number): "verde" | "amarillo" | "naranja" | "rojo" {
  if (dose >= ANNUAL_LIMIT_MSV) return "rojo";
  if (dose >= CAT_B_MSV) return "naranja";
  if (dose >= 1) return "amarillo";
  return "verde";
}

function intParam(v: string | null): number | null {
  if (!v || v === "all") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const view = searchParams.get("view") ?? "readings";
    const year = intParam(searchParams.get("year"));
    const quarterRaw = intParam(searchParams.get("quarter"));
    const quarter = quarterRaw && quarterRaw >= 1 && quarterRaw <= 4 ? quarterRaw : null;
    const q = (searchParams.get("q") ?? "").trim();
    const level = (searchParams.get("level") ?? "").trim() || null;
    const like = q ? `%${q.toLowerCase()}%` : null;
    // RUT sin puntos ni guion para buscar "12345678" o "12.345.678-9" indistintamente
    const rutKey = q ? q.toUpperCase().replace(/[^0-9K]/g, "") : "";
    const rutLike = rutKey.length >= 3 ? `%${rutKey}%` : null;

    if (view === "years") {
      const { rows } = await sql.query(
        `SELECT year, quarter, COUNT(*)::int AS registros, COUNT(DISTINCT worker_rut)::int AS trabajadores
           FROM dosimetry_quarterly
          WHERE year IS NOT NULL AND quarter IS NOT NULL
          GROUP BY year, quarter
          ORDER BY year DESC, quarter DESC`,
      );
      return NextResponse.json({ periods: rows });
    }

    if (view === "summary") {
      const params: unknown[] = [];
      const where: string[] = [];
      if (year !== null) { params.push(year); where.push(`wq.year = $${params.length}`); }
      if (quarter !== null) { params.push(quarter); where.push(`wq.quarter <= $${params.length}`); }
      if (like) {
        params.push(like);
        const p = `$${params.length}`;
        let cond = `LOWER(wq.worker_name) LIKE ${p} OR LOWER(COALESCE(wq.departamento,'')) LIKE ${p}`;
        if (rutLike) { params.push(rutLike); cond += ` OR regexp_replace(UPPER(wq.worker_rut), '[^0-9K]', '', 'g') LIKE $${params.length}`; }
        where.push(`(${cond})`);
      }
      const { rows } = await sql.query(
        `WITH wq AS (${WORKER_QUARTER_CTE})
         SELECT wq.worker_rut,
                MAX(wq.worker_name) AS worker_name,
                MAX(wq.departamento) AS departamento,
                ${year !== null ? "MAX(wq.year)" : "NULL"} AS year,
                SUM(wq.dose)::float AS total_dose,
                MAX(wq.dose)::float AS max_quarter_dose,
                COUNT(*)::int AS quarters,
                STRING_AGG('T' || wq.quarter || '-' || wq.year, ', ' ORDER BY wq.year, wq.quarter) AS periods,
                COUNT(*) FILTER (WHERE wq.dose >= 1.6)::int AS quarters_investigation
           FROM wq
          ${where.length ? "WHERE " + where.join(" AND ") : ""}
          GROUP BY wq.worker_rut
          ORDER BY total_dose DESC NULLS LAST, worker_name`,
        params,
      );
      const workers = rows.map((r) => {
        const dose = Number(r.total_dose ?? 0);
        return {
          ...r,
          quarters_investigation: Number(r.quarters_investigation ?? 0),
          total_dose: dose,
          pct_limit: Math.round((dose / ANNUAL_LIMIT_MSV) * 1000) / 10,
          semaphore: semaphore(dose),
        };
      });
      const stats = {
        workers: workers.length,
        collective_dose: Math.round(workers.reduce((s, w) => s + w.total_dose, 0) * 100) / 100,
        max_dose: workers.reduce((m, w) => Math.max(m, w.total_dose), 0),
        over_cat_b: workers.filter((w) => w.total_dose >= CAT_B_MSV).length,
        over_limit: workers.filter((w) => w.total_dose >= ANNUAL_LIMIT_MSV).length,
        with_investigation: workers.filter((w) => Number(w.quarters_investigation) > 0).length,
      };
      return NextResponse.json({ workers, stats, annual_limit: ANNUAL_LIMIT_MSV });
    }

    // Lecturas individuales con paginación
    const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
    const pageSize = Math.min(200, Math.max(5, Number(searchParams.get("pageSize") ?? 25) || 25));
    const params: unknown[] = [];
    const where: string[] = [];
    if (year !== null) { params.push(year); where.push(`d.year = $${params.length}`); }
    if (quarter !== null) { params.push(quarter); where.push(`d.quarter = $${params.length}`); }
    if (level) { params.push(level); where.push(`d.level = $${params.length}`); }
    if (like) {
      params.push(like);
      const p = `$${params.length}`;
      let cond = `LOWER(d.worker_name) LIKE ${p} OR LOWER(COALESCE(d.departamento,'')) LIKE ${p}
                  OR LOWER(COALESCE(d.dosimetro, d.dosimeter_number, '')) LIKE ${p}`;
      if (rutLike) { params.push(rutLike); cond += ` OR regexp_replace(UPPER(d.worker_rut), '[^0-9K]', '', 'g') LIKE $${params.length}`; }
      where.push(`(${cond})`);
    }
    const whereSql = where.length ? "WHERE " + where.join(" AND ") : "";

    const { rows: countRows } = await sql.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(DISTINCT d.worker_rut)::int AS workers,
              COUNT(*) FILTER (WHERE d.level = 'registro')::int AS registro,
              COUNT(*) FILTER (WHERE d.level = 'investigacion')::int AS investigacion,
              COUNT(*) FILTER (WHERE d.level = 'intervencion')::int AS intervencion
         FROM dosimetry_quarterly d ${whereSql}`,
      params,
    );
    const listParams = [...params, pageSize, (page - 1) * pageSize];
    const { rows } = await sql.query(
      `SELECT d.id, d.worker_rut, d.worker_name, d.departamento, d.year, d.quarter,
              COALESCE(d.period_label, 'T' || d.quarter || '-' || d.year) AS period_label,
              d.tipo, COALESCE(d.dosimetro, d.dosimeter_number) AS dosimetro, d.radiacion,
              d.dose_body::float AS dose_body, d.dose_lens::float AS dose_lens, d.dose_skin::float AS dose_skin,
              d.accum_year_body::float AS accum_year_body, d.accum_12m_body::float AS accum_12m_body,
              d.accum_60m_body::float AS accum_60m_body, d.level, d.entry_method, d.proceso, d.updated_at
         FROM dosimetry_quarterly d
         ${whereSql}
        ORDER BY d.year DESC, d.quarter DESC, d.dose_body DESC NULLS LAST, d.worker_name
        LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams,
    );
    const c = countRows[0] ?? {};
    return NextResponse.json({
      readings: rows,
      total: Number(c.total ?? 0),
      stats: {
        workers: Number(c.workers ?? 0),
        registro: Number(c.registro ?? 0),
        investigacion: Number(c.investigacion ?? 0),
        intervencion: Number(c.intervencion ?? 0),
      },
      page,
      pageSize,
    });
  } catch (err) {
    console.error("[dosimetry/quarterly GET]", err);
    return NextResponse.json({ error: "No se pudieron leer los registros trimestrales" }, { status: 500 });
  }
}
