"use client";

import { useEffect, useMemo, useState } from "react";
import { Atom, ChevronDown, ChevronUp, Edit2, History, Plus, ShieldCheck, Trash2, Wrench, X, AlertTriangle } from "lucide-react";
import { ClinicalServiceSelect } from "@/components/ui/clinical-service-select";
import { PdfDocs, LocalPdfPreview, uploadPdfDocs } from "@/components/ui/pdf-docs";
import { useAuthorizationReader, ReadResult } from "@/components/equipment/authorization-reader";
import { authorizationState, AUTH_STATE_CLASS, AUTH_STATE_LABEL, type AuthorizationFields, type AuthorizedMaterial } from "@/lib/authorization-pdf";
import { findInstallationDuplicates } from "@/lib/equipment-dedupe";

// Instalaciones radiactivas de 1ª categoría (medicina nuclear y radioterapia)
// autorizadas por la Comisión Chilena de Energía Nuclear (Ley 18.302, DS 133/1984).

export interface CchenInstallation {
  id: number;
  authorization_number: string;
  practice: "mn" | "rt" | null;
  installation_type: string | null;
  installation_category: string | null;
  clinical_service: string | null;
  holder_name: string | null;
  holder_rut: string | null;
  legal_representative: string | null;
  address: string | null;
  comuna: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  superseded_number: string | null;
  request_number: string | null;
  authorized_materials: AuthorizedMaterial[] | null;
  description: string | null;
  notes: string | null;
  status: string;
  replaced_by_id: number | null;
  equipment_count?: number;
}

export interface LinkedEquipment {
  id: number;
  equipment_code: string;
  name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  cchen_installation_id: number | null;
}

export const PRACTICE_LABEL: Record<string, string> = { mn: "Medicina Nuclear", rt: "Radioterapia" };

const fmtDate = (d: string | null | undefined) => (d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CL") : "—");
const d10 = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");

/** Convierte lo leído del PDF en campos de la instalación. */
export function installationFromRead(f: AuthorizationFields): Partial<CchenInstallation> {
  const o: Partial<CchenInstallation> = {};
  if (f.authorization_number) o.authorization_number = f.authorization_number;
  if (f.practice) o.practice = f.practice;
  if (f.installation_type) o.installation_type = f.installation_type;
  if (f.installation_category) o.installation_category = f.installation_category;
  if (f.holder_name) o.holder_name = f.holder_name;
  if (f.holder_rut) o.holder_rut = f.holder_rut;
  if (f.legal_representative) o.legal_representative = f.legal_representative;
  if (f.holder_address) o.address = f.holder_address;
  if (f.holder_comuna) o.comuna = f.holder_comuna;
  if (f.authorization_date) o.issue_date = f.authorization_date;
  if (f.authorization_expiry) o.expiry_date = f.authorization_expiry;
  if (f.superseded_number) o.superseded_number = f.superseded_number;
  if (f.request_number) o.request_number = f.request_number;
  if (f.authorized_materials?.length) o.authorized_materials = f.authorized_materials;
  if (f.description) o.description = f.description;
  return o;
}

function StateChip({ inst }: { inst: CchenInstallation }) {
  if (inst.status === "superseded") return <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">Reemplazada</span>;
  const s = authorizationState(inst.authorization_number, inst.expiry_date);
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${AUTH_STATE_CLASS[s.state]}`}>
      {AUTH_STATE_LABEL[s.state]}{s.days != null && s.days >= 0 ? ` · ${s.days} d` : ""}
    </span>
  );
}

function MaterialsTable({ items }: { items: AuthorizedMaterial[] }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-muted-foreground border-b border-border">
          <th className="py-1 pr-2 font-medium">Material radiactivo</th>
          <th className="py-1 pr-2 font-medium">Forma</th>
          <th className="py-1 pr-2 font-medium text-right">Actividad [GBq]</th>
          <th className="py-1 font-medium text-right">Actividad [mCi]</th>
        </tr>
      </thead>
      <tbody>
        {items.map((m, i) => (
          <tr key={i} className="border-b border-border/50 last:border-0">
            <td className="py-1 pr-2 font-medium text-foreground">{m.nuclide}</td>
            <td className="py-1 pr-2">{m.form ?? "—"}</td>
            <td className="py-1 pr-2 text-right">{m.activity_gbq ?? "—"}</td>
            <td className="py-1 text-right">{m.activity_mci ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function InstallationCard({ inst, equipment, onEdit, onDelete, onAddEquipment, onPatched }: {
  inst: CchenInstallation;
  equipment: LinkedEquipment[];
  onEdit: () => void;
  onDelete: () => void;
  onAddEquipment: () => void;
  onPatched: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reader = useAuthorizationReader();
  const linked = equipment.filter((e) => e.cchen_installation_id === inst.id);
  const superseded = inst.status === "superseded";

  async function applyRead(f: AuthorizationFields) {
    setErr(null);
    const patch = { id: inst.id, ...installationFromRead(f) };
    const r = await fetch("/api/cchen-installations", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(d.error ?? "No se pudo actualizar"); return; }
    reader.reset();
    onPatched();
  }

  return (
    <div className={`rounded-lg border shadow-sm ${superseded ? "border-border bg-muted/40" : "border-border bg-background"}`}>
      <button className="w-full text-left px-5 py-4 flex items-start gap-3" onClick={() => setOpen((o) => !o)}>
        <div className="mt-1 p-1.5 rounded-md bg-primary/10 shrink-0"><Atom size={14} className="text-primary" /></div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-mono text-sm font-semibold text-foreground">N° {inst.authorization_number}</span>
            {inst.practice && <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{PRACTICE_LABEL[inst.practice]}</span>}
            {inst.installation_category && <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-foreground/80">{inst.installation_category} categoría</span>}
            <StateChip inst={inst} />
          </div>
          <p className="font-medium text-foreground">{inst.installation_type || "Instalación radiactiva"}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {inst.clinical_service ? <span className="font-medium text-primary">{inst.clinical_service}</span> : <span className="italic">Sin servicio asignado</span>}
            {" · "}Válida hasta <span className="font-semibold text-foreground">{fmtDate(inst.expiry_date)}</span>
            {" · "}{linked.length} equipo{linked.length === 1 ? "" : "s"} asociado{linked.length === 1 ? "" : "s"}
          </p>
        </div>
        {open ? <ChevronUp size={18} className="text-muted-foreground mt-1 shrink-0" /> : <ChevronDown size={18} className="text-muted-foreground mt-1 shrink-0" />}
      </button>

      {open && (
        <div className="px-5 pb-5 border-t border-border/50 pt-4 space-y-4 text-sm">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            <div><span className="font-medium">Explotador:</span> {inst.holder_name || "—"}</div>
            <div><span className="font-medium">RUT:</span> {inst.holder_rut || "—"}</div>
            <div><span className="font-medium">Representante legal:</span> {inst.legal_representative || "—"}</div>
            <div className="md:col-span-2"><span className="font-medium">Dirección:</span> {inst.address || "—"}</div>
            <div><span className="font-medium">Comuna:</span> {inst.comuna || "—"}</div>
            <div><span className="font-medium">Fecha de emisión:</span> {fmtDate(inst.issue_date)}</div>
            <div><span className="font-medium">Válida hasta:</span> <span className="font-semibold text-foreground">{fmtDate(inst.expiry_date)}</span></div>
            <div><span className="font-medium">N° solicitud CCHEN:</span> {inst.request_number || "—"}</div>
            {inst.superseded_number && <div className="md:col-span-3"><span className="font-medium">Dejó sin efecto la autorización N°:</span> {inst.superseded_number}</div>}
          </div>
          {!superseded && inst.expiry_date && (
            <p className="text-[11px] text-muted-foreground">La renovación debe solicitarse a la CCHEN con al menos 40 días hábiles de anticipación al vencimiento.</p>
          )}

          {!!inst.authorized_materials?.length && (
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs font-semibold text-foreground/80 mb-1">Material radiactivo autorizado (actividad semanal)</p>
              <MaterialsTable items={inst.authorized_materials} />
            </div>
          )}
          {inst.description && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground/80">Descripción de la instalación</summary>
              <p className="mt-1 whitespace-pre-line">{inst.description}</p>
            </details>
          )}

          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
            <p className="text-xs font-semibold text-foreground flex items-center gap-1.5"><ShieldCheck size={14} className="text-primary" />Autorización de operación CCHEN (PDF)</p>
            <PdfDocs
              module="equipment"
              ownerType="cchen_installation_authorization"
              ownerId={inst.id}
              title="PDF de la autorización"
              single
              inlinePreview
              emptyText="Cargue el PDF de la autorización de la CCHEN: se leerán sus datos automáticamente."
              onFileSelected={(f) => { reader.read(f); }}
            />
            <ReadResult state={reader.state} onApply={applyRead} applyLabel="Actualizar la instalación con estos datos" expect="cchen" />
            {err && <p className="text-xs text-red-700">{err}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-foreground/80 flex items-center gap-1.5"><Wrench size={13} />Equipos de esta instalación</p>
              {!superseded && (
                <button onClick={onAddEquipment} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus size={12} />Agregar equipo</button>
              )}
            </div>
            {linked.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">Sin equipos asociados (gammacámara, PET/CT, activímetro, acelerador…).</p>
            ) : (
              <ul className="text-xs space-y-1">
                {linked.map((e) => (
                  <li key={e.id} className="flex flex-wrap gap-x-2">
                    <span className="font-mono text-muted-foreground">{e.equipment_code}</span>
                    <span className="font-medium text-foreground">{e.name}</span>
                    <span className="text-muted-foreground">{[e.brand, e.model].filter(Boolean).join(" ")}{e.serial_number ? ` · S/N ${e.serial_number}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex gap-3 pt-1">
            <button onClick={onEdit} className="flex items-center gap-1 text-xs text-primary hover:underline"><Edit2 size={12} />Editar</button>
            <button onClick={onDelete} className="flex items-center gap-1 text-xs text-red-600 hover:underline"><Trash2 size={12} />Eliminar registro</button>
          </div>
        </div>
      )}
    </div>
  );
}

const EMPTY: Partial<CchenInstallation> = { installation_category: "1ª", authorized_materials: [] };

export function InstallationForm({ initial, initialFile, installations, onSaved, onClose, onSwitchToSeremi }: {
  initial: Partial<CchenInstallation>;
  initialFile?: File | null;
  installations: CchenInstallation[];
  onSaved: (msg?: string) => void;
  onClose: () => void;
  onSwitchToSeremi?: (file: File) => void;
}) {
  const [form, setForm] = useState<Partial<CchenInstallation>>({ ...EMPTY, ...initial });
  const [pdf, setPdf] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reader = useAuthorizationReader();
  const set = <K extends keyof CchenInstallation>(k: K, v: CchenInstallation[K] | string) => setForm((f) => ({ ...f, [k]: v }));

  async function pick(file: File | null) {
    setPdf(file);
    setErr(null);
    if (!file) { reader.reset(); return; }
    const f = await reader.read(file);
    if (f && f.regulator !== "seremi") {
      setForm((prev) => {
        const next = { ...prev, ...installationFromRead(f) };
        if (!prev.clinical_service && next.practice === "mn") next.clinical_service = "Medicina Nuclear";
        return next;
      });
    }
  }
  // PDF traído desde el formulario de equipos (documento CCHEN cargado allí).
  useEffect(() => { if (initialFile) void pick(initialFile); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dups = useMemo(() => findInstallationDuplicates(form, installations), [form.authorization_number, form.id, installations]); // eslint-disable-line react-hooks/exhaustive-deps
  const replaces = useMemo(() => {
    if (!form.superseded_number || form.id) return null;
    const k = form.superseded_number.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    return installations.find((i) => i.status === "active" && i.authorization_number.replace(/[^0-9A-Za-z]/g, "").toUpperCase() === k) ?? null;
  }, [form.superseded_number, form.id, installations]);

  const mats = form.authorized_materials ?? [];
  const setMat = (i: number, k: keyof AuthorizedMaterial, v: string) =>
    set("authorized_materials", mats.map((m, j) => (j === i ? { ...m, [k]: k === "nuclide" || k === "form" ? v : v === "" ? undefined : Number(v) } : m)) as AuthorizedMaterial[]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (dups.length) return;
    setSaving(true);
    setErr(null);
    try {
      const r = await fetch("/api/cchen-installations", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, authorized_materials: mats.filter((m) => m.nuclide?.trim()) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error ?? "No se pudo guardar"); return; }
      const id = form.id ?? d.id;
      if (pdf && id) {
        try {
          const prev = await fetch(`/api/module-pdfs?${new URLSearchParams({ module: "equipment", ownerType: "cchen_installation_authorization", ownerId: String(id) })}`).then((x) => x.json()).catch(() => ({ documents: [] }));
          await uploadPdfDocs({ module: "equipment", ownerType: "cchen_installation_authorization", ownerId: String(id), files: [pdf] });
          for (const doc of prev.documents ?? []) await fetch(`/api/module-pdfs?id=${doc.id}`, { method: "DELETE" });
        } catch (x) {
          setErr(`La instalación se guardó, pero el PDF no se pudo subir: ${x instanceof Error ? x.message : "error"}`);
          return;
        }
      }
      onSaved(d.replaced ? `La autorización N° ${d.replaced.authorization_number} quedó como reemplazada y sus equipos pasaron a la N° ${d.authorization_number}.` : undefined);
    } finally {
      setSaving(false);
    }
  }

  const lbl = "block text-xs font-medium text-muted-foreground mb-1";
  const inp = "w-full border border-border bg-background text-foreground rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-background rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-background px-6 py-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-foreground flex items-center gap-2">
            <Atom size={18} className="text-primary" />
            {form.id ? "Editar instalación CCHEN" : "Nueva instalación autorizada por la CCHEN"}
          </h2>
          <button onClick={onClose}><X size={20} className="text-muted-foreground" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-5">
          <section className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <label className={lbl}>PDF de la autorización de operación CCHEN (se lee automáticamente)</label>
            <input type="file" accept="application/pdf,.pdf" className="text-xs" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            <ReadResult state={reader.state} expect="cchen" onSwitch={pdf && onSwitchToSeremi ? () => onSwitchToSeremi(pdf) : undefined} switchLabel="Registrar como equipo radiológico SEREMI" />
            {pdf && <LocalPdfPreview file={pdf} height="40vh" />}
          </section>

          {dups.length > 0 && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <div>{dups.map((d) => <p key={String(d.existing.id)}>{d.message}</p>)}<p>No se puede registrar dos veces la misma autorización: edite el registro existente.</p></div>
            </div>
          )}
          {replaces && (
            <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
              Esta autorización deja sin efecto la N° {replaces.authorization_number}, ya registrada. Al guardar, esa quedará como «reemplazada» (se conserva su historial y su PDF) y sus equipos pasarán a esta.
            </p>
          )}

          <section className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>N° de autorización *</label><input required className={inp} value={form.authorization_number ?? ""} onChange={(e) => set("authorization_number", e.target.value)} placeholder="MN 038-062-042" /></div>
              <div>
                <label className={lbl}>Práctica</label>
                <select className={inp} value={form.practice ?? ""} onChange={(e) => set("practice", (e.target.value || null) as CchenInstallation["practice"])}>
                  <option value="">—</option>
                  <option value="mn">Medicina Nuclear</option>
                  <option value="rt">Radioterapia</option>
                </select>
              </div>
              <div><label className={lbl}>Servicio clínico</label><ClinicalServiceSelect className={inp} value={form.clinical_service ?? ""} onChange={(v) => set("clinical_service", v)} /></div>
            </div>
            <div><label className={lbl}>Tipo de instalación</label><input className={inp} value={form.installation_type ?? ""} onChange={(e) => set("installation_type", e.target.value)} /></div>
            <div className="grid grid-cols-4 gap-4">
              <div><label className={lbl}>Fecha de emisión</label><input type="date" className={inp} value={d10(form.issue_date)} onChange={(e) => set("issue_date", e.target.value)} /></div>
              <div><label className={lbl}>Válida hasta</label><input type="date" className={inp} value={d10(form.expiry_date)} onChange={(e) => set("expiry_date", e.target.value)} /></div>
              <div><label className={lbl}>N° solicitud</label><input className={inp} value={form.request_number ?? ""} onChange={(e) => set("request_number", e.target.value)} /></div>
              <div><label className={lbl}>Deja sin efecto N°</label><input className={inp} value={form.superseded_number ?? ""} onChange={(e) => set("superseded_number", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className={lbl}>Explotador</label><input className={inp} value={form.holder_name ?? ""} onChange={(e) => set("holder_name", e.target.value)} /></div>
              <div><label className={lbl}>RUT</label><input className={inp} value={form.holder_rut ?? ""} onChange={(e) => set("holder_rut", e.target.value)} /></div>
              <div><label className={lbl}>Representante legal</label><input className={inp} value={form.legal_representative ?? ""} onChange={(e) => set("legal_representative", e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2"><label className={lbl}>Dirección</label><input className={inp} value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} /></div>
              <div><label className={lbl}>Comuna</label><input className={inp} value={form.comuna ?? ""} onChange={(e) => set("comuna", e.target.value)} /></div>
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Material radiactivo autorizado</p>
              <button type="button" onClick={() => set("authorized_materials", [...mats, { nuclide: "" }])} className="text-xs text-primary hover:underline flex items-center gap-1"><Plus size={12} />Agregar</button>
            </div>
            {mats.length === 0 && <p className="text-xs text-muted-foreground italic">Sin materiales registrados (en radioterapia puede no aplicar).</p>}
            {mats.map((m, i) => (
              <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2">
                <input className={inp} placeholder="Radionucleido" value={m.nuclide ?? ""} onChange={(e) => setMat(i, "nuclide", e.target.value)} />
                <input className={inp} placeholder="Forma" value={m.form ?? ""} onChange={(e) => setMat(i, "form", e.target.value)} />
                <input className={inp} type="number" step="any" placeholder="GBq" value={m.activity_gbq ?? ""} onChange={(e) => setMat(i, "activity_gbq", e.target.value)} />
                <input className={inp} type="number" step="any" placeholder="mCi" value={m.activity_mci ?? ""} onChange={(e) => setMat(i, "activity_mci", e.target.value)} />
                <button type="button" onClick={() => set("authorized_materials", mats.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-red-600"><X size={16} /></button>
              </div>
            ))}
          </section>

          <div><label className={lbl}>Descripción de la instalación</label><textarea className={inp} rows={3} value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} /></div>
          <div><label className={lbl}>Notas</label><textarea className={inp} rows={2} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></div>

          {err && <p className="text-sm text-red-700">{err}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm border rounded hover:bg-muted/50">Cancelar</button>
            <button type="submit" disabled={saving || dups.length > 0 || reader.state.kind === "reading" || (reader.state.kind === "done" && reader.state.fields.regulator === "seremi")} className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:opacity-90 disabled:opacity-50">
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Pestaña «Instalaciones MN y RT · CCHEN». */
export function CchenInstallationsTab({ installations, equipment, loading, onReload, onNew, onEdit, onAddEquipment }: {
  installations: CchenInstallation[];
  equipment: LinkedEquipment[];
  loading: boolean;
  onReload: () => void;
  onNew: () => void;
  onEdit: (i: CchenInstallation) => void;
  onAddEquipment: (i: CchenInstallation) => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const current = installations.filter((i) => i.status !== "superseded");
  const history = installations.filter((i) => i.status === "superseded");
  const states = current.map((i) => authorizationState(i.authorization_number, i.expiry_date).state);
  const count = (s: string) => states.filter((x) => x === s).length;

  async function remove(i: CchenInstallation) {
    if (!confirm(`¿Eliminar el registro de la autorización N° ${i.authorization_number}? Sus equipos quedarán sin instalación asociada.`)) return;
    await fetch(`/api/cchen-installations?id=${i.id}`, { method: "DELETE" });
    onReload();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-background p-4 text-xs text-muted-foreground">
        Las instalaciones radiactivas de <b>1ª categoría</b> (medicina nuclear y radioterapia) son autorizadas por la <b>Comisión Chilena de Energía Nuclear</b>. La autorización cubre la instalación completa
        (laboratorio, salas y material radiactivo), por eso aquí se registra la instalación y luego se le asocian sus equipos.
      </div>

      {(count("vencida") > 0 || count("por_vencer") > 0) && (
        <div className={`flex items-start gap-3 rounded-lg px-4 py-3 border ${count("vencida") ? "bg-red-50 border-red-200 text-red-800" : "bg-amber-50 border-amber-200 text-amber-800"}`}>
          <ShieldCheck size={18} className="mt-0.5 shrink-0" />
          <p className="text-sm">
            {count("vencida") > 0 && <>{count("vencida")} autorización CCHEN <b>vencida</b>. </>}
            {count("por_vencer") > 0 && <>{count("por_vencer")} vence en los próximos 90 días: solicite la renovación con 40 días hábiles de anticipación.</>}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Instalaciones vigentes", value: count("vigente"), color: "text-green-700" },
          { label: "Por vencer (90 d)", value: count("por_vencer"), color: "text-amber-600" },
          { label: "Vencidas", value: count("vencida"), color: "text-red-700" },
          { label: "Equipos asociados", value: equipment.filter((e) => e.cchen_installation_id).length, color: "text-foreground" },
        ].map((k) => (
          <div key={k.label} className="bg-background border border-border rounded-lg p-4 text-center shadow-sm">
            <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{k.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Cargando instalaciones…</div>
      ) : current.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Atom size={40} className="mx-auto mb-3 opacity-30" />
          <p>No hay instalaciones CCHEN registradas.</p>
          <button onClick={onNew} className="mt-3 text-sm text-primary hover:underline">Cargar autorización CCHEN</button>
        </div>
      ) : (
        <div className="space-y-3">
          {current.map((i) => (
            <InstallationCard key={i.id} inst={i} equipment={equipment} onEdit={() => onEdit(i)} onDelete={() => remove(i)} onAddEquipment={() => onAddEquipment(i)} onPatched={onReload} />
          ))}
        </div>
      )}

      {history.length > 0 && (
        <div>
          <button onClick={() => setShowHistory((s) => !s)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <History size={13} />{showHistory ? "Ocultar" : "Ver"} autorizaciones reemplazadas ({history.length})
          </button>
          {showHistory && (
            <div className="space-y-3 mt-2">
              {history.map((i) => (
                <InstallationCard key={i.id} inst={i} equipment={equipment} onEdit={() => onEdit(i)} onDelete={() => remove(i)} onAddEquipment={() => onAddEquipment(i)} onPatched={onReload} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
