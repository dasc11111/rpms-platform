/**
 * Persistencia del registro de residuos por decaimiento (tabla nueva,
 * independiente de las tablas de residuos existentes, que no se modifican).
 */
import { sql } from "@/lib/db";
import {
  calcularDecaimiento, parametrosPorTipo, tipoInfo, bqPorCm2,
  type TipoResiduo, type ParametrosCalculo, TIPOS,
} from "@/lib/residuos-decaimiento";

let ready: Promise<void> | null = null;

export function ensureResiduosTable(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS residuos_decaimiento (
          id                 SERIAL PRIMARY KEY,
          tipo               TEXT NOT NULL,
          radionuclido       TEXT NOT NULL,
          n_etiqueta         INTEGER NOT NULL,
          n_lote             TEXT,
          fecha_dispensa     DATE NOT NULL,
          cps_medida         NUMERIC(14,3),
          cps_fondo          NUMERIC(14,3),
          usv_medida         NUMERIC(14,4),
          bq_cm2             NUMERIC(16,4),
          eficiencia_pct     NUMERIC(6,2) NOT NULL DEFAULT 15,
          area_cm2           NUMERIC(8,2) NOT NULL DEFAULT 15,
          limite_bq_cm2      NUMERIC(10,4) NOT NULL DEFAULT 0.4,
          lambda_dia         NUMERIC(12,6) NOT NULL,
          dias_decaimiento   NUMERIC(10,3) NOT NULL,
          metodo_calculo     TEXT NOT NULL,
          fecha_eliminacion  DATE NOT NULL,
          ubicacion          TEXT,
          observaciones      TEXT,
          eliminado          BOOLEAN NOT NULL DEFAULT FALSE,
          fecha_medicion_final DATE,
          cps_final          NUMERIC(14,3),
          fondo_final        NUMERIC(14,3),
          usv_final          NUMERIC(14,4),
          bq_cm2_final       NUMERIC(16,4),
          firma_opr          TEXT,
          origen             TEXT NOT NULL DEFAULT 'app',
          activo             BOOLEAN NOT NULL DEFAULT TRUE,
          creado_por         TEXT,
          created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS residuos_decaimiento_etiqueta_uq ON residuos_decaimiento (n_etiqueta) WHERE activo`;
      await sql`CREATE INDEX IF NOT EXISTS residuos_decaimiento_fecha_idx ON residuos_decaimiento (fecha_eliminacion)`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

function n(v: unknown): number | null {
  if (v == null || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function fecha(v: unknown): string | null {
  const s = String(v ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export interface EntradaResiduo {
  tipo: TipoResiduo;
  n_etiqueta: number;
  n_lote: string | null;
  fecha_dispensa: string;
  cps_medida: number | null;
  cps_fondo: number | null;
  usv_medida: number | null;
  params: ParametrosCalculo;
  ubicacion: string | null;
  observaciones: string | null;
}

/** Valida y normaliza un cuerpo JSON; devuelve un mensaje de error si falta algo. */
export function normalizarEntrada(body: Record<string, unknown>): EntradaResiduo | string {
  const tipo = String(body.tipo ?? "") as TipoResiduo;
  if (!TIPOS.some((t) => t.id === tipo)) return "Selecciona el tipo de residuo.";
  const etiqueta = n(body.n_etiqueta);
  if (etiqueta == null || !Number.isInteger(etiqueta) || etiqueta <= 0) return "Ingresa un N° de etiqueta válido.";
  const fd = fecha(body.fecha_dispensa);
  if (!fd) return "Ingresa la fecha de dispensa.";
  const base = parametrosPorTipo(tipo);
  const params: ParametrosCalculo = {
    eficienciaPct: n(body.eficiencia_pct) ?? base.eficienciaPct,
    areaCm2: n(body.area_cm2) ?? base.areaCm2,
    limiteBqCm2: n(body.limite_bq_cm2) ?? base.limiteBqCm2,
    lambdaDia: base.lambdaDia,
    diasReferencia: base.diasReferencia,
  };
  if (!(params.eficienciaPct > 0 && params.eficienciaPct <= 100)) return "La eficiencia debe estar entre 0 y 100 %.";
  if (!(params.areaCm2 > 0)) return "El área de la sonda debe ser mayor que 0.";
  if (!(params.limiteBqCm2 > 0)) return "El límite de dispensa debe ser mayor que 0.";
  const cps = n(body.cps_medida);
  const fondo = n(body.cps_fondo);
  if ((cps == null) !== (fondo == null)) return "Ingresa CPS medida y CPS de fondo, o deja ambas vacías.";
  const lote = String(body.n_lote ?? "").trim();
  return {
    tipo,
    n_etiqueta: etiqueta,
    n_lote: lote || null,
    fecha_dispensa: fd,
    cps_medida: cps,
    cps_fondo: fondo,
    usv_medida: n(body.usv_medida),
    params,
    ubicacion: String(body.ubicacion ?? "").trim() || null,
    observaciones: String(body.observaciones ?? "").trim() || null,
  };
}

export async function insertarResiduo(e: EntradaResiduo, extra: {
  creado_por: string | null;
  origen?: string;
  eliminado?: boolean;
  cps_final?: number | null;
  fondo_final?: number | null;
  usv_final?: number | null;
  firma_opr?: string | null;
}) {
  const r = calcularDecaimiento({ fechaDispensa: e.fecha_dispensa, cps: e.cps_medida, fondo: e.cps_fondo, params: e.params });
  const bqFinal = bqPorCm2(extra.cps_final ?? null, extra.fondo_final ?? null, e.params.eficienciaPct, e.params.areaCm2);
  const { rows } = await sql`
    INSERT INTO residuos_decaimiento (
      tipo, radionuclido, n_etiqueta, n_lote, fecha_dispensa,
      cps_medida, cps_fondo, usv_medida, bq_cm2,
      eficiencia_pct, area_cm2, limite_bq_cm2, lambda_dia,
      dias_decaimiento, metodo_calculo, fecha_eliminacion,
      ubicacion, observaciones, eliminado, cps_final, fondo_final, usv_final, bq_cm2_final,
      firma_opr, origen, creado_por
    ) VALUES (
      ${e.tipo}, ${tipoInfo(e.tipo).nuclido}, ${e.n_etiqueta}, ${e.n_lote}, ${e.fecha_dispensa},
      ${e.cps_medida}, ${e.cps_fondo}, ${e.usv_medida}, ${r.bqCm2},
      ${e.params.eficienciaPct}, ${e.params.areaCm2}, ${e.params.limiteBqCm2}, ${e.params.lambdaDia},
      ${r.dias}, ${r.metodo}, ${r.fechaEliminacion},
      ${e.ubicacion}, ${e.observaciones}, ${extra.eliminado ?? false},
      ${extra.cps_final ?? null}, ${extra.fondo_final ?? null}, ${extra.usv_final ?? null}, ${bqFinal},
      ${extra.firma_opr ?? null}, ${extra.origen ?? "app"}, ${extra.creado_por}
    )
    RETURNING *
  `;
  return rows[0];
}

/** Las fechas se devuelven como texto YYYY-MM-DD para evitar desfases de zona horaria. */
export async function listarResiduos(id?: number) {
  const { rows } = id == null
    ? await sql`
      SELECT id, tipo, radionuclido, n_etiqueta, n_lote, fecha_dispensa::text AS fecha_dispensa,
        cps_medida::float8 AS cps_medida, cps_fondo::float8 AS cps_fondo, usv_medida::float8 AS usv_medida,
        bq_cm2::float8 AS bq_cm2, eficiencia_pct::float8 AS eficiencia_pct, area_cm2::float8 AS area_cm2,
        limite_bq_cm2::float8 AS limite_bq_cm2, lambda_dia::float8 AS lambda_dia,
        dias_decaimiento::float8 AS dias_decaimiento, metodo_calculo, fecha_eliminacion::text AS fecha_eliminacion,
        ubicacion, observaciones, eliminado, fecha_medicion_final::text AS fecha_medicion_final,
        cps_final::float8 AS cps_final, fondo_final::float8 AS fondo_final, usv_final::float8 AS usv_final,
        bq_cm2_final::float8 AS bq_cm2_final, firma_opr, origen, creado_por, created_at
      FROM residuos_decaimiento WHERE activo ORDER BY n_etiqueta DESC, id DESC`
    : await sql`
      SELECT id, tipo, radionuclido, n_etiqueta, n_lote, fecha_dispensa::text AS fecha_dispensa,
        cps_medida::float8 AS cps_medida, cps_fondo::float8 AS cps_fondo, usv_medida::float8 AS usv_medida,
        bq_cm2::float8 AS bq_cm2, eficiencia_pct::float8 AS eficiencia_pct, area_cm2::float8 AS area_cm2,
        limite_bq_cm2::float8 AS limite_bq_cm2, lambda_dia::float8 AS lambda_dia,
        dias_decaimiento::float8 AS dias_decaimiento, metodo_calculo, fecha_eliminacion::text AS fecha_eliminacion,
        ubicacion, observaciones, eliminado, fecha_medicion_final::text AS fecha_medicion_final,
        cps_final::float8 AS cps_final, fondo_final::float8 AS fondo_final, usv_final::float8 AS usv_final,
        bq_cm2_final::float8 AS bq_cm2_final, firma_opr, origen, creado_por, created_at
      FROM residuos_decaimiento WHERE activo AND id = ${id}`;
  return rows;
}
