/**
 * Panel de Radioterapia: indicadores de solo lectura sobre las tablas
 * operativas existentes (linac_* y rt_*) y sobre datos que ya viven en otros
 * módulos del sistema (trabajadores, dosimetría trimestral, instrumentos y
 * calibraciones, diseños de blindaje, simulacros). No crea ni modifica datos.
 *
 * Reemplaza los seis tableros anteriores (Dashboard LINAC, pestaña Dashboard
 * Ejecutivo de LINAC, Dashboard SIGR / Centro de operaciones, Gestión
 * integral, Inteligencia y Vencimientos), que repetían la misma información
 * con criterios distintos.
 *
 * Responde a cuatro preguntas del físico médico / OPR:
 *  1. ¿Está el acelerador apto para tratar hoy?        (CC TG‑142, estado, mantención)
 *  2. ¿Está vigente lo regulatorio?                     (autorizaciones, calibraciones, capacitación)
 *  3. ¿Está controlada la protección radiológica?       (seguridad, levantamientos, dosis del personal)
 *  4. ¿Qué eventos y acciones siguen abiertos?          (incidentes, riesgos, CAPA, auditorías)
 */
import { sql } from "@/lib/db";
import { estadoDelPlan, evaluarFila, hoyChile, type EstadoPlan } from "@/lib/rt-qc";
import { WORKER_QUARTER_CTE } from "@/lib/dosimetry-doses";
import { asegurarTablasPR } from "@/lib/rt-pr-db";
import { verificacionVigente } from "@/lib/rt-pr";

export interface AlertaRT { nivel: "critica" | "media" | "info"; area: string; texto: string; href: string }

export interface PanelRT {
  hoy: string;
  linac: { id: number; nombre: string; estado: string; sala: string | null; energias: string | null } | null;
  unidades: number;
  instalaciones: number;
  cc: {
    plan: EstadoPlan[];
    vencidas: number; nunca: number; alDia: number; total: number;
    fuera30: number; ultima: string | null; registros30: number;
    alertasAbiertas: number;
    serie: { semana: string; verde: number; amarillo: number; rojo: number }[];
  } | null;
  autorizaciones: { tipo: string; numero: string | null; vence: string | null; dias: number | null }[] | null;
  mantencion: { ultima: string | null; proxima: string | null; correctivas12: number; detencionH12: number } | null;
  seguridad: { dispositivos: number; noConformes: number; sinVerificar30: number; ultimaVerif: string | null; apto: boolean | null } | null;
  levantamientos: { ultimo: string | null; maxUsvH: number | null; n12: number } | null;
  eventos: { incidentesAbiertos: number; incidentes12: number; cuasi12: number; riesgosAltos: number; capaAbiertas: number; capaVencidas: number; auditoriasAbiertas: number } | null;
  capacitacion: { vigentes: number; porVencer60: number; vencidas: number } | null;
  // ── Interconexión con otros módulos ──
  personal: { poe: number; conDosis: number; maxAnual: number | null; trimestre: string | null } | null;
  instrumentos: { total: number; vencidos: number; porVencer60: number } | null;
  blindaje: { disenos: number; ultimo: string | null } | null;
  simulacro: { ultimo: string | null; dias: number | null } | null;
  alertas: AlertaRT[];
}

async function intento<T>(f: () => Promise<T>): Promise<T | null> {
  try { return await f(); } catch { return null; }
}
const n = (v: unknown) => Number(v ?? 0) || 0;
const d = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const diasHasta = (iso: string | null, hoy: string) => (iso ? Math.round((Date.parse(iso) - Date.parse(hoy)) / 86400000) : null);

const CERRADOS = ["cerrado", "cerrada", "completado", "completada", "resuelto", "resuelta", "finalizado", "finalizada"];

export async function panelRadioterapia(): Promise<PanelRT> {
  const hoy = hoyChile();
  const alertas: AlertaRT[] = [];

  const unidades = (await intento(async () => (await sql`SELECT * FROM linac_units ORDER BY id`).rows)) ?? [];
  const u = unidades.find((x) => x.operational_status === "activo") ?? unidades[0] ?? null;
  const linac = u ? {
    id: Number(u.id), nombre: [u.brand, u.model].filter(Boolean).join(" ") || "Acelerador", estado: String(u.operational_status ?? "activo"),
    sala: u.room ?? null, energias: [u.photon_energies, u.electron_energies].filter(Boolean).join(" · ") || null,
  } : null;
  const instalaciones = n((await intento(async () => (await sql`SELECT COUNT(*)::int AS c FROM rt_facilities WHERE status IS DISTINCT FROM 'eliminado'`).rows[0]?.c)));
  if (!linac && instalaciones > 0) alertas.push({ nivel: "info", area: "Equipo", texto: "No hay acelerador registrado: regístrelo para habilitar el control de calidad.", href: "/linac" });
  else if (linac && linac.estado !== "activo") alertas.push({ nivel: "critica", area: "Equipo", texto: `El acelerador está "${linac.estado.replace(/_/g, " ")}": confirme que no se programen tratamientos.`, href: "/linac" });

  // 1 ── Control de calidad
  const cc = linac ? await intento(async () => {
    const { rows } = await sql`SELECT id, periodicity, test_name, test_date, expected_value, obtained_value, tolerance, unit, status, baseline_value
      FROM linac_qc_tests WHERE linac_id = ${linac.id} AND test_date >= CURRENT_DATE - INTERVAL '400 days' ORDER BY test_date`;
    const plan = estadoDelPlan(rows, hoy);
    const hace30 = new Date(Date.parse(hoy) - 30 * 86400000).toISOString().slice(0, 10);
    const ult30 = rows.filter((r) => d(r.test_date)! >= hace30);
    const fuera30 = ult30.filter((r) => ["amarillo", "rojo"].includes(evaluarFila(r).semaforo)).length;
    // Serie semanal (12 semanas) de resultados por semáforo.
    const semanas: { semana: string; verde: number; amarillo: number; rojo: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const ini = new Date(Date.parse(hoy) - (i * 7 + 6) * 86400000).toISOString().slice(0, 10);
      const fin = new Date(Date.parse(hoy) - i * 7 * 86400000).toISOString().slice(0, 10);
      const s = { semana: fin.slice(5).split("-").reverse().join("/"), verde: 0, amarillo: 0, rojo: 0 };
      for (const r of rows) {
        const f = d(r.test_date)!;
        if (f >= ini && f <= fin) {
          const sem = evaluarFila(r).semaforo;
          if (sem === "verde" || sem === "amarillo" || sem === "rojo") s[sem]++;
        }
      }
      semanas.push(s);
    }
    const { rows: al } = await sql`SELECT COUNT(*)::int AS c FROM linac_qc_alerts WHERE linac_id = ${linac.id} AND status = 'abierta'`;
    return {
      plan,
      vencidas: plan.filter((p) => p.estado === "vencida").length,
      nunca: plan.filter((p) => p.estado === "nunca").length,
      alDia: plan.filter((p) => p.estado === "al_dia" || p.estado === "vence_pronto").length,
      total: plan.length,
      fuera30, registros30: ult30.length,
      ultima: rows.length ? d(rows[rows.length - 1]!.test_date) : null,
      alertasAbiertas: n(al[0]?.c),
      serie: semanas,
    };
  }) : null;
  if (cc) {
    const diariosVencidos = cc.plan.filter((p) => p.prueba.frecuencia === "diario" && p.estado !== "al_dia").length;
    if (diariosVencidos) alertas.push({ nivel: "critica", area: "Control de calidad", texto: `${diariosVencidos} control(es) diario(s) TG‑142 sin registrar hoy: verificar antes del primer paciente.`, href: "/linac/qc" });
    const otros = cc.plan.filter((p) => p.prueba.frecuencia !== "diario" && p.estado === "vencida").length;
    if (otros) alertas.push({ nivel: "media", area: "Control de calidad", texto: `${otros} control(es) periódico(s) vencido(s).`, href: "/linac/qc" });
    if (cc.fuera30) alertas.push({ nivel: "critica", area: "Control de calidad", texto: `${cc.fuera30} medición(es) fuera de tolerancia en los últimos 30 días.`, href: "/linac/qc" });
    if (cc.alertasAbiertas) alertas.push({ nivel: "media", area: "Control de calidad", texto: `${cc.alertasAbiertas} alerta(s) de CC sin cerrar.`, href: "/linac/alerts" });
  }

  // 2 ── Autorizaciones vigentes del equipo
  const autorizaciones = linac ? await intento(async () => {
    const { rows } = await sql`SELECT DISTINCT ON (doc_type) doc_type, document_number, expiry_date
      FROM linac_authorizations WHERE linac_id = ${linac.id} ORDER BY doc_type, is_current DESC, version DESC, id DESC`;
    return rows.map((r) => ({ tipo: String(r.doc_type), numero: r.document_number ?? null, vence: d(r.expiry_date), dias: diasHasta(d(r.expiry_date), hoy) }));
  }) : null;
  for (const a of autorizaciones ?? []) {
    if (a.dias !== null && a.dias < 0) alertas.push({ nivel: "critica", area: "Regulatorio", texto: `Autorización ${a.tipo.toUpperCase()} ${a.numero ?? ""} vencida hace ${-a.dias} días.`, href: "/linac/authorizations" });
    else if (a.dias !== null && a.dias <= 90) alertas.push({ nivel: "media", area: "Regulatorio", texto: `Autorización ${a.tipo.toUpperCase()} ${a.numero ?? ""} vence en ${a.dias} días: iniciar renovación.`, href: "/linac/authorizations" });
  }
  if (linac && autorizaciones && autorizaciones.length === 0) alertas.push({ nivel: "media", area: "Regulatorio", texto: "No hay autorización de operación cargada para el acelerador (CCHEN, instalación de 1ª categoría).", href: "/linac/authorizations" });

  // Mantención
  const mantencion = linac ? await intento(async () => {
    const { rows } = await sql`SELECT MAX(maintenance_date)::text AS ultima,
        MIN(next_maintenance_date) FILTER (WHERE next_maintenance_date >= CURRENT_DATE)::text AS proxima,
        COUNT(*) FILTER (WHERE maintenance_type = 'correctivo' AND maintenance_date >= CURRENT_DATE - INTERVAL '12 months')::int AS corr,
        COALESCE(SUM(downtime_hours) FILTER (WHERE maintenance_date >= CURRENT_DATE - INTERVAL '12 months'), 0)::float AS det
      FROM linac_maintenance WHERE linac_id = ${linac.id}`;
    return { ultima: d(rows[0]?.ultima), proxima: d(rows[0]?.proxima), correctivas12: n(rows[0]?.corr), detencionH12: n(rows[0]?.det) };
  }) : null;

  // 3 ── Protección radiológica (programa CCHEN NS‑04.0: lib/rt-pr-db.ts)
  await intento(asegurarTablasPR);
  const seguridad = await intento(async () => {
    const { rows } = await sql`SELECT v.fecha::text AS fecha, v.apto, v.no_conformes::int AS nc, COUNT(i.item_id)::int AS items
      FROM rt_pr_verificaciones v LEFT JOIN rt_pr_verificacion_items i ON i.verificacion_id = v.id
      GROUP BY v.id ORDER BY v.fecha DESC, v.id DESC LIMIT 1`;
    const r = rows[0];
    const { rows: dia } = await sql`SELECT MAX(fecha)::text AS f FROM rt_pr_verificaciones`;
    return {
      dispositivos: r ? n(r.items) : 0,
      noConformes: r ? n(r.nc) : 0,
      sinVerificar30: linac && !verificacionVigente("diaria", d(dia[0]?.f), hoy) ? 1 : 0,
      ultimaVerif: d(r?.fecha),
      apto: r ? Boolean(r.apto) : null,
    };
  });
  if (seguridad?.apto === false) alertas.push({ nivel: "critica", area: "Seguridad", texto: `Barreras de seguridad: equipo NO apto para tratar (verificación del ${seguridad.ultimaVerif}).`, href: "/radioterapia/proteccion/verificacion" });
  else if (seguridad?.noConformes) alertas.push({ nivel: "media", area: "Seguridad", texto: `${seguridad.noConformes} ítem(s) de seguridad no conforme(s) en la última verificación.`, href: "/radioterapia/proteccion/verificacion" });
  if (seguridad?.sinVerificar30) alertas.push({ nivel: "media", area: "Seguridad", texto: "Sin verificación diaria de barreras de seguridad vigente.", href: "/radioterapia/proteccion/verificacion" });

  const levantamientos = await intento(async () => {
    const { rows } = await sql`SELECT MAX(l.fecha)::text AS ultimo, MAX(p.tasa_usv_h)::float AS mx,
        COUNT(DISTINCT l.id) FILTER (WHERE l.fecha >= CURRENT_DATE - INTERVAL '12 months')::int AS n12
      FROM rt_pr_levantamientos l LEFT JOIN rt_pr_puntos p ON p.levantamiento_id = l.id`;
    return { ultimo: d(rows[0]?.ultimo), maxUsvH: rows[0]?.mx == null ? null : Number(rows[0].mx), n12: n(rows[0]?.n12) };
  });
  if (linac && levantamientos && (!levantamientos.ultimo || diasHasta(levantamientos.ultimo, hoy)! < -365)) {
    alertas.push({ nivel: "media", area: "Protección radiológica", texto: "Sin levantamiento radiométrico del búnker en los últimos 12 meses.", href: "/radioterapia/proteccion/levantamiento" });
  }

  // 4 ── Eventos, riesgos, CAPA y auditorías
  const eventos = await intento(async () => {
    const [{ rows: i }, { rows: r }, { rows: a }, { rows: au }] = await Promise.all([
      sql`SELECT COUNT(*) FILTER (WHERE NOT (lower(coalesce(status,'')) = ANY(${CERRADOS}::text[])))::int AS ab,
            COUNT(*) FILTER (WHERE incident_date >= CURRENT_DATE - INTERVAL '12 months')::int AS doce,
            COUNT(*) FILTER (WHERE is_near_miss AND incident_date >= CURRENT_DATE - INTERVAL '12 months')::int AS cuasi
          FROM rt_incidents`,
      sql`SELECT COUNT(*)::int AS c FROM rt_risks WHERE probability * severity >= 15 AND NOT (lower(coalesce(status,'')) = ANY(${CERRADOS}::text[]))`,
      sql`SELECT COUNT(*) FILTER (WHERE NOT (lower(coalesce(status,'')) = ANY(${CERRADOS}::text[])))::int AS ab,
            COUNT(*) FILTER (WHERE due_date < CURRENT_DATE AND NOT (lower(coalesce(status,'')) = ANY(${CERRADOS}::text[])))::int AS venc FROM rt_actions`,
      sql`SELECT COUNT(*)::int AS c FROM rt_audits WHERE NOT (lower(coalesce(status,'')) = ANY(${CERRADOS}::text[]))`,
    ]);
    return {
      incidentesAbiertos: n(i[0]?.ab), incidentes12: n(i[0]?.doce), cuasi12: n(i[0]?.cuasi),
      riesgosAltos: n(r[0]?.c), capaAbiertas: n(a[0]?.ab), capaVencidas: n(a[0]?.venc), auditoriasAbiertas: n(au[0]?.c),
    };
  });
  if (eventos?.incidentesAbiertos) alertas.push({ nivel: "media", area: "Eventos", texto: `${eventos.incidentesAbiertos} incidente(s) con investigación abierta.`, href: "/radioterapia/incidentes" });
  if (eventos?.capaVencidas) alertas.push({ nivel: "media", area: "CAPA", texto: `${eventos.capaVencidas} acción(es) correctiva(s) con plazo vencido.`, href: "/radioterapia/acciones" });
  if (eventos?.riesgosAltos) alertas.push({ nivel: "media", area: "Riesgos", texto: `${eventos.riesgosAltos} riesgo(s) alto(s) o muy alto(s) sin cerrar.`, href: "/radioterapia/riesgos" });

  const capacitacion = await intento(async () => {
    const { rows } = await sql`SELECT
        COUNT(*) FILTER (WHERE expiry_date IS NULL OR expiry_date > CURRENT_DATE + INTERVAL '60 days')::int AS vig,
        COUNT(*) FILTER (WHERE expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '60 days')::int AS pv,
        COUNT(*) FILTER (WHERE expiry_date < CURRENT_DATE)::int AS venc FROM rt_trainings`;
    return { vigentes: n(rows[0]?.vig), porVencer60: n(rows[0]?.pv), vencidas: n(rows[0]?.venc) };
  });
  if (capacitacion?.vencidas) alertas.push({ nivel: "media", area: "Capacitación", texto: `${capacitacion.vencidas} capacitación(es) vencida(s) del personal de radioterapia.`, href: "/radioterapia/capacitacion" });

  // ── Interconexión ──
  const personal = await intento(async () => {
    const { rows: w } = await sql`SELECT rut FROM workers WHERE service ILIKE '%radioter%' AND coalesce(status,'active') <> 'inactive'`;
    const { rows: q } = await sql.query(`WITH wq AS (${WORKER_QUARTER_CTE})
      SELECT worker_rut, SUM(dose)::float AS anual, MAX(year::text || '-T' || quarter::text) AS ult
      FROM wq WHERE (year * 4 + quarter) > (SELECT MAX(year * 4 + quarter) - 4 FROM wq)
        AND (departamento ILIKE '%radioter%' OR regexp_replace(upper(worker_rut),'[^0-9K]','','g') = ANY($1::text[]))
      GROUP BY worker_rut`, [w.map((x) => String(x.rut ?? "").toUpperCase().replace(/[^0-9K]/g, ""))]);
    const ruts = new Set([...w.map((x) => String(x.rut)), ...q.map((x) => String(x.worker_rut))]);
    return {
      poe: ruts.size, conDosis: q.length,
      maxAnual: q.length ? Math.max(...q.map((x) => n(x.anual))) : null,
      trimestre: q.map((x) => String(x.ult)).sort().pop() ?? null,
    };
  });
  if (personal?.maxAnual != null && personal.maxAnual > 6) alertas.push({ nivel: "critica", area: "Dosimetría", texto: `Un POE de radioterapia supera 6 mSv en 12 meses (${personal.maxAnual.toFixed(2)} mSv): investigar.`, href: "/radioterapia/personal" });

  const instrumentos = await intento(async () => {
    const { rows } = await sql`SELECT i.id, (SELECT MAX(c.expiry_date) FROM calibrations c WHERE c.instrument_id = i.id) AS vence
      FROM instruments i WHERE coalesce(i.service,'') ILIKE '%radioter%' OR coalesce(i.location,'') ILIKE '%radioter%' OR coalesce(i.location,'') ILIKE '%bunker%' OR coalesce(i.location,'') ILIKE '%búnker%'`;
    return {
      total: rows.length,
      vencidos: rows.filter((r) => r.vence && d(r.vence)! < hoy).length,
      porVencer60: rows.filter((r) => r.vence && d(r.vence)! >= hoy && diasHasta(d(r.vence), hoy)! <= 60).length,
    };
  });
  if (instrumentos?.vencidos) alertas.push({ nivel: "critica", area: "Instrumentos", texto: `${instrumentos.vencidos} instrumento(s) de radioterapia con calibración vencida: sus mediciones no son trazables.`, href: "/linac/instrument-validation" });

  const blindaje = await intento(async () => {
    const { rows } = await sql`SELECT COUNT(*)::int AS c, MAX(updated_at)::text AS u FROM blindaje_linac_designs WHERE coalesce(modality,'linac') = 'linac'`;
    return { disenos: n(rows[0]?.c), ultimo: d(rows[0]?.u) };
  });

  const simulacro = await intento(async () => {
    const { rows } = await sql`SELECT MAX(drill_date)::text AS u FROM emergency_drills WHERE coalesce(active, true)`;
    const ultimo = d(rows[0]?.u);
    return { ultimo, dias: ultimo ? -diasHasta(ultimo, hoy)! : null };
  });
  if (simulacro && (simulacro.dias === null || simulacro.dias > 365)) alertas.push({ nivel: "info", area: "Emergencias", texto: "Sin simulacro de emergencia registrado en los últimos 12 meses.", href: "/emergency-drills" });

  const orden = { critica: 0, media: 1, info: 2 } as const;
  alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);

  return { hoy, linac, unidades: unidades.length, instalaciones, cc, autorizaciones, mantencion, seguridad, levantamientos, eventos, capacitacion, personal, instrumentos, blindaje, simulacro, alertas };
}
