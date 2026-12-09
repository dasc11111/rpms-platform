/**
 * Persistencia del control de calidad del activímetro (TECDOC‑602 / Anexo QA 08).
 * Tablas nuevas e independientes; las tablas qc_activimetro_* anteriores no se
 * modifican ni se borran.
 */
import { sql } from "@/lib/db";
import {
  calcularPrecision, calcularLinealidad, calcularGeometria, calcularFondo, variacionFondo,
  num, normalizarUnidad, type TipoControl, type Resultado, type EntradaPrecision, type EntradaLinealidad,
  type EntradaGeometria, type UnidadTiempo, UNIDADES_TIEMPO,
} from "@/lib/activimetro-tecdoc";

let ready: Promise<void> | null = null;

export function ensureActivimetroTecdocTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS qc_activimetro_tecdoc_equipos (
          id                  SERIAL PRIMARY KEY,
          tipo                TEXT NOT NULL DEFAULT 'Calibrador de dosis (cámara de pozo)',
          marca               TEXT,
          modelo              TEXT,
          serie               TEXT,
          institucion         TEXT,
          servicio            TEXT NOT NULL DEFAULT 'Medicina Nuclear',
          fisico_medico       TEXT,
          ultima_calibracion  DATE,
          proxima_calibracion DATE,
          observaciones       TEXT,
          activo              BOOLEAN NOT NULL DEFAULT TRUE,
          created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS qc_activimetro_tecdoc_controles (
          id              SERIAL PRIMARY KEY,
          equipo_id       INTEGER REFERENCES qc_activimetro_tecdoc_equipos(id),
          tipo            TEXT NOT NULL CHECK (tipo IN ('precision','linealidad','fondo','geometria')),
          fecha           DATE NOT NULL,
          responsable     TEXT,
          entrada         JSONB NOT NULL,
          resultado       JSONB,
          estado          TEXT NOT NULL,
          valor_principal NUMERIC(14,6),
          exactitud       NUMERIC(14,6),
          observaciones   TEXT,
          origen          TEXT NOT NULL DEFAULT 'app',
          activo          BOOLEAN NOT NULL DEFAULT TRUE,
          creado_por      TEXT,
          created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS qc_activ_tecdoc_ctrl_idx ON qc_activimetro_tecdoc_controles (equipo_id, tipo, fecha) WHERE activo`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export interface Equipo {
  id: number; tipo: string; marca: string | null; modelo: string | null; serie: string | null;
  institucion: string | null; servicio: string; fisico_medico: string | null;
  ultima_calibracion: string | null; proxima_calibracion: string | null; observaciones: string | null;
}

export interface Control {
  id: number; equipo_id: number | null; tipo: TipoControl; fecha: string; responsable: string | null;
  entrada: Record<string, unknown>; resultado: Record<string, unknown> | null; estado: Resultado;
  valor_principal: number | null; exactitud: number | null; observaciones: string | null; origen: string;
  created_at: string;
}

const iso = (v: unknown): string | null => {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const txt = (v: unknown): string | null => {
  const s = v == null ? "" : String(v).trim();
  return s ? s.slice(0, 500) : null;
};

function filaEquipo(r: Record<string, unknown>): Equipo {
  return {
    id: Number(r.id), tipo: String(r.tipo ?? ""), marca: txt(r.marca), modelo: txt(r.modelo), serie: txt(r.serie),
    institucion: txt(r.institucion), servicio: String(r.servicio ?? "Medicina Nuclear"), fisico_medico: txt(r.fisico_medico),
    ultima_calibracion: iso(r.ultima_calibracion), proxima_calibracion: iso(r.proxima_calibracion), observaciones: txt(r.observaciones),
  };
}

function filaControl(r: Record<string, unknown>): Control {
  return {
    id: Number(r.id), equipo_id: r.equipo_id == null ? null : Number(r.equipo_id), tipo: r.tipo as TipoControl,
    fecha: iso(r.fecha)!, responsable: txt(r.responsable), entrada: (r.entrada ?? {}) as Record<string, unknown>,
    resultado: (r.resultado ?? null) as Record<string, unknown> | null, estado: r.estado as Resultado,
    valor_principal: num(r.valor_principal), exactitud: num(r.exactitud), observaciones: txt(r.observaciones),
    origen: String(r.origen ?? "app"), created_at: String(r.created_at ?? ""),
  };
}

export async function listarEquipos(): Promise<Equipo[]> {
  const { rows } = await sql`SELECT * FROM qc_activimetro_tecdoc_equipos WHERE activo ORDER BY id`;
  return rows.map(filaEquipo);
}

export async function listarControles(): Promise<Control[]> {
  const { rows } = await sql`SELECT * FROM qc_activimetro_tecdoc_controles WHERE activo ORDER BY fecha DESC, id DESC LIMIT 5000`;
  return rows.map(filaControl);
}

export function normalizarEquipo(b: Record<string, unknown>) {
  return {
    tipo: txt(b.tipo) ?? "Calibrador de dosis (cámara de pozo)",
    marca: txt(b.marca), modelo: txt(b.modelo), serie: txt(b.serie), institucion: txt(b.institucion),
    servicio: txt(b.servicio) ?? "Medicina Nuclear", fisico_medico: txt(b.fisico_medico),
    ultima_calibracion: iso(b.ultima_calibracion), proxima_calibracion: iso(b.proxima_calibracion), observaciones: txt(b.observaciones),
  };
}

export async function guardarEquipo(id: number | null, b: Record<string, unknown>): Promise<Equipo> {
  const e = normalizarEquipo(b);
  if (id) {
    const { rows } = await sql`
      UPDATE qc_activimetro_tecdoc_equipos SET tipo=${e.tipo}, marca=${e.marca}, modelo=${e.modelo}, serie=${e.serie},
        institucion=${e.institucion}, servicio=${e.servicio}, fisico_medico=${e.fisico_medico},
        ultima_calibracion=${e.ultima_calibracion}, proxima_calibracion=${e.proxima_calibracion}, observaciones=${e.observaciones}, updated_at=now()
      WHERE id=${id} AND activo RETURNING *`;
    if (!rows[0]) throw new Error("Equipo no encontrado.");
    return filaEquipo(rows[0]);
  }
  // Un equipo no se duplica: misma marca + N° de serie → se actualiza el existente.
  if (e.serie) {
    const { rows: ex } = await sql`SELECT id FROM qc_activimetro_tecdoc_equipos WHERE activo AND lower(serie)=lower(${e.serie}) AND lower(coalesce(marca,''))=lower(${e.marca ?? ""}) LIMIT 1`;
    if (ex[0]) return guardarEquipo(Number(ex[0].id), b);
  }
  const { rows } = await sql`
    INSERT INTO qc_activimetro_tecdoc_equipos (tipo, marca, modelo, serie, institucion, servicio, fisico_medico, ultima_calibracion, proxima_calibracion, observaciones)
    VALUES (${e.tipo}, ${e.marca}, ${e.modelo}, ${e.serie}, ${e.institucion}, ${e.servicio}, ${e.fisico_medico}, ${e.ultima_calibracion}, ${e.proxima_calibracion}, ${e.observaciones})
    RETURNING *`;
  return filaEquipo(rows[0]!);
}

/* ───────────── Normalización de entradas y cálculo en el servidor ───────────── */

const TIPOS: TipoControl[] = ["precision", "linealidad", "fondo", "geometria"];
const unidadT = (v: unknown): UnidadTiempo => (UNIDADES_TIEMPO.includes(v as UnidadTiempo) ? (v as UnidadTiempo) : String(v).toLowerCase().startsWith("a") ? "años" : String(v).toLowerCase().startsWith("h") ? "horas" : String(v).toLowerCase().startsWith("m") ? "minutos" : "días");
const filas = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]).slice(0, 60) : []);

export interface ControlNormalizado {
  tipo: TipoControl; fecha: string; responsable: string | null; observaciones: string | null;
  entrada: Record<string, unknown>; resultado: Record<string, unknown>; estado: Resultado;
  valor_principal: number | null; exactitud: number | null;
}

/** Valida y recalcula un control. `baseFondo` = línea base vigente para el fondo. */
export function normalizarControl(b: Record<string, unknown>, baseFondo: number | null = null): ControlNormalizado | string {
  const tipo = b.tipo as TipoControl;
  if (!TIPOS.includes(tipo)) return "Tipo de control no válido.";
  const fecha = iso(b.fecha);
  if (!fecha) return "Indique la fecha del control.";
  const e = (b.entrada ?? {}) as Record<string, unknown>;
  const base = { tipo, fecha, responsable: txt(b.responsable), observaciones: txt(b.observaciones) };

  if (tipo === "precision") {
    const entrada: EntradaPrecision = {
      radionuclido: txt(e.radionuclido) ?? "Cs-137", certificado: txt(e.certificado) ?? undefined,
      actividad_cert: num(e.actividad_cert), unidad_cert: normalizarUnidad(e.unidad_cert) ?? "µCi",
      fecha_cert: iso(e.fecha_cert) ?? "", vida_media: num(e.vida_media), unidad_vida_media: unidadT(e.unidad_vida_media),
      fecha_medicion: fecha, fondo: num(e.fondo), unidad_lectura: normalizarUnidad(e.unidad_lectura) ?? "µCi",
      lecturas: filas(e.lecturas).map((l) => ({ hora: txt(l.hora) ?? undefined, valor: num(l.valor) })).filter((l) => l.valor != null),
    };
    if (entrada.lecturas.length < 2) return "Ingrese al menos 2 lecturas (la planilla usa n = 10).";
    const r = calcularPrecision(entrada);
    return { ...base, entrada: entrada as unknown as Record<string, unknown>, resultado: r as unknown as Record<string, unknown>, estado: r.resultado, valor_principal: r.maxPrecision, exactitud: r.exactitud };
  }
  if (tipo === "linealidad") {
    const entrada: EntradaLinealidad = {
      radionuclido: txt(e.radionuclido) ?? "Tc-99m", vida_media_h: num(e.vida_media_h), actividad_inicial: num(e.actividad_inicial),
      unidad: normalizarUnidad(e.unidad) ?? "mCi", inicio: txt(e.inicio) ?? "", fondo: num(e.fondo),
      lecturas: filas(e.lecturas).map((l) => ({ fecha: txt(l.fecha) ?? "", valor: num(l.valor) })).filter((l) => l.fecha && l.valor != null),
    };
    if (!entrada.inicio || entrada.actividad_inicial == null || !entrada.vida_media_h) return "Complete A0, la fecha/hora de inicio y la vida media.";
    if (entrada.lecturas.length < 2) return "Ingrese al menos 2 lecturas seriadas (recomendado 8‑10 durante 48‑72 h).";
    const r = calcularLinealidad(entrada);
    return { ...base, entrada: entrada as unknown as Record<string, unknown>, resultado: r as unknown as Record<string, unknown>, estado: r.resultado, valor_principal: r.maxDesviacion, exactitud: null };
  }
  if (tipo === "geometria") {
    const entrada: EntradaGeometria = {
      radionuclido: txt(e.radionuclido) ?? "Tc-99m", actividad_nominal: num(e.actividad_nominal), unidad: normalizarUnidad(e.unidad) ?? "mCi",
      contenedor: txt(e.contenedor) ?? undefined,
      lecturas: filas(e.lecturas).map((l) => ({ volumen: num(l.volumen), valor: num(l.valor) })).filter((l) => l.valor != null),
    };
    if (entrada.lecturas.length < 2) return "Ingrese la lectura de referencia y al menos otro volumen.";
    const r = calcularGeometria(entrada);
    return { ...base, entrada: entrada as unknown as Record<string, unknown>, resultado: r as unknown as Record<string, unknown>, estado: r.resultado, valor_principal: r.maxDesviacion, exactitud: null };
  }
  // fondo: una lectura semanal
  const lectura = num(e.lectura);
  if (lectura == null || lectura < 0) return "Ingrese la lectura de fondo.";
  const entrada = { lectura, unidad: txt(e.unidad) ?? "µCi" };
  const v = variacionFondo(lectura, baseFondo);
  return { ...base, entrada, resultado: { lineaBase: baseFondo, ...v }, estado: v.estado === "PENDIENTE" ? "DENTRO" : v.estado, valor_principal: v.variacion, exactitud: null };
}

/** Línea base del fondo del equipo (promedio de sus primeras 4 lecturas). */
export async function lineaBaseFondo(equipoId: number | null, extra?: { fecha: string; lectura: number }): Promise<number | null> {
  const { rows } = await sql`
    SELECT id, fecha, entrada FROM qc_activimetro_tecdoc_controles
    WHERE activo AND tipo='fondo' AND equipo_id IS NOT DISTINCT FROM ${equipoId}
    ORDER BY fecha, id LIMIT 4`;
  const lecturas = rows.map((r) => ({ id: Number(r.id), fecha: iso(r.fecha)!, lectura: num((r.entrada as Record<string, unknown>)?.lectura) ?? 0 }));
  if (extra && lecturas.length < 4) lecturas.push({ id: 1e9, ...extra });
  return calcularFondo(lecturas).lineaBase;
}

export async function insertarControl(equipoId: number | null, c: ControlNormalizado, meta: { creado_por: string | null; origen?: string }): Promise<Control> {
  const { rows } = await sql`
    INSERT INTO qc_activimetro_tecdoc_controles (equipo_id, tipo, fecha, responsable, entrada, resultado, estado, valor_principal, exactitud, observaciones, origen, creado_por)
    VALUES (${equipoId}, ${c.tipo}, ${c.fecha}, ${c.responsable}, ${JSON.stringify(c.entrada)}::jsonb, ${JSON.stringify(c.resultado)}::jsonb,
            ${c.estado}, ${c.valor_principal}, ${c.exactitud}, ${c.observaciones}, ${meta.origen ?? "app"}, ${meta.creado_por})
    RETURNING *`;
  return filaControl(rows[0]!);
}

export async function actualizarControl(id: number, c: ControlNormalizado): Promise<Control | null> {
  const { rows } = await sql`
    UPDATE qc_activimetro_tecdoc_controles SET fecha=${c.fecha}, responsable=${c.responsable}, entrada=${JSON.stringify(c.entrada)}::jsonb,
      resultado=${JSON.stringify(c.resultado)}::jsonb, estado=${c.estado}, valor_principal=${c.valor_principal}, exactitud=${c.exactitud},
      observaciones=${c.observaciones}, updated_at=now()
    WHERE id=${id} AND activo RETURNING *`;
  return rows[0] ? filaControl(rows[0]) : null;
}

/** Huella para no duplicar un control al importar la planilla dos veces. */
export function huella(tipo: string, fecha: string, entrada: Record<string, unknown>): string {
  const l = Array.isArray(entrada.lecturas) ? (entrada.lecturas as Record<string, unknown>[]).map((x) => `${x.valor ?? ""}`).join("|") : `${entrada.lectura ?? ""}`;
  return `${tipo}|${fecha}|${l}`;
}

/** Resumen para el Panel MN y el Panel de Desempeño PR. */
export async function resumenActivimetro(): Promise<{
  ultimo: Record<TipoControl, { fecha: string; estado: Resultado } | null>;
  noConformes12m: number; total12m: number; equipo: Equipo | null;
}> {
  await ensureActivimetroTecdocTables();
  const { rows } = await sql`
    SELECT DISTINCT ON (tipo) tipo, fecha, estado FROM qc_activimetro_tecdoc_controles WHERE activo ORDER BY tipo, fecha DESC, id DESC`;
  const ultimo = { precision: null, linealidad: null, fondo: null, geometria: null } as Record<TipoControl, { fecha: string; estado: Resultado } | null>;
  for (const r of rows) ultimo[r.tipo as TipoControl] = { fecha: iso(r.fecha)!, estado: r.estado as Resultado };
  const { rows: t } = await sql`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE estado IN ('NO PASO','INVESTIGAR'))::int AS malos
    FROM qc_activimetro_tecdoc_controles WHERE activo AND fecha >= CURRENT_DATE - INTERVAL '12 months'`;
  const eq = await listarEquipos();
  return { ultimo, total12m: Number(t[0]?.total ?? 0), noConformes12m: Number(t[0]?.malos ?? 0), equipo: eq[0] ?? null };
}
