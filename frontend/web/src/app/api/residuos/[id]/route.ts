/**
 * Registro de residuos por decaimiento — edición, eliminación (dispensa) y baja.
 * PATCH { accion: "editar", ...campos }         → recalcula fecha de eliminación
 * PATCH { accion: "eliminar", fecha_medicion_final, cps_final, fondo_final, usv_final, firma_opr }
 * PATCH { accion: "reabrir" }                   → vuelve a "pendiente"
 * DELETE                                        → baja lógica (no borra datos)
 */
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureResiduosTable, normalizarEntrada, listarResiduos } from "@/lib/residuos-db";
import { bqPorCm2, calcularDecaimiento, tipoInfo, hoyIso } from "@/lib/residuos-decaimiento";

export const dynamic = "force-dynamic";

function n(v: unknown): number | null {
  if (v == null || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureResiduosTable();
    const id = Number((await params).id);
    const body = (await req.json()) as Record<string, unknown>;
    const act = await listarResiduos(id);
    if (!act.length) return NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
    const cur = act[0]!;

    if (body.accion === "eliminar") {
      const cps = n(body.cps_final), fondo = n(body.fondo_final);
      if (cps == null || fondo == null) return NextResponse.json({ error: "Ingresa CPS medida y CPS de fondo de la medición final." }, { status: 400 });
      const firma = String(body.firma_opr ?? "").trim();
      if (!firma) return NextResponse.json({ error: "Ingresa la firma (iniciales) del OPR." }, { status: 400 });
      const bq = bqPorCm2(cps, fondo, Number(cur.eficiencia_pct), Number(cur.area_cm2));
      const limite = Number(cur.limite_bq_cm2);
      if (bq != null && bq > limite) {
        return NextResponse.json({
          error: `La medición final (${bq.toFixed(2)} Bq/cm²) supera el límite de ${limite} Bq/cm². El residuo debe seguir en decaimiento.`,
          bq_cm2_final: bq,
        }, { status: 422 });
      }
      const fm = String(body.fecha_medicion_final ?? "").slice(0, 10) || hoyIso();
      await sql`
        UPDATE residuos_decaimiento SET
          eliminado = TRUE, fecha_medicion_final = ${fm}, cps_final = ${cps}, fondo_final = ${fondo},
          usv_final = ${n(body.usv_final)}, bq_cm2_final = ${bq}, firma_opr = ${firma}, updated_at = now()
        WHERE id = ${id}`;
      const [registro] = await listarResiduos(id);
      return NextResponse.json({ registro });
    }

    if (body.accion === "reabrir") {
      await sql`UPDATE residuos_decaimiento SET eliminado = FALSE, updated_at = now() WHERE id = ${id}`;
      const [registro] = await listarResiduos(id);
      return NextResponse.json({ registro });
    }

    const e = normalizarEntrada({ ...cur, ...body });
    if (typeof e === "string") return NextResponse.json({ error: e }, { status: 400 });
    if (e.n_etiqueta !== Number(cur.n_etiqueta)) {
      const { rows: dup } = await sql`SELECT id FROM residuos_decaimiento WHERE activo AND n_etiqueta = ${e.n_etiqueta} AND id <> ${id} LIMIT 1`;
      if (dup.length) return NextResponse.json({ error: `La etiqueta N° ${e.n_etiqueta} ya está registrada.` }, { status: 409 });
    }
    const r = calcularDecaimiento({ fechaDispensa: e.fecha_dispensa, cps: e.cps_medida, fondo: e.cps_fondo, params: e.params });
    await sql`
      UPDATE residuos_decaimiento SET
        tipo = ${e.tipo}, radionuclido = ${tipoInfo(e.tipo).nuclido}, n_etiqueta = ${e.n_etiqueta}, n_lote = ${e.n_lote},
        fecha_dispensa = ${e.fecha_dispensa}, cps_medida = ${e.cps_medida}, cps_fondo = ${e.cps_fondo}, usv_medida = ${e.usv_medida},
        bq_cm2 = ${r.bqCm2}, eficiencia_pct = ${e.params.eficienciaPct}, area_cm2 = ${e.params.areaCm2},
        limite_bq_cm2 = ${e.params.limiteBqCm2}, lambda_dia = ${e.params.lambdaDia},
        dias_decaimiento = ${r.dias}, metodo_calculo = ${r.metodo}, fecha_eliminacion = ${r.fechaEliminacion},
        ubicacion = ${e.ubicacion}, observaciones = ${e.observaciones}, updated_at = now()
      WHERE id = ${id}`;
    const [registro] = await listarResiduos(id);
    return NextResponse.json({ registro });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo actualizar: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureResiduosTable();
    const id = Number((await params).id);
    await sql`UPDATE residuos_decaimiento SET activo = FALSE, updated_at = now() WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo dar de baja: ${(e as Error).message}` }, { status: 500 });
  }
}
