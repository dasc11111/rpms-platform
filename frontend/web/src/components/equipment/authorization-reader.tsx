"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ScanText, AlertTriangle } from "lucide-react";
import { parseAuthorizationText, type AuthorizationFields } from "@/lib/authorization-pdf";
import { extractPdfTextInBrowser } from "@/lib/pdf-browser-text";

export type ReadState =
  | { kind: "idle" }
  | { kind: "reading"; msg: string }
  | { kind: "done"; fields: AuthorizationFields; method: string }
  | { kind: "error"; msg: string };

/** Lee un PDF de autorización en el navegador y devuelve los datos detectados. */
export async function readAuthorizationPdf(file: File, progress?: (m: string) => void): Promise<{ fields: AuthorizationFields; method: string; message?: string }> {
  const res = await extractPdfTextInBrowser(file, progress);
  const fields = parseAuthorizationText(res.text);
  return { fields, method: res.method, message: res.message };
}

export function useAuthorizationReader() {
  const [state, setState] = useState<ReadState>({ kind: "idle" });
  async function read(file: File): Promise<AuthorizationFields | null> {
    setState({ kind: "reading", msg: "Leyendo el PDF…" });
    try {
      const r = await readAuthorizationPdf(file, (msg) => setState({ kind: "reading", msg }));
      if (r.method === "sin_texto") {
        setState({ kind: "error", msg: r.message ?? "El PDF no tiene texto legible." });
        return null;
      }
      setState({ kind: "done", fields: r.fields, method: r.method });
      return r.fields;
    } catch (e) {
      setState({ kind: "error", msg: e instanceof Error ? `No se pudo leer el PDF: ${e.message}` : "No se pudo leer el PDF" });
      return null;
    }
  }
  return { state, read, reset: () => setState({ kind: "idle" }) };
}

const LABELS: [keyof AuthorizationFields, string][] = [
  ["authorization_number", "N° de autorización"],
  ["authorization_date", "Fecha de emisión"],
  ["authorization_expiry", "Vigencia hasta"],
  ["authorizing_entity", "Entidad"],
  ["installation_category", "Categoría"],
  ["brand", "Marca"],
  ["model", "Modelo"],
  ["serial_number", "N° de serie"],
];

const fmt = (k: string, v: unknown) =>
  typeof v === "string" && /date|expiry/.test(k) && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("-") : String(v);

/** Resumen de lo leído, con botón opcional para aplicarlo. */
export function ReadResult({ state, onApply, applyLabel = "Aplicar datos leídos" }: { state: ReadState; onApply?: (f: AuthorizationFields) => void; applyLabel?: string }) {
  if (state.kind === "idle") return null;
  if (state.kind === "reading")
    return (
      <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Loader2 size={13} className="animate-spin" /> {state.msg}
      </p>
    );
  if (state.kind === "error")
    return (
      <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {state.msg}
      </p>
    );
  const found = LABELS.filter(([k]) => state.fields[k]);
  if (!found.length)
    return (
      <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Se leyó el PDF pero no se encontraron el N° ni la vigencia. Complete los datos a mano.
      </p>
    );
  return (
    <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900">
      <p className="mb-1 flex items-center gap-1.5 font-semibold">
        <ScanText size={13} /> Datos leídos automáticamente del PDF{state.method === "ocr" ? " (OCR)" : ""}. Revíselos antes de guardar.
      </p>
      <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {found.map(([k, label]) => (
          <div key={k}>
            <span className="text-green-800/80">{label}:</span> <span className="font-medium">{fmt(k, state.fields[k])}</span>
          </div>
        ))}
      </div>
      {!state.fields.authorization_expiry && (
        <p className="mt-1 text-amber-800">No se encontró la fecha de vigencia: ingrésela a mano.</p>
      )}
      {onApply && (
        <button type="button" onClick={() => onApply(state.fields)} className="mt-2 inline-flex items-center gap-1 rounded-md bg-green-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-800">
          <CheckCircle2 size={12} /> {applyLabel}
        </button>
      )}
    </div>
  );
}
