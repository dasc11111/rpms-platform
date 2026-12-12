/**
 * Persistencia y evaluación automática del cumplimiento NS‑06.0 en Medicina Nuclear.
 *
 * Tablas nuevas y aditivas (mn_ns06_*), con restricciones CHECK: lo que no puede
 * ser falso lo rechaza Postgres. Todo lo demás se LEE de los módulos que ya
 * existen (trabajadores, dosimetría, instrumentos, activímetro, contaminación,
 * residuos, alta de habitación, I‑131…) para no duplicar datos.
 */
import { sql } from "@/lib/db";
import {
  REQUISITOS, ITEMS_VERIFICACION, type EstadoRequisito, type Requisito, type Frecuencia, type EstadoItem, type Medicion30,
  type DosisTrabajador, evaluarVerificacion, evaluarMedicion30, evaluarDosisTrabajador, verificacionVigente, diasEntre, sumarMeses,
  porcentajeCumplimiento, hoyChile, evaluarRecepcion, decaer, normalizarNuclido, evaluarEgresoI131, aplicaNs06, LIMITES_DISENO, LIMITES_PRIMARIOS,
  frotisDesdeCps,
} from "@/lib/mn-ns06";

let listo: Promise<void> | null = null;

export function asegurarTablasNs06(): Promise<void> {
  listo ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_requisitos (
      requisito_id TEXT PRIMARY KEY,
      estado TEXT NOT NULL CHECK (estado IN ('cumple','parcial','no_cumple','no_aplica')),
      evidencia TEXT, fecha_revision DATE, responsable TEXT, updated_by TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_requisitos_historial (
      id SERIAL PRIMARY KEY, requisito_id TEXT NOT NULL, estado TEXT NOT NULL, evidencia TEXT, fecha_revision DATE,
      responsable TEXT, updated_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS mn_ns06_req_hist_idx ON mn_ns06_requisitos_historial (requisito_id, created_at DESC)`;
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_verificaciones (
      id SERIAL PRIMARY KEY,
      fecha DATE NOT NULL,
      frecuencia TEXT NOT NULL CHECK (frecuencia IN ('diaria','mensual','anual')),
      responsable TEXT NOT NULL CHECK (length(trim(responsable)) > 0),
      apto BOOLEAN NOT NULL,
      no_conformes INT NOT NULL CHECK (no_conformes >= 0),
      mediciones JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mediciones) = 'array'),
      instrumento TEXT,
      observaciones TEXT, created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS mn_ns06_verif_idx ON mn_ns06_verificaciones (frecuencia, fecha DESC)`;
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_verificacion_items (
      verificacion_id INT NOT NULL REFERENCES mn_ns06_verificaciones(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('conforme','no_conforme','no_aplica')),
      nota TEXT,
      PRIMARY KEY (verificacion_id, item_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_recepciones (
      id SERIAL PRIMARY KEY,
      fecha_recepcion TIMESTAMPTZ NOT NULL,
      proveedor TEXT NOT NULL CHECK (length(trim(proveedor)) > 0),
      guia TEXT,
      nuclido TEXT NOT NULL CHECK (length(trim(nuclido)) > 0),
      forma TEXT NOT NULL CHECK (forma IN ('generador','vial','capsula','jeringa','fuente','otro')),
      radiofarmaco TEXT,
      unidad TEXT NOT NULL DEFAULT 'mCi' CHECK (unidad IN ('mCi','MBq')),
      actividad_declarada NUMERIC(12,4) NOT NULL CHECK (actividad_declarada > 0),
      fecha_calibracion TIMESTAMPTZ,
      actividad_medida NUMERIC(12,4) CHECK (actividad_medida IS NULL OR actividad_medida >= 0),
      fecha_medicion TIMESTAMPTZ,
      limite_autorizado NUMERIC(12,4) CHECK (limite_autorizado IS NULL OR limite_autorizado > 0),
      recibido_por TEXT NOT NULL CHECK (length(trim(recibido_por)) > 0),
      medido_por TEXT,
      integridad BOOLEAN NOT NULL,
      frotis_bq_cm2 NUMERIC(10,3) CHECK (frotis_bq_cm2 IS NULL OR frotis_bq_cm2 >= 0),
      contacto_usv_h NUMERIC(10,3) CHECK (contacto_usv_h IS NULL OR contacto_usv_h >= 0),
      un_metro_usv_h NUMERIC(10,4) CHECK (un_metro_usv_h IS NULL OR un_metro_usv_h >= 0),
      por_ventanilla BOOLEAN NOT NULL DEFAULT false,
      fuera_zona_controlada BOOLEAN NOT NULL DEFAULT true,
      ruta TEXT,
      aceptable BOOLEAN NOT NULL,
      estado TEXT NOT NULL DEFAULT 'en_uso' CHECK (estado IN ('en_uso','agotado','residuos','devuelto','rechazado')),
      fecha_baja DATE, motivo_baja TEXT,
      observaciones TEXT, created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CHECK (fecha_medicion IS NULL OR actividad_medida IS NOT NULL)
    )`;
    await sql`CREATE INDEX IF NOT EXISTS mn_ns06_rec_fecha_idx ON mn_ns06_recepciones (fecha_recepcion DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS mn_ns06_rec_estado_idx ON mn_ns06_recepciones (estado)`;
    // Lectura cruda del frotis (monitor en CPS); frotis_bq_cm2 se calcula con ISO 7503‑1.
    await sql`ALTER TABLE mn_ns06_recepciones ADD COLUMN IF NOT EXISTS frotis_cps NUMERIC(12,3)`;
    await sql`ALTER TABLE mn_ns06_recepciones ADD COLUMN IF NOT EXISTS frotis_fondo_cps NUMERIC(12,3)`;
    await sql`ALTER TABLE mn_ns06_recepciones ADD COLUMN IF NOT EXISTS frotis_eficiencia_pct NUMERIC(6,2)`;
    await sql`ALTER TABLE mn_ns06_recepciones ADD COLUMN IF NOT EXISTS frotis_area_cm2 NUMERIC(8,2)`;
    await sql`CREATE TABLE IF NOT EXISTS mn_ns06_egresos (
      id SERIAL PRIMARY KEY,
      fecha TIMESTAMPTZ NOT NULL,
      paciente_nombre TEXT NOT NULL CHECK (length(trim(paciente_nombre)) > 0),
      paciente_run TEXT, ficha_clinica TEXT,
      i131_id INT, room_release_id INT,
      indicacion TEXT CHECK (indicacion IS NULL OR indicacion IN ('cdt','hiper','otra')),
      fecha_administracion TIMESTAMPTZ,
      actividad_mci NUMERIC(10,3) NOT NULL CHECK (actividad_mci > 0),
      tasa_medida_usv_h NUMERIC(10,3) NOT NULL CHECK (tasa_medida_usv_h >= 0),
      distancia_m NUMERIC(5,2) NOT NULL CHECK (distancia_m > 0),
      tasa_inicial_1m_usv_h NUMERIC(10,3) CHECK (tasa_inicial_1m_usv_h IS NULL OR tasa_inicial_1m_usv_h > 0),
      periodo_efectivo_h NUMERIC(8,2) CHECK (periodo_efectivo_h IS NULL OR periodo_efectivo_h > 0),
      lecturas JSONB NOT NULL DEFAULT '[]'::jsonb,
      cuidador_distancia_m NUMERIC(5,2) NOT NULL DEFAULT 1 CHECK (cuidador_distancia_m > 0),
      cuidador_ocupacion NUMERIC(5,3) NOT NULL DEFAULT 0.25 CHECK (cuidador_ocupacion > 0 AND cuidador_ocupacion <= 1),
      publico_distancia_m NUMERIC(5,2) NOT NULL DEFAULT 1 CHECK (publico_distancia_m > 0),
      publico_ocupacion NUMERIC(5,3) NOT NULL DEFAULT 0.25 CHECK (publico_ocupacion > 0 AND publico_ocupacion <= 1),
      dosis_cuidador_msv NUMERIC(10,3) NOT NULL,
      dosis_publico_msv NUMERIC(10,3) NOT NULL,
      dias_restriccion_publico INT NOT NULL DEFAULT 0,
      autorizado BOOLEAN NOT NULL,
      instrucciones_entregadas BOOLEAN NOT NULL DEFAULT false,
      instrumento TEXT,
      responsable_opr TEXT NOT NULL CHECK (length(trim(responsable_opr)) > 0),
      medico TEXT,
      observaciones TEXT, created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    await sql`CREATE INDEX IF NOT EXISTS mn_ns06_egr_fecha_idx ON mn_ns06_egresos (fecha DESC)`;
  })().catch((e) => { listo = null; throw e; });
  return listo;
}

const d10 = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
async function intento<T>(f: () => Promise<T>): Promise<T | null> { try { return await f(); } catch { return null; } }
const limpioRut = (r: unknown) => String(r ?? "").toUpperCase().replace(/[^0-9K]/g, "");

// ───────────────────────────── Requisitos manuales ─────────────────────────────

export async function guardarRequisito(r: { id: string; estado: string; evidencia?: string | null; fechaRevision?: string | null; responsable?: string | null; actor?: string | null }) {
  await asegurarTablasNs06();
  if (!REQUISITOS.some((x) => x.id === r.id)) throw new Error("Requisito desconocido.");
  await sql`INSERT INTO mn_ns06_requisitos (requisito_id, estado, evidencia, fecha_revision, responsable, updated_by, updated_at)
    VALUES (${r.id}, ${r.estado}, ${r.evidencia ?? null}, ${r.fechaRevision ?? null}, ${r.responsable ?? null}, ${r.actor ?? null}, now())
    ON CONFLICT (requisito_id) DO UPDATE SET estado = EXCLUDED.estado, evidencia = EXCLUDED.evidencia, fecha_revision = EXCLUDED.fecha_revision,
      responsable = EXCLUDED.responsable, updated_by = EXCLUDED.updated_by, updated_at = now()`;
  await sql`INSERT INTO mn_ns06_requisitos_historial (requisito_id, estado, evidencia, fecha_revision, responsable, updated_by)
    VALUES (${r.id}, ${r.estado}, ${r.evidencia ?? null}, ${r.fechaRevision ?? null}, ${r.responsable ?? null}, ${r.actor ?? null})`;
}

export async function historialRequisito(id: string) {
  await asegurarTablasNs06();
  const { rows } = await sql`SELECT estado, evidencia, fecha_revision::text AS fecha_revision, responsable, updated_by, created_at
    FROM mn_ns06_requisitos_historial WHERE requisito_id = ${id} ORDER BY created_at DESC LIMIT 30`;
  return rows;
}

// ───────────────────────────── Verificaciones ─────────────────────────────

export interface VerificacionGuardar {
  fecha: string; frecuencia: Frecuencia; responsable: string; observaciones?: string | null; instrumento?: string | null;
  resultados: Record<string, { estado: EstadoItem; nota?: string | null }>; mediciones?: Medicion30[]; actor?: string | null;
}

export async function guardarVerificacion(v: VerificacionGuardar) {
  await asegurarTablasNs06();
  const validos = new Set(ITEMS_VERIFICACION.map((i) => i.id));
  const entradas = Object.entries(v.resultados).filter(([k]) => validos.has(k));
  const ev = evaluarVerificacion(v.frecuencia, Object.fromEntries(entradas.map(([k, r]) => [k, r.estado])));
  if (ev.pendientes.length) throw new Error(`Faltan ${ev.pendientes.length} ítem(s) por verificar: ${ev.pendientes.slice(0, 3).map((p) => p.texto).join("; ")}…`);
  const mediciones = (v.mediciones ?? []).filter((m) => m.punto?.trim() && Number.isFinite(m.tasaUsvH));
  const midenNc = mediciones.filter((m) => !evaluarMedicion30(m).cumple).length;
  const { rows } = await sql`INSERT INTO mn_ns06_verificaciones (fecha, frecuencia, responsable, apto, no_conformes, mediciones, instrumento, observaciones, created_by)
    VALUES (${v.fecha}, ${v.frecuencia}, ${v.responsable}, ${ev.aptoParaOperar}, ${ev.noConformes.length + midenNc}, ${JSON.stringify(mediciones)}::jsonb,
      ${v.instrumento ?? null}, ${v.observaciones ?? null}, ${v.actor ?? null}) RETURNING id`;
  const id = Number(rows[0]!.id);
  await sql.query(
    `INSERT INTO mn_ns06_verificacion_items (verificacion_id, item_id, estado, nota)
     SELECT $1, x.item_id, x.estado, x.nota FROM jsonb_to_recordset($2::jsonb) AS x(item_id text, estado text, nota text)`,
    [id, JSON.stringify(entradas.map(([k, r]) => ({ item_id: k, estado: r.estado, nota: r.nota || null })))],
  );
  return { id, apto: ev.aptoParaOperar, noConformes: ev.noConformes.map((i) => i.texto), bloqueantes: ev.bloqueantes.map((i) => i.texto), medicionesNoConformes: midenNc };
}

export async function listarVerificaciones(limite = 60) {
  await asegurarTablasNs06();
  const { rows } = await sql`SELECT v.id, v.fecha::text AS fecha, v.frecuencia, v.responsable, v.apto, v.no_conformes, v.mediciones, v.instrumento, v.observaciones, v.created_by,
      COALESCE(json_agg(json_build_object('item', i.item_id, 'estado', i.estado, 'nota', i.nota)) FILTER (WHERE i.item_id IS NOT NULL), '[]') AS items
    FROM mn_ns06_verificaciones v LEFT JOIN mn_ns06_verificacion_items i ON i.verificacion_id = v.id
    GROUP BY v.id ORDER BY v.fecha DESC, v.id DESC LIMIT ${limite}`;
  return rows;
}

/** Estado más reciente de cada ítem (de la verificación más nueva que lo incluyó). */
async function ultimoEstadoItems(): Promise<Record<string, EstadoItem>> {
  const { rows } = await sql`SELECT DISTINCT ON (i.item_id) i.item_id, i.estado FROM mn_ns06_verificacion_items i
    JOIN mn_ns06_verificaciones v ON v.id = i.verificacion_id ORDER BY i.item_id, v.fecha DESC, v.id DESC`;
  return Object.fromEntries(rows.map((r) => [r.item_id, r.estado]));
}

// ───────────────────────────── Recepciones e inventario ─────────────────────────────

export interface RecepcionGuardar {
  fechaRecepcion: string; proveedor: string; guia?: string | null; nuclido: string; forma: string; radiofarmaco?: string | null; unidad: "mCi" | "MBq";
  actividadDeclarada: number; fechaCalibracion?: string | null; actividadMedida?: number | null; fechaMedicion?: string | null; limiteAutorizado?: number | null;
  recibidoPor: string; medidoPor?: string | null; integridad: boolean; frotisBqCm2?: number | null; contactoUsvH?: number | null; unMetroUsvH?: number | null;
  frotisCps?: number | null; frotisFondoCps?: number | null; frotisEficienciaPct?: number | null; frotisAreaCm2?: number | null;
  porVentanilla: boolean; fueraZonaControlada: boolean; ruta?: string | null; observaciones?: string | null; actor?: string | null;
}

export async function guardarRecepcion(r: RecepcionGuardar) {
  await asegurarTablasNs06();
  const nuclido = normalizarNuclido(r.nuclido);
  // Si llega la lectura en CPS, el servidor recalcula Bq/cm² (no confía en el valor del cliente).
  const fr = frotisDesdeCps({ cps: r.frotisCps ?? null, fondoCps: r.frotisFondoCps, eficienciaPct: r.frotisEficienciaPct, areaCm2: r.frotisAreaCm2 });
  if (fr) r = { ...r, frotisBqCm2: Math.round(fr.bqCm2 * 1000) / 1000, frotisEficienciaPct: fr.eficienciaPct, frotisAreaCm2: fr.areaCm2 };
  const ev = evaluarRecepcion({ nuclido, actividadDeclarada: r.actividadDeclarada, fechaCalibracion: r.fechaCalibracion ?? null, actividadMedida: r.actividadMedida ?? null,
    fechaMedicion: r.fechaMedicion ?? null, limiteAutorizado: r.limiteAutorizado ?? null, integridad: r.integridad, frotisBqCm2: r.frotisBqCm2 ?? null,
    contactoUsvH: r.contactoUsvH ?? null, unMetroUsvH: r.unMetroUsvH ?? null });
  const { rows } = await sql`INSERT INTO mn_ns06_recepciones (fecha_recepcion, proveedor, guia, nuclido, forma, radiofarmaco, unidad, actividad_declarada, fecha_calibracion,
      actividad_medida, fecha_medicion, limite_autorizado, recibido_por, medido_por, integridad, frotis_bq_cm2, contacto_usv_h, un_metro_usv_h, por_ventanilla,
      fuera_zona_controlada, ruta, aceptable, estado, observaciones, created_by, frotis_cps, frotis_fondo_cps, frotis_eficiencia_pct, frotis_area_cm2)
    VALUES (${r.fechaRecepcion}, ${r.proveedor}, ${r.guia ?? null}, ${nuclido}, ${r.forma}, ${r.radiofarmaco ?? null}, ${r.unidad}, ${r.actividadDeclarada}, ${r.fechaCalibracion ?? null},
      ${r.actividadMedida ?? null}, ${r.fechaMedicion ?? null}, ${r.limiteAutorizado ?? null}, ${r.recibidoPor}, ${r.medidoPor ?? null}, ${r.integridad}, ${r.frotisBqCm2 ?? null},
      ${r.contactoUsvH ?? null}, ${r.unMetroUsvH ?? null}, ${r.porVentanilla}, ${r.fueraZonaControlada}, ${r.ruta ?? null}, ${ev.aceptable},
      ${ev.aceptable ? "en_uso" : "rechazado"}, ${r.observaciones ?? null}, ${r.actor ?? null},
      ${fr ? r.frotisCps ?? null : null}, ${fr ? r.frotisFondoCps ?? null : null}, ${fr ? r.frotisEficienciaPct ?? null : null}, ${fr ? r.frotisAreaCm2 ?? null : null}) RETURNING id`;
  return { id: Number(rows[0]!.id), evaluacion: ev };
}

export async function darDeBajaRecepcion(id: number, estado: string, fecha: string, motivo: string | null) {
  await asegurarTablasNs06();
  const { rows } = await sql`UPDATE mn_ns06_recepciones SET estado = ${estado}, fecha_baja = ${fecha}, motivo_baja = ${motivo} WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

export async function listarRecepciones(limite = 200) {
  await asegurarTablasNs06();
  const { rows } = await sql`SELECT *, fecha_recepcion AS fecha_recepcion, fecha_baja::text AS fecha_baja FROM mn_ns06_recepciones ORDER BY fecha_recepcion DESC, id DESC LIMIT ${limite}`;
  return rows;
}

/** Proveedores, radionúclidos y último límite autorizado usado por radionúclido (para precargar el formulario). */
export async function sugerenciasRecepcion() {
  await asegurarTablasNs06();
  const [prov, lim, nuc] = await Promise.all([
    sql`SELECT proveedor, COUNT(*)::int AS n FROM mn_ns06_recepciones GROUP BY 1 ORDER BY 2 DESC LIMIT 12`,
    sql`SELECT DISTINCT ON (nuclido) nuclido, limite_autorizado::float AS limite, unidad FROM mn_ns06_recepciones WHERE limite_autorizado IS NOT NULL ORDER BY nuclido, fecha_recepcion DESC`,
    intento(async () => (await sql`SELECT code FROM radionuclides WHERE coalesce(active, true) ORDER BY sort_order NULLS LAST, code`).rows),
  ]);
  return { proveedores: prov.rows.map((r) => r.proveedor as string), limites: lim.rows, nuclidos: (nuc ?? []).map((r) => normalizarNuclido(r.code)) };
}

export interface ItemInventario { id: number; nuclido: string; forma: string; radiofarmaco: string | null; unidad: string; referencia: number; fechaReferencia: string; actual: number; recibido: string; proveedor: string }

export function inventarioDesde(rows: Record<string, unknown>[], ahora = Date.now()): ItemInventario[] {
  return rows.filter((r) => r.estado === "en_uso").map((r) => {
    const ref = r.actividad_medida != null ? Number(r.actividad_medida) : Number(r.actividad_declarada);
    const fRef = String(r.actividad_medida != null && r.fecha_medicion ? r.fecha_medicion : r.fecha_calibracion ?? r.fecha_recepcion);
    const t = new Date(fRef).getTime();
    return { id: Number(r.id), nuclido: String(r.nuclido), forma: String(r.forma), radiofarmaco: (r.radiofarmaco as string) ?? null, unidad: String(r.unidad),
      referencia: ref, fechaReferencia: new Date(t).toISOString(), actual: decaer(ref, String(r.nuclido), (ahora - t) / 3600000),
      recibido: new Date(String(r.fecha_recepcion)).toISOString(), proveedor: String(r.proveedor) };
  });
}

// ───────────────────────────── Egresos I‑131 ─────────────────────────────

export interface EgresoGuardar {
  fecha: string; pacienteNombre: string; pacienteRun?: string | null; fichaClinica?: string | null; i131Id?: number | null; roomReleaseId?: number | null;
  indicacion?: string | null; fechaAdministracion?: string | null; actividadMci: number; tasaMedidaUsvH: number; distanciaM: number; tasaInicial1mUsvH?: number | null;
  periodoEfectivoH?: number | null; lecturas?: { horas: number; tasa: number }[]; cuidadorDistanciaM: number; cuidadorOcupacion: number; publicoDistanciaM: number;
  publicoOcupacion: number; instruccionesEntregadas: boolean; instrumento?: string | null; responsableOpr: string; medico?: string | null; observaciones?: string | null; actor?: string | null;
}

export async function guardarEgreso(e: EgresoGuardar) {
  await asegurarTablasNs06();
  const r = evaluarEgresoI131({ actividadAdministradaMBq: e.actividadMci * 37, tasaMedidaUsvH: e.tasaMedidaUsvH, distanciaMedicionM: e.distanciaM, tasaInicial1mUsvH: e.tasaInicial1mUsvH,
    periodoEfectivoH: e.periodoEfectivoH, cuidador: { distanciaM: e.cuidadorDistanciaM, ocupacion: e.cuidadorOcupacion }, publico: { distanciaM: e.publicoDistanciaM, ocupacion: e.publicoOcupacion } });
  if (!Number.isFinite(r.cuidador.dosisMsv)) throw new Error("No se pudo calcular la dosis con los datos ingresados.");
  if (r.egresoAutorizable && !e.instruccionesEntregadas) throw new Error("Confirme que se entregaron las instrucciones escritas al paciente (§2.3.2 d‑iv).");
  const { rows } = await sql`INSERT INTO mn_ns06_egresos (fecha, paciente_nombre, paciente_run, ficha_clinica, i131_id, room_release_id, indicacion, fecha_administracion,
      actividad_mci, tasa_medida_usv_h, distancia_m, tasa_inicial_1m_usv_h, periodo_efectivo_h, lecturas, cuidador_distancia_m, cuidador_ocupacion, publico_distancia_m,
      publico_ocupacion, dosis_cuidador_msv, dosis_publico_msv, dias_restriccion_publico, autorizado, instrucciones_entregadas, instrumento, responsable_opr, medico, observaciones, created_by)
    VALUES (${e.fecha}, ${e.pacienteNombre}, ${e.pacienteRun ?? null}, ${e.fichaClinica ?? null}, ${e.i131Id ?? null}, ${e.roomReleaseId ?? null}, ${e.indicacion ?? null},
      ${e.fechaAdministracion ?? null}, ${e.actividadMci}, ${e.tasaMedidaUsvH}, ${e.distanciaM}, ${e.tasaInicial1mUsvH ?? null}, ${e.periodoEfectivoH ?? null},
      ${JSON.stringify(e.lecturas ?? [])}::jsonb, ${e.cuidadorDistanciaM}, ${e.cuidadorOcupacion}, ${e.publicoDistanciaM}, ${e.publicoOcupacion},
      ${Math.round(r.cuidador.dosisMsv * 1000) / 1000}, ${Math.round(r.publico.dosisMsv * 1000) / 1000}, ${r.publico.diasRestriccion}, ${r.egresoAutorizable},
      ${e.instruccionesEntregadas}, ${e.instrumento ?? null}, ${e.responsableOpr}, ${e.medico ?? null}, ${e.observaciones ?? null}, ${e.actor ?? null}) RETURNING id`;
  return { id: Number(rows[0]!.id), resultado: r };
}

export async function listarEgresos(limite = 100) {
  await asegurarTablasNs06();
  const { rows } = await sql`SELECT * FROM mn_ns06_egresos ORDER BY fecha DESC, id DESC LIMIT ${limite}`;
  return rows;
}

/** Terapias I‑131 hospitalizadas recientes y actas de alta, para precargar el cálculo de egreso. */
export async function candidatosEgreso() {
  await asegurarTablasNs06();
  const [adm, actas] = await Promise.all([
    intento(async () => (await sql`SELECT id, admin_date::text AS fecha, paciente_nombre, paciente_run, ficha_clinica, diagnostico, dosis_administrada, sala
      FROM i131_administrations WHERE admin_date >= CURRENT_DATE - INTERVAL '120 days' ORDER BY admin_date DESC, id DESC LIMIT 40`).rows),
    intento(async () => (await sql`SELECT id, release_date::text AS fecha, admission_date::text AS ingreso, paciente_nombre, paciente_run, ficha_clinica,
      actividad_administrada, actividad_medida_liberacion, unidad_actividad, tasa_dosis_medida, detector
      FROM room_release_records ORDER BY release_date DESC NULLS LAST, id DESC LIMIT 40`).rows),
  ]);
  return { administraciones: adm ?? [], actas: actas ?? [] };
}

// ───────────────────────────── Personal y dosis del servicio ─────────────────────────────

export interface PersonaMN { rut: string; nombre: string; cargo: string | null; autorizacionVence: string | null; autorizacionVigente: boolean; capacitacion: string | null }

export async function personalMN(hoy = hoyChile()): Promise<PersonaMN[]> {
  const { rows } = await sql`SELECT rut, name, role, authorization_number, authorization_expiry_date FROM workers
    WHERE service ILIKE '%nuclear%' AND coalesce(status,'active') NOT IN ('inactive','inactivo') ORDER BY name`;
  const ruts = rows.map((r) => limpioRut(r.rut));
  const cap: Record<string, string> = {};
  const t = await intento(async () => (await sql.query(`SELECT regexp_replace(upper(p.rut),'[^0-9K]','','g') AS r, MAX(s.session_date)::text AS f
    FROM training_participants p JOIN training_sessions s ON s.id = p.session_id
    WHERE coalesce(p.attended, true) AND regexp_replace(upper(p.rut),'[^0-9K]','','g') = ANY($1::text[]) GROUP BY 1`, [ruts])).rows);
  for (const r of t ?? []) cap[r.r] = d10(r.f)!;
  return rows.map((r) => {
    const v = typeof r.authorization_expiry_date === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(r.authorization_expiry_date) ? r.authorization_expiry_date.slice(0, 10) : null;
    return { rut: String(r.rut), nombre: String(r.name), cargo: r.role ?? null, autorizacionVence: v, autorizacionVigente: !!(r.authorization_number && v && v >= hoy), capacitacion: cap[limpioRut(r.rut)] ?? null };
  });
}

/**
 * Dosis de 12 meses (últimos 4 trimestres informados) del departamento Medicina Nuclear:
 * cuerpo entero = MAX(dose_body) por trimestre (WORKER_QUARTER_CTE); cristalino = dose_lens;
 * extremidades = dose_skin del dosímetro de anillo (tipo I5).
 */
export async function dosisMN(): Promise<{ periodo: string | null; trabajadores: DosisTrabajador[] }> {
  // Clave = RUT sin dígito verificador: une filas con RUT mal digitado («16.284.816-» y «16.284.816-K»).
  // Por trabajador y trimestre se toma el máximo (las filas C.E./I1 son el mismo dosímetro).
  const { rows } = await sql.query(`WITH base AS (
      SELECT regexp_replace(split_part(worker_rut, '-', 1), '[^0-9]', '', 'g') AS k, worker_rut, worker_name, year, quarter, tipo, departamento,
        coalesce(dose_body, 0) AS b, coalesce(dose_lens, 0) AS l, coalesce(dose_skin, 0) AS s
      FROM dosimetry_quarterly WHERE coalesce(worker_rut, '') <> '' AND year IS NOT NULL AND quarter IS NOT NULL),
    ult AS (SELECT MAX(year * 4 + quarter - 1) AS m FROM base WHERE departamento ILIKE '%nuclear%'),
    mn AS (SELECT DISTINCT k FROM base WHERE departamento ILIKE '%nuclear%' AND (year * 4 + quarter - 1) > (SELECT m FROM ult) - 4),
    tq AS (SELECT k, year, quarter, MAX(b) FILTER (WHERE coalesce(tipo, '') <> 'I5') AS b, MAX(l) FILTER (WHERE coalesce(tipo, '') <> 'I5') AS l,
        MAX(s) FILTER (WHERE tipo = 'I5') AS e, MAX(worker_rut) AS rut, MAX(worker_name) AS nombre
      FROM base WHERE k IN (SELECT k FROM mn) AND (year * 4 + quarter - 1) > (SELECT m FROM ult) - 4 GROUP BY 1, 2, 3)
    SELECT MAX(rut) AS worker_rut, MAX(nombre) AS nombre, SUM(coalesce(b, 0))::float AS cuerpo, SUM(coalesce(l, 0))::float AS cristalino,
      SUM(coalesce(e, 0))::float AS extremidad, COUNT(*)::int AS trimestres, MAX(year::text || '-T' || quarter::text) AS ultimo,
      (SELECT MAX(year::text || '-T' || quarter::text) FROM base WHERE departamento ILIKE '%nuclear%') AS periodo
    FROM tq GROUP BY k ORDER BY cuerpo DESC`);
  return {
    periodo: rows[0]?.periodo ?? null,
    trabajadores: rows.map((r) => ({ rut: String(r.worker_rut), nombre: String(r.nombre ?? r.worker_rut), cuerpo12: Number(r.cuerpo) || 0, cristalino12: Number(r.cristalino) || 0,
      extremidad12: Number(r.extremidad) || 0, trimestres: Number(r.trimestres) || 0, ultimo: r.ultimo ?? null })),
  };
}

// ───────────────────────────── Estado del programa ─────────────────────────────

export interface EstadoReq {
  id: string; estado: EstadoRequisito; detalle: string; auto: boolean; href?: string;
  evidencia?: string | null; fechaRevision?: string | null; vence?: string | null; responsable?: string | null; docs?: number;
}

export interface EstadoNs06 {
  hoy: string;
  alcance: ReturnType<typeof aplicaNs06>;
  requisitos: EstadoReq[];
  porcentaje: number | null;
  verificacion: { diaria: string | null; mensual: string | null; anual: string | null; aptoUltima: boolean | null; bloqueantes: string[]; items: Record<string, EstadoItem>; mediciones: Medicion30[]; fechaMediciones: string | null };
  personal: PersonaMN[];
  dosis: { periodo: string | null; trabajadores: (DosisTrabajador & { semaforo: string })[] } | null;
  inventario: ItemInventario[];
  recepciones30: number;
  egresos: { ultimos90: number; noAutorizados: number; terapias90: number };
}

const RANGO: Record<Frecuencia, number> = { diaria: 0, mensual: 1, anual: 2 };

export async function estadoNs06(): Promise<EstadoNs06> {
  await asegurarTablasNs06();
  const hoy = hoyChile();

  const verifs = (await intento(async () => (await sql`SELECT v.id, v.fecha::text AS fecha, v.frecuencia, v.apto, v.mediciones,
      COALESCE(array_agg(i.item_id) FILTER (WHERE i.estado = 'no_conforme'), '{}') AS nc
    FROM mn_ns06_verificaciones v LEFT JOIN mn_ns06_verificacion_items i ON i.verificacion_id = v.id
    WHERE v.fecha >= CURRENT_DATE - INTERVAL '400 days' GROUP BY v.id ORDER BY v.fecha DESC, v.id DESC`).rows)) ?? [];
  const ultimaDe = (f: Frecuencia) => d10(verifs.find((v) => RANGO[v.frecuencia as Frecuencia] >= RANGO[f])?.fecha) ?? null;
  const ult = verifs[0];
  const bloqueantes = ult && !ult.apto ? (ult.nc as string[]).map((id) => ITEMS_VERIFICACION.find((i) => i.id === id)).filter((i) => i?.bloquea).map((i) => i!.texto) : [];
  const conMed = verifs.find((v) => Array.isArray(v.mediciones) && v.mediciones.length);
  const items = (await intento(ultimoEstadoItems)) ?? {};
  const verificacion = { diaria: ultimaDe("diaria"), mensual: ultimaDe("mensual"), anual: ultimaDe("anual"), aptoUltima: ult ? Boolean(ult.apto) : null, bloqueantes, items,
    mediciones: (conMed?.mediciones ?? []) as Medicion30[], fechaMediciones: conMed ? d10(conMed.fecha) : null };

  const [personal, dosis, recRows, egr, nuclidos, instalacion, act, detectores, contam, pcont, interna, epp, sim, residuos, alta, blindaje, incid, manuales, docs] = await Promise.all([
    intento(() => personalMN(hoy)),
    intento(dosisMN),
    intento(async () => (await sql`SELECT * FROM mn_ns06_recepciones ORDER BY fecha_recepcion DESC LIMIT 400`).rows),
    intento(async () => (await sql`SELECT
        (SELECT COUNT(*)::int FROM mn_ns06_egresos WHERE fecha >= now() - INTERVAL '90 days') AS e90,
        (SELECT COUNT(*)::int FROM mn_ns06_egresos WHERE fecha >= now() - INTERVAL '90 days' AND NOT autorizado) AS nok,
        (SELECT COUNT(*)::int FROM i131_administrations WHERE admin_date >= CURRENT_DATE - INTERVAL '90 days'
           AND NULLIF(regexp_replace(replace(dosis_administrada::text, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric >= 30) AS t90`).rows[0]),
    intento(async () => (await sql`SELECT code FROM radionuclides WHERE coalesce(active, true)`).rows.map((r) => String(r.code))),
    intento(async () => (await sql`SELECT authorization_number, expiry_date::text AS vence, status FROM cchen_installations
      WHERE coalesce(active, true) AND concat_ws(' ', practice, clinical_service, installation_type, description) ILIKE '%nuclear%' ORDER BY expiry_date DESC NULLS LAST LIMIT 1`).rows[0] ?? null),
    intento(async () => (await sql`SELECT MAX(fecha)::text AS ult, COUNT(*) FILTER (WHERE fecha >= CURRENT_DATE - INTERVAL '31 days')::int AS n31
      FROM qc_activimetro_tecdoc_controles WHERE coalesce(activo, true)`).rows[0]),
    intento(async () => (await sql`SELECT i.name, (SELECT MAX(c.expiry_date) FROM calibrations c WHERE c.instrument_id = i.id)::text AS vence
      FROM instruments i WHERE concat_ws(' ', i.service, i.location, i.unit) ILIKE '%nuclear%' AND coalesce(i.status,'') NOT ILIKE '%baja%'`).rows),
    intento(async () => (await sql`SELECT MAX(monitor_date)::text AS ult, COUNT(*) FILTER (WHERE monitor_date >= CURRENT_DATE - INTERVAL '31 days')::int AS n31 FROM contamination_records`).rows[0]),
    intento(async () => (await sql`SELECT MAX(check_date)::text AS ult FROM personal_contamination_checks WHERE coalesce(active, true)`).rows[0]?.ult ?? null),
    intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM internal_dose_records WHERE measurement_date >= CURRENT_DATE - INTERVAL '366 days' AND coalesce(service,'') ILIKE '%nuclear%'`).rows[0]?.c ?? 0)),
    intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM ppe_radiation_items WHERE coalesce(active, true) AND concat_ws(' ', service, location) ILIKE '%nuclear%'`).rows[0]?.c ?? 0)),
    intento(async () => (await sql`SELECT MAX(drill_date)::text AS todos,
        MAX(drill_date) FILTER (WHERE concat_ws(' ', scenario, location, notes, drill_type) ILIKE ANY (ARRAY['%nuclear%','%radiofarm%','%I-131%','%derrame%','%yodo%']))::text AS mn
      FROM emergency_drills WHERE coalesce(active, true)`).rows[0]),
    intento(async () => (await sql`SELECT MAX(coalesce(fecha_medicion_final, fecha_dispensa, created_at::date))::text AS ult, COUNT(*)::int AS n,
        COUNT(*) FILTER (WHERE NOT coalesce(eliminado, false))::int AS bodega FROM residuos_decaimiento WHERE coalesce(activo, true)`).rows[0]),
    intento(async () => (await sql`SELECT MAX(release_date)::text AS ult, COUNT(*)::int AS n FROM room_release_records`).rows[0]),
    intento(async () => Number((await sql`SELECT COUNT(*)::int AS c FROM blindaje_linac_designs WHERE modality = 'mn'`).rows[0]?.c ?? 0)),
    intento(async () => (await sql`SELECT
        (SELECT COUNT(*)::int FROM nm_incidents WHERE coalesce(status,'') NOT IN ('cerrado','closed')) AS abiertos,
        (SELECT COUNT(*)::int FROM nm_incidents WHERE coalesce(notification_status,'') IN ('pendiente','pending','') AND event_date >= CURRENT_DATE - INTERVAL '366 days') AS sin_notificar,
        (SELECT COUNT(*)::int FROM spill_events WHERE event_date >= CURRENT_DATE - INTERVAL '366 days') AS derrames`).rows[0]),
    intento(async () => (await sql`SELECT requisito_id, estado, evidencia, fecha_revision::text AS fecha_revision, responsable FROM mn_ns06_requisitos`).rows),
    intento(async () => (await sql`SELECT owner_id, COUNT(*)::int AS n FROM module_pdfs WHERE module = 'mn-ns06' AND owner_type = 'requisito' GROUP BY 1`).rows),
  ]);

  const inventario = inventarioDesde(recRows ?? []);
  const recepciones30 = (recRows ?? []).filter((r) => Date.now() - new Date(String(r.fecha_recepcion)).getTime() <= 30 * 86400000).length;
  const manual = new Map((manuales ?? []).map((m) => [m.requisito_id as string, m]));
  const nDocs = new Map((docs ?? []).map((x) => [String(x.owner_id), Number(x.n)]));
  const dosisEval = dosis ? { periodo: dosis.periodo, trabajadores: dosis.trabajadores.map((t) => ({ ...t, semaforo: evaluarDosisTrabajador(t).semaforo })) } : null;
  const poe = personal ?? [];
  const nucs = [...new Set([...(nuclidos ?? []), ...(recRows ?? []).map((r) => String(r.nuclido))])];

  const A = (r: Requisito, estado: EstadoRequisito, detalle: string, extra: Partial<EstadoReq> = {}): EstadoReq => ({ id: r.id, auto: true, estado, detalle, href: r.donde?.[0]?.href, ...extra });
  const reciente = (fecha: string | null | undefined, cumpleDias: number, parcialDias: number) => (!fecha ? "no_cumple" : diasEntre(fecha, hoy) <= cumpleDias ? "cumple" : diasEntre(fecha, hoy) <= parcialDias ? "parcial" : "no_cumple") as EstadoRequisito;
  const fcl = (s: string | null | undefined) => (s ? s.slice(0, 10).split("-").reverse().join("-") : "—");

  const evaluarAuto = (r: Requisito): EstadoReq | null => {
    switch (r.auto) {
      case "autorizacion":
        if (!instalacion) return A(r, "no_cumple", "No hay autorización CCHEN de medicina nuclear registrada en Equipos › CCHEN. Regístrela con su PDF para que el sistema avise el vencimiento.");
        return A(r, instalacion.vence && instalacion.vence >= hoy ? "cumple" : "no_cumple", `N° ${instalacion.authorization_number ?? "s/n"} · vence ${fcl(instalacion.vence)}`, { vence: instalacion.vence });
      case "operadores": {
        const op = poe.filter((p) => /tecn[oó]logo|radiofarm|m[eé]dic/i.test(p.cargo ?? "") && p.autorizacionVigente);
        return A(r, op.length >= 2 ? "parcial" : "no_cumple", `${op.length} profesional(es) con autorización vigente. El registro no distingue la autorización especial CCHEN de la de desempeño: confírmelo con la resolución de cada operador.`);
      }
      case "desempeno": {
        if (!poe.length) return A(r, "no_cumple", "No hay trabajadores activos con servicio Medicina Nuclear.");
        const venc = poe.filter((p) => !p.autorizacionVigente);
        return A(r, venc.length === 0 ? "cumple" : venc.length < poe.length ? "parcial" : "no_cumple",
          `${poe.length - venc.length} de ${poe.length} con autorización vigente${venc.length ? ` · sin autorización vigente: ${venc.map((p) => `${p.nombre}${p.autorizacionVence ? ` (venció ${fcl(p.autorizacionVence)})` : ""}`).slice(0, 3).join(", ")}` : ""}`);
      }
      case "capacitacion": {
        if (!poe.length) return A(r, "no_cumple", "Sin personal de Medicina Nuclear.");
        const al = poe.filter((p) => p.capacitacion && diasEntre(p.capacitacion, hoy) <= 366).length;
        return A(r, al === poe.length ? "cumple" : al ? "parcial" : "no_cumple", `${al} de ${poe.length} con asistencia registrada a una capacitación en los últimos 12 meses.`);
      }
      case "dosimetria": {
        if (!dosisEval?.trabajadores.length) return A(r, "no_cumple", "Sin lecturas del departamento Medicina Nuclear en Dosimetría.");
        const per = dosisEval.periodo;
        return A(r, poe.length && dosisEval.trabajadores.length >= poe.length ? "cumple" : "parcial", `Último período informado ${per ?? "—"} · ${dosisEval.trabajadores.length} trabajador(es) con lecturas · ${poe.length} POE activos en Trabajadores. Período de lectura trimestral (≤ 3 meses).`);
      }
      case "limites": {
        if (!dosisEval?.trabajadores.length) return A(r, "sin_evaluar", "Sin lecturas de Medicina Nuclear.");
        const sobre = dosisEval.trabajadores.filter((t) => evaluarDosisTrabajador(t).superaLimite.length);
        const max = dosisEval.trabajadores[0]!;
        return A(r, sobre.length ? "no_cumple" : "cumple", sobre.length ? `${sobre.length} trabajador(es) sobre un límite primario: investigue y aplique §1.3.2.8.` : `Máximo 12 meses: ${max.cuerpo12.toFixed(2)} mSv cuerpo entero (límite ${LIMITES_PRIMARIOS.poe.efectiva}).`);
      }
      case "diseno_dosis": {
        if (!dosisEval?.trabajadores.length) return A(r, "sin_evaluar", "Sin lecturas de Medicina Nuclear.");
        const sobre = dosisEval.trabajadores.filter((t) => evaluarDosisTrabajador(t).superaDiseno.length);
        const maxE = Math.max(...dosisEval.trabajadores.map((t) => t.extremidad12));
        return A(r, sobre.length ? "parcial" : "cumple", sobre.length ? `${sobre.length} trabajador(es) sobre un límite de diseño: la memoria de cálculo o las prácticas deben revisarse.` : `Todos bajo ${LIMITES_DISENO.poe.cuerpo} mSv cuerpo y ${LIMITES_DISENO.poe.extremidad} mSv extremidad (máx. extremidad ${maxE.toFixed(1)} mSv).`);
      }
      case "verif_diaria": case "verif_mensual": case "verif_anual": {
        const f = r.auto.replace("verif_", "") as Frecuencia;
        const u = verificacion[f];
        const ok = verificacionVigente(f, u, hoy);
        return A(r, ok ? (verificacion.aptoUltima === false ? "parcial" : "cumple") : u && f !== "diaria" ? "no_cumple" : u ? "parcial" : "no_cumple",
          u ? `Última verificación ${f}: ${fcl(u)}${ok ? "" : " (vencida)"}` : `Sin verificación ${f} registrada.`, { href: "/nuclear-medicine/ns06/instalacion" });
      }
      case "levantamiento30": {
        if (!verificacion.mediciones.length) return A(r, "no_cumple", "Sin mediciones a 30 cm registradas (se ingresan en la verificación mensual).");
        const ev = verificacion.mediciones.map(evaluarMedicion30);
        const nc = ev.filter((e) => !e.cumple).length;
        const vig = verificacion.fechaMediciones ? diasEntre(verificacion.fechaMediciones, hoy) <= 45 : false;
        return A(r, nc ? "no_cumple" : vig ? "cumple" : "parcial", `${verificacion.mediciones.length} punto(s) medidos el ${fcl(verificacion.fechaMediciones)} · ${nc} sobre el límite de diseño${vig ? "" : " · medición de más de 45 días"}`);
      }
      case "recepcion":
        return A(r, recepciones30 ? "cumple" : (recRows ?? []).length ? "parcial" : "no_cumple", recepciones30 ? `${recepciones30} recepción(es) registradas en 30 días.` : "No hay recepciones de bultos registradas en 30 días.");
      case "inventario": {
        if (!(recRows ?? []).length) return A(r, "no_cumple", "El inventario se arma con las recepciones: aún no hay ninguna.");
        return A(r, "cumple", `${inventario.length} ítem(s) en uso con actividad actual corregida por decaimiento.`);
      }
      case "egreso": {
        const e = egr ?? { e90: 0, nok: 0, t90: 0 };
        if (!e.t90 && !e.e90) return A(r, "sin_evaluar", "Sin terapias I‑131 ≥ 30 mCi en 90 días.");
        return A(r, e.e90 >= e.t90 ? "cumple" : e.e90 ? "parcial" : "no_cumple", `${e.e90} egreso(s) evaluados en 90 días para ${e.t90} terapia(s) ≥ 30 mCi${e.nok ? ` · ${e.nok} no autorizados en primera evaluación` : ""}.`);
      }
      case "residuos":
        if (!residuos?.n) return A(r, "no_cumple", "Sin registros en Residuos radiactivos.");
        return A(r, reciente(residuos.ult, 45, 120), `${residuos.n} registro(s) · ${residuos.bodega} en bodega · último movimiento ${fcl(residuos.ult)}.`);
      case "activimetro":
        if (!act?.ult) return A(r, "no_cumple", "Sin controles del activímetro registrados en el módulo Anexo QA 08.");
        return A(r, act.n31 ? "cumple" : "parcial", `Último control ${fcl(act.ult)} · ${act.n31} en 31 días. La calibración trazable se acredita con el certificado (adjúntelo aquí).`);
      case "detectores": {
        const ds = detectores ?? [];
        if (!ds.length) return A(r, "no_cumple", "No hay detectores asignados a Medicina Nuclear en Instrumentos.");
        const venc = ds.filter((x) => !x.vence || String(x.vence) < hoy);
        return A(r, !venc.length ? "cumple" : venc.length < ds.length ? "parcial" : "no_cumple", `${ds.length - venc.length} de ${ds.length} con calibración vigente${venc.length ? ` · vencidos: ${venc.map((x) => x.name).join(", ")}` : ""}.`);
      }
      case "vigilancia_superficie":
        if (!contam?.ult) return A(r, "no_cumple", "Sin registros de vigilancia de contaminación.");
        return A(r, reciente(contam.ult, 7, 45), `Último registro ${fcl(contam.ult)} · ${contam.n31} en 31 días.`);
      case "contaminacion_personal":
        return A(r, pcont ? reciente(pcont, 7, 45) : "no_cumple", pcont ? `Último control personal ${fcl(pcont)}.` : "Sin controles de manos, pies y vestuario registrados.");
      case "dosimetria_interna":
        return A(r, interna ? "cumple" : "parcial", interna ? `${interna} evaluación(es) de incorporación en 12 meses.` : "Sin evaluaciones de incorporación en 12 meses. Con I‑131 líquido o volátil la evaluación es recomendada (ISO 16637).");
      case "epp":
        return A(r, epp ? "cumple" : "no_cumple", epp ? `${epp} elemento(s) de EPP asignados al servicio.` : "No hay EPP radiológico registrado para Medicina Nuclear.");
      case "simulacro": {
        const mn = d10(sim?.mn), todos = d10(sim?.todos);
        if (mn && diasEntre(mn, hoy) <= 366) return A(r, "cumple", `Simulacro del servicio ${fcl(mn)}.`, { vence: sumarMeses(mn, 12) });
        return A(r, todos && diasEntre(todos, hoy) <= 366 ? "parcial" : "no_cumple", todos ? `Último simulacro del hospital ${fcl(todos)}; ninguno de medicina nuclear en 12 meses.` : "Sin simulacros registrados.");
      }
      case "alta_habitacion":
        return A(r, alta?.n ? "parcial" : "no_cumple", alta?.n ? `${alta.n} acta(s) de alta de habitación con lecturas y detector trazable; última ${fcl(alta.ult)}. Complete con la vigilancia de área.` : "Sin actas de alta de habitación.");
      case "blindaje":
        return A(r, blindaje ? "parcial" : "no_cumple", blindaje ? `${blindaje} diseño(s) de sala MN en Blindaje; adjunte la memoria aprobada por CCHEN.` : "Sin memoria de cálculo de medicina nuclear en Blindaje. Si existe en papel, adjúntela aquí.");
      case "incidentes": {
        const i = incid ?? { abiertos: 0, sin_notificar: 0, derrames: 0 };
        return A(r, i.sin_notificar ? "no_cumple" : "cumple", `${i.abiertos} incidente(s) abiertos · ${i.sin_notificar} sin notificación registrada (12 meses) · ${i.derrames} derrame(s) en 12 meses.`);
      }
      default: return null;
    }
  };

  const requisitos = REQUISITOS.map((r): EstadoReq => {
    const m = manual.get(r.id);
    const docs = nDocs.get(r.id) ?? 0;
    // Una evaluación manual del OPR siempre prevalece sobre la automática.
    if (m) {
      const vence = r.revisionMeses && m.fecha_revision ? sumarMeses(m.fecha_revision, r.revisionMeses) : null;
      const vencido = vence != null && vence < hoy && m.estado !== "no_aplica";
      return { id: r.id, auto: false, href: r.donde?.[0]?.href, estado: vencido ? "no_cumple" : (m.estado as EstadoRequisito), detalle: vencido ? `Revisión vencida el ${fcl(vence)}.` : m.evidencia || "Evaluado por el OPR.",
        evidencia: m.evidencia, fechaRevision: m.fecha_revision, vence, responsable: m.responsable, docs };
    }
    const a = r.auto ? evaluarAuto(r) : null;
    if (a) return { ...a, docs };
    if (r.condicional) return { id: r.id, auto: false, estado: "no_aplica", detalle: r.condicional, docs };
    return { id: r.id, auto: false, href: r.donde?.[0]?.href, estado: "sin_evaluar", detalle: "Pendiente de evaluar por el OPR.", docs };
  });

  return {
    hoy, alcance: aplicaNs06(nucs), requisitos, porcentaje: porcentajeCumplimiento(requisitos.map((r) => r.estado)), verificacion,
    personal: poe, dosis: dosisEval, inventario, recepciones30,
    egresos: { ultimos90: egr?.e90 ?? 0, noAutorizados: egr?.nok ?? 0, terapias90: egr?.t90 ?? 0 },
  };
}
