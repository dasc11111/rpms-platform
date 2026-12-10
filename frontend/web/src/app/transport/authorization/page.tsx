"use client";


import { useEffect, useRef, useState } from "react";
import { RefreshCw, FileCheck, Upload, AlertTriangle, CheckCircle2, Clock, FileText, Eye, EyeOff, Download } from "lucide-react";
import { PdfUrlPreviewModal } from "@/components/ui/pdf-docs";
import { subirAutorizacionTransporte } from "@/components/transport/subir-guia";

const authUrl = (id: number, dl = false) => `/api/transport/authorization/${id}/download${dl ? "?dl=1" : ""}`;

// ─── Types ───────────────────────────────────────────────────────────────────

interface AuthDoc {
  id: number; number: string | null; issued_date: string | null; expiry_date: string | null;
  file_name: string; mime_type: string | null; size_bytes: number | null;
  version: number; is_current: boolean; uploaded_by: string | null; uploaded_at: string;
}
interface AuthData { ok: boolean; current: AuthDoc | null; history: AuthDoc[]; }

const inp = "w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40";

function daysUntil(d: string | null): number | null {
  if (!d) return null;
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);
}

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtSize(b: number | null) {
  if (!b) return "—";
  return b < 1024 ? b + " B" : b < 1_048_576 ? (b / 1024).toFixed(0) + " KB" : (b / 1_048_576).toFixed(1) + " MB";
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function TransportAuthorizationPage() {
  const [data, setData] = useState<AuthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ number: "", issuedDate: "", expiryDate: "", uploadedBy: "" });
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<AuthDoc | null>(null);
  const [inline, setInline] = useState(true);

  const fetchData = () => {
    setLoading(true);
    fetch("/api/transport/authorization")
      .then(r => r.json())
      .then(d => setData(d))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) { toast("Selecciona un archivo."); return; }
    setUploading(true);
    try {
      await subirAutorizacionTransporte(file, form);
      fetchData();
      toast("Autorización actualizada correctamente.");
      setForm({ number: "", issuedDate: "", expiryDate: "", uploadedBy: "" });
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      toast((e as Error).message || "Error al subir archivo.");
    } finally {
      setUploading(false);
    }
  };

  const current = data?.current;
  const days = daysUntil(current?.expiry_date ?? null);
  const alertLevel = days == null ? "none" : days < 0 ? "expired" : days <= 30 ? "critical" : days <= 90 ? "warning" : "ok";

  return (
    <div>
      {preview && (
        <PdfUrlPreviewModal
          title={preview.file_name}
          src={authUrl(preview.id)}
          downloadHref={authUrl(preview.id, true)}
          onClose={() => setPreview(null)}
        />
      )}
      <div className="max-w-5xl space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Autorización de Transporte Radiactivo</h2>
              <p className="text-sm text-muted-foreground">Gestión del documento de autorización vigente — CCHEN / MINSAL</p>
            </div>
          </div>
          <button onClick={fetchData} disabled={loading} className="text-muted-foreground hover:text-muted-foreground">
            <RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {msg && (
          <div className="bg-accent-subtle border border-accent/30 rounded-lg px-4 py-2 text-sm text-accent">{msg}</div>
        )}

        {loading && !data ? (
          <div className="text-center py-16 text-muted-foreground">Cargando autorización...</div>
        ) : (
          <>
            {/* Expiry alert */}
            {alertLevel === "expired" && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-3 flex items-center gap-3 text-red-700 text-sm">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <span><strong>Autorización vencida</strong> hace {Math.abs(days!)} días — actualizar de inmediato.</span>
              </div>
            )}
            {alertLevel === "critical" && (
              <div className="bg-accent-subtle border border-accent/30 rounded-xl px-5 py-3 flex items-center gap-3 text-accent text-sm">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <span>La autorización vence en <strong>{days}</strong> días. Iniciar proceso de renovación.</span>
              </div>
            )}
            {alertLevel === "warning" && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-5 py-3 flex items-center gap-3 text-yellow-700 text-sm">
                <Clock className="h-5 w-5 shrink-0" />
                <span>La autorización vence en <strong>{days}</strong> días. Planificar renovación.</span>
              </div>
            )}

            {/* Current auth */}
            {current ? (
              <div className="bg-background rounded-xl border border-border shadow-sm p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <h2 className="font-semibold text-foreground">Autorización Vigente</h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setInline((v) => !v)} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">
                      {inline ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {inline ? "Ocultar vista previa" : "Vista previa"}
                    </button>
                    <button type="button" onClick={() => setPreview(current)} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">
                      <FileText className="h-3.5 w-3.5" /> Pantalla completa
                    </button>
                    <a href={authUrl(current.id, true)} className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:opacity-90">
                      <Download className="h-3.5 w-3.5" /> Descargar
                    </a>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">N° Autorización</div>
                    <div className="font-semibold text-foreground">{current.number || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Fecha de emisión</div>
                    <div className="font-semibold text-foreground">{fmtDate(current.issued_date)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Fecha de vencimiento</div>
                    <div className={`font-semibold ${alertLevel === "expired" ? "text-red-600" : alertLevel === "critical" ? "text-accent" : "text-foreground"}`}>
                      {fmtDate(current.expiry_date)}
                      {days != null && <span className="text-xs font-normal ml-1 text-muted-foreground">({days > 0 ? `en ${days} días` : `vencida hace ${Math.abs(days)} días`})</span>}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Versión</div>
                    <div className="font-semibold text-foreground">v{current.version}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Archivo</div>
                    <div className="font-medium text-accent flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5" />
                      {current.file_name}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Tamaño</div>
                    <div className="text-foreground/80">{fmtSize(current.size_bytes)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Subido por</div>
                    <div className="text-foreground/80">{current.uploaded_by || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-0.5">Fecha de carga</div>
                    <div className="text-foreground/80">{fmtDate(current.uploaded_at)}</div>
                  </div>
                </div>
                {inline && (
                  <iframe
                    src={authUrl(current.id)}
                    title={current.file_name}
                    className="mt-4 h-[60vh] w-full rounded-md border border-border bg-white"
                  />
                )}
              </div>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-6 text-center text-red-600 text-sm">
                <AlertTriangle className="h-8 w-8 mx-auto mb-2" />
                <p className="font-semibold">Sin autorización registrada</p>
                <p className="text-xs mt-1">Cargar el documento de autorización vigente.</p>
              </div>
            )}

            {/* Upload form */}
            <div className="bg-background rounded-xl border border-border shadow-sm p-5">
              <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                <Upload className="h-4 w-4 text-accent" /> {current ? "Actualizar Autorización" : "Cargar Autorización"}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">N° de autorización</label>
                  <input className={inp} value={form.number} onChange={e => setForm(f => ({ ...f, number: e.target.value }))} placeholder="Ej: 2024-TR-001" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Subido por</label>
                  <input className={inp} value={form.uploadedBy} onChange={e => setForm(f => ({ ...f, uploadedBy: e.target.value }))} placeholder="Nombre del responsable" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Fecha de emisión</label>
                  <input className={inp} type="date" value={form.issuedDate} onChange={e => setForm(f => ({ ...f, issuedDate: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Fecha de vencimiento</label>
                  <input className={inp} type="date" value={form.expiryDate} onChange={e => setForm(f => ({ ...f, expiryDate: e.target.value }))} />
                </div>
              </div>
              <div className="mb-4">
                <label className="text-xs text-muted-foreground mb-1 block">Archivo (PDF, imagen) *</label>
                <input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg" className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-accent-subtle file:text-accent hover:file:bg-accent-subtle" />
              </div>
              <button
                onClick={handleUpload}
                disabled={uploading}
                className="bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm px-4 py-2 rounded-lg flex items-center gap-2"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Subiendo…" : "Subir autorización"}
              </button>
            </div>

            {/* History */}
            {(data?.history?.length ?? 0) > 0 && (
              <div className="bg-background rounded-xl border border-border shadow-sm p-5">
                <h2 className="font-semibold text-foreground mb-3">Historial de versiones</h2>
                <div className="space-y-1">
                  {data!.history.slice(0, 20).map((h, i) => (
                    <div key={i} className="flex items-center justify-between text-sm border-b border-border/50 pb-1 last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-muted-foreground">v{h.version}</span>
                        <span className="text-foreground/80">{h.file_name}</span>
                        {h.number && <span className="text-xs text-muted-foreground">{h.number}</span>}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>{fmtDate(h.uploaded_at)}</span>
                        {h.is_current && <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Vigente</span>}
                        <button type="button" onClick={() => setPreview(h)} className="rounded p-1 hover:bg-muted" title="Vista previa"><Eye className="h-3.5 w-3.5" /></button>
                        <a href={authUrl(h.id, true)} className="rounded p-1 hover:bg-muted" title="Descargar"><Download className="h-3.5 w-3.5" /></a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Regulatory footer */}
            <div className="rounded-xl border border-border bg-background px-5 py-4 text-xs text-muted-foreground leading-relaxed">
              <p className="font-semibold text-muted-foreground mb-1">Marco normativo aplicable</p>
              <p>DS N° 12/1985, Ministerio de Minería — Reglamento para el transporte seguro de materiales radiactivos. DS N° 133/1984, MINSAL — Autorizaciones para instalaciones radiactivas y su personal. OIEA SSR-6 (Rev. 1), 2018 — Reglamento para el transporte seguro de materiales radiactivos. DS N° 298/1994, MTT — Transporte de cargas peligrosas por calles y caminos. La resolución de la CCHEN fija las condiciones y la vigencia de la autorización; el panel avisa a los 180 y 90 días del vencimiento.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
