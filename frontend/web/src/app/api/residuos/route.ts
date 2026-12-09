/**
 * Registro de residuos radiactivos por decaimiento (planilla "Estadistica").
 * GET  → registros activos + siguiente N° de etiqueta + datos del establecimiento
 * POST → crear un registro, o { importar: FilaImportada[] } para cargar la planilla
 */
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { verifySession, SESSION_COOKIE_NAME } from "@/lib/auth-token";
import { getInstitutionInfo } from "@/lib/institution-settings";
import { ensureResiduosTable, normalizarEntrada, insertarResiduo, listarResiduos } from "@/lib/residuos-db";
import type { FilaImportada } from "@/lib/residuos-decaimiento";

export const dynamic = "force-dynamic";

async function usuario(req: NextRequest): Promise<string | null> {
  const p = await verifySession(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  return p?.email ?? null;
}

export async function GET() {
  try {
    await ensureResiduosTable();
    const [rows, inst] = await Promise.all([listarResiduos(), getInstitutionInfo()]);
    const max = rows.reduce((m, r) => Math.max(m, Number(r.n_etiqueta) || 0), 0);
    return NextResponse.json({ registros: rows, siguienteEtiqueta: max + 1, institucion: inst });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo leer el registro: ${(e as Error).message}` }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureResiduosTable();
    const body = (await req.json()) as Record<string, unknown>;
    const quien = await usuario(req);

    if (Array.isArray(body.importar)) {
      const filas = body.importar as FilaImportada[];
      if (filas.length > 2000) return NextResponse.json({ error: "Máximo 2000 filas por importación." }, { status: 400 });
      const { rows: existentes } = await sql`SELECT n_etiqueta FROM residuos_decaimiento WHERE activo`;
      const usadas = new Set(existentes.map((r) => Number(r.n_etiqueta)));
      let creados = 0, duplicados = 0, invalidos = 0;
      for (const f of filas) {
        if (usadas.has(Number(f.n_etiqueta))) { duplicados++; continue; }
        const e = normalizarEntrada(f as unknown as Record<string, unknown>);
        if (typeof e === "string") { invalidos++; continue; }
        await insertarResiduo(e, {
          creado_por: quien, origen: "excel", eliminado: !!f.eliminado,
          cps_final: f.cps_final, fondo_final: f.fondo_final, usv_final: f.usv_final, firma_opr: f.firma_opr,
        });
        usadas.add(e.n_etiqueta);
        creados++;
      }
      return NextResponse.json({ creados, duplicados, invalidos });
    }

    const e = normalizarEntrada(body);
    if (typeof e === "string") return NextResponse.json({ error: e }, { status: 400 });
    const { rows: dup } = await sql`SELECT id FROM residuos_decaimiento WHERE activo AND n_etiqueta = ${e.n_etiqueta} LIMIT 1`;
    if (dup.length) return NextResponse.json({ error: `La etiqueta N° ${e.n_etiqueta} ya está registrada.` }, { status: 409 });
    const row = await insertarResiduo(e, { creado_por: quien });
    const [registro] = await listarResiduos(Number(row?.id));
    return NextResponse.json({ registro }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo guardar: ${(e as Error).message}` }, { status: 500 });
  }
}
