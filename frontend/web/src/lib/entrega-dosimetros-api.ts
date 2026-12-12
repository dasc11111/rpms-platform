/** Validación común de las rutas de entrega de dosímetros. */
import { NextResponse } from "next/server";
import { limpiarFilas, archivoEntrega } from "@/lib/entrega-dosimetros";
import { generarEntregasPdf, generarEntregasXlsx, type DatosEntrega } from "@/lib/entrega-dosimetros-doc";
import { getInstitutionInfo } from "@/lib/institution-settings";
import type { Trimestre } from "@/lib/trimestres";

export function datosDesdeCuerpo(b: Record<string, unknown>): DatosEntrega | string {
  const servicio = String(b.servicio ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const year = Number(b.year);
  const quarter = Number(b.quarter);
  const mes = b.mes == null || b.mes === "" ? null : Number(b.mes);
  if (!servicio) return "Seleccione el servicio.";
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return "Indique un año válido.";
  if (![1, 2, 3, 4].includes(quarter)) return "Seleccione el trimestre.";
  const filas = limpiarFilas(b.filas);
  return {
    servicio, year, quarter: quarter as Trimestre,
    mes: mes && mes >= 1 && mes <= 12 ? mes : null,
    cliente: b.cliente ? String(b.cliente).slice(0, 120) : null,
    filas,
  };
}

/** Cuerpo con varias entregas ({ entregas: [...] }, una por servicio) o una sola. */
export function listaDesdeCuerpo(b: Record<string, unknown>): DatosEntrega[] | string {
  const crudas = Array.isArray(b.entregas) ? (b.entregas as Record<string, unknown>[]).slice(0, 30) : [b];
  if (!crudas.length) return "No hay servicios para el documento.";
  const lista: DatosEntrega[] = [];
  for (const c of crudas) {
    const d = datosDesdeCuerpo(c ?? {});
    if (typeof d === "string") return crudas.length > 1 && c?.servicio ? `${String(c.servicio)}: ${d}` : d;
    lista.push(d);
  }
  return lista;
}

export async function responderDocumento(dd: DatosEntrega | DatosEntrega[], formato: string, descargar: boolean) {
  const lista = Array.isArray(dd) ? dd : [dd];
  const inst = (await getInstitutionInfo()).name;
  for (const d of lista) d.institucion ??= inst;
  const d = lista[0]!;
  const base = lista.length === 1
    ? archivoEntrega(d.servicio, d.quarter, d.year)
    : `entrega-dosimetros-T${d.quarter}-${d.year}-${lista.length}-servicios`;
  if (formato === "xlsx") {
    const buf = await generarEntregasXlsx(lista);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      },
    });
  }
  const pdf = await generarEntregasPdf(lista);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${descargar ? "attachment" : "inline"}; filename="${base}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
