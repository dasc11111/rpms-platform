"use client";

/**
 * Autorizaciones de desempeño: lectura automática de la resolución PDF.
 *
 * - ResolucionImportModal: elegir PDF → se lee en el navegador (pdf.js / OCR,
 *   sin servicios externos) → el usuario revisa y corrige los datos junto a la
 *   vista previa del PDF → se guarda en la ficha del trabajador y el PDF queda
 *   archivado → vista previa + descarga del PDF y de la ficha.
 * - ResolucionDesempenoCard: tarjeta de la ficha del trabajador con la
 *   resolución vigente, historial, vista previa y descargas.
 * - useResolucionReader: lectura para rellenar el formulario manual.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, CheckCircle2, Download, Eye, EyeOff, FileCheck2, FileText, Loader2, ScanText, Trash2, Upload, UserPlus, X,
} from "lucide-react";
import { extractPdfTextInBrowser } from "@/lib/pdf-browser-text";
import { parseDesempenoText, fmtFecha, DESEMPENO_LABELS, type DesempenoFields } from "@/lib/autorizacion-desempeno";
import { buildAuthSummary, AUTH_STATUS_LABEL, formatDaysRemaining, SEMAPHORE_DOT_CLASS, SEMAPHORE_TEXT_CLASS } from "@/lib/authorization";
import { LocalPdfPreview, PdfFrame, PdfPreviewModal, pdfDocUrl, isPdfFile, MAX_UPLOAD_BYTES, type PdfDoc } from "@/components/ui/pdf-docs";
import { descargarFichaDesempeno } from "@/components/workers/ficha-desempeno-pdf";
import { cn } from "@/lib/utils";

/* ─────────────────────────── tipos y utilidades ─────────────────────────── */

export interface AuthWorker {
  rut: string;
  name: string | null;
  last_name_1?: string | null;
  last_name_2?: string | null;
  first_names?: string | null;
  address?: string | null;
  status?: string | null;
  authorization_number: string | null;
  authorization_issue_date: string | null;
  authorization_expiry_date: string | null;
  authorization_categories?: string | null;
  authorization_kind?: string | null;
  authorization_entity?: string | null;
  authorization_validation?: string | null;
}

type DocRow = PdfDoc & { uploaded_by?: string | null };

/** Campos editables del formulario de revisión. */
const EDIT_FIELDS = [
  "authorization_number",
  "authorization_issue_date",
  "authorization_expiry_date",
  "authorization_categories",
  "authorization_kind",
  "authorization_entity",
  "authorization_validation",
] as const;
type EditKey = (typeof EDIT_FIELDS)[number];
type EditForm = Record<EditKey, string> & { rut: string; first_names: string; last_name_1: string; last_name_2: string; address: string };

const EMPTY_FORM: EditForm = {
  rut: "", first_names: "", last_name_1: "", last_name_2: "", address: "",
  authorization_number: "", authorization_issue_date: "", authorization_expiry_date: "",
  authorization_categories: "", authorization_kind: "", authorization_entity: "", authorization_validation: "",
};

const DATE_KEYS = new Set<string>(["authorization_issue_date", "authorization_expiry_date"]);

function formFromParsed(p: DesempenoFields, fixedRut?: string): EditForm {
  return {
    ...EMPTY_FORM,
    rut: fixedRut ?? p.rut ?? "",
    first_names: p.first_names ?? "",
    last_name_1: p.last_name_1 ?? "",
    last_name_2: p.last_name_2 ?? "",
    address: p.address ?? "",
    authorization_number: p.authorization_number ?? "",
    authorization_issue_date: p.authorization_issue_date ?? "",
    authorization_expiry_date: p.authorization_expiry_date ?? "",
    authorization_categories: p.authorization_categories ?? "",
    authorization_kind: p.authorization_kind ?? "",
    authorization_entity: p.authorization_entity ?? "",
    authorization_validation: p.authorization_validation ?? "",
  };
}

const rutKey = (r: string | null | undefined) => String(r ?? "").toUpperCase().replace(/[^0-9K]/g, "");
const inputCls = "w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-accent";

async function fetchAuth(rut: string): Promise<{ worker: AuthWorker | null; documents: DocRow[] }> {
  const res = await fetch(`/api/workers/authorization?rut=${encodeURIComponent(rut)}`);
  if (res.status === 404) return { worker: null, documents: [] };
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error ?? "No se pudo consultar el trabajador");
  return { worker: json.worker, documents: json.documents ?? [] };
}

/** Lee el PDF en el navegador y devuelve los campos propuestos. */
export async function readResolucionPdf(file: File, progress?: (m: string) => void) {
  const res = await extractPdfTextInBrowser(file, progress);
  if (res.method === "sin_texto") throw new Error(res.message ?? "El PDF no tiene texto legible.");
  return { fields: parseDesempenoText(res.text), method: res.method };
}

/** Para el formulario manual de /workers: lee el PDF y entrega los campos. */
export function useResolucionReader() {
  const [state, setState] = useState<{ kind: "idle" } | { kind: "reading"; msg: string } | { kind: "done"; fields: DesempenoFields; method: string } | { kind: "error"; msg: string }>({ kind: "idle" });
  const read = useCallback(async (file: File) => {
    setState({ kind: "reading", msg: "Leyendo el PDF…" });
    try {
      const r = await readResolucionPdf(file, (msg) => setState({ kind: "reading", msg }));
      setState({ kind: "done", fields: r.fields, method: r.method });
      return r.fields;
    } catch (e) {
      setState({ kind: "error", msg: e instanceof Error ? e.message : "No se pudo leer el PDF" });
      return null;
    }
  }, []);
  return { state, read, reset: () => setState({ kind: "idle" }) };
}

/** Guarda la autorización (y el PDF, si viene) en la ficha del trabajador. */
export async function saveResolucion(data: Record<string, unknown>, file: File | null) {
  if (file && file.size > MAX_UPLOAD_BYTES) throw new Error("El PDF supera 4,4 MB, el máximo que acepta el servidor.");
  const fd = new FormData();
  fd.append("data", JSON.stringify(data));
  if (file) fd.append("file", file);
  const res = await fetch("/api/workers/authorization", { method: "POST", body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error ?? "No se pudo guardar");
  return json as { ok: true; rut: string; updatedWorker: boolean; replaced: number; document: DocRow | null; worker: AuthWorker; documents: DocRow[] };
}

function SourceBadge({ src }: { src?: "leido" | "calculado" }) {
  if (src === "leido") return <span className="rounded bg-green-100 px-1.5 py-px text-[10px] font-medium text-green-800">leído</span>;
  if (src === "calculado") return <span className="rounded bg-amber-100 px-1.5 py-px text-[10px] font-medium text-amber-800">deducido</span>;
  return <span className="rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">no encontrado</span>;
}

function StatusPill({ expiry }: { expiry: string | null | undefined }) {
  const s = buildAuthSummary({ rut: "", name: "", authorization_expiry_date: expiry ? String(expiry).slice(0, 10) : null });
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", SEMAPHORE_TEXT_CLASS[s.semaphore])}>
      <span className={cn("h-2 w-2 rounded-full", SEMAPHORE_DOT_CLASS[s.semaphore])} />
      {AUTH_STATUS_LABEL[s.status]}
      {s.days !== null && <span className="font-normal text-muted-foreground">· {formatDaysRemaining(s.days)}</span>}
    </span>
  );
}

/* ─────────────────────────── modal de importación ─────────────────────────── */

type Step =
  | { kind: "pick" }
  | { kind: "reading"; msg: string }
  | { kind: "review" }
  | { kind: "saving" }
  | { kind: "saved"; worker: AuthWorker; documents: DocRow[]; document: DocRow | null; updatedWorker: boolean; replaced: number };

export function ResolucionImportModal({
  fixedRut,
  initialFile,
  onClose,
  onSaved,
}: {
  /** Si se abre desde la ficha de un trabajador, se guarda en ese trabajador. */
  fixedRut?: string;
  initialFile?: File | null;
  onClose: () => void;
  onSaved?: (rut: string) => void;
}) {
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<DesempenoFields | null>(null);
  const [method, setMethod] = useState("texto");
  const [form, setForm] = useState<EditForm>(EMPTY_FORM);
  const [match, setMatch] = useState<{ loading: boolean; worker: AuthWorker | null; checkedRut: string }>({ loading: false, worker: null, checkedRut: "" });
  const [error, setError] = useState<string | null>(null);
  const [fillAddress, setFillAddress] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (f: File | null | undefined) => {
      if (!f) return;
      if (!isPdfFile(f)) {
        setError("Seleccione un archivo PDF.");
        return;
      }
      if (f.size > MAX_UPLOAD_BYTES) {
        setError("El PDF supera 4,4 MB, el máximo que acepta el servidor. Comprímalo antes de cargarlo.");
        return;
      }
      setError(null);
      setFile(f);
      setStep({ kind: "reading", msg: "Leyendo el PDF…" });
      try {
        const r = await readResolucionPdf(f, (msg) => setStep({ kind: "reading", msg }));
        setParsed(r.fields);
        setMethod(r.method);
        setForm(formFromParsed(r.fields, fixedRut));
      } catch (e) {
        setParsed({ sources: {}, warnings: [] });
        setForm({ ...EMPTY_FORM, rut: fixedRut ?? "" });
        setError(`${e instanceof Error ? e.message : "No se pudo leer el PDF"}. Complete los datos a mano; el PDF se guardará igual.`);
      }
      setStep({ kind: "review" });
    },
    [fixedRut],
  );

  useEffect(() => {
    if (initialFile) handleFile(initialFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Busca al trabajador por RUN cada vez que cambia (con pequeña espera al tipear).
  useEffect(() => {
    if (step.kind !== "review") return;
    const rut = form.rut.trim();
    if (rutKey(rut).length < 7) {
      setMatch({ loading: false, worker: null, checkedRut: rut });
      return;
    }
    let alive = true;
    setMatch((m) => ({ ...m, loading: true }));
    const h = setTimeout(async () => {
      try {
        const r = await fetchAuth(rut);
        if (alive) setMatch({ loading: false, worker: r.worker, checkedRut: rut });
      } catch {
        if (alive) setMatch({ loading: false, worker: null, checkedRut: rut });
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [form.rut, step.kind]);

  const set = (k: keyof EditForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const pdfRut = parsed?.rut;
  const rutMismatch = Boolean(fixedRut && pdfRut && rutKey(pdfRut) !== rutKey(fixedRut));
  const w = match.worker;
  const olderThanCurrent = Boolean(
    w?.authorization_expiry_date && form.authorization_expiry_date && form.authorization_expiry_date < String(w.authorization_expiry_date).slice(0, 10),
  );
  const canSave = Boolean(form.rut.trim() && (form.authorization_number.trim() || form.authorization_expiry_date));

  async function guardar(crearTrabajador: boolean) {
    setError(null);
    if (form.authorization_issue_date && form.authorization_expiry_date && form.authorization_expiry_date <= form.authorization_issue_date) {
      setError("La vigencia debe ser posterior a la fecha de la resolución.");
      return;
    }
    setStep({ kind: "saving" });
    try {
      let rut = w?.rut ?? form.rut.trim();
      if (crearTrabajador) {
        if (!form.last_name_1.trim() || !form.first_names.trim()) throw new Error("Para crear el trabajador indique al menos nombres y apellido paterno.");
        const res = await fetch("/api/workers/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rut: form.rut.trim(),
            first_names: form.first_names.trim(),
            last_name_1: form.last_name_1.trim(),
            last_name_2: form.last_name_2.trim(),
            address: form.address.trim() || null,
          }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j.ok) throw new Error(j.error ?? "No se pudo crear el trabajador");
        rut = j.rut;
      }
      const data: Record<string, unknown> = { rut, fill_address: fillAddress, address: form.address };
      for (const k of EDIT_FIELDS) data[k] = form[k].trim();
      const r = await saveResolucion(data, file);
      setStep({ kind: "saved", worker: r.worker, documents: r.documents, document: r.document, updatedWorker: r.updatedWorker, replaced: r.replaced });
      onSaved?.(r.rut);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
      setStep({ kind: "review" });
    }
  }

  const fieldRow = (k: EditKey | "rut" | "first_names" | "last_name_1" | "last_name_2" | "address", opts?: { wide?: boolean; disabled?: boolean; placeholder?: string }) => {
    const isDate = DATE_KEYS.has(k);
    const current = w && k in w ? (w as unknown as Record<string, string | null>)[k] : undefined;
    const curStr = current == null ? "" : isDate ? String(current).slice(0, 10) : String(current);
    const changed = Boolean(w) && EDIT_FIELDS.includes(k as EditKey) && form[k] !== curStr && (curStr || form[k]);
    return (
      <label key={k} className={cn("text-[11px]", opts?.wide && "col-span-2")}>
        <span className="mb-1 flex items-center justify-between gap-2 text-muted-foreground">
          <span>{DESEMPENO_LABELS[k] ?? k}</span>
          {parsed && <SourceBadge src={parsed.sources[k as keyof DesempenoFields["sources"]]} />}
        </span>
        <input
          type={isDate ? "date" : "text"}
          value={form[k]}
          disabled={opts?.disabled}
          placeholder={opts?.placeholder}
          onChange={(e) => set(k, e.target.value)}
          className={cn(inputCls, k === "authorization_number" && "font-mono", opts?.disabled && "opacity-70")}
        />
        {changed && (
          <span className="mt-0.5 block text-[10px] text-muted-foreground">
            En la ficha hoy: <span className="font-medium text-foreground">{(isDate ? fmtFecha(curStr) : curStr) || "vacío"}</span>
          </span>
        )}
      </label>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={step.kind === "saving" ? undefined : onClose}>
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <ScanText className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">Leer resolución de autorización de desempeño</h2>
              <p className="text-[11px] text-muted-foreground">El PDF se lee en su navegador, sin servicios externos. Revise los datos antes de guardar.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={step.kind === "saving"} className="rounded p-1.5 hover:bg-muted" title="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {step.kind === "pick" && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-14 text-center transition",
                dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/60 hover:bg-muted/40",
              )}
            >
              <Upload className="h-8 w-8 text-primary" />
              <p className="text-sm font-medium">Arrastre aquí el PDF de la resolución o haga clic para elegirlo</p>
              <p className="max-w-md text-xs text-muted-foreground">
                Resolución exenta de la SEREMI de Salud (seremienlinea.minsal.cl) o de la CCHEN. Se detectan N°, fechas, vigencia, RUN, nombre,
                categorías, tipo de trámite y código de validación. Si es un escaneo, se aplica OCR.
              </p>
              {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
              <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            </div>
          )}

          {step.kind === "reading" && (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" /> {step.msg}
            </div>
          )}

          {(step.kind === "review" || step.kind === "saving") && file && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <FileText className="h-3.5 w-3.5 text-red-600" /> {file.name}
                  <button type="button" onClick={() => { setStep({ kind: "pick" }); setFile(null); setParsed(null); setError(null); }} className="ml-auto text-[11px] font-normal text-primary hover:underline">
                    Elegir otro PDF
                  </button>
                </p>
                <LocalPdfPreview file={file} height="70vh" />
              </div>

              <div className="flex flex-col gap-3">
                {parsed && (Object.keys(parsed.sources).length > 0 ? (
                  <p className="flex items-start gap-1.5 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-900">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Se detectaron {Object.keys(parsed.sources).length} datos{method === "ocr" ? " mediante OCR (revíselos con más cuidado)" : ""}. Los marcados «deducido» se infirieron; los «no encontrado» complételos a mano.
                  </p>
                ) : null)}
                {parsed?.warnings.map((m) => (
                  <p key={m} className="flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {m}
                  </p>
                ))}
                {rutMismatch && (
                  <p className="flex items-start gap-1.5 rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    El RUN del PDF ({pdfRut}) no coincide con el de este trabajador ({fixedRut}). Verifique que sea la resolución correcta.
                  </p>
                )}

                <section className="rounded-lg border border-border p-3">
                  <h3 className="mb-2 text-xs font-semibold">Trabajador</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {fieldRow("rut", { disabled: Boolean(fixedRut), placeholder: "12.345.678-9" })}
                    <div className="text-[11px]">
                      <span className="mb-1 block text-muted-foreground">En RPMS</span>
                      {match.loading ? (
                        <span className="flex items-center gap-1 py-1.5 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Buscando…</span>
                      ) : w ? (
                        <span className="flex flex-col py-0.5">
                          <span className="font-medium text-foreground">{w.name}</span>
                          <span className="text-muted-foreground">
                            {w.status === "inactive" ? "Dado de baja · " : ""}
                            <StatusPill expiry={w.authorization_expiry_date} />
                          </span>
                        </span>
                      ) : rutKey(form.rut).length >= 7 ? (
                        <span className="block py-1.5 text-amber-700">No está registrado: puede crearlo con estos datos.</span>
                      ) : (
                        <span className="block py-1.5 text-muted-foreground">Ingrese el RUN.</span>
                      )}
                    </div>
                    {parsed?.full_name && (
                      <p className="col-span-2 text-[11px] text-muted-foreground">
                        Nombre en la resolución: <span className="font-medium text-foreground">{parsed.full_name}</span>
                      </p>
                    )}
                    {!w && !fixedRut && (
                      <>
                        {fieldRow("first_names", { wide: true })}
                        {fieldRow("last_name_1")}
                        {fieldRow("last_name_2")}
                      </>
                    )}
                    {form.address && (!w || !w.address) && (
                      <label className="col-span-2 flex items-center gap-2 text-[11px]">
                        <input type="checkbox" checked={fillAddress} onChange={(e) => setFillAddress(e.target.checked)} className="h-3.5 w-3.5" />
                        Registrar domicilio: <span className="font-medium">{form.address}</span>
                      </label>
                    )}
                  </div>
                </section>

                <section className="rounded-lg border border-border p-3">
                  <h3 className="mb-2 text-xs font-semibold">Autorización de desempeño</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {fieldRow("authorization_number")}
                    {fieldRow("authorization_kind", { placeholder: "Nueva / Renovación" })}
                    {fieldRow("authorization_issue_date")}
                    {fieldRow("authorization_expiry_date")}
                    {fieldRow("authorization_categories", { placeholder: "1ª, 2ª y 3ª" })}
                    {fieldRow("authorization_entity")}
                    {fieldRow("authorization_validation", { wide: true })}
                  </div>
                  {form.authorization_expiry_date && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Estado calculado: <StatusPill expiry={form.authorization_expiry_date} />
                    </p>
                  )}
                  {parsed?.scope_note && <p className="mt-2 rounded bg-muted px-2 py-1.5 text-[11px] text-muted-foreground">{parsed.scope_note}</p>}
                  {olderThanCurrent && (
                    <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      Esta resolución vence antes que la registrada hoy ({fmtFecha(w?.authorization_expiry_date)}): se archivará el PDF como historial sin cambiar la autorización vigente.
                    </p>
                  )}
                </section>

                {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
              </div>
            </div>
          )}

          {step.kind === "saved" && (
            <SavedView step={step} onClose={onClose} />
          )}
        </div>

        {(step.kind === "review" || step.kind === "saving") && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
            <button type="button" onClick={onClose} disabled={step.kind === "saving"} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
              Cancelar
            </button>
            {!w && !fixedRut && !match.loading && rutKey(form.rut).length >= 7 ? (
              <button
                type="button"
                disabled={!canSave || step.kind === "saving"}
                onClick={() => guardar(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                {step.kind === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                Crear trabajador y guardar resolución
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSave || !w || match.loading || step.kind === "saving"}
                onClick={() => guardar(false)}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                {step.kind === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                Guardar en la ficha{w ? ` de ${w.first_names || w.name}` : ""}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SavedView({ step, onClose }: { step: Extract<Step, { kind: "saved" }>; onClose: () => void }) {
  const doc = step.document ?? step.documents[0] ?? null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        {doc ? <PdfFrame src={pdfDocUrl(doc.id)} title={doc.original_name} height="68vh" /> : <p className="text-xs text-muted-foreground">Sin PDF adjunto.</p>}
      </div>
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {step.updatedWorker ? "Autorización guardada en la ficha del trabajador" : "PDF archivado en el historial (la autorización vigente no cambió)"}
            {doc ? " y resolución archivada." : "."}
            {step.replaced > 0 && <span className="block text-xs">Se reemplazó una copia anterior de la misma resolución (no se duplica).</span>}
          </span>
        </p>
        <AuthSummaryTable w={step.worker} />
        <div className="flex flex-wrap gap-2">
          {doc && (
            <a href={pdfDocUrl(doc.id, true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
              <Download className="h-3.5 w-3.5" /> Descargar resolución PDF
            </a>
          )}
          <button
            type="button"
            onClick={() => descargarFichaDesempeno(step.worker as AuthWorker & { rut: string }, step.documents)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> Descargar ficha de autorización
          </button>
          <Link href={`/workers/${encodeURIComponent(step.worker.rut)}`} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
            Ver ficha del trabajador
          </Link>
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

function AuthSummaryTable({ w }: { w: AuthWorker }) {
  const rows: [string, ReactNode][] = [
    ["Trabajador", w.name || "—"],
    ["RUN", w.rut],
    ["N° de resolución", w.authorization_number || "—"],
    ["Fecha de resolución", fmtFecha(w.authorization_issue_date) || "—"],
    ["Vigente hasta", fmtFecha(w.authorization_expiry_date) || "—"],
    ["Estado", <StatusPill key="s" expiry={w.authorization_expiry_date} />],
    ["Categorías", w.authorization_categories ? `${w.authorization_categories} categoría` : "—"],
    ["Tipo de trámite", w.authorization_kind || "—"],
    ["Organismo", w.authorization_entity || "—"],
    ["Validación", w.authorization_validation || "—"],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border border-border p-3 text-xs">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ─────────────────────────── tarjeta en la ficha ─────────────────────────── */

export function ResolucionDesempenoCard({ rut, onChanged }: { rut: string; onChanged?: () => void }) {
  const router = useRouter();
  const [data, setData] = useState<{ worker: AuthWorker | null; documents: DocRow[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showInline, setShowInline] = useState(true);
  const [preview, setPreview] = useState<DocRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchAuth(rut));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo cargar");
    }
  }, [rut]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(d: DocRow) {
    if (!confirm(`¿Eliminar el PDF «${d.original_name}»? Los datos de la ficha no se borran.`)) return;
    setBusy(true);
    try {
      await fetch(`/api/module-pdfs?id=${d.id}`, { method: "DELETE" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const docs = data?.documents ?? [];
  const current = docs[0];
  const w = data?.worker;

  return (
    <div className="mb-4 rounded-lg border border-border bg-surface p-4" id="resolucion-desempeno">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <FileCheck2 className="h-4 w-4 text-primary" /> Resolución de autorización de desempeño
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {current && (
            <button type="button" onClick={() => setShowInline((v) => !v)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
              {showInline ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />} {showInline ? "Ocultar vista previa" : "Vista previa"}
            </button>
          )}
          {current && (
            <a href={pdfDocUrl(current.id, true)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
              <Download className="h-3 w-3" /> Resolución PDF
            </a>
          )}
          {w && (w.authorization_number || w.authorization_expiry_date) && (
            <button type="button" onClick={() => descargarFichaDesempeno(w, docs)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
              <Download className="h-3 w-3" /> Ficha PDF
            </button>
          )}
          <button type="button" onClick={() => setShowImport(true)} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90">
            <ScanText className="h-3 w-3" /> {current ? "Cargar nueva resolución" : "Leer resolución PDF"}
          </button>
        </div>
      </div>

      {err && <p className="text-xs text-red-600">{err}</p>}
      {!data && !err && <p className="text-xs text-muted-foreground">Cargando…</p>}

      {w && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="flex flex-col gap-3">
            <AuthSummaryTable w={w} />
            {docs.length > 0 ? (
              <div>
                <p className="mb-1 text-[11px] font-medium text-muted-foreground">Resoluciones archivadas ({docs.length})</p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {docs.map((d, i) => (
                    <li key={d.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      <button type="button" onClick={() => setPreview(d)} className="min-w-0 flex-1 truncate text-left hover:underline" title={d.original_name}>
                        {d.description || d.original_name}
                      </button>
                      {i === 0 && <span className="rounded bg-green-100 px-1.5 py-px text-[10px] font-medium text-green-800">actual</span>}
                      <span className="hidden shrink-0 text-muted-foreground sm:inline">{d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString("es-CL") : ""}</span>
                      <button type="button" onClick={() => setPreview(d)} className="rounded p-1 hover:bg-muted" title="Vista previa"><Eye className="h-3.5 w-3.5" /></button>
                      <a href={pdfDocUrl(d.id, true)} className="rounded p-1 hover:bg-muted" title="Descargar"><Download className="h-3.5 w-3.5" /></a>
                      <button type="button" onClick={() => remove(d)} disabled={busy} className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50" title="Eliminar PDF"><Trash2 className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                Aún no hay resolución PDF archivada. Cárguela y los datos se completarán automáticamente; también puede seguir editándolos a mano con «Editar».
              </p>
            )}
          </div>
          <div>{current && showInline && <PdfFrame src={pdfDocUrl(current.id)} title={current.original_name} height="60vh" />}</div>
        </div>
      )}

      {showImport && (
        <ResolucionImportModal
          fixedRut={rut}
          onClose={() => {
            setShowImport(false);
            load();
          }}
          onSaved={() => {
            load();
            onChanged?.();
            router.refresh();
          }}
        />
      )}
      {preview && <PdfPreviewModal doc={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

/** Íconos de la tabla de /workers: RUTs que tienen resolución archivada. */
export function useResolucionIndex() {
  const [index, setIndex] = useState<Map<string, number>>(new Map());
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/workers/authorization");
      const json = await res.json();
      const m = new Map<string, number>();
      for (const r of (json.withResolution ?? []) as { rut: string; last_id: number }[]) m.set(rutKey(r.rut), Number(r.last_id));
      setIndex(m);
    } catch {
      /* sin índice: la tabla funciona igual */
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  const lookup = useMemo(() => (rut: string) => index.get(rutKey(rut)) ?? null, [index]);
  return { lookup, reload };
}
