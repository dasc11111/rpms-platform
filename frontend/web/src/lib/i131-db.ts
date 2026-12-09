import { sql } from "@/lib/db";

/**
 * Columnas que el código usa pero que no siempre se crearon en producción
 * (p. ej. `sala` dependía de una ruta /api/init manual). Se agregan de forma
 * idempotente antes de escribir, sin tocar datos existentes.
 */
let listo: Promise<void> | null = null;
export function ensureI131Schema(): Promise<void> {
  if (!listo) {
    listo = (async () => {
      await sql`ALTER TABLE i131_administrations ADD COLUMN IF NOT EXISTS sala TEXT`;
    })().catch((e) => {
      listo = null;
      throw e;
    });
  }
  return listo;
}

const FILTER_FIELDS: Record<string, string> = {
  paciente: "paciente_nombre",
  run: "paciente_run",
  radiofarmaco: "radiofarmaco",
  medico_solicitante: "medico_solicitante",
  procedencia: "procedencia",
  diagnostico: "diagnostico",
  tipo_examen: "tipo_examen",
  equipo: "equipo",
  motivo: "motivo",
  protocolo: "protocolo",
  prevision: "prevision",
  ficha_clinica: "ficha_clinica",
  partida: "partida",
  pedido_numero: "pedido_numero",
};

const RX_HIPER_SQL = "(hipertiroid|graves|basedow|bocio|plummer|t[oó]xic|tirotoxic)";
const RX_CDT_SQL = "(c[aá]ncer|carcinoma|cdt|operad|ablaci|met[aá]st|papilar|folicular|remanente|tiroidectom)";

/** Filtros comunes de búsqueda avanzada (listado y panel). */
export function filtrosI131(searchParams: URLSearchParams) {
  const conditions: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of Object.entries(FILTER_FIELDS)) {
    const val = searchParams.get(key);
    if (val) {
      params.push(`%${val}%`);
      conditions.push(`${column} ILIKE $${params.length}`);
    }
  }
  for (const [key, column] of [["year", "admin_year"], ["month", "admin_month"], ["day", "admin_day"]] as const) {
    const val = searchParams.get(key);
    if (val) {
      params.push(Number(val));
      conditions.push(`${column} = $${params.length}`);
    }
  }
  const dateFrom = searchParams.get("dateFrom");
  if (dateFrom) {
    params.push(dateFrom);
    conditions.push(`admin_date >= $${params.length}`);
  }
  const dateTo = searchParams.get("dateTo");
  if (dateTo) {
    params.push(dateTo);
    conditions.push(`admin_date <= $${params.length}`);
  }
  // Indicación clínica (misma regla que clasificarIndicacion en i131-analitica).
  const indicacion = searchParams.get("indicacion");
  const d = "coalesce(diagnostico,'')";
  if (indicacion === "hiper") {
    conditions.push(`${d} ~* '${RX_HIPER_SQL}'`);
  } else if (indicacion === "cdt") {
    conditions.push(`${d} !~* '${RX_HIPER_SQL}' AND ${d} ~* '${RX_CDT_SQL}'`);
  } else if (indicacion === "otra") {
    conditions.push(`${d} !~* '${RX_HIPER_SQL}' AND ${d} !~* '${RX_CDT_SQL}'`);
  }
  const q = searchParams.get("q");
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(paciente_nombre ILIKE $${idx} OR ficha_clinica ILIKE $${idx} OR paciente_run ILIKE $${idx} OR pedido_numero ILIKE $${idx} OR partida ILIKE $${idx} OR diagnostico ILIKE $${idx})`
    );
  }
  return { where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "", params };
}
