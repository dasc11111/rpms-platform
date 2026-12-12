"use client";

/**
 * Entrega de dosímetros: se sube la "LISTA DE ENVIO" del laboratorio (PDF),
 * el sistema lee nombre, RUN y N° de dosímetro, y arma la planilla de entrega
 * del servicio (servicio, trimestre y año) con el resto en blanco para
 * completar a mano. Vista previa y descarga en PDF o Excel; las entregas se
 * guardan para volver a imprimirlas.
 */
import * as React from "react";
import { clsx } from "clsx";
import {
  AlertTriangle, CheckCircle2, Download, Eye, FileSpreadsheet, FileText, FileUp, History, Loader2, Pencil, Plus, Save, Trash2, X,
} from "lucide-react";
import { TrimestreBadge, TrimestreSelector } from "@/components/dosimetry/trimestre";
import { BotonPrimario, BotonSecundario, inputCls } from "@/components/residuos/residuos-formularios";
import { VisorPdf } from "@/components/ui/visor-pdf";
import { CLINICAL_SERVICES } from "@/lib/clinical-services";
import {
  etiquetaTipo, lineasPorPagina, tituloEntrega, servicioDeLista, parsearPaginas, parsearTextoPlano, archivoEntrega,
  type FilaEntrega, type ItemTexto, type ListaEnvio,
} from "@/lib/entrega-dosimetros";
import { servicioClinico, trimestreActual } from "@/lib/dosimeter-returns-shared";
import { extractPdfTextInBrowser } from "@/lib/pdf-browser-text";
import type { Trimestre } from "@/lib/trimestres";
import { computeDv } from "@/lib/rut";

type Pestana = "nueva" | "guardadas";
const NUEVO = "__nuevo__";

interface Servicio { nombre: string; catalogo: boolean }
interface EntregaResumen {
  id: number; servicio: string; year: number; quarter: number; mes: number | null; cliente: string | null;
  archivo_origen: string | null; n_filas: number; n_personas: number; created_at: string; updated_at: string;
}

const filaVacia = (): FilaEntrega => ({ codigo: "", nombre: "", run: "", dv: "", tipo: "I1", dosimetro: "" });

/** Una planilla por servicio: el PDF puede traer varias hojas, cada una con su servicio (CLIENTE). */
interface Hoja {
  servicio: string;
  /** Nombre tal como viene en el encabezado del PDF ("MEDICINA NUCLEAR"). */
  servicioPdf: string | null;
  paginas: number[];
  cliente: string | null;
  codigoCliente: string | null;
  filas: FilaEntrega[];
  guardadoId: number | null;
}
const hojaVacia = (): Hoja => ({ servicio: "", servicioPdf: null, paginas: [], cliente: null, codigoCliente: null, filas: [filaVacia()], guardadoId: null });
const textoPaginas = (p: number[]) => !p.length ? "" : p.length === 1 ? `hoja ${p[0]}` : `hojas ${p[0]}–${p[p.length - 1]}`;

/** Lee el PDF con pdf.js conservando la posición de cada texto (todas las páginas). */
async function leerItemsPdf(file: File): Promise<{ items: ItemTexto[]; paginas: number }> {
  const pdfjs: any = await import("pdfjs-dist"); // eslint-disable-line @typescript-eslint/no-explicit-any
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const items: ItemTexto[] = [];
  const n = Math.min(pdf.numPages, 40);
  for (let p = 1; p <= n; p++) {
    const c = await (await pdf.getPage(p)).getTextContent();
    for (const it of c.items as { str?: string; transform?: number[] }[]) {
      if (it.str && it.str.trim() && it.transform) items.push({ str: it.str, x: it.transform[4]!, y: it.transform[5]!, page: p });
    }
  }
  return { items, paginas: pdf.numPages };
}

async function descargarBlob(res: Response, nombre: string) {
  const b = await res.blob();
  const u = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = u; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

export function EntregaApp() {
  const [pestana, setPestana] = React.useState<Pestana>("nueva");
  const [servicios, setServicios] = React.useState<Servicio[]>([]);
  const [editar, setEditar] = React.useState<number | null>(null);
  const [recarga, setRecarga] = React.useState(0);

  const cargarServicios = React.useCallback(async () => {
    try {
      const j = await (await fetch("/api/dosimetry/servicios", { cache: "no-store" })).json();
      if (Array.isArray(j.servicios)) setServicios(j.servicios);
    } catch { /* el selector permite escribir uno nuevo igual */ }
  }, []);
  React.useEffect(() => { cargarServicios(); }, [cargarServicios]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Entrega de dosímetros</h1>
        <p className="text-sm text-muted-foreground">
          Suba la lista de envío del laboratorio en PDF: el sistema lee el nombre, el RUN y el N° de dosímetro de cada persona y arma la planilla de entrega del servicio, con la fecha, las firmas y la devolución en blanco para completar a mano.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b border-border" role="tablist">
        {([
          { k: "nueva", l: editar ? `Editar entrega N° ${editar}` : "Nueva entrega", i: <FileUp className="h-4 w-4" /> },
          { k: "guardadas", l: "Entregas guardadas", i: <History className="h-4 w-4" /> },
        ] as const).map((p) => (
          <button
            key={p.k}
            role="tab"
            aria-selected={pestana === p.k}
            onClick={() => setPestana(p.k)}
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium",
              pestana === p.k ? "border-accent text-accent" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {p.i}{p.l}
          </button>
        ))}
      </nav>
      <div hidden={pestana !== "nueva"}>
        <NuevaEntrega
          key={editar ?? "nueva"}
          editarId={editar}
          servicios={servicios}
          onServicioCreado={(l) => setServicios(l)}
          onGuardada={() => { setRecarga((x) => x + 1); }}
          onCancelarEdicion={() => setEditar(null)}
          onVerGuardadas={() => setPestana("guardadas")}
        />
      </div>
      {pestana === "guardadas" ? (
        <EntregasGuardadas
          recarga={recarga}
          servicios={servicios}
          onEditar={(id) => { setEditar(id); setPestana("nueva"); }}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────────── Nueva entrega ─────────────────────────────

function NuevaEntrega({ editarId, servicios, onServicioCreado, onGuardada, onCancelarEdicion, onVerGuardadas }: {
  editarId: number | null;
  servicios: Servicio[];
  onServicioCreado: (l: Servicio[]) => void;
  onGuardada: () => void;
  onCancelarEdicion: () => void;
  onVerGuardadas: () => void;
}) {
  const hoy = trimestreActual();
  const [estado, setEstado] = React.useState<"inicio" | "leyendo" | "listo">(editarId ? "leyendo" : "inicio");
  const [progreso, setProgreso] = React.useState("");
  const [archivo, setArchivo] = React.useState<string | null>(null);
  const [lectura, setLectura] = React.useState<ListaEnvio | null>(null);
  const [quarter, setQuarter] = React.useState<Trimestre | null>(hoy.quarter as Trimestre);
  const [year, setYear] = React.useState<number>(hoy.year);
  const [mes, setMes] = React.useState<number | null>(null);
  const [hojas, setHojas] = React.useState<Hoja[]>([]);
  const [activa, setActiva] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const [previa, setPrevia] = React.useState<ArrayBuffer | null>(null);
  const [ocupado, setOcupado] = React.useState<null | "previa" | "pdf" | "xlsx" | "guardar" | "todas-previa" | "todas-pdf" | "todas-xlsx" | "todas-guardar">(null);
  const [arrastre, setArrastre] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);

  // La hoja (servicio) que se está revisando
  const hoja: Hoja = hojas[activa] ?? hojas[0] ?? hojaVacia();
  const { servicio, filas, servicioPdf, cliente, guardadoId } = hoja;
  const actualizar = (cambios: Partial<Hoja>, i = activa) =>
    setHojas((hs) => hs.map((h, j) => (j === i ? { ...h, ...cambios } : h)));
  const setServicio = (v: string) => actualizar({ servicio: v });
  const setFilas = (u: FilaEntrega[] | ((f: FilaEntrega[]) => FilaEntrega[])) =>
    setHojas((hs) => hs.map((h, j) => (j === activa ? { ...h, filas: typeof u === "function" ? u(h.filas) : u } : h)));

  // Editar una entrega guardada
  React.useEffect(() => {
    if (!editarId) return;
    (async () => {
      try {
        const j = await (await fetch(`/api/dosimetry/entregas?id=${editarId}`, { cache: "no-store" })).json();
        const e = j.entrega;
        if (!e) throw new Error(j.error ?? "No se encontró la entrega.");
        setQuarter(e.quarter); setYear(e.year); setMes(e.mes); setArchivo(e.archivo_origen);
        setHojas([{
          servicio: e.servicio, servicioPdf: null, paginas: [], cliente: e.cliente, codigoCliente: e.codigo_cliente,
          filas: Array.isArray(e.filas) ? e.filas : [], guardadoId: editarId,
        }]);
        setActiva(0);
        setEstado("listo");
      } catch (err) { setError((err as Error).message); setEstado("inicio"); }
    })();
  }, [editarId]);

  /** Servicio del sistema para el nombre leído en el PDF; si no existe, se crea con ese nombre. */
  async function resolverServicio(nombrePdf: string, conocidos: string[]): Promise<string> {
    const elegido = servicioDeLista(nombrePdf, conocidos, servicioClinico);
    if (elegido) return elegido;
    const nombre = servicioClinico(nombrePdf) ?? nombrePdf;
    try {
      const r = await fetch("/api/dosimetry/servicios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre }) });
      const j = await r.json();
      if (r.ok) { onServicioCreado(j.servicios); conocidos.push(j.nombre); return j.nombre as string; }
    } catch { /* se usa el nombre igual */ }
    return nombre;
  }

  async function leer(file: File) {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { setError("El archivo debe ser un PDF (lista de envío del laboratorio)."); return; }
    setError(null); setAviso(null); setEstado("leyendo"); setProgreso("Leyendo el PDF…"); setArchivo(file.name); setPrevia(null);
    try {
      const { items } = await leerItemsPdf(file);
      // Cada hoja del PDF trae su servicio (bloque CLIENTE): las personas se asignan al servicio de su hoja.
      let l: ListaEnvio = parsearPaginas(lineasPorPagina(items));
      if (!l.filas.length) {
        // Escaneo sin capa de texto: OCR local (un solo servicio)
        const t = await extractPdfTextInBrowser(file, setProgreso);
        if (t.text) l = parsearTextoPlano(t.text);
        if (!l.filas.length && t.message) l.avisos.unshift(t.message);
      }
      setLectura(l);
      if (l.quarter) setQuarter(l.quarter);
      if (l.year) setYear(l.year);
      setMes(l.mes);

      const grupos = l.grupos?.length
        ? l.grupos
        : [{ servicio: l.servicio, cliente: l.cliente, codigoCliente: l.codigoCliente, paginas: [] as number[], filas: l.filas }];
      setProgreso("Asignando cada hoja a su servicio…");
      const conocidos = [...new Set([...CLINICAL_SERVICES, ...servicios.map((s) => s.nombre)])];
      const nuevas: Hoja[] = [];
      for (const g of grupos) {
        const elegido = g.servicio ? await resolverServicio(g.servicio, conocidos) : "";
        // Dos nombres del PDF que son el mismo servicio del sistema: una sola planilla.
        const igual = elegido ? nuevas.find((h) => h.servicio === elegido) : undefined;
        if (igual) {
          igual.filas.push(...g.filas);
          igual.paginas = [...new Set([...igual.paginas, ...g.paginas])].sort((a, b) => a - b);
          continue;
        }
        nuevas.push({
          servicio: elegido, servicioPdf: g.servicio, paginas: [...g.paginas], cliente: g.cliente, codigoCliente: g.codigoCliente,
          filas: g.filas.length ? [...g.filas] : [filaVacia()], guardadoId: null,
        });
      }
      setHojas(nuevas.length ? nuevas : [hojaVacia()]);
      setActiva(0);
      setEstado("listo");
    } catch (e) {
      setError(`No se pudo leer el PDF: ${(e as Error).message}`);
      setEstado("inicio");
    }
  }

  function empezarSinPdf() {
    setLectura(null); setArchivo(null); setHojas([hojaVacia()]); setActiva(0); setEstado("listo"); setError(null);
  }

  const cambiar = (i: number, k: keyof FilaEntrega, v: string) =>
    setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, [k]: v } : f)));

  const cuerpo = (h: Hoja = hoja) => ({
    servicio: h.servicio, year, quarter, mes, cliente: h.cliente, codigo_cliente: h.codigoCliente, archivo_origen: archivo, filas: h.filas,
  });

  function validarHoja(h: Hoja): string | null {
    const donde = hojas.length > 1 && h.servicioPdf ? ` (${h.servicioPdf}${h.paginas.length ? `, ${textoPaginas(h.paginas)}` : ""})` : "";
    if (!h.servicio.trim()) return `Seleccione el servicio para el documento${donde}.`;
    if (!h.filas.some((f) => f.nombre.trim() || f.dosimetro.trim())) return `La lista no tiene personas ni dosímetros${donde}.`;
    return null;
  }

  function validar(todas = false): string | null {
    if (!quarter) return "Seleccione el trimestre.";
    if (!year || year < 2000 || year > 2100) return "Indique el año.";
    for (const h of todas ? hojas : [hoja]) {
      const v = validarHoja(h);
      if (v) return v;
    }
    return null;
  }

  async function documento(formato: "pdf" | "xlsx", modo: "previa" | "descargar", todas = false) {
    const v = validar(todas);
    if (v) { setError(v); return; }
    const clave = `${todas ? "todas-" : ""}${modo === "previa" ? "previa" : formato}` as typeof ocupado;
    setError(null); setOcupado(clave);
    try {
      const body = todas ? { entregas: hojas.map((h) => cuerpo(h)) } : cuerpo();
      const res = await fetch(`/api/dosimetry/entregas/documento?formato=${formato}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "No se pudo generar el documento.");
      if (modo === "previa") {
        setPrevia(await res.arrayBuffer());
        requestAnimationFrame(() => document.getElementById("entrega-previa")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      } else {
        const nombre = todas && hojas.length > 1 ? `entrega-dosimetros-T${quarter}-${year}-${hojas.length}-servicios` : archivoEntrega(servicio, quarter!, year);
        await descargarBlob(res, `${nombre}.${formato}`);
      }
    } catch (e) { setError((e as Error).message); } finally { setOcupado(null); }
  }

  async function guardarHoja(h: Hoja): Promise<number> {
    const url = h.guardadoId ? `/api/dosimetry/entregas?id=${h.guardadoId}` : "/api/dosimetry/entregas";
    const res = await fetch(url, { method: h.guardadoId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo(h)) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${h.servicio}: ${j.error ?? "No se pudo guardar."}`);
    return j.id as number;
  }

  async function guardar(todas = false) {
    const v = validar(todas);
    if (v) { setError(v); return; }
    setError(null); setOcupado(todas ? "todas-guardar" : "guardar");
    const indices = todas ? hojas.map((_, i) => i) : [activa];
    const hechas: string[] = [];
    try {
      for (const i of indices) {
        const h = hojas[i]!;
        const id = await guardarHoja(h);
        actualizar({ guardadoId: id }, i);
        hechas.push(`N° ${id} ${h.servicio}`);
      }
      setAviso(hechas.length === 1
        ? `Entrega ${hechas[0]} guardada, T${quarter}-${year}.`
        : `${hechas.length} entregas guardadas, T${quarter}-${year}: ${hechas.join(" · ")}.`);
      onGuardada();
    } catch (e) {
      setError(hechas.length ? `Se guardaron ${hechas.join(", ")}, pero falló: ${(e as Error).message}` : (e as Error).message);
      if (hechas.length) onGuardada();
    } finally { setOcupado(null); }
  }

  const personas = new Set(filas.filter((f) => f.run).map((f) => f.run)).size;
  const dosimetros = filas.filter((f) => f.dosimetro).length;
  const varias = hojas.length > 1;
  const totalDosimetros = hojas.reduce((n, h) => n + h.filas.filter((f) => f.dosimetro).length, 0);

  if (estado !== "listo") {
    return (
      <section className="space-y-3">
        {error ? <Mensaje tipo="error">{error}</Mensaje> : null}
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastre(true); }}
          onDragLeave={() => setArrastre(false)}
          onDrop={(e) => { e.preventDefault(); setArrastre(false); const f = e.dataTransfer.files?.[0]; if (f) leer(f); }}
          className={clsx(
            "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed bg-surface px-6 py-14 text-center transition-colors",
            arrastre ? "border-accent bg-accent/5" : "border-border",
          )}
        >
          {estado === "leyendo" ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-accent" />
              <p className="text-sm font-medium" role="status" aria-live="polite">{progreso || "Cargando…"}</p>
            </>
          ) : (
            <>
              <FileUp className="h-9 w-9 text-accent" />
              <div>
                <p className="text-base font-semibold">Suba la lista de envío del laboratorio</p>
                <p className="text-sm text-muted-foreground">PDF «LISTA DE ENVIO» (Sievert). Arrástrelo aquí o elíjalo desde su equipo.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <BotonPrimario onClick={() => input.current?.click()}><FileUp className="h-4 w-4" />Elegir PDF</BotonPrimario>
                <BotonSecundario onClick={empezarSinPdf}><Pencil className="h-4 w-4" />Completar sin PDF</BotonSecundario>
              </div>
              <p className="max-w-lg text-xs text-muted-foreground">El PDF se lee en este navegador; no se sube a ningún servicio externo.</p>
            </>
          )}
          <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) leer(f); }} />
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Resultado de la lectura */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3">
        <FileText className="h-5 w-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{archivo ?? (editarId ? `Entrega N° ${editarId}` : "Lista ingresada a mano")}</p>
          <p className="text-xs text-muted-foreground">
            {varias
              ? `${hojas.length} servicios · ${totalDosimetros} dosímetros en total`
              : `${dosimetros} dosímetro${dosimetros === 1 ? "" : "s"} · ${personas} persona${personas === 1 ? "" : "s"}`}
            {!varias && servicioPdf ? ` · servicio en el PDF: ${servicioPdf}` : ""}
            {cliente ? ` · ${cliente}` : ""}
          </p>
        </div>
        <BotonSecundario onClick={() => input.current?.click()}><FileUp className="h-4 w-4" />Leer otro PDF</BotonSecundario>
        {editarId ? <BotonSecundario onClick={onCancelarEdicion}><X className="h-4 w-4" />Salir de la edición</BotonSecundario> : null}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) leer(f); }} />
      </div>

      {lectura?.avisos.length ? (
        <Mensaje tipo="aviso">
          <p className="font-medium">Revise antes de imprimir</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{lectura.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </Mensaje>
      ) : null}

      {/* Servicios encontrados: una planilla por servicio */}
      {varias ? (
        <section className="rounded-lg border border-border bg-surface">
          <header className="border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">Servicios encontrados en el PDF</h2>
            <p className="text-xs text-muted-foreground">
              Cada hoja trae su servicio junto al código de cliente; las personas quedaron en el servicio de su hoja. Se arma una planilla por servicio. Elija uno para revisarlo.
            </p>
          </header>
          <div role="tablist" aria-label="Servicios" className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {hojas.map((h, i) => {
              const n = h.filas.filter((f) => f.dosimetro).length;
              const p = new Set(h.filas.filter((f) => f.run).map((f) => f.run)).size;
              const sel = i === activa;
              return (
                <button
                  key={i} type="button" role="tab" aria-selected={sel}
                  onClick={() => { setActiva(i); setPrevia(null); }}
                  className={clsx(
                    "flex items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors",
                    sel ? "border-accent bg-accent/5 ring-1 ring-accent" : "border-border hover:bg-muted/50",
                  )}
                >
                  <span className={clsx("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", sel ? "bg-accent text-white" : "bg-muted text-muted-foreground")}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{h.servicio || "Servicio sin asignar"}</span>
                    <span className="block text-xs text-muted-foreground">
                      {h.servicioPdf ? `PDF: ${h.servicioPdf}` : "El PDF no trae el servicio"}{h.paginas.length ? ` · ${textoPaginas(h.paginas)}` : ""}
                    </span>
                    <span className="block text-xs text-muted-foreground">{n} dosímetro{n === 1 ? "" : "s"} · {p} persona{p === 1 ? "" : "s"}</span>
                  </span>
                  {h.guardadoId ? <span className="shrink-0 rounded bg-success-subtle px-1.5 py-0.5 text-[11px] font-medium text-success">N° {h.guardadoId}</span>
                    : !h.servicio ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-label="Falta el servicio" /> : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Encabezado del documento */}
      <section className="rounded-lg border border-border bg-surface">
        <header className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">Encabezado del documento{varias ? ` · servicio ${activa + 1} de ${hojas.length}` : ""}</h2>
          <p className="text-xs text-muted-foreground">El servicio, el trimestre y el año aparecen en el título y en la cabecera de cada hoja.</p>
        </header>
        <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1.2fr)_auto_7rem]">
          <SelectorServicio valor={servicio} servicios={servicios} onChange={setServicio} onCreado={onServicioCreado} desdePdf={servicioPdf} />
          <div className="text-sm">
            <span className="mb-1 block font-medium">Trimestre</span>
            <TrimestreSelector value={quarter} onChange={(q) => q && setQuarter(q)} todos={false} compact year={year} />
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Año</span>
            <input type="number" inputMode="numeric" min={2000} max={2100} className={inputCls} value={year || ""} onChange={(e) => setYear(Number(e.target.value))} />
          </label>
        </div>
        {servicio && quarter && year ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/40 px-5 py-2.5 text-sm">
            <span className="text-muted-foreground">En cada hoja:</span>
            <span className="font-semibold">{servicio.toLocaleUpperCase("es-CL")}</span>
            <span className="text-muted-foreground">·</span>
            <span className="font-semibold">{tituloEntrega(quarter, year)}</span>
            <TrimestreBadge q={quarter} year={year} meses />
          </div>
        ) : null}
      </section>

      {/* Personas y dosímetros */}
      <section className="rounded-lg border border-border bg-surface">
        <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold">Personas y dosímetros{varias && servicio ? ` · ${servicio}` : ""}</h2>
            <p className="text-xs text-muted-foreground">Una fila por dosímetro. La fecha de entrega, las firmas y la devolución quedan en blanco en el documento.</p>
          </div>
          <BotonSecundario onClick={() => setFilas((f) => [...f, filaVacia()])}><Plus className="h-4 w-4" />Agregar fila</BotonSecundario>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2 text-center">N°</th>
                <th className="px-2 py-2">Nombre</th>
                <th className="w-32 px-2 py-2">RUN</th>
                <th className="w-16 px-2 py-2">DV</th>
                <th className="w-48 px-2 py-2">Tipo</th>
                <th className="w-40 px-2 py-2">N° dosímetro</th>
                <th className="w-12 px-2 py-2"><span className="sr-only">Quitar</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filas.map((f, i) => {
                const dvMal = f.run && f.dv && computeDv(f.run) !== f.dv.toUpperCase();
                return (
                  <tr key={i} className="align-middle">
                    <td className="px-3 py-1.5 text-center text-xs text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="px-2 py-1.5"><input aria-label={`Nombre fila ${i + 1}`} className={clsx(inputCls, "font-medium")} value={f.nombre} onChange={(e) => cambiar(i, "nombre", e.target.value)} /></td>
                    <td className="px-2 py-1.5"><input aria-label={`RUN fila ${i + 1}`} inputMode="numeric" className={inputCls} value={f.run} onChange={(e) => cambiar(i, "run", e.target.value.replace(/[^0-9]/g, ""))} /></td>
                    <td className="px-2 py-1.5">
                      <input aria-label={`DV fila ${i + 1}`} aria-invalid={dvMal || undefined} maxLength={1} className={clsx(inputCls, "text-center uppercase", dvMal && "border-danger")} value={f.dv} onChange={(e) => cambiar(i, "dv", e.target.value.toUpperCase())} title={dvMal ? `El DV calculado es ${computeDv(f.run)}` : undefined} />
                    </td>
                    <td className="px-2 py-1.5">
                      <select aria-label={`Tipo fila ${i + 1}`} className={inputCls} value={f.tipo} onChange={(e) => cambiar(i, "tipo", e.target.value)}>
                        {[...new Set(["I1", "I5", f.tipo].filter(Boolean))].map((t) => <option key={t} value={t}>{t} · {etiquetaTipo(t)}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-1.5"><input aria-label={`Dosímetro fila ${i + 1}`} className={clsx(inputCls, "font-mono uppercase")} value={f.dosimetro} onChange={(e) => cambiar(i, "dosimetro", e.target.value.toUpperCase())} /></td>
                    <td className="px-2 py-1.5 text-center">
                      <button type="button" onClick={() => setFilas((fs) => fs.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted-foreground hover:bg-danger-subtle hover:text-danger" aria-label={`Quitar fila ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                );
              })}
              {!filas.length ? (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-sm text-muted-foreground">Sin filas. Use «Agregar fila» o lea otro PDF.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Acciones */}
      <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        {error ? <Mensaje tipo="error">{error}</Mensaje> : null}
        {aviso ? (
          <Mensaje tipo="ok">
            {aviso} <button className="font-semibold underline" onClick={onVerGuardadas}>Ver entregas guardadas</button>
          </Mensaje>
        ) : null}
        {varias ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold">Los {hojas.length} servicios:</span>
            <BotonPrimario onClick={() => documento("pdf", "previa", true)} disabled={ocupado != null}>
              {ocupado === "todas-previa" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Vista previa de todos
            </BotonPrimario>
            <BotonSecundario onClick={() => documento("pdf", "descargar", true)} disabled={ocupado != null}>
              {ocupado === "todas-pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}PDF de todos
            </BotonSecundario>
            <BotonSecundario onClick={() => documento("xlsx", "descargar", true)} disabled={ocupado != null}>
              {ocupado === "todas-xlsx" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}Excel de todos (una hoja por servicio)
            </BotonSecundario>
            <span className="flex-1" />
            <BotonSecundario onClick={() => guardar(true)} disabled={ocupado != null} className="border-accent text-accent">
              {ocupado === "todas-guardar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar las {hojas.length} entregas
            </BotonSecundario>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {varias ? <span className="mr-1 max-w-[14rem] truncate text-sm text-muted-foreground">Solo {servicio || "este servicio"}:</span> : null}
          <BotonPrimario onClick={() => documento("pdf", "previa")} disabled={ocupado != null}>
            {ocupado === "previa" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Ver vista previa
          </BotonPrimario>
          <BotonSecundario onClick={() => documento("pdf", "descargar")} disabled={ocupado != null}>
            {ocupado === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Descargar PDF
          </BotonSecundario>
          <BotonSecundario onClick={() => documento("xlsx", "descargar")} disabled={ocupado != null}>
            {ocupado === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}Descargar Excel
          </BotonSecundario>
          <span className="flex-1" />
          <BotonSecundario onClick={() => guardar()} disabled={ocupado != null} className="border-accent text-accent">
            {ocupado === "guardar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{guardadoId ? `Guardar cambios (N° ${guardadoId})` : "Guardar entrega"}
          </BotonSecundario>
        </div>
      </div>

      {previa ? (
        <section id="entrega-previa" className="space-y-2 scroll-mt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Vista previa</h2>
            <button onClick={() => setPrevia(null)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" />Cerrar vista previa</button>
          </div>
          <VisorPdf datos={previa} titulo="Vista previa de la entrega" alto="80vh" />
        </section>
      ) : null}
    </div>
  );
}

function Mensaje({ tipo, children }: { tipo: "error" | "aviso" | "ok"; children: React.ReactNode }) {
  const cfg = {
    error: { cls: "border-danger/40 bg-danger-subtle text-danger", icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> },
    aviso: { cls: "border-warning/50 bg-warning/10 text-foreground", icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> },
    ok: { cls: "border-success/40 bg-success/10 text-foreground", icon: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> },
  }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={clsx("flex gap-2 rounded-md border px-3 py-2 text-sm", cfg.cls)}>
      {cfg.icon}<div className="min-w-0">{children}</div>
    </div>
  );
}

function SelectorServicio({ valor, servicios, onChange, onCreado, desdePdf }: {
  valor: string; servicios: Servicio[]; onChange: (v: string) => void; onCreado: (l: Servicio[]) => void;
  /** Servicio tal como viene en el encabezado del PDF (CLIENTE). */
  desdePdf?: string | null;
}) {
  const [cambiar, setCambiar] = React.useState(false);
  React.useEffect(() => { setCambiar(false); }, [desdePdf]);
  const [creando, setCreando] = React.useState(false);
  const [nombre, setNombre] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const opciones = servicios.some((s) => s.nombre === valor) || !valor ? servicios : [...servicios, { nombre: valor, catalogo: false }];

  async function crear() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/dosimetry/servicios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se pudo crear el servicio.");
      onCreado(j.servicios); onChange(j.nombre); setCreando(false); setNombre("");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (desdePdf && valor && !cambiar) {
    return (
      <div className="text-sm">
        <span className="mb-1 block font-medium">Servicio</span>
        <div className="flex items-center gap-2 rounded-md border border-success/50 bg-success/10 px-3 py-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span className="min-w-0 flex-1 truncate font-semibold">{valor}</span>
          <button type="button" onClick={() => setCambiar(true)} className="text-xs font-medium text-muted-foreground underline hover:text-foreground">Cambiar</button>
        </div>
        <span className="mt-1 block text-xs text-muted-foreground">Leído del encabezado del PDF: «{desdePdf}».</span>
      </div>
    );
  }

  return (
    <div className="text-sm">
      <label htmlFor="entrega-servicio" className="mb-1 block font-medium">Servicio</label>
      {!creando ? (
        <select id="entrega-servicio" className={inputCls} value={valor}
          onChange={(e) => { if (e.target.value === NUEVO) { setCreando(true); setNombre(""); } else onChange(e.target.value); }}>
          <option value="">Seleccione el servicio…</option>
          {opciones.map((s) => <option key={s.nombre} value={s.nombre}>{s.nombre}</option>)}
          <option value={NUEVO}>+ Crear servicio nuevo…</option>
        </select>
      ) : (
        <div className="flex gap-2">
          <input autoFocus className={inputCls} placeholder="Nombre del servicio, ej.: Electrofisiología" value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); crear(); } if (e.key === "Escape") setCreando(false); }} />
          <BotonPrimario onClick={crear} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Crear</BotonPrimario>
          <BotonSecundario onClick={() => setCreando(false)}>Cancelar</BotonSecundario>
        </div>
      )}
      {err ? <span className="mt-1 block text-xs text-danger" role="alert">{err}</span> : (
        <span className="mt-1 block text-xs text-muted-foreground">Servicios clínicos del hospital. Los servicios nuevos quedan disponibles para las próximas entregas.</span>
      )}
    </div>
  );
}

// ───────────────────────────── Entregas guardadas ─────────────────────────────

function EntregasGuardadas({ recarga, servicios, onEditar }: { recarga: number; servicios: Servicio[]; onEditar: (id: number) => void }) {
  const [lista, setLista] = React.useState<EntregaResumen[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [year, setYear] = React.useState<string>("");
  const [quarter, setQuarter] = React.useState<Trimestre | null>(null);
  const [servicio, setServicio] = React.useState("");
  const [ver, setVer] = React.useState<EntregaResumen | null>(null);
  const [borrar, setBorrar] = React.useState<number | null>(null);

  const cargar = React.useCallback(async () => {
    setError(null);
    try {
      const j = await (await fetch("/api/dosimetry/entregas", { cache: "no-store" })).json();
      if (j.error) throw new Error(j.error);
      setLista(j.entregas ?? []);
    } catch (e) { setError((e as Error).message); setLista([]); }
  }, []);
  React.useEffect(() => { cargar(); }, [cargar, recarga]);

  async function eliminar(id: number) {
    await fetch(`/api/dosimetry/entregas?id=${id}`, { method: "DELETE" });
    setBorrar(null);
    cargar();
  }

  const years = [...new Set((lista ?? []).map((e) => e.year))].sort((a, b) => b - a);
  const filtradas = (lista ?? []).filter((e) =>
    (!year || e.year === Number(year)) && (!quarter || e.quarter === quarter) && (!servicio || e.servicio === servicio));
  const serviciosLista = [...new Set([...servicios.map((s) => s.nombre), ...(lista ?? []).map((e) => e.servicio)])];

  return (
    <section className="rounded-lg border border-border bg-surface">
      <header className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-3.5">
        <div className="mr-auto">
          <h2 className="text-[15px] font-semibold">Entregas guardadas</h2>
          <p className="text-xs text-muted-foreground">Vuelva a ver, imprimir o corregir la planilla de cada servicio y trimestre.</p>
        </div>
        <select aria-label="Año" className={clsx(inputCls, "w-auto")} value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Todos los años</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <TrimestreSelector value={quarter} onChange={setQuarter} compact />
        <select aria-label="Servicio" className={clsx(inputCls, "w-auto")} value={servicio} onChange={(e) => setServicio(e.target.value)}>
          <option value="">Todos los servicios</option>
          {serviciosLista.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </header>
      {error ? <div className="p-4"><Mensaje tipo="error">No se pudieron cargar las entregas: {error}</Mensaje></div> : null}
      {lista == null ? (
        <p className="flex items-center gap-2 px-5 py-8 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin" />Cargando entregas…</p>
      ) : !lista.length ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Aún no hay entregas guardadas. Suba una lista de envío en «Nueva entrega» y use «Guardar entrega».</p>
      ) : !filtradas.length ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Ninguna entrega coincide con los filtros.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">N°</th>
                <th className="px-3 py-2">Período</th>
                <th className="px-3 py-2">Servicio</th>
                <th className="px-3 py-2 text-right">Dosímetros</th>
                <th className="px-3 py-2 text-right">Personas</th>
                <th className="px-3 py-2">Lista de envío</th>
                <th className="px-3 py-2">Guardada</th>
                <th className="px-3 py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtradas.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2 tabular-nums text-muted-foreground">{e.id}</td>
                  <td className="px-3 py-2"><TrimestreBadge q={e.quarter} year={e.year} /></td>
                  <td className="px-3 py-2 font-medium">{e.servicio}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{e.n_filas}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{e.n_personas}</td>
                  <td className="max-w-[14rem] truncate px-3 py-2 text-xs text-muted-foreground" title={e.archivo_origen ?? ""}>{e.archivo_origen ?? "Ingresada a mano"}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(e.updated_at ?? e.created_at).toLocaleDateString("es-CL")}</td>
                  <td className="px-3 py-2">
                    {borrar === e.id ? (
                      <div className="flex items-center justify-end gap-1.5 text-xs">
                        <span>¿Eliminar la entrega N° {e.id}?</span>
                        <button onClick={() => eliminar(e.id)} className="rounded-md bg-danger px-2 py-1 font-semibold text-white">Eliminar</button>
                        <button onClick={() => setBorrar(null)} className="rounded-md border border-border px-2 py-1">Mantener</button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-0.5">
                        <button onClick={() => setVer(e)} className="rounded p-1.5 hover:bg-muted" title="Vista previa" aria-label={`Vista previa de la entrega ${e.id}`}><Eye className="h-4 w-4" /></button>
                        <a href={`/api/dosimetry/entregas/${e.id}/documento?formato=pdf&dl=1`} className="rounded p-1.5 hover:bg-muted" title="Descargar PDF" aria-label={`Descargar PDF de la entrega ${e.id}`}><Download className="h-4 w-4" /></a>
                        <a href={`/api/dosimetry/entregas/${e.id}/documento?formato=xlsx`} className="rounded p-1.5 hover:bg-muted" title="Descargar Excel" aria-label={`Descargar Excel de la entrega ${e.id}`}><FileSpreadsheet className="h-4 w-4" /></a>
                        <button onClick={() => onEditar(e.id)} className="rounded p-1.5 hover:bg-muted" title="Editar" aria-label={`Editar la entrega ${e.id}`}><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => setBorrar(e.id)} className="rounded p-1.5 text-danger hover:bg-danger-subtle" title="Eliminar" aria-label={`Eliminar la entrega ${e.id}`}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ver ? <ModalVista entrega={ver} onClose={() => setVer(null)} /> : null}
    </section>
  );
}

function ModalVista({ entrega, onClose }: { entrega: EntregaResumen; onClose: () => void }) {
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const titulo = `Entrega N° ${entrega.id} · ${entrega.servicio} · T${entrega.quarter}-${entrega.year}`;
  const base = `/api/dosimetry/entregas/${entrega.id}/documento`;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-label={titulo} className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <span className="flex min-w-0 items-center gap-2 truncate text-sm font-medium"><FileText className="h-4 w-4 shrink-0 text-primary" />{titulo}</span>
          <div className="flex items-center gap-1">
            <a href={`${base}?formato=pdf&dl=1`} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"><Download className="h-3.5 w-3.5" />PDF</a>
            <a href={`${base}?formato=xlsx`} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"><FileSpreadsheet className="h-3.5 w-3.5" />Excel</a>
            <button onClick={onClose} className="rounded p-1.5 hover:bg-muted" aria-label="Cerrar"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden p-2"><VisorPdf url={`${base}?formato=pdf`} titulo={titulo} alto="100%" /></div>
      </div>
    </div>
  );
}
