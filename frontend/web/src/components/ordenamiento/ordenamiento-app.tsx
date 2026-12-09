"use client";

/**
 * Ordenamiento Nuclear y Radiológico — biblioteca de normativa con buscador
 * de texto completo (nombre + contenido, sin tildes, tolerante a errores),
 * vista previa, descarga, envío por correo, subida de nuevos documentos,
 * reemplazo de versiones y papelera.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import {
  Search, X, FolderOpen, Folder, FileText, Eye, Download, Mail, Upload, FolderPlus, ChevronRight, ChevronDown,
  MoreVertical, RefreshCw, Trash2, Pencil, Loader2, Sparkles, Library, RotateCcw, History, AlertTriangle,
} from "lucide-react";
import type { Carpeta, Documento, RespuestaBusqueda, ResultadoBusqueda } from "@/lib/ordenamiento";
import { ModalVistaPrevia, ModalEnviar, ModalSubir, ModalEditar, ModalCarpeta, type ModoSubida } from "./ordenamiento-modales";

interface EstadoImportacion { total: number; completos: number; pendientes_archivo: string[]; terminado: boolean }
interface Arbol { carpetas: Carpeta[]; documentos: Documento[]; importacion: EstadoImportacion }

export type Vista = "biblioteca" | "papelera";

export function formatoTamano(b: number | null | undefined) {
  if (!b) return "";
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

export function rutaDe(carpetas: Carpeta[], id: number | null): string[] {
  const out: string[] = [];
  let c = carpetas.find((x) => x.id === id);
  let g = 0;
  while (c && g++ < 20) {
    out.unshift(c.nombre);
    const p = c.parent_id;
    c = carpetas.find((x) => x.id === p);
  }
  return out;
}

function useDebounce<T>(v: T, ms: number) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export function OrdenamientoApp({ vista = "biblioteca" }: { vista?: Vista }) {
  const router = useRouter();
  const params = useSearchParams();
  const [arbol, setArbol] = React.useState<Arbol | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [q, setQ] = React.useState(params.get("q") ?? "");
  const [carpetaFiltro, setCarpetaFiltro] = React.useState<number | null>(null);
  const [busqueda, setBusqueda] = React.useState<RespuestaBusqueda | null>(null);
  const [buscando, setBuscando] = React.useState(false);
  const [abiertas, setAbiertas] = React.useState<Set<number>>(new Set());
  const [usuario, setUsuario] = React.useState<string>("");

  const [vistaPrevia, setVistaPrevia] = React.useState<{ id: number; pagina?: number | null; paginas?: number[] } | null>(null);
  const [enviar, setEnviar] = React.useState<Documento | null>(null);
  const [subir, setSubir] = React.useState<{ modo: ModoSubida; doc?: Documento; carpetaId?: number | null } | null>(null);
  const [editar, setEditar] = React.useState<Documento | null>(null);
  const [nuevaCarpeta, setNuevaCarpeta] = React.useState<{ parentId: number | null } | null>(null);
  const [importando, setImportando] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const importRef = React.useRef(false);

  const cargar = React.useCallback(async () => {
    try {
      const r = await fetch("/api/ordenamiento", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Error");
      setArbol(j);
      setError(null);
      return j as Arbol;
    } catch (e) {
      setError(String((e as Error).message ?? e));
      return null;
    }
  }, []);

  React.useEffect(() => {
    cargar().then((a) => {
      if (a) setAbiertas(new Set(a.carpetas.filter((c) => c.parent_id === null).map((c) => c.id)));
    });
    fetch("/api/auth/session").then((r) => r.json()).then((j) => {
      const u = j?.user;
      if (u) setUsuario(String(u.full_name ?? u.name ?? u.email ?? ""));
    }).catch(() => {});
  }, [cargar]);

  // Importación inicial automática (por tandas, reanudable)
  React.useEffect(() => {
    if (!arbol || arbol.importacion.terminado || importRef.current || !arbol.importacion.total) return;
    importRef.current = true;
    (async () => {
      setImportando(`Importando documentos… ${arbol.importacion.completos} de ${arbol.importacion.total}`);
      for (let i = 0; i < 40; i++) {
        const r = await fetch("/api/ordenamiento/importar", { method: "POST" });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          setImportando(null);
          setError(j.error ?? "Error en la importación");
          break;
        }
        setImportando(`Importando documentos… ${j.completos} de ${j.total}`);
        await cargar();
        if (j.terminado) break;
      }
      setImportando(null);
      importRef.current = false;
    })();
  }, [arbol, cargar]);

  // Abrir documento desde un enlace (?doc=ID&pag=N), p. ej. desde la búsqueda global
  React.useEffect(() => {
    const doc = Number(params.get("doc"));
    if (doc) setVistaPrevia({ id: doc, pagina: Number(params.get("pag")) || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atajo "/" para enfocar el buscador
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const qDeb = useDebounce(q, 180);
  React.useEffect(() => {
    const texto = qDeb.trim();
    if (!texto) {
      setBusqueda(null);
      return;
    }
    const ctrl = new AbortController();
    setBuscando(true);
    const p = new URLSearchParams({ q: texto });
    if (carpetaFiltro) p.set("carpeta", String(carpetaFiltro));
    fetch(`/api/ordenamiento/buscar?${p}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => setBusqueda(j))
      .catch(() => {})
      .finally(() => setBuscando(false));
    return () => ctrl.abort();
  }, [qDeb, carpetaFiltro, arbol?.importacion.completos]);

  const carpetas = arbol?.carpetas ?? [];
  const docs = arbol?.documentos ?? [];
  const vigentes = docs.filter((d) => d.estado === "vigente");
  const raiz = carpetas.filter((c) => c.parent_id === null).sort((a, b) => a.orden - b.orden);
  const docsPorId = new Map(docs.map((d) => [d.id, d]));

  const acciones = {
    ver: (d: { id: number }, pagina?: number | null, paginas?: number[]) => setVistaPrevia({ id: d.id, pagina, paginas }),
    enviar: (d: Documento) => setEnviar(d),
    reemplazar: (d: Documento) => setSubir({ modo: "reemplazar", doc: d }),
    completar: (d: Documento) => setSubir({ modo: "completar", doc: d }),
    editar: (d: Documento) => setEditar(d),
    eliminar: async (d: Documento) => {
      if (!window.confirm(`¿Enviar "${d.titulo}" a la papelera?\nPodrá restaurarlo desde "Papelera y versiones anteriores".`)) return;
      await fetch(`/api/ordenamiento/documentos/${d.id}`, { method: "DELETE" });
      await cargar();
    },
    restaurar: async (d: Documento) => {
      await fetch(`/api/ordenamiento/documentos/${d.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restaurar: true }) });
      await cargar();
    },
    borrarDefinitivo: async (d: Documento) => {
      if (!window.confirm(`¿Borrar definitivamente "${d.titulo}" y su archivo? Esta acción no se puede deshacer.`)) return;
      await fetch(`/api/ordenamiento/documentos/${d.id}?definitivo=1`, { method: "DELETE" });
      await cargar();
    },
  };

  const totalPaginas = vigentes.reduce((s, d) => s + (d.paginas ?? 0), 0);

  return (
    <div className="mx-auto max-w-[1300px] space-y-5 p-4 md:p-6">
      {/* Encabezado */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Library className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight md:text-2xl">Ordenamiento Nuclear y Radiológico</h1>
            <p className="text-sm text-muted-foreground">
              {vista === "papelera"
                ? "Documentos eliminados y versiones anteriores reemplazadas."
                : `${vigentes.length} documentos vigentes · ${totalPaginas.toLocaleString("es-CL")} páginas indexadas · ordenados según la pirámide normativa`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {vista === "biblioteca" ? (
            <>
              <BotonSec icon={<FolderPlus className="h-4 w-4" />} onClick={() => setNuevaCarpeta({ parentId: null })}>Nueva carpeta</BotonSec>
              <BotonPri icon={<Upload className="h-4 w-4" />} onClick={() => setSubir({ modo: "nuevo", carpetaId: carpetaFiltro })}>Subir documento</BotonPri>
            </>
          ) : (
            <Link href="/ordenamiento" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium hover:bg-muted">
              <Library className="h-4 w-4" /> Volver a la biblioteca
            </Link>
          )}
        </div>
      </header>

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-sm text-danger">
          <AlertTriangle className="h-4 w-4" /> {error}
          <button className="ml-auto underline" onClick={() => cargar()}>Reintentar</button>
        </div>
      ) : null}

      {importando ? (
        <div className="rounded-lg border border-accent/30 bg-accent-subtle px-4 py-3 text-sm">
          <div className="flex items-center gap-2 font-medium text-accent">
            <Loader2 className="h-4 w-4 animate-spin" /> {importando}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Se copian los PDF de la carpeta de Drive y se indexa su contenido. Puede seguir usando la página.</p>
          {arbol?.importacion.total ? (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(arbol.importacion.completos / arbol.importacion.total) * 100}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}

      {vista === "papelera" ? (
        <Papelera docs={docs} carpetas={carpetas} acciones={acciones} docsPorId={docsPorId} />
      ) : (
        <>
          {/* Buscador */}
          <section className="rounded-xl border border-border bg-surface p-4 shadow-sm md:p-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQ("");
                  if (e.key === "Enter" && busqueda?.resultados[0]) {
                    const r = busqueda.resultados[0];
                    acciones.ver(r, r.pagina_fragmento, r.paginas_coincidentes);
                  }
                }}
                placeholder="Busque por nombre o por lo que dice el documento: p. ej. «límite de dosis embarazada», «DS 3», «blindaje acelerador»…"
                className="h-14 w-full rounded-lg border border-input bg-background pl-12 pr-24 text-base outline-none transition focus:border-accent focus:ring-2 focus:ring-ring/30"
                aria-label="Buscar en el Ordenamiento Nuclear y Radiológico"
              />
              <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
                {buscando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
                {q ? (
                  <button onClick={() => { setQ(""); inputRef.current?.focus(); }} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Limpiar búsqueda">
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline">/</kbd>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Chip activo={carpetaFiltro === null} onClick={() => setCarpetaFiltro(null)}>Todo</Chip>
              {raiz.map((c) => (
                <Chip key={c.id} activo={carpetaFiltro === c.id} onClick={() => setCarpetaFiltro(carpetaFiltro === c.id ? null : c.id)}>
                  {nombreCorto(c.nombre)}
                </Chip>
              ))}
            </div>
          </section>

          {q.trim() ? (
            <Resultados busqueda={busqueda} cargando={buscando && !busqueda} acciones={acciones} docsPorId={docsPorId} onSugerencia={(s) => setQ(s)} />
          ) : (
            <section className="rounded-xl border border-border bg-surface">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                <h2 className="text-[15px] font-semibold">Biblioteca normativa</h2>
                <div className="flex gap-3 text-xs">
                  <button className="text-accent hover:underline" onClick={() => setAbiertas(new Set(carpetas.map((c) => c.id)))}>Expandir todo</button>
                  <button className="text-accent hover:underline" onClick={() => setAbiertas(new Set())}>Contraer todo</button>
                </div>
              </header>
              {!arbol ? (
                <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Cargando…</div>
              ) : (
                <ul className="divide-y divide-border">
                  <NivelArbol
                    parentId={null}
                    nivel={0}
                    carpetas={carpetas}
                    docs={vigentes}
                    abiertas={abiertas}
                    filtro={carpetaFiltro}
                    toggle={(id) => setAbiertas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
                    acciones={acciones}
                    onSubirAqui={(id) => setSubir({ modo: "nuevo", carpetaId: id })}
                    onCarpetaAqui={(id) => setNuevaCarpeta({ parentId: id })}
                  />
                </ul>
              )}
            </section>
          )}
          <p className="text-center text-xs text-muted-foreground">
            ¿Buscas un documento eliminado o una versión anterior? <Link href="/ordenamiento/papelera" className="text-accent hover:underline">Papelera y versiones anteriores</Link>
          </p>
        </>
      )}

      {vistaPrevia ? (
        <ModalVistaPrevia
          id={vistaPrevia.id}
          pagina={vistaPrevia.pagina ?? null}
          paginasCoincidentes={vistaPrevia.paginas}
          carpetas={carpetas}
          consulta={q}
          onClose={() => {
            setVistaPrevia(null);
            if (params.get("doc")) router.replace("/ordenamiento" + (q ? `?q=${encodeURIComponent(q)}` : ""));
          }}
          onEnviar={(d) => setEnviar(d)}
          onAbrir={(id) => setVistaPrevia({ id })}
        />
      ) : null}
      {enviar ? <ModalEnviar doc={enviar} usuario={usuario} onClose={() => setEnviar(null)} /> : null}
      {subir ? (
        <ModalSubir
          modo={subir.modo}
          doc={subir.doc}
          carpetaInicial={subir.carpetaId ?? subir.doc?.carpeta_id ?? null}
          carpetas={carpetas}
          usuario={usuario}
          onClose={() => setSubir(null)}
          onListo={() => { cargar(); }}
        />
      ) : null}
      {editar ? <ModalEditar doc={editar} carpetas={carpetas} onClose={() => setEditar(null)} onListo={() => { setEditar(null); cargar(); }} /> : null}
      {nuevaCarpeta ? (
        <ModalCarpeta parentId={nuevaCarpeta.parentId} carpetas={carpetas} onClose={() => setNuevaCarpeta(null)} onListo={(id) => { setNuevaCarpeta(null); cargar().then(() => setAbiertas((s) => new Set([...s, id]))); }} />
      ) : null}
    </div>
  );
}

/* ─── Piezas ──────────────────────────────────────────────────────────── */

export function BotonPri({ icon, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ReactNode }) {
  return (
    <button {...p} className={clsx("inline-flex h-9 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50", p.className)}>
      {icon}{children}
    </button>
  );
}
export function BotonSec({ icon, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ReactNode }) {
  return (
    <button {...p} className={clsx("inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium hover:bg-muted disabled:opacity-50", p.className)}>
      {icon}{children}
    </button>
  );
}

function Chip({ activo, children, onClick }: { activo: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3 py-1 text-xs font-medium transition",
        activo ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background text-foreground/80 hover:border-accent/50",
      )}
    >
      {children}
    </button>
  );
}

/** "3.-NORMAS TECNICAS-REGLAMENTOS-…" → "3. Normas técnicas" para los filtros. */
function nombreCorto(n: string) {
  const m = n.match(/^\s*(\d+)\s*\.?-?\s*(.*)$/);
  const cuerpo = ((m ? m[2] : n) ?? "").split(/\s*[-(]\s*/)[0]!.trim();
  const bonito = cuerpo.charAt(0).toUpperCase() + cuerpo.slice(1).toLowerCase();
  return m ? `${m[1]}. ${bonito}` : bonito;
}

type Acciones = {
  ver: (d: { id: number }, pagina?: number | null, paginas?: number[]) => void;
  enviar: (d: Documento) => void;
  reemplazar: (d: Documento) => void;
  completar: (d: Documento) => void;
  editar: (d: Documento) => void;
  eliminar: (d: Documento) => void;
  restaurar: (d: Documento) => void;
  borrarDefinitivo: (d: Documento) => void;
};

function NivelArbol(props: {
  parentId: number | null; nivel: number; carpetas: Carpeta[]; docs: Documento[]; abiertas: Set<number>; filtro: number | null;
  toggle: (id: number) => void; acciones: Acciones; onSubirAqui: (id: number) => void; onCarpetaAqui: (id: number) => void;
}) {
  const { parentId, nivel, carpetas, docs, abiertas, filtro } = props;
  const subs = carpetas.filter((c) => c.parent_id === parentId && (nivel > 0 || filtro === null || c.id === filtro));
  const archivos = docs.filter((d) => d.carpeta_id === parentId && (nivel > 0 || filtro === null));
  type Item = { tipo: "c"; c: Carpeta } | { tipo: "d"; d: Documento };
  const items: Item[] = [...subs.map((c) => ({ tipo: "c" as const, c })), ...archivos.map((d) => ({ tipo: "d" as const, d }))].sort((a, b) => {
    const oa = a.tipo === "c" ? a.c.orden : a.d.orden;
    const ob = b.tipo === "c" ? b.c.orden : b.d.orden;
    return oa - ob;
  });
  return (
    <>
      {items.map((it) =>
        it.tipo === "c" ? (
          <NodoCarpeta key={`c${it.c.id}`} {...props} carpeta={it.c} />
        ) : (
          <FilaDocumento key={`d${it.d.id}`} d={it.d} nivel={nivel} acciones={props.acciones} />
        ),
      )}
    </>
  );
}

function contarDocs(id: number, carpetas: Carpeta[], docs: Documento[]): number {
  return docs.filter((d) => d.carpeta_id === id).length + carpetas.filter((c) => c.parent_id === id).reduce((s, c) => s + contarDocs(c.id, carpetas, docs), 0);
}

function NodoCarpeta(props: React.ComponentProps<typeof NivelArbol> & { carpeta: Carpeta }) {
  const { carpeta, nivel, abiertas, toggle } = props;
  const abierta = abiertas.has(carpeta.id);
  const n = contarDocs(carpeta.id, props.carpetas, props.docs);
  return (
    <li>
      <div
        className={clsx("group flex items-center gap-2 py-2.5 pr-3 hover:bg-muted/50", nivel === 0 ? "bg-muted/40" : "")}
        style={{ paddingLeft: 16 + nivel * 22 }}
      >
        <button onClick={() => toggle(carpeta.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={abierta}>
          {abierta ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
          {abierta ? <FolderOpen className="h-4 w-4 shrink-0 text-accent" /> : <Folder className="h-4 w-4 shrink-0 text-accent" />}
          <span className={clsx("truncate", nivel === 0 ? "text-sm font-semibold" : "text-sm font-medium")}>{carpeta.nombre}</span>
          <span className="shrink-0 rounded-full bg-muted px-2 text-[11px] text-muted-foreground">{n}</span>
        </button>
        <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <button title="Subir documento a esta carpeta" onClick={() => props.onSubirAqui(carpeta.id)} className="rounded p-1.5 text-muted-foreground hover:bg-surface hover:text-accent"><Upload className="h-3.5 w-3.5" /></button>
          <button title="Nueva subcarpeta" onClick={() => props.onCarpetaAqui(carpeta.id)} className="rounded p-1.5 text-muted-foreground hover:bg-surface hover:text-accent"><FolderPlus className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      {abierta ? (
        <ul className="divide-y divide-border border-t border-border">
          <NivelArbol {...props} parentId={carpeta.id} nivel={nivel + 1} />
          {n === 0 ? <li className="py-2 text-xs text-muted-foreground" style={{ paddingLeft: 40 + (nivel + 1) * 22 }}>Carpeta vacía</li> : null}
        </ul>
      ) : null}
    </li>
  );
}

function FilaDocumento({ d, nivel, acciones }: { d: Documento; nivel: number; acciones: Acciones }) {
  const [menu, setMenu] = React.useState(false);
  const pendiente = d.archivo_pendiente || !d.tiene_archivo;
  return (
    <li className="group flex items-center gap-3 py-2 pr-3 hover:bg-accent-subtle/40" style={{ paddingLeft: 40 + nivel * 22 }}>
      <FileText className={clsx("h-4 w-4 shrink-0", pendiente ? "text-muted-foreground" : "text-danger")} />
      <button className="min-w-0 flex-1 text-left" onClick={() => (pendiente ? acciones.completar(d) : acciones.ver(d))} title={d.archivo_nombre}>
        <span className="block truncate text-sm">{d.titulo}</span>
        <span className="flex flex-wrap gap-x-2 text-[11px] text-muted-foreground">
          {d.paginas ? <span>{d.paginas} pág.</span> : null}
          {d.size_bytes ? <span>{formatoTamano(d.size_bytes)}</span> : null}
          {d.version > 1 ? <span className="text-accent">Versión {d.version}</span> : null}
          {pendiente ? <span className="font-medium text-warning">Archivo pendiente: súbalo aquí</span> : !d.indexado ? <span className="text-warning">Indexando…</span> : null}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        {pendiente ? (
          <button onClick={() => acciones.completar(d)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-warning/40 bg-warning-subtle px-2.5 text-xs font-medium text-warning"><Upload className="h-3.5 w-3.5" /> Subir PDF</button>
        ) : (
          <>
            <IconBtn title="Vista previa" onClick={() => acciones.ver(d)}><Eye className="h-4 w-4" /></IconBtn>
            <a title="Descargar PDF" href={`/api/ordenamiento/documentos/${d.id}/archivo?dl=1`} className="rounded-md p-2 text-muted-foreground hover:bg-surface hover:text-accent"><Download className="h-4 w-4" /></a>
            <IconBtn title="Enviar por correo" onClick={() => acciones.enviar(d)}><Mail className="h-4 w-4" /></IconBtn>
          </>
        )}
        <div className="relative">
          <IconBtn title="Más acciones" onClick={() => setMenu((m) => !m)}><MoreVertical className="h-4 w-4" /></IconBtn>
          {menu ? (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="absolute right-0 z-20 mt-1 w-60 overflow-hidden rounded-lg border border-border bg-surface py-1 text-sm shadow-lg">
                <MenuItem icon={<RefreshCw className="h-4 w-4" />} onClick={() => { setMenu(false); acciones.reemplazar(d); }}>Reemplazar por versión actualizada</MenuItem>
                <MenuItem icon={<Pencil className="h-4 w-4" />} onClick={() => { setMenu(false); acciones.editar(d); }}>Renombrar o mover</MenuItem>
                <MenuItem icon={<Trash2 className="h-4 w-4" />} peligro onClick={() => { setMenu(false); acciones.eliminar(d); }}>Eliminar (papelera)</MenuItem>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function IconBtn({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} className="rounded-md p-2 text-muted-foreground hover:bg-surface hover:text-accent">{children}</button>;
}
function MenuItem({ icon, children, peligro, onClick }: { icon: React.ReactNode; children: React.ReactNode; peligro?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={clsx("flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted", peligro ? "text-danger" : "")}>
      {icon}{children}
    </button>
  );
}

function Resultados({ busqueda, cargando, acciones, docsPorId, onSugerencia }: {
  busqueda: RespuestaBusqueda | null; cargando: boolean; acciones: Acciones; docsPorId: Map<number, Documento>; onSugerencia: (s: string) => void;
}) {
  if (cargando || !busqueda) {
    return <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Buscando…</div>;
  }
  const corr = Object.entries(busqueda.correcciones ?? {});
  const corregida = corr.length ? corr.reduce((s, [a, b]) => s.replace(new RegExp(a, "i"), b), busqueda.consulta) : null;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm text-muted-foreground">
        <span><strong className="text-foreground">{busqueda.resultados.length}</strong> documento{busqueda.resultados.length === 1 ? "" : "s"} · {busqueda.ms} ms</span>
        {busqueda.parcial ? <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-xs text-warning">Ningún documento tiene todas las palabras: se muestran coincidencias parciales</span> : null}
        {corregida ? (
          <span className="inline-flex items-center gap-1 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-accent" /> También se buscó
            <button className="font-medium text-accent hover:underline" onClick={() => onSugerencia(corregida)}>{corregida}</button>
          </span>
        ) : null}
      </div>
      {busqueda.resultados.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          No se encontraron documentos. Pruebe con menos palabras o con un sinónimo (p. ej. «POE», «dosímetro», «CCHEN»).
        </div>
      ) : (
        <ul className="space-y-2">
          {busqueda.resultados.map((r) => (
            <TarjetaResultado key={r.id} r={r} doc={docsPorId.get(r.id)} acciones={acciones} />
          ))}
        </ul>
      )}
    </section>
  );
}

function TarjetaResultado({ r, doc, acciones }: { r: ResultadoBusqueda; doc?: Documento; acciones: Acciones }) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4 transition hover:border-accent/50 hover:shadow-sm">
      <div className="flex items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-muted-foreground">{r.ruta.join(" › ") || "Raíz"}</div>
          <button onClick={() => acciones.ver(r, r.pagina_fragmento, r.paginas_coincidentes)} className="text-left text-[15px] font-semibold text-foreground hover:text-accent hover:underline">
            {r.titulo}
          </button>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
            {r.en_titulo >= 0.5 ? <span className="rounded-full bg-accent-subtle px-2 py-0.5 font-medium text-accent">Coincide el nombre</span> : null}
            {r.total_paginas_coincidentes ? (
              <span className="rounded-full bg-info-subtle px-2 py-0.5 font-medium text-info">
                {r.total_paginas_coincidentes} página{r.total_paginas_coincidentes === 1 ? "" : "s"} con coincidencias
              </span>
            ) : null}
            {r.paginas ? <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{r.paginas} pág.</span> : null}
            {!r.completo ? <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-warning">Contiene solo algunas palabras</span> : null}
          </div>
          {r.fragmento.length ? (
            <p className="mt-2 text-sm leading-relaxed text-foreground/85">
              {r.pagina_fragmento ? <span className="mr-1.5 text-xs font-semibold text-muted-foreground">Pág. {r.pagina_fragmento}:</span> : null}
              {r.fragmento.map((s, i) => (s.hit ? <mark key={i} className="rounded bg-warning-subtle px-0.5 font-medium text-foreground">{s.t}</mark> : <span key={i}>{s.t}</span>))}
            </p>
          ) : null}
          {r.paginas_coincidentes.length > 1 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
              <span className="text-muted-foreground">Ir a página:</span>
              {r.paginas_coincidentes.map((p) => (
                <button key={p} onClick={() => acciones.ver(r, p, r.paginas_coincidentes)} className="rounded border border-border px-1.5 py-0.5 hover:border-accent hover:text-accent">{p}</button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
          {r.tiene_archivo ? (
            <>
              <IconBtn title="Vista previa" onClick={() => acciones.ver(r, r.pagina_fragmento, r.paginas_coincidentes)}><Eye className="h-4 w-4" /></IconBtn>
              <a title="Descargar PDF" href={`/api/ordenamiento/documentos/${r.id}/archivo?dl=1`} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-accent"><Download className="h-4 w-4" /></a>
              {doc ? <IconBtn title="Enviar por correo" onClick={() => acciones.enviar(doc)}><Mail className="h-4 w-4" /></IconBtn> : null}
            </>
          ) : doc ? (
            <button onClick={() => acciones.completar(doc)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-warning/40 bg-warning-subtle px-2.5 text-xs font-medium text-warning"><Upload className="h-3.5 w-3.5" /> Subir PDF</button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function Papelera({ docs, carpetas, acciones, docsPorId }: { docs: Documento[]; carpetas: Carpeta[]; acciones: Acciones; docsPorId: Map<number, Documento> }) {
  const eliminados = docs.filter((d) => d.estado === "eliminado");
  const reemplazados = docs.filter((d) => d.estado === "reemplazado");
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-surface">
        <header className="flex items-center gap-2 border-b border-border px-5 py-3">
          <Trash2 className="h-4 w-4 text-danger" /><h2 className="text-[15px] font-semibold">Papelera</h2>
          <span className="text-xs text-muted-foreground">Documentos eliminados; puede restaurarlos o borrarlos definitivamente.</span>
        </header>
        {eliminados.length === 0 ? <p className="p-5 text-sm text-muted-foreground">La papelera está vacía.</p> : (
          <ul className="divide-y divide-border">
            {eliminados.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{d.titulo}</div>
                  <div className="text-[11px] text-muted-foreground">{rutaDe(carpetas, d.carpeta_id).join(" › ")} · eliminado el {d.eliminado_en ? new Date(d.eliminado_en).toLocaleDateString("es-CL") : "—"}</div>
                </div>
                {d.tiene_archivo ? <IconBtn title="Vista previa" onClick={() => acciones.ver(d)}><Eye className="h-4 w-4" /></IconBtn> : null}
                <BotonSec icon={<RotateCcw className="h-4 w-4" />} onClick={() => acciones.restaurar(d)}>Restaurar</BotonSec>
                <button onClick={() => acciones.borrarDefinitivo(d)} className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm text-danger hover:bg-danger-subtle"><Trash2 className="h-4 w-4" /> Borrar definitivamente</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-xl border border-border bg-surface">
        <header className="flex items-center gap-2 border-b border-border px-5 py-3">
          <History className="h-4 w-4 text-accent" /><h2 className="text-[15px] font-semibold">Versiones anteriores</h2>
          <span className="text-xs text-muted-foreground">Documentos reemplazados por una versión actualizada (no aparecen en el buscador).</span>
        </header>
        {reemplazados.length === 0 ? <p className="p-5 text-sm text-muted-foreground">Aún no se ha reemplazado ningún documento.</p> : (
          <ul className="divide-y divide-border">
            {reemplazados.map((d) => {
              const nuevo = d.reemplazado_por_id ? docsPorId.get(d.reemplazado_por_id) : undefined;
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{d.titulo} <span className="text-xs text-muted-foreground">(versión {d.version})</span></div>
                    <div className="text-[11px] text-muted-foreground">Reemplazado por: {nuevo ? nuevo.titulo : "—"}</div>
                  </div>
                  {d.tiene_archivo ? (
                    <>
                      <IconBtn title="Vista previa" onClick={() => acciones.ver(d)}><Eye className="h-4 w-4" /></IconBtn>
                      <a title="Descargar" href={`/api/ordenamiento/documentos/${d.id}/archivo?dl=1`} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-accent"><Download className="h-4 w-4" /></a>
                    </>
                  ) : null}
                  <button onClick={() => acciones.borrarDefinitivo(d)} className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm text-danger hover:bg-danger-subtle"><Trash2 className="h-4 w-4" /> Borrar</button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
