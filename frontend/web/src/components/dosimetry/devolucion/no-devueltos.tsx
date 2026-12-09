"use client";

/**
 * Dosímetros no devueltos: personas que más se repiten en el año, con
 * seguimiento (citación, entrevista) y el PDF de la entrevista con vista previa.
 */
import * as React from "react";
import { TrimestreBadge } from "@/components/dosimetry/trimestre";
import { clsx } from "clsx";
import { FileText, Loader2, Save, X } from "lucide-react";
import { BotonPrimario, BotonSecundario, inputCls } from "@/components/residuos/residuos-formularios";
import { PdfDocs } from "@/components/ui/pdf-docs";
import {
  ESTADOS_SEGUIMIENTO, ORIGEN_LABEL, type EstadoSeguimiento, type PersonaNoDevuelve, type UnidadPanel,
} from "@/lib/dosimeter-returns-shared";
import { BotonesDescarga, Seccion, filtroCls } from "./devolucion-app";
import type { Fila } from "./exportar";

const COLOR_SEG: Record<EstadoSeguimiento, string> = {
  Pendiente: "bg-danger/10 text-danger",
  Citado: "bg-warning/15 text-warning",
  Entrevistado: "bg-accent/10 text-accent",
  Cerrado: "bg-success/10 text-success",
};

const fmtFecha = (d: string | null) => (d ? d.split("-").reverse().join("-") : "");

export function NoDevueltos() {
  const [year, setYear] = React.useState<number | null>(null);
  const [anios, setAnios] = React.useState<number[]>([]);
  const [personas, setPersonas] = React.useState<PersonaNoDevuelve[] | null>(null);
  const [detalle, setDetalle] = React.useState<UnidadPanel[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [minVeces, setMinVeces] = React.useState(1);
  const [fSeg, setFSeg] = React.useState("todos");
  const [abierta, setAbierta] = React.useState<PersonaNoDevuelve | null>(null);

  const cargar = React.useCallback((y: number | null) => {
    setPersonas(null);
    setError(null);
    fetch(`/api/dosimetry/returns/no-devueltos${y ? `?year=${y}` : ""}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.error);
        setYear(d.year);
        setAnios(d.anios);
        setPersonas(d.personas);
        setDetalle(d.detalle);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);
  React.useEffect(() => cargar(null), [cargar]);

  const lista = (personas ?? []).filter((p) => p.veces >= minVeces && (fSeg === "todos" || p.seguimiento.estado === fSeg));
  const repiten = (personas ?? []).filter((p) => p.veces >= 2).length;
  const entrevistadas = (personas ?? []).filter((p) => p.seguimiento.estado === "Entrevistado" || p.seguimiento.estado === "Cerrado").length;

  const filasPersonas = (): Fila[] =>
    lista.map((p, i) => ({
      "N°": i + 1, "Nombre": p.worker_name ?? "", "RUT": p.worker_rut ?? "", "Servicio clínico": p.servicio, "Año": p.year,
      "Veces no devuelto": p.veces, "Trimestres": p.trimestres.join(", "), "Códigos": p.codigos.join(", "),
      "Seguimiento": p.seguimiento.estado, "Fecha entrevista": fmtFecha(p.seguimiento.fecha_entrevista),
      "Responsable": p.seguimiento.responsable ?? "", "Notas": p.seguimiento.notas ?? "", "PDF entrevista": p.documentos ? "Sí" : "No",
    }));
  const filasDetalle = (): Fila[] =>
    detalle.map((u) => ({
      "Año": u.year, "Trimestre": `T${u.quarter}`, "Código": u.codigo, "Nombre": u.worker_name ?? "", "RUT": u.worker_rut ?? "",
      "Servicio clínico": u.servicio, "Origen": ORIGEN_LABEL[u.fuente], "Extraviado": u.extraviado ? "Sí" : "",
    }));

  const th = "whitespace-nowrap px-2.5 py-2 text-left text-xs font-semibold text-muted-foreground";
  const td = "whitespace-nowrap px-2.5 py-1.5";

  if (error) return <p className="rounded-md border border-danger/40 bg-danger/5 p-4 text-sm text-danger">No se pudo cargar: {error}</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted-foreground">Año<br />
          <select className={filtroCls} value={year ?? ""} onChange={(e) => cargar(Number(e.target.value))}>
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">Mostrar<br />
          <select className={filtroCls} value={minVeces} onChange={(e) => setMinVeces(Number(e.target.value))}>
            <option value={1}>Todas las personas</option>
            <option value={2}>Solo quienes repiten (2 o más)</option>
            <option value={3}>3 o más trimestres</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground">Seguimiento<br />
          <select className={filtroCls} value={fSeg} onChange={(e) => setFSeg(e.target.value)}>
            <option value="todos">Todos</option>
            {ESTADOS_SEGUIMIENTO.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { t: "Personas con no devueltos", v: personas?.length ?? "…", d: `${detalle.length} dosímetros no devueltos en ${year ?? ""}` },
          { t: "Repiten en el año", v: repiten, d: "2 o más trimestres sin devolver: candidatos a entrevista" },
          { t: "Entrevistadas o cerradas", v: entrevistadas, d: "Con seguimiento registrado" },
        ].map((x) => (
          <div key={x.t} className="rounded-lg border border-border bg-surface px-5 py-4">
            <p className="text-sm text-muted-foreground">{x.t}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{x.v}</p>
            <p className="mt-1 text-xs text-muted-foreground">{x.d}</p>
          </div>
        ))}
      </div>

      <Seccion titulo={`Personas que más se repiten · ${year ?? ""}`}
        descripcion="Ordenadas por cantidad de trimestres sin devolver. Abra una persona para registrar la citación, la entrevista y su PDF."
        accion={<BotonesDescarga filas={filasPersonas} archivo={`no-devueltos-personas-${year}`} hoja="Personas" />}>
        {!personas ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border"><tr>
                {["#", "Nombre", "RUT", "Servicio clínico", "Veces", "Trimestres", "Seguimiento", "Entrevista", ""].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {lista.map((p, i) => (
                  <tr key={p.rut_key} className="cursor-pointer border-b border-border/60 hover:bg-muted/50" onClick={() => setAbierta(p)}>
                    <td className={clsx(td, "text-muted-foreground")}>{i + 1}</td>
                    <td className={clsx(td, "font-medium")}>{p.worker_name ?? "—"}</td>
                    <td className={td}>{p.worker_rut ?? "—"}</td>
                    <td className={td}>{p.servicio}</td>
                    <td className={td}>
                      <span className={clsx("inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold", p.veces >= 3 ? "bg-danger text-white" : p.veces === 2 ? "bg-warning/20 text-warning" : "bg-muted")}>{p.veces}</span>
                    </td>
                    <td className={td}><span className="inline-flex gap-1">{p.trimestres.map((t) => <TrimestreBadge key={t} q={t} />)}</span></td>
                    <td className={td}><span className={clsx("rounded-full px-2 py-0.5 text-xs font-medium", COLOR_SEG[p.seguimiento.estado])}>{p.seguimiento.estado}</span></td>
                    <td className={td}>
                      {p.seguimiento.fecha_entrevista ? fmtFecha(p.seguimiento.fecha_entrevista) : ""}
                      {p.documentos ? <FileText className="ml-1 inline h-4 w-4 text-accent" aria-label="PDF cargado" /> : null}
                    </td>
                    <td className={clsx(td, "text-xs text-accent")}>Abrir</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!lista.length ? <p className="p-4 text-sm text-muted-foreground">Sin personas para el filtro.</p> : null}
          </div>
        )}
      </Seccion>

      <Seccion titulo="Dosímetros no devueltos del año" descripcion="NR del informe del laboratorio o asignados sin devolución pasados 45 días del cierre del trimestre."
        accion={<BotonesDescarga filas={filasDetalle} archivo={`no-devueltos-dosimetros-${year}`} hoja="No devueltos" />}>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-b border-border bg-surface"><tr>
              {["Período", "Código", "Nombre", "RUT", "Servicio", "Origen"].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr></thead>
            <tbody>
              {detalle.map((u) => (
                <tr key={`${u.codigo}-${u.quarter}`} className="border-b border-border/60">
                  <td className={td}><TrimestreBadge q={u.quarter} year={u.year} /></td>
                  <td className={clsx(td, "font-mono text-xs")}>{u.codigo}{u.extraviado ? <span className="ml-1 text-xs text-danger">(extraviado)</span> : null}</td>
                  <td className={td}>{u.worker_name ?? "—"}</td>
                  <td className={td}>{u.worker_rut ?? "—"}</td>
                  <td className={td}>{u.servicio}</td>
                  <td className={clsx(td, "text-xs text-muted-foreground")}>{ORIGEN_LABEL[u.fuente]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      {abierta ? (
        <FichaSeguimiento
          persona={abierta}
          detalle={detalle.filter((u) => u.rut_key === abierta.rut_key)}
          onClose={() => setAbierta(null)}
          onSaved={(p) => {
            setPersonas((prev) => (prev ?? []).map((x) => (x.rut_key === p.rut_key ? p : x)));
            setAbierta(p);
          }}
        />
      ) : null}
    </div>
  );
}

function FichaSeguimiento({ persona, detalle, onClose, onSaved }: {
  persona: PersonaNoDevuelve; detalle: UnidadPanel[]; onClose: () => void; onSaved: (p: PersonaNoDevuelve) => void;
}) {
  const [estado, setEstado] = React.useState<EstadoSeguimiento>(persona.seguimiento.estado);
  const [fecha, setFecha] = React.useState(persona.seguimiento.fecha_entrevista ?? "");
  const [notas, setNotas] = React.useState(persona.seguimiento.notas ?? "");
  const [resp, setResp] = React.useState(persona.seguimiento.responsable ?? "");
  const [guardando, setGuardando] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);

  const guardar = async () => {
    setGuardando(true);
    setMsg(null);
    try {
      const d = await fetch("/api/dosimetry/returns/no-devueltos", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rut_key: persona.rut_key, year: persona.year, worker_rut: persona.worker_rut, worker_name: persona.worker_name, estado, fecha_entrevista: fecha || null, notas, responsable: resp }),
      }).then((r) => r.json());
      if (!d.ok) throw new Error(d.error);
      onSaved({ ...persona, seguimiento: { estado, fecha_entrevista: fecha || null, notas: notas || null, responsable: resp || null, updated_at: new Date().toISOString() } });
      setMsg("Seguimiento guardado.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div className="h-full w-full max-w-3xl overflow-y-auto bg-background shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-surface px-5 py-4">
          <div>
            <p className="text-lg font-semibold">{persona.worker_name}</p>
            <p className="text-sm text-muted-foreground">RUT {persona.worker_rut ?? "—"} · {persona.servicio} · {persona.veces} trimestre(s) sin devolver en {persona.year}</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted" aria-label="Cerrar"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-5 p-5">
          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="mb-2 text-sm font-semibold">Dosímetros no devueltos</p>
            <ul className="space-y-1 text-sm">
              {detalle.map((u) => (
                <li key={`${u.codigo}-${u.quarter}`} className="flex flex-wrap gap-x-3">
                  <TrimestreBadge q={u.quarter} year={u.year} />
                  <span className="font-mono text-xs leading-5">{u.codigo}</span>
                  <span className="text-xs leading-5 text-muted-foreground">{ORIGEN_LABEL[u.fuente]}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-semibold">Seguimiento</p>
            <div className="flex flex-wrap gap-2">
              {ESTADOS_SEGUIMIENTO.map((s) => (
                <button key={s} type="button" onClick={() => setEstado(s)}
                  className={clsx("rounded-md border px-3 py-1.5 text-sm", estado === s ? "border-accent bg-accent/10 font-semibold text-accent" : "border-border hover:bg-muted")}>{s}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-muted-foreground">Fecha de entrevista
                <input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </label>
              <label className="text-xs text-muted-foreground">Responsable
                <input className={inputCls} value={resp} onChange={(e) => setResp(e.target.value)} data-rpms-linker="off" />
              </label>
            </div>
            <label className="block text-xs text-muted-foreground">Notas (motivo, compromisos)
              <textarea className={inputCls + " min-h-[90px]"} value={notas} onChange={(e) => setNotas(e.target.value)} />
            </label>
            <div className="flex items-center gap-3">
              <BotonPrimario onClick={guardar} disabled={guardando}>{guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar seguimiento</BotonPrimario>
              <BotonSecundario onClick={onClose}>Cerrar</BotonSecundario>
              {msg ? <span className={clsx("text-sm", msg.startsWith("Error") ? "text-danger" : "text-success")}>{msg}</span> : null}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-4">
            <PdfDocs
              module="dosimetry"
              ownerType="entrevista_no_devuelto"
              ownerId={`${persona.rut_key}-${persona.year}`}
              title="PDF de la entrevista"
              inlinePreview
              emptyText="Aún no se ha cargado el PDF de la entrevista."
              onChange={(docs) => { if (docs.length !== persona.documentos) onSaved({ ...persona, documentos: docs.length }); }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
