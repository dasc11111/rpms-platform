import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import * as XLSX from "xlsx";
import { filtrosI131 } from "@/lib/i131-db";
import { INDICACIONES, aGBq, clasificarIndicacion, desviacionPct, checklist } from "@/lib/i131-analitica";

export const dynamic = "force-dynamic";

const COLUMNS: { key: string; label: string }[] = [
  { key: "admin_date", label: "Fecha" },
  { key: "partida", label: "Partida" },
  { key: "pedido_numero", label: "N° Pedido" },
  { key: "radiofarmaco", label: "Radiofármaco" },
  { key: "cantidad_solicitada", label: "Cantidad solicitada (mCi)" },
  { key: "paciente_nombre", label: "Paciente" },
  { key: "paciente_run", label: "RUN" },
  { key: "tasa_dosis", label: "Tasa de dosis" },
  { key: "dosis_administrada", label: "Dosis administrada (mCi)" },
  { key: "actividad_gbq", label: "Actividad administrada (GBq)" },
  { key: "desviacion_pct", label: "Desviación vs solicitada (%)" },
  { key: "indicacion", label: "Indicación" },
  { key: "checklist", label: "Lista de verificación" },
  { key: "ficha_clinica", label: "Ficha clínica" },
  { key: "prevision", label: "Previsión" },
  { key: "diagnostico", label: "Diagnóstico" },
  { key: "medico_solicitante", label: "Médico solicitante" },
  { key: "procedencia", label: "Procedencia" },
  { key: "tipo_examen", label: "Tipo de examen" },
  { key: "equipo", label: "Equipo" },
  { key: "motivo", label: "Motivo" },
  { key: "protocolo", label: "Protocolo" },
  { key: "notas", label: "Notas" },
  { key: "responsable", label: "Responsable" },
];

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") ?? "csv").toLowerCase();
  const { where, params } = filtrosI131(searchParams);

  const query = `SELECT * FROM i131_administrations ${where} ORDER BY admin_date DESC, id DESC`;
  const { rows: base } = await sql.query(query, params);
  // Columnas calculadas: indicación, actividad en GBq, desviación y lista de verificación.
  const rows = base.map((r) => {
    const dev = desviacionPct(r.cantidad_solicitada == null ? null : Number(r.cantidad_solicitada), r.dosis_administrada == null ? null : Number(r.dosis_administrada));
    const gbq = aGBq(r.dosis_administrada == null ? null : Number(r.dosis_administrada));
    const ck = checklist(r);
    return {
      ...r,
      admin_date: r.admin_date instanceof Date ? r.admin_date.toISOString().slice(0, 10) : String(r.admin_date ?? "").slice(0, 10),
      indicacion: INDICACIONES[clasificarIndicacion(r.diagnostico)].corto,
      actividad_gbq: gbq == null ? null : Number(gbq.toFixed(3)),
      desviacion_pct: dev == null ? null : Number(dev.toFixed(1)),
      checklist: `${ck.ok}/${ck.total}`,
    };
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const filenameBase = `administracion-i131-${stamp}`;

  if (format === "csv") {
    const header = COLUMNS.map((c) => csvEscape(c.label)).join(";");
    const lines = rows.map((r) => COLUMNS.map((c) => csvEscape((r as Record<string, unknown>)[c.key])).join(";"));
    const csv = "\uFEFF" + [header, ...lines].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filenameBase}.csv"`,
      },
    });
  }

  if (format === "xlsx") {
    const data = rows.map((r) => {
      const obj: Record<string, unknown> = {};
      for (const c of COLUMNS) obj[c.label] = (r as Record<string, unknown>)[c.key];
      return obj;
    });
    const sheet = XLSX.utils.json_to_sheet(data, { header: COLUMNS.map((c) => c.label) });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Administraciones I-131");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filenameBase}.xlsx"`,
      },
    });
  }

  if (format === "pdf") {
    const { jsPDF } = await import("jspdf");
    await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape", unit: "pt" }) as unknown as {
      text: (t: string, x: number, y: number) => void;
      autoTable: (opts: Record<string, unknown>) => void;
      output: (type: string) => ArrayBuffer;
    };
    doc.text(`Libro de administraciones de I-131 (${rows.length} registros) - ${stamp}`, 40, 30);
    const PDF_COLS = ["admin_date", "paciente_nombre", "paciente_run", "ficha_clinica", "diagnostico", "indicacion", "cantidad_solicitada", "dosis_administrada", "actividad_gbq", "desviacion_pct", "tasa_dosis", "partida", "checklist"];
    const cols = PDF_COLS.map((k) => COLUMNS.find((c) => c.key === k)!).filter(Boolean);
    const head = [cols.map((c) => c.label)];
    const body = rows.map((r) => cols.map((c) => ((r as Record<string, unknown>)[c.key] ?? "").toString()));
    doc.autoTable({
      head,
      body,
      startY: 45,
      styles: { fontSize: 7, cellPadding: 3 },
      headStyles: { fillColor: [0, 116, 129] },
    });
    const arrayBuffer = doc.output("arraybuffer");
    return new NextResponse(Buffer.from(arrayBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filenameBase}.pdf"`,
      },
    });
  }

  return NextResponse.json({ error: "Formato no soportado. Use csv, xlsx o pdf." }, { status: 400 });
}
