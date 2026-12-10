/**
 * Persistencia de las curvas de decaimiento medidas (Medicina Nuclear).
 *
 * Una "serie" es una semana de mediciones diarias de un generador o fuente
 * (p. ej. Mo‑99), con su actividad de referencia (certificado de calibración).
 * Cada medición es un punto (fecha y hora, actividad). Los resultados (ajuste,
 * desviaciones) se recalculan al leer, con lib/decaimiento.ts.
 * Tablas nuevas; no se modifica ninguna tabla existente.
 */
import { sql } from "@/lib/db";
import {
  isotopo, tMediaHoras, esUnidadActividad, lunesDe, type UnidadActividad, type Medicion,
} from "@/lib/decaimiento";

let ready: Promise<void> | null = null;

export function ensureDecaimientoTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS mn_decaimiento_series (
          id             SERIAL PRIMARY KEY,
          isotopo        TEXT NOT NULL,
          t_media_h      DOUBLE PRECISION NOT NULL,
          generador      TEXT,
          lote           TEXT,
          equipo         TEXT,
          a0             DOUBLE PRECISION NOT NULL,
          unidad         TEXT NOT NULL DEFAULT 'mCi',
          fecha_ref      TIMESTAMPTZ NOT NULL,
          semana_inicio  DATE NOT NULL,
          tolerancia     DOUBLE PRECISION NOT NULL DEFAULT 5,
          estado         TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','cerrada')),
          notas          TEXT,
          activo         BOOLEAN NOT NULL DEFAULT TRUE,
          creado_por     TEXT,
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS mn_decaimiento_mediciones (
          id          SERIAL PRIMARY KEY,
          serie_id    INTEGER NOT NULL REFERENCES mn_decaimiento_series(id),
          fecha_hora  TIMESTAMPTZ NOT NULL,
          actividad   DOUBLE PRECISION NOT NULL CHECK (actividad > 0),
          nota        TEXT,
          activo      BOOLEAN NOT NULL DEFAULT TRUE,
          creado_por  TEXT,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS mn_decaim_series_idx ON mn_decaimiento_series (semana_inicio) WHERE activo`;
      await sql`CREATE INDEX IF NOT EXISTS mn_decaim_med_idx ON mn_decaimiento_mediciones (serie_id, fecha_hora) WHERE activo`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export interface Serie {
  id: number;
  isotopo: string;
  t_media_h: number;
  generador: string | null;
  lote: string | null;
  equipo: string | null;
  a0: number;
  unidad: UnidadActividad;
  fecha_ref: string;
  semana_inicio: string;
  tolerancia: number;
  estado: "abierta" | "cerrada";
  notas: string | null;
  creado_por: string | null;
  mediciones: (Medicion & { id: number })[];
}

const txt = (v: unknown, max = 200): string | null => {
  const s = v == null ? "" : String(v).trim();
  return s ? s.slice(0, max) : null;
};
const numero = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const isoTs = (v: unknown): string | null => {
  if (v instanceof Date) return v.toISOString();
  const s = txt(v, 40);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};
const isoFecha = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export async function listarSeries(): Promise<Serie[]> {
  const { rows: s } = await sql`SELECT * FROM mn_decaimiento_series WHERE activo ORDER BY semana_inicio DESC, fecha_ref DESC, id DESC LIMIT 1000`;
  if (!s.length) return [];
  const { rows: m } = await sql`
    SELECT m.id, m.serie_id, m.fecha_hora, m.actividad, m.nota
    FROM mn_decaimiento_mediciones m JOIN mn_decaimiento_series s ON s.id = m.serie_id
    WHERE m.activo AND s.activo ORDER BY m.fecha_hora`;
  const porSerie = new Map<number, Serie["mediciones"]>();
  for (const r of m) {
    const l = porSerie.get(Number(r.serie_id)) ?? [];
    l.push({ id: Number(r.id), fecha_hora: isoTs(r.fecha_hora) ?? "", actividad: Number(r.actividad), nota: r.nota ?? null });
    porSerie.set(Number(r.serie_id), l);
  }
  return s.map((r) => ({
    id: Number(r.id),
    isotopo: String(r.isotopo),
    t_media_h: Number(r.t_media_h),
    generador: r.generador ?? null,
    lote: r.lote ?? null,
    equipo: r.equipo ?? null,
    a0: Number(r.a0),
    unidad: (esUnidadActividad(r.unidad) ? r.unidad : "mCi") as UnidadActividad,
    fecha_ref: isoTs(r.fecha_ref) ?? "",
    semana_inicio: isoFecha(r.semana_inicio),
    tolerancia: Number(r.tolerancia),
    estado: r.estado === "cerrada" ? "cerrada" : "abierta",
    notas: r.notas ?? null,
    creado_por: r.creado_por ?? null,
    mediciones: porSerie.get(Number(r.id)) ?? [],
  }));
}

/** Valida y normaliza los datos de una serie. Devuelve un mensaje si hay error. */
export function normalizarSerie(b: Record<string, unknown>) {
  const iso = txt(b.isotopo, 40);
  if (!iso) return "Seleccione el radioisótopo.";
  const conocido = isotopo(iso);
  const tMedia = numero(b.t_media_h) ?? (conocido ? tMediaHoras(conocido) : null);
  if (!(tMedia && tMedia > 0)) return "Ingrese la vida media nominal del isótopo.";
  const a0 = numero(b.a0);
  if (!(a0 && a0 > 0)) return "Ingrese la actividad de referencia (calibración).";
  const unidad = esUnidadActividad(b.unidad) ? b.unidad : null;
  if (!unidad) return "Unidad de actividad no válida.";
  const fechaRef = isoTs(b.fecha_ref);
  if (!fechaRef) return "Ingrese la fecha y hora de la actividad de referencia.";
  const tol = numero(b.tolerancia) ?? 5;
  if (!(tol > 0 && tol <= 50)) return "La tolerancia debe estar entre 0 y 50 %.";
  const semana = txt(b.semana_inicio, 10);
  return {
    isotopo: iso,
    t_media_h: tMedia,
    generador: txt(b.generador),
    lote: txt(b.lote),
    equipo: txt(b.equipo),
    a0,
    unidad,
    fecha_ref: fechaRef,
    semana_inicio: semana && /^\d{4}-\d{2}-\d{2}$/.test(semana) ? semana : lunesDe(fechaRef),
    tolerancia: tol,
    estado: b.estado === "cerrada" ? "cerrada" : "abierta",
    notas: txt(b.notas, 2000),
  } as const;
}

export async function guardarSerie(id: number | null, b: Record<string, unknown>, quien: string | null): Promise<number | string> {
  const n = normalizarSerie(b);
  if (typeof n === "string") return n;
  if (id) {
    const { rows } = await sql`
      UPDATE mn_decaimiento_series SET isotopo=${n.isotopo}, t_media_h=${n.t_media_h}, generador=${n.generador}, lote=${n.lote},
        equipo=${n.equipo}, a0=${n.a0}, unidad=${n.unidad}, fecha_ref=${n.fecha_ref}, semana_inicio=${n.semana_inicio},
        tolerancia=${n.tolerancia}, estado=${n.estado}, notas=${n.notas}, updated_at=now()
      WHERE id=${id} AND activo RETURNING id`;
    return rows[0] ? Number(rows[0]!.id) : "La serie no existe.";
  }
  const { rows } = await sql`
    INSERT INTO mn_decaimiento_series (isotopo, t_media_h, generador, lote, equipo, a0, unidad, fecha_ref, semana_inicio, tolerancia, estado, notas, creado_por)
    VALUES (${n.isotopo}, ${n.t_media_h}, ${n.generador}, ${n.lote}, ${n.equipo}, ${n.a0}, ${n.unidad}, ${n.fecha_ref}, ${n.semana_inicio}, ${n.tolerancia}, ${n.estado}, ${n.notas}, ${quien})
    RETURNING id`;
  return Number(rows[0]!.id);
}

export async function agregarMedicion(serieId: number, b: Record<string, unknown>, quien: string | null): Promise<number | string> {
  const fecha = isoTs(b.fecha_hora);
  if (!fecha) return "Ingrese la fecha y hora de la medición.";
  const act = numero(b.actividad);
  if (!(act && act > 0)) return "Ingrese una actividad medida mayor que cero.";
  const { rows: s } = await sql`SELECT estado FROM mn_decaimiento_series WHERE id=${serieId} AND activo`;
  if (!s[0]) return "La serie no existe.";
  if (s[0].estado === "cerrada") return "La semana está cerrada. Reábrala para agregar mediciones.";
  const { rows } = await sql`
    INSERT INTO mn_decaimiento_mediciones (serie_id, fecha_hora, actividad, nota, creado_por)
    VALUES (${serieId}, ${fecha}, ${act}, ${txt(b.nota, 500)}, ${quien}) RETURNING id`;
  return Number(rows[0]!.id);
}

/** Las eliminaciones son lógicas (activo = false): el registro queda trazable. */
export async function eliminarMedicion(id: number): Promise<void> {
  await sql`UPDATE mn_decaimiento_mediciones SET activo = FALSE WHERE id = ${id}`;
}

export async function eliminarSerie(id: number): Promise<void> {
  await sql`UPDATE mn_decaimiento_series SET activo = FALSE, updated_at = now() WHERE id = ${id}`;
}
