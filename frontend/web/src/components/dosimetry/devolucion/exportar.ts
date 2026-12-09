/** Descargas Excel (.xlsx) y CSV generadas en el navegador. */
export type Fila = Record<string, string | number | null | undefined>;

export async function descargarExcel(filas: Fila[], hoja: string, archivo: string) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(filas);
  const cols = Object.keys(filas[0] ?? {});
  ws["!cols"] = cols.map((c) => ({ wch: Math.min(40, Math.max(c.length, ...filas.slice(0, 200).map((f) => String(f[c] ?? "").length)) + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, hoja.slice(0, 31));
  XLSX.writeFile(wb, `${archivo}.xlsx`);
}

export function descargarCsv(filas: Fila[], archivo: string) {
  const cols = Object.keys(filas[0] ?? {});
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Separador ";" y BOM: Excel en español lo abre en columnas y con tildes.
  const texto = "﻿" + [cols.join(";"), ...filas.map((f) => cols.map((c) => esc(f[c])).join(";"))].join("\r\n");
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${archivo}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const hoyIso = () => new Date().toISOString().slice(0, 10);
