"use client";

import * as React from "react";
import { clsx } from "clsx";
import { X, Download, Mail, ExternalLink, Loader2, Upload, CheckCircle2, AlertTriangle, Search, FolderPlus, History, Send } from "lucide-react";
import type { Carpeta, Documento } from "@/lib/ordenamiento";
import { subirDocumento, type ProgresoSubida } from "./subida";
import { BotonPri, BotonSec, formatoTamano, rutaDe } from "./ordenamiento-app";

function Marco({ titulo, subtitulo, onClose, children, pie, ancho = "max-w-lg" }: {
  titulo: React.ReactNode; subtitulo?: React.ReactNode; onClose: () => void; children: React.ReactNode; pie?: React.ReactNode; ancho?: string;
}) {
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 md:p-6">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" className={clsx("relative z-10 flex max-h-full w-full flex-col rounded-xl border border-border bg-surface shadow-2xl", ancho)}>
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold">{titulo}</h3>
            {subtitulo ? <div className="truncate text-xs text-muted-foreground">{subtitulo}</div> : null}
          </div>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {pie ? <footer className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">{pie}</footer> : null}
      </div>
    </div>
  );
}

const campo = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/30";

/* ─── Vista previa ───────────────────────────────────────────────────── */

interface Detalle {
  documento: Documento;
  versiones: { id: number; titulo: string; version: number; creado_en: string; subido_por: string | null; estado: string }[];
  envios: { destinatario: string; nombre: string | null; enviado_por: string | null; ok: boolean; enviado_en: string }[];
}

export function ModalVistaPrevia({ id, pagina, paginasCoincidentes, carpetas, consulta, onClose, onEnviar, onAbrir }: {
  id: number; pagina: number | null; paginasCoincidentes?: number[]; carpetas: Carpeta[]; consulta: string;
  onClose: () => void; onEnviar: (d: Documento) => void; onAbrir: (id: number) => void;
}) {
  const [det, setDet] = React.useState<Detalle | null>(null);
  const [pag, setPag] = React.useState<number | null>(pagina);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    setDet(null);
    fetch(`/api/ordenamiento/documentos/${id}`).then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setDet(j);
    }).catch((e) => setErr(String(e.message ?? e)));
  }, [id]);
  React.useEffect(() => setPag(pagina), [pagina, id]);
  const d = det?.documento;
  const url = `/api/ordenamiento/documentos/${id}/archivo`;
  const termino = consulta.trim().split(/\s+/)[0] ?? "";
  const hash = [pag ? `page=${pag}` : "", termino ? `search=${encodeURIComponent(termino)}` : "", "view=FitH"].filter(Boolean).join("&");
  return (
    <Marco
      ancho="max-w-6xl h-[92vh]"
      titulo={d?.titulo ?? "Documento"}
      subtitulo={d ? [rutaDe(carpetas, d.carpeta_id).join(" › "), d.paginas ? `${d.paginas} pág.` : "", formatoTamano(d.size_bytes)].filter(Boolean).join(" · ") : ""}
      onClose={onClose}
      pie={d ? (
        <>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-muted"><ExternalLink className="h-4 w-4" /> Abrir en pestaña nueva</a>
          <a href={`${url}?dl=1`} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-muted"><Download className="h-4 w-4" /> Descargar PDF</a>
          <BotonPri icon={<Mail className="h-4 w-4" />} onClick={() => onEnviar(d)}>Enviar por correo</BotonPri>
        </>
      ) : null}
    >
      {err ? <p className="p-5 text-sm text-danger">{err}</p> : null}
      <div className="flex h-full min-h-[60vh] flex-col md:flex-row">
        <div className="min-h-[55vh] flex-1 bg-muted/40">
          {d && d.tiene_archivo ? (
            <iframe key={`${id}-${pag}`} src={`${url}#${hash}`} title={d.titulo} className="h-full min-h-[55vh] w-full border-0" />
          ) : d ? (
            <p className="p-6 text-sm text-muted-foreground">Este documento aún no tiene archivo PDF. Use «Subir PDF» en la biblioteca.</p>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando…</div>
          )}
        </div>
        {d ? (
          <aside className="w-full shrink-0 space-y-4 border-t border-border p-4 text-sm md:w-64 md:border-l md:border-t-0">
            {paginasCoincidentes?.length ? (
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coincidencias</div>
                <div className="flex flex-wrap gap-1">
                  {paginasCoincidentes.map((p) => (
                    <button key={p} onClick={() => setPag(p)} className={clsx("rounded border px-2 py-0.5 text-xs", p === pag ? "border-accent bg-accent text-accent-foreground" : "border-border hover:border-accent")}>Pág. {p}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {d.estado !== "vigente" ? (
              <div className="rounded-md bg-warning-subtle px-3 py-2 text-xs text-warning">
                {d.estado === "reemplazado" ? "Versión anterior: fue reemplazada por una versión actualizada." : "Documento en la papelera."}
                {d.reemplazado_por_id ? <button className="ml-1 underline" onClick={() => onAbrir(d.reemplazado_por_id!)}>Ver versión vigente</button> : null}
              </div>
            ) : null}
            {d.notas ? <div><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notas</div><p className="whitespace-pre-wrap">{d.notas}</p></div> : null}
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Archivo</div>
              <p className="break-words text-xs">{d.archivo_nombre}</p>
              <p className="text-xs text-muted-foreground">{d.origen === "drive" ? "Importado de la carpeta de Drive" : `Subido por ${d.subido_por ?? "—"}`} · {new Date(d.creado_en).toLocaleDateString("es-CL")}</p>
            </div>
            {det && det.versiones.length > 1 ? (
              <div>
                <div className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><History className="h-3.5 w-3.5" /> Versiones</div>
                <ul className="space-y-1 text-xs">
                  {det.versiones.map((v) => (
                    <li key={v.id}>
                      <button onClick={() => onAbrir(v.id)} className={clsx("text-left hover:underline", v.id === d.id ? "font-semibold text-accent" : "")}>v{v.version} · {new Date(v.creado_en).toLocaleDateString("es-CL")}{v.estado === "vigente" ? " (vigente)" : ""}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {det?.envios.length ? (
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enviado a</div>
                <ul className="space-y-1 text-xs">
                  {det.envios.map((e, i) => (
                    <li key={i} className={e.ok ? "" : "text-danger"}>{e.nombre ?? e.destinatario} · {new Date(e.enviado_en).toLocaleDateString("es-CL")}{e.ok ? "" : " (falló)"}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </Marco>
  );
}

/* ─── Enviar por correo ──────────────────────────────────────────────── */

interface Trabajador { rut: string; name: string; service: string | null; role: string | null; email: string }

export function ModalEnviar({ doc, usuario, onClose }: { doc: Documento; usuario: string; onClose: () => void }) {
  const [lista, setLista] = React.useState<Trabajador[]>([]);
  const [filtro, setFiltro] = React.useState("");
  const [elegidos, setElegidos] = React.useState<{ email: string; nombre?: string }[]>([]);
  const [manual, setManual] = React.useState("");
  const [mensaje, setMensaje] = React.useState("");
  const [enviando, setEnviando] = React.useState(false);
  const [resultado, setResultado] = React.useState<{ ok: boolean; texto: string } | null>(null);
  React.useEffect(() => {
    fetch("/api/ordenamiento/destinatarios").then((r) => r.json()).then((j) => setLista(j.destinatarios ?? [])).catch(() => {});
  }, []);
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const visibles = filtro.trim()
    ? lista.filter((t) => norm(`${t.name} ${t.service ?? ""} ${t.email}`).includes(norm(filtro.trim()))).slice(0, 30)
    : lista.slice(0, 30);
  const agregar = (email: string, nombre?: string) => {
    if (!elegidos.some((e) => e.email.toLowerCase() === email.toLowerCase())) setElegidos((s) => [...s, { email, nombre }]);
  };
  const agregarManual = () => {
    for (const e of manual.split(/[\s,;]+/).filter(Boolean)) if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) agregar(e);
    setManual("");
  };
  const enviar = async () => {
    setEnviando(true);
    setResultado(null);
    try {
      const r = await fetch(`/api/ordenamiento/documentos/${doc.id}/enviar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinatarios: elegidos, mensaje, enviado_por: usuario }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se pudo enviar.");
      const fallos = (j.resultados ?? []).filter((x: { ok: boolean }) => !x.ok);
      setResultado({ ok: true, texto: fallos.length ? `Enviado, salvo a: ${fallos.map((f: { email: string }) => f.email).join(", ")}` : `Documento enviado a ${elegidos.length} destinatario${elegidos.length === 1 ? "" : "s"}.` });
    } catch (e) {
      setResultado({ ok: false, texto: String((e as Error).message ?? e) });
    } finally {
      setEnviando(false);
    }
  };
  const grande = (doc.size_bytes ?? 0) > 20 * 1024 * 1024;
  return (
    <Marco
      ancho="max-w-xl"
      titulo="Enviar documento por correo"
      subtitulo={doc.titulo}
      onClose={onClose}
      pie={
        resultado?.ok ? <BotonPri onClick={onClose}>Cerrar</BotonPri> : (
          <>
            <BotonSec onClick={onClose}>Cancelar</BotonSec>
            <BotonPri icon={enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} disabled={!elegidos.length || enviando || grande} onClick={enviar}>
              Enviar {elegidos.length ? `(${elegidos.length})` : ""}
            </BotonPri>
          </>
        )
      }
    >
      <div className="space-y-4 p-5">
        {grande ? <p className="rounded-md bg-warning-subtle px-3 py-2 text-xs text-warning">Este PDF pesa {formatoTamano(doc.size_bytes)} y supera el máximo de 20 MB que admite el correo. Descárguelo y compártalo por otra vía.</p> : null}
        <div>
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Trabajadores (con correo registrado)</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input data-rpms-linker="off" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar por nombre, servicio o correo…" className={clsx(campo, "pl-9")} />
          </div>
          <ul className="mt-1.5 max-h-44 overflow-auto rounded-md border border-border">
            {visibles.length === 0 ? <li className="px-3 py-2 text-xs text-muted-foreground">{lista.length ? "Sin coincidencias." : "No hay trabajadores con correo registrado."}</li> : null}
            {visibles.map((t) => {
              const ya = elegidos.some((e) => e.email.toLowerCase() === t.email.toLowerCase());
              return (
                <li key={t.rut + t.email}>
                  <button disabled={ya} onClick={() => agregar(t.email, t.name)} className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50">
                    <span className="min-w-0"><span className="block truncate">{t.name}</span><span className="block truncate text-[11px] text-muted-foreground">{[t.service, t.email].filter(Boolean).join(" · ")}</span></span>
                    <span className="shrink-0 text-xs text-accent">{ya ? "Agregado" : "Agregar"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Otro correo</label>
          <div className="flex gap-2">
            <input value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === "Enter" && agregarManual()} placeholder="nombre@dominio.cl" className={campo} />
            <BotonSec onClick={agregarManual}>Agregar</BotonSec>
          </div>
        </div>
        {elegidos.length ? (
          <div className="flex flex-wrap gap-1.5">
            {elegidos.map((e) => (
              <span key={e.email} className="inline-flex items-center gap-1 rounded-full bg-accent-subtle px-2.5 py-1 text-xs text-accent">
                {e.nombre ? `${e.nombre} <${e.email}>` : e.email}
                <button onClick={() => setElegidos((s) => s.filter((x) => x.email !== e.email))} aria-label="Quitar"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Mensaje (opcional)</label>
          <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={3} className={campo} placeholder="Ej.: Para su lectura antes de la capacitación del lunes." />
        </div>
        <p className="text-[11px] text-muted-foreground">Se envía desde la cuenta de Protección Radiológica con el PDF adjunto y queda registrado en el historial del documento.</p>
        {resultado ? (
          <p className={clsx("flex items-center gap-2 rounded-md px-3 py-2 text-sm", resultado.ok ? "bg-success-subtle text-success" : "bg-danger-subtle text-danger")}>
            {resultado.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />} {resultado.texto}
          </p>
        ) : null}
      </div>
    </Marco>
  );
}

/* ─── Subir / reemplazar / completar ─────────────────────────────────── */

export type ModoSubida = "nuevo" | "reemplazar" | "completar";

export function opcionesCarpetas(carpetas: Carpeta[]) {
  const out: { id: number | null; etiqueta: string }[] = [{ id: null, etiqueta: "(Raíz)" }];
  const rec = (parent: number | null, nivel: number) => {
    for (const c of carpetas.filter((x) => x.parent_id === parent).sort((a, b) => a.orden - b.orden)) {
      out.push({ id: c.id, etiqueta: `${"   ".repeat(nivel)}${c.nombre}` });
      rec(c.id, nivel + 1);
    }
  };
  rec(null, 0);
  return out;
}

export function ModalSubir({ modo, doc, carpetaInicial, carpetas, usuario, onClose, onListo }: {
  modo: ModoSubida; doc?: Documento; carpetaInicial: number | null; carpetas: Carpeta[]; usuario: string; onClose: () => void; onListo: () => void;
}) {
  const [archivos, setArchivos] = React.useState<File[]>([]);
  const [carpeta, setCarpeta] = React.useState<number | null>(carpetaInicial);
  const [titulo, setTitulo] = React.useState(modo === "nuevo" ? "" : doc?.titulo ?? "");
  const [notas, setNotas] = React.useState("");
  const [progreso, setProgreso] = React.useState<Record<string, ProgresoSubida & { error?: string }>>({});
  const [trabajando, setTrabajando] = React.useState(false);
  const [terminado, setTerminado] = React.useState(false);
  const multiple = modo === "nuevo";

  const elegir = (lista: FileList | null) => {
    const pdfs = Array.from(lista ?? []).filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    setArchivos(multiple ? pdfs : pdfs.slice(0, 1));
    if (!multiple && pdfs[0] && modo === "reemplazar" && !titulo) setTitulo(pdfs[0].name.replace(/\.pdf$/i, ""));
  };

  const iniciar = async () => {
    setTrabajando(true);
    for (const f of archivos) {
      try {
        await subirDocumento({
          archivo: f,
          titulo: archivos.length === 1 ? titulo.trim() || undefined : undefined,
          carpetaId: carpeta,
          notas,
          subidoPor: usuario,
          reemplazaId: modo === "reemplazar" ? doc?.id : null,
          completaId: modo === "completar" ? doc?.id : null,
          onProgreso: (p) => setProgreso((s) => ({ ...s, [f.name]: p })),
        });
      } catch (e) {
        setProgreso((s) => ({ ...s, [f.name]: { fase: "error", porcentaje: 0, error: String((e as Error).message ?? e) } }));
      }
    }
    setTrabajando(false);
    setTerminado(true);
    onListo();
  };

  const tituloModal = modo === "reemplazar" ? "Reemplazar por versión actualizada" : modo === "completar" ? "Subir el PDF de este documento" : "Subir documentos";
  return (
    <Marco
      ancho="max-w-xl"
      titulo={tituloModal}
      subtitulo={doc?.titulo}
      onClose={trabajando ? () => {} : onClose}
      pie={terminado ? <BotonPri onClick={onClose}>Listo</BotonPri> : (
        <>
          <BotonSec onClick={onClose} disabled={trabajando}>Cancelar</BotonSec>
          <BotonPri icon={trabajando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} disabled={!archivos.length || trabajando} onClick={iniciar}>
            {modo === "reemplazar" ? "Reemplazar" : "Subir"}
          </BotonPri>
        </>
      )}
    >
      <div className="space-y-4 p-5">
        {modo === "reemplazar" ? (
          <p className="rounded-md bg-info-subtle px-3 py-2 text-xs text-info">
            La versión actual pasa a «Versiones anteriores» (no se borra) y la nueva ocupa su lugar en la biblioteca y el buscador.
          </p>
        ) : null}
        <label
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-background px-4 py-8 text-center hover:border-accent"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); elegir(e.dataTransfer.files); }}
        >
          <Upload className="h-6 w-6 text-accent" />
          <span className="text-sm font-medium">{archivos.length ? archivos.map((f) => f.name).join(", ") : multiple ? "Arrastre aquí los PDF o haga clic para elegirlos" : "Arrastre aquí el PDF o haga clic para elegirlo"}</span>
          <span className="text-xs text-muted-foreground">Solo PDF · hasta 100 MB por archivo</span>
          <input type="file" accept="application/pdf,.pdf" multiple={multiple} className="hidden" onChange={(e) => elegir(e.target.files)} />
        </label>
        {modo === "nuevo" ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted-foreground">Carpeta</label>
            <select value={carpeta ?? ""} onChange={(e) => setCarpeta(e.target.value ? Number(e.target.value) : null)} className={campo}>
              {opcionesCarpetas(carpetas).map((o) => <option key={o.id ?? "raiz"} value={o.id ?? ""}>{o.etiqueta}</option>)}
            </select>
          </div>
        ) : null}
        {archivos.length <= 1 && modo !== "completar" ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted-foreground">Nombre que se mostrará</label>
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Si lo deja vacío se usa el nombre del archivo" className={campo} />
          </div>
        ) : null}
        {modo !== "completar" ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted-foreground">Notas (opcional)</label>
            <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej.: Reemplaza la versión 2019; publicada en Diario Oficial el…" className={campo} />
          </div>
        ) : null}
        {Object.keys(progreso).length ? (
          <ul className="space-y-2">
            {Object.entries(progreso).map(([nombre, p]) => (
              <li key={nombre} className="text-xs">
                <div className="flex justify-between gap-2">
                  <span className="truncate">{nombre}</span>
                  <span className={clsx("shrink-0", p.fase === "error" ? "text-danger" : p.fase === "listo" ? "text-success" : "text-muted-foreground")}>
                    {p.fase === "subiendo" ? `Subiendo ${Math.round(p.porcentaje)}%` : p.fase === "registrando" ? "Registrando…" : p.fase === "leyendo" ? `Indexando texto · ${p.detalle ?? ""}` : p.fase === "listo" ? "Listo" : p.error}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={clsx("h-full rounded-full", p.fase === "error" ? "bg-danger" : p.fase === "listo" ? "bg-success" : "bg-accent")} style={{ width: `${p.fase === "error" ? 100 : p.porcentaje}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Marco>
  );
}

/* ─── Renombrar / mover ──────────────────────────────────────────────── */

export function ModalEditar({ doc, carpetas, onClose, onListo }: { doc: Documento; carpetas: Carpeta[]; onClose: () => void; onListo: () => void }) {
  const [titulo, setTitulo] = React.useState(doc.titulo);
  const [carpeta, setCarpeta] = React.useState<number | null>(doc.carpeta_id);
  const [notas, setNotas] = React.useState(doc.notas ?? "");
  const [guardando, setGuardando] = React.useState(false);
  const guardar = async () => {
    setGuardando(true);
    await fetch(`/api/ordenamiento/documentos/${doc.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo, carpeta_id: carpeta, notas }) });
    setGuardando(false);
    onListo();
  };
  return (
    <Marco titulo="Renombrar o mover" subtitulo={doc.archivo_nombre} onClose={onClose} pie={<><BotonSec onClick={onClose}>Cancelar</BotonSec><BotonPri disabled={guardando || !titulo.trim()} onClick={guardar}>Guardar</BotonPri></>}>
      <div className="space-y-4 p-5">
        <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">Nombre</label><input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={campo} /></div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Carpeta</label>
          <select value={carpeta ?? ""} onChange={(e) => setCarpeta(e.target.value ? Number(e.target.value) : null)} className={campo}>
            {opcionesCarpetas(carpetas).map((o) => <option key={o.id ?? "raiz"} value={o.id ?? ""}>{o.etiqueta}</option>)}
          </select>
        </div>
        <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">Notas</label><textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} className={campo} /></div>
      </div>
    </Marco>
  );
}

/* ─── Nueva carpeta ──────────────────────────────────────────────────── */

export function ModalCarpeta({ parentId, carpetas, onClose, onListo }: { parentId: number | null; carpetas: Carpeta[]; onClose: () => void; onListo: (id: number) => void }) {
  const [nombre, setNombre] = React.useState("");
  const [padre, setPadre] = React.useState<number | null>(parentId);
  const [err, setErr] = React.useState<string | null>(null);
  const crear = async () => {
    const r = await fetch("/api/ordenamiento/carpetas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, parent_id: padre }) });
    const j = await r.json();
    if (!r.ok) return setErr(j.error ?? "Error");
    onListo(j.carpeta.id);
  };
  return (
    <Marco titulo={<span className="inline-flex items-center gap-2"><FolderPlus className="h-4 w-4 text-accent" /> Nueva carpeta</span>} onClose={onClose} pie={<><BotonSec onClick={onClose}>Cancelar</BotonSec><BotonPri disabled={!nombre.trim()} onClick={crear}>Crear</BotonPri></>}>
      <div className="space-y-4 p-5">
        <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">Nombre</label><input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && nombre.trim() && crear()} placeholder="Ej.: 6.- CIRCULARES INTERNAS" className={campo} /></div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Dentro de</label>
          <select value={padre ?? ""} onChange={(e) => setPadre(e.target.value ? Number(e.target.value) : null)} className={campo}>
            {opcionesCarpetas(carpetas).map((o) => <option key={o.id ?? "raiz"} value={o.id ?? ""}>{o.etiqueta}</option>)}
          </select>
        </div>
        {err ? <p className="text-sm text-danger">{err}</p> : null}
      </div>
    </Marco>
  );
}
