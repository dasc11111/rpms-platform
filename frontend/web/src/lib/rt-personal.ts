/**
 * Personal ocupacionalmente expuesto (POE) de radioterapia: se arma con los
 * datos que ya existen en Trabajadores, Dosimetría trimestral y Capacitación.
 * Solo lectura: no copia trabajadores ni dosis al módulo.
 */
import { sql } from "@/lib/db";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";

export interface PoeRT {
  rut: string; nombre: string; cargo: string | null; categoria: string | null; activo: boolean;
  dosis12: number | null; ultimoTrimestre: string | null; dosisUltimo: number | null;
  capacitacionVence: string | null;
}

const limpio = (r: unknown) => String(r ?? "").toUpperCase().replace(/[^0-9K]/g, "");

export async function personalRadioterapia(): Promise<{ poe: PoeRT[]; limites: { anual: number; investigacion: number } }> {
  const { rows: w } = await sql`SELECT rut, name, role, category, status FROM workers WHERE service ILIKE '%radioter%' ORDER BY name`;
  const ruts = w.map((x) => limpio(x.rut));
  const { rows: q } = await sql.query(`WITH wq AS (${WORKER_QUARTER_CTE}), ult AS (SELECT MAX(year * 4 + quarter) AS m FROM wq)
    SELECT worker_rut, MAX(worker_name) AS nombre,
      SUM(dose) FILTER (WHERE (year * 4 + quarter) > (SELECT m FROM ult) - 4)::float AS d12,
      MAX(year::text || '-T' || quarter::text) AS ultimo,
      (array_agg(dose ORDER BY year DESC, quarter DESC))[1]::float AS dult
    FROM wq WHERE departamento ILIKE '%radioter%' OR regexp_replace(upper(worker_rut),'[^0-9K]','','g') = ANY($1::text[])
    GROUP BY worker_rut`, [ruts]);
  let cap: Record<string, string> = {};
  try {
    const { rows: t } = await sql.query(`SELECT regexp_replace(upper(rut),'[^0-9K]','','g') AS r, MAX(cert_expiry)::text AS v
      FROM training_participants WHERE regexp_replace(upper(rut),'[^0-9K]','','g') = ANY($1::text[]) GROUP BY 1
      UNION ALL SELECT regexp_replace(upper(worker_rut),'[^0-9K]','','g'), MAX(expiry_date)::text FROM rt_trainings
      WHERE worker_rut IS NOT NULL GROUP BY 1`, [ruts]);
    for (const r of t) if (r.v && (!cap[r.r] || r.v > cap[r.r]!)) cap[r.r] = String(r.v).slice(0, 10);
  } catch { cap = {}; }
  const porRut = new Map(q.map((x) => [limpio(x.worker_rut), x]));
  const poe: PoeRT[] = w.map((x) => {
    const d = porRut.get(limpio(x.rut));
    porRut.delete(limpio(x.rut));
    return {
      rut: String(x.rut), nombre: String(x.name), cargo: x.role ?? null, categoria: x.category ?? null, activo: x.status !== "inactive",
      dosis12: d?.d12 ?? null, ultimoTrimestre: d?.ultimo ?? null, dosisUltimo: d?.dult ?? null, capacitacionVence: cap[limpio(x.rut)] ?? null,
    };
  });
  // Personas con dosis informada en radioterapia que no están en Trabajadores.
  for (const d of porRut.values()) {
    poe.push({ rut: String(d.worker_rut), nombre: String(d.nombre ?? d.worker_rut), cargo: null, categoria: null, activo: true,
      dosis12: d.d12 ?? null, ultimoTrimestre: d.ultimo ?? null, dosisUltimo: d.dult ?? null, capacitacionVence: cap[limpio(d.worker_rut)] ?? null });
  }
  return { poe, limites: { anual: 20, investigacion: 6 } };
}
