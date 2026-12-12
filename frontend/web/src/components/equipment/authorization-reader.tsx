"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ScanText, AlertTriangle } from "lucide-react";
import { parseAuthorizationText, type AuthorizationFields, type Regulator } from "@/lib/authorization-pdf";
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
  ["authorization_number", "N° de autorización / resolución"],
  ["authorization_date", "Fecha de emisión"],
  ["authorization_expiry", "Vigencia hasta"],
  ["authorizing_entity", "Entidad"],
  ["installation_category", "Categoría"],
  ["request_number", "N° de trámite / solicitud"],
  ["superseded_number", "Deja sin efecto la autorización N°"],
  ["installation_type", "Tipo de instalación"],
  ["equipment_type", "Tipo de equipo"],
  ["brand", "Marca"],
  ["model", "Modelo"],
  ["serial_number", "N° de serie"],
  ["manufacture_year", "Año de fabricación"],
  ["tube_serial", "N° de serie del tubo"],
  ["kvp_max", "kVp máximo"],
  ["ma_max", "mA máximo"],
  ["installed_address", "Instalado en"],
  ["holder_name", "Titular / explotador"],
  ["holder_rut", "RUT titular"],
  ["legal_representative", "Representante legal"],
  ["holder_address", "Domicilio"],
  ["holder_comuna", "Comuna"],
];

const fmt = (k: string, v: unknown) =>
  typeof v === "string" && /date|expiry/.test(k) && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("-") : String(v);

export const REGULATOR_LABEL: Record<Regulator, string> = {
  seremi: "SEREMI de Salud",
  cchen: "Comisión Chilena de Energía Nuclear (CCHEN)",
};

/**
 * Resumen de lo leído, con botón opcional para aplicarlo.
 * `expect` indica qué autoridad corresponde a esta pantalla: si el PDF es de la
 * otra, se avisa y se ofrece `onSwitch` en lugar de aplicar los datos.
 */
export function ReadResult({ state, onApply, applyLabel = "Aplicar datos leídos", expect, onSwitch, switchLabel }: {
  state: ReadState;
  onApply?: (f: AuthorizationFields) => void;
  applyLabel?: string;
  expect?: Regulator;
  onSwitch?: () => void;
  switchLabel?: string;
}) {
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
  const f = state.fields;
  if (expect && f.regulator && f.regulator !== expect)
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-1.5">
        <p className="flex items-start gap-1.5 font-semibold">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          Este documento es de la {REGULATOR_LABEL[f.regulator]}{f.authorization_number ? ` (N° ${f.authorization_number})` : ""}.
        </p>
        <p>
          {f.regulator === "cchen"
            ? "Las autorizaciones de la CCHEN corresponden a instalaciones de 1ª categoría de medicina nuclear o radioterapia y se registran en la pestaña «Instalaciones MN y RT · CCHEN», no como equipo radiológico SEREMI."
            : "Las resoluciones de la SEREMI de Salud autorizan equipos radiológicos (2ª y 3ª categoría) y se registran en la pestaña «Equipos radiológicos · SEREMI»."}
        </p>
        {onSwitch && (
          <button type="button" onClick={onSwitch} className="inline-flex items-center gap-1 rounded-md bg-amber-700 px-2.5 py-1 font-medium text-white hover:bg-amber-800">
            {switchLabel ?? "Registrarlo donde corresponde"}
          </button>
        )}
      </div>
    );
  const found = LABELS.filter(([k]) => f[k] !== undefined && f[k] !== "");
  if (!found.length)
    return (
      <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Se leyó el PDF pero no se encontraron el N° ni la vigencia. Complete los datos a mano.
      </p>
    );
  return (
    <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900">
      <p className="mb-1 flex items-center gap-1.5 font-semibold">
        <ScanText size={13} /> Datos leídos automáticamente del PDF{state.method === "ocr" ? " (OCR)" : ""}
        {f.regulator ? ` · ${REGULATOR_LABEL[f.regulator]}` : ""}. Revíselos antes de guardar.
      </p>
      <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {found.map(([k, label]) => (
          <div key={k}>
            <span className="text-green-800/80">{label}:</span> <span className="font-medium">{fmt(k, f[k])}</span>
          </div>
        ))}
        {f.auto_renewal && (
          <div className="sm:col-span-2">
            <span className="text-green-800/80">Vigencia:</span>{" "}
            <span className="font-medium">{f.validity_years ? `${f.validity_years} años, ` : ""}prorrogada automática y sucesivamente por períodos iguales</span>
          </div>
        )}
        {!!f.authorized_materials?.length && (
          <div className="sm:col-span-2">
            <span className="text-green-800/80">Materiales autorizados:</span>{" "}
            <span className="font-medium">
              {f.authorized_materials.map((m) => `${m.nuclide} (${m.form ?? "—"}) ${m.activity_gbq ?? "—"} GBq / ${m.activity_mci ?? "—"} mCi`).join(" · ")}
            </span>
          </div>
        )}
      </div>
      {!f.authorization_expiry && (
        <p className="mt-1 text-amber-800">No se encontró la fecha de vigencia: ingrésela a mano.</p>
      )}
      {onApply && (
        <button type="button" onClick={() => onApply(f)} className="mt-2 inline-flex items-center gap-1 rounded-md bg-green-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-800">
          <CheckCircle2 size={12} /> {applyLabel}
        </button>
      )}
    </div>
  );
}
