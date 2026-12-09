/**
 * Panel de Medicina Nuclear: indicadores de solo lectura sobre las tablas
 * operativas existentes (no crea datos ni cambia los módulos de origen).
 * Reemplaza al antiguo índice de tarjetas, al "Dashboard MN" y a "Alertas MN",
 * que repetían la misma información con fuentes distintas.
 */
import { sql } from "@/lib/db";
import { resumenActivimetro } from "@/lib/activimetro-tecdoc-db";
import { vencimiento, NOMBRE_CONTROL, type TipoControl } from "@/lib/activimetro-tecdoc";

export interface AlertaMN { nivel: "critica" | "media" | "info"; modulo: string; texto: string; href: string }

export interface PanelMN {
  hoy: string;
  i131: { mes: number; anio: number; doce: number; pacientes12: number; mci12: number; ultima: string | null; serie: { mes: string; n: number; mci: number }[] } | null;
  salas: { ultima: string | null; evaluaciones30: number; noLiberadas90: number; total: number } | null;
  altas: { total: number; ultima: string | null } | null;
  residuos: { bodega: number; listos: number; proxima: string | null } | null;
  petct: { doce: number; ultima: string | null } | null;
  radiofarmacia: { doce: number; ultima: string | null } | null;
  incidentes: { abiertos: number; doce: number } | null;
  activimetro: { tipo: TipoControl; nombre: string; fecha: string | null; estado: string; venc: string; proxima: string | null }[] | null;
  alertas: AlertaMN[];
}

async function intento<T>(f: () => Promise<T>): Promise<T | null> {
  try { return await f(); } catch { return null; }
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const d = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export async function panelMedicinaNuclear(): Promise<PanelMN> {
  const hoy = new Date().toISOString().slice(0, 10);
  const alertas: AlertaMN[] = [];

  const i131 = await intento(async () => {
    const { rows } = await sql`
      SELECT
        COUNT(*) FILTER (WHERE date_trunc('month', admin_date) = date_trunc('month', CURRENT_DATE))::int AS mes,
        COUNT(*) FILTER (WHERE date_trunc('year', admin_date) = date_trunc('year', CURRENT_DATE))::int AS anio,
        COUNT(*) FILTER (WHERE admin_date >= CURRENT_DATE - INTERVAL '12 months')::int AS doce,
        COUNT(DISTINCT coalesce(nullif(regexp_replace(paciente_run, '[^0-9kK]', '', 'g'), ''), paciente_nombre))
          FILTER (WHERE admin_date >= CURRENT_DATE - INTERVAL '12 months')::int AS pacientes12,
        COALESCE(SUM(dosis_administrada) FILTER (WHERE admin_date >= CURRENT_DATE - INTERVAL '12 months'), 0)::float AS mci12,
        MAX(admin_date)::text AS ultima
      FROM i131_administrations`;
    const { rows: serie } = await sql`
      SELECT to_char(date_trunc('month', admin_date), 'YYYY-MM') AS m, COUNT(*)::int AS n, COALESCE(SUM(dosis_administrada),0)::float AS mci
      FROM i131_administrations WHERE admin_date >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
      GROUP BY 1 ORDER BY 1`;
    const porMes = new Map(serie.map((r) => [String(r.m), r]));
    const meses: { mes: string; n: number; mci: number }[] = [];
    const base = new Date();
    for (let i = 11; i >= 0; i--) {
      const x = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
      const r = porMes.get(k);
      meses.push({ mes: `${MESES[x.getMonth()]} ${String(x.getFullYear()).slice(2)}`, n: n(r?.n), mci: Math.round(n(r?.mci) * 10) / 10 });
    }
    const r = rows[0] ?? {};
    return { mes: n(r.mes), anio: n(r.anio), doce: n(r.doce), pacientes12: n(r.pacientes12), mci12: n(r.mci12), ultima: d(r.ultima), serie: meses };
  });

  const salas = await intento(async () => {
    const { rows } = await sql`
      SELECT MAX(eval_date)::text AS ultima,
        COUNT(*) FILTER (WHERE eval_date >= CURRENT_DATE - 30)::int AS e30,
        COUNT(*) FILTER (WHERE eval_date >= CURRENT_DATE - 90 AND (estado_general_laboratorio <> 'liberado' OR estado_general_sala <> 'liberado'))::int AS nl90,
        COUNT(*)::int AS total
      FROM room_clearance_evaluations`;
    const r = rows[0] ?? {};
    return { ultima: d(r.ultima), evaluaciones30: n(r.e30), noLiberadas90: n(r.nl90), total: n(r.total) };
  });
  if (salas?.noLiberadas90) alertas.push({ nivel: "media", modulo: "Liberación de salas", texto: `${salas.noLiberadas90} evaluación(es) con laboratorio o sala NO liberada en los últimos 90 días.`, href: "/room-clearance" });
  if (salas && salas.ultima && (Date.parse(hoy) - Date.parse(salas.ultima)) / 86_400_000 > 14) alertas.push({ nivel: "info", modulo: "Liberación de salas", texto: `La última evaluación de contaminación de salas es del ${salas.ultima.split("-").reverse().join("-")}.`, href: "/room-clearance" });

  const altas = await intento(async () => {
    const { rows } = await sql`SELECT COUNT(*)::int AS total, MAX(release_date)::text AS ultima FROM room_release_records`;
    return { total: n(rows[0]?.total), ultima: d(rows[0]?.ultima) };
  });

  const residuos = await intento(async () => {
    const { rows } = await sql`
      SELECT COUNT(*) FILTER (WHERE NOT eliminado)::int AS bodega,
        COUNT(*) FILTER (WHERE NOT eliminado AND fecha_eliminacion <= CURRENT_DATE)::int AS listos,
        MIN(fecha_eliminacion) FILTER (WHERE NOT eliminado AND fecha_eliminacion > CURRENT_DATE)::text AS proxima
      FROM residuos_decaimiento WHERE activo`;
    return { bodega: n(rows[0]?.bodega), listos: n(rows[0]?.listos), proxima: d(rows[0]?.proxima) };
  });
  if (residuos?.listos) alertas.push({ nivel: "media", modulo: "Residuos", texto: `${residuos.listos} residuo(s) en bodega ya cumplieron su decaimiento: medir y eliminar.`, href: "/residuos/bodega" });

  const petct = await intento(async () => {
    const { rows } = await sql`SELECT COUNT(*) FILTER (WHERE injection_datetime >= now() - INTERVAL '12 months')::int AS doce, MAX(injection_datetime)::text AS ultima FROM petct_examinations`;
    return { doce: n(rows[0]?.doce), ultima: d(rows[0]?.ultima) };
  });

  const radiofarmacia = await intento(async () => {
    const { rows } = await sql`SELECT COUNT(*) FILTER (WHERE preparation_date >= now() - INTERVAL '12 months')::int AS doce, MAX(preparation_date)::text AS ultima FROM radiopharmacy_preps`;
    return { doce: n(rows[0]?.doce), ultima: d(rows[0]?.ultima) };
  });

  const incidentes = await intento(async () => {
    const { rows } = await sql`
      SELECT COUNT(*) FILTER (WHERE coalesce(status,'') NOT IN ('cerrado','closed','resuelto'))::int AS abiertos,
        COUNT(*) FILTER (WHERE event_date >= CURRENT_DATE - INTERVAL '12 months')::int AS doce
      FROM nm_incidents`;
    return { abiertos: n(rows[0]?.abiertos), doce: n(rows[0]?.doce) };
  });
  if (incidentes?.abiertos) alertas.push({ nivel: "critica", modulo: "Incidentes", texto: `${incidentes.abiertos} incidente(s) de Medicina Nuclear sin cerrar.`, href: "/nuclear-medicine/incidents" });

  const activimetro = await intento(async () => {
    const r = await resumenActivimetro();
    return (["precision", "linealidad", "fondo", "geometria"] as TipoControl[]).map((t) => {
      const u = r.ultimo[t];
      const v = vencimiento(t, u?.fecha ?? null, hoy);
      return { tipo: t, nombre: NOMBRE_CONTROL[t], fecha: u?.fecha ?? null, estado: u?.estado ?? "PENDIENTE", venc: v.estado, proxima: v.proxima };
    });
  });
  for (const a of activimetro ?? []) {
    if (a.estado === "NO PASO" || a.estado === "INVESTIGAR") alertas.push({ nivel: "critica", modulo: "Activímetro", texto: `${a.nombre}: último resultado ${a.estado} (${a.fecha?.split("-").reverse().join("-")}).`, href: "/quality-control/activimetro" });
    else if (a.venc === "vencido") alertas.push({ nivel: "media", modulo: "Activímetro", texto: `${a.nombre} vencido desde el ${a.proxima?.split("-").reverse().join("-")}.`, href: "/quality-control/activimetro" });
  }
  if (activimetro && activimetro.every((a) => a.venc === "sin_registro")) alertas.push({ nivel: "media", modulo: "Activímetro", texto: "No hay controles de calidad del activímetro registrados (TECDOC‑602).", href: "/quality-control/activimetro" });

  const orden = { critica: 0, media: 1, info: 2 } as const;
  alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
  return { hoy, i131, salas, altas, residuos, petct, radiofarmacia, incidentes, activimetro, alertas };
}
