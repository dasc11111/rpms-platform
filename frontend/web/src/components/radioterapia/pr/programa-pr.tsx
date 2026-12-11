"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, ShieldCheck, Radar, Scale, RefreshCw, Pencil, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { AREAS, NORMAS, REQUISITOS, RESTRICCION_DISENO, REFERENCIAS, clasificarEventoDosis, type EstadoRequisito, type NormaId } from "@/lib/rt-pr";
import type { EstadoPrograma, EstadoReq } from "@/lib/rt-pr-db";
import { Chip, Citas, ESTADO_UI, inputCls, labelCls, btnPrim, btnSec, fechaCl } from "./comun";
import { Esqueleto } from "../rt-contexto";

export function ProgramaPR() {
  const [p, setP] = useState<EstadoPrograma | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "pendientes">("todos");
  const [editando, setEditando] = useState<string | null>(null);

  const cargar = () => {
    setError(null);
    fetch("/api/radioterapia/pr").then((r) => r.json()).then((d) => (d.ok ? setP(d.programa) : setError(d.error))).catch(() => setError("No se pudo conectar con el servidor."));
  };
  useEffect(cargar, []);

  const porId = useMemo(() => new Map((p?.requisitos ?? []).map((r) => [r.id, r])), [p]);
  if (error) return <div className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{error} <button className="underline" onClick={cargar}>Reintentar</button></div>;
  if (!p) return <Esqueleto />;

  const cuenta = (e: EstadoRequisito) => p.requisitos.filter((r) => r.estado === e).length;
  const criticos = p.requisitos.filter((r) => r.estado === "no_cumple");
  const evaluados = p.requisitos.length - cuenta("sin_evaluar") - cuenta("no_aplica");

  return (
    <div className="space-y-4">
      {!p.hayEquipo ? (
        <p className="rounded-lg border border-info/30 bg-info/5 px-4 py-2.5 text-sm text-foreground">
          El hospital aún no tiene acelerador: los requisitos que dependen del equipo quedan «Sin evaluar». Los documentales (memoria de cálculo, MPRO, plan de emergencia) se pueden ir preparando y registrando desde ya.
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Scale} titulo="Cumplimiento del programa" valor={p.porcentaje == null ? "—" : evaluados < p.requisitos.length / 4 ? `${evaluados} de ${p.requisitos.length} evaluados` : `${p.porcentaje} %`}
          detalle={`${p.porcentaje == null ? "" : `${p.porcentaje} % sobre ${evaluados} evaluados · `}${cuenta("cumple")} cumplen · ${cuenta("parcial")} parciales · ${cuenta("no_cumple")} no cumplen · ${cuenta("sin_evaluar")} sin evaluar`}
          tono={p.porcentaje == null || evaluados < p.requisitos.length / 4 ? "neutro" : p.porcentaje >= 90 ? "ok" : p.porcentaje >= 70 ? "atencion" : "critico"} />
        <Kpi icon={p.verificacion.aptoUltima === false ? ShieldAlert : ShieldCheck} titulo="Barreras de seguridad" href="/radioterapia/proteccion/verificacion"
          valor={p.verificacion.aptoUltima == null ? "Sin verificar" : p.verificacion.aptoUltima ? "Apto para tratar" : "Bloqueado"}
          detalle={p.verificacion.bloqueantes.length ? p.verificacion.bloqueantes.slice(0, 2).join(" · ") : `Diaria ${fechaCl(p.verificacion.diaria)} · mensual ${fechaCl(p.verificacion.mensual)} · anual ${fechaCl(p.verificacion.anual)}`}
          tono={p.verificacion.aptoUltima == null ? "neutro" : p.verificacion.aptoUltima ? "ok" : "critico"} />
        <Kpi icon={Radar} titulo="Levantamiento radiométrico" href="/radioterapia/proteccion/levantamiento"
          valor={p.levantamiento?.fecha ? fechaCl(p.levantamiento.fecha) : "Sin registro"}
          detalle={p.levantamiento ? `${p.levantamiento.veredicto?.replace("_", " ")}${p.levantamiento.peor ? ` · peor: ${p.levantamiento.peor}` : ""}` : "Requisito para la autorización de operación (NS‑04.0 §3.3)"}
          tono={!p.levantamiento ? "neutro" : p.levantamiento.veredicto === "conforme" ? "ok" : p.levantamiento.veredicto === "observaciones" ? "atencion" : "critico"} />
        <Kpi icon={CheckCircle2} titulo="Restricciones de diseño" valor={`${RESTRICCION_DISENO.ocupacional} / ${RESTRICCION_DISENO.publico} mSv/año`}
          detalle="POE / público (CCHEN NS‑04.0 §1.2.1) · 0,1 / 0,02 mSv por semana" tono="neutro" />
      </div>

      {criticos.length ? (
        <section className="rounded-lg border border-danger/25 bg-surface">
          <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold text-foreground">Brechas que impiden cumplir ({criticos.length})</h2>
          <ul className="divide-y divide-border">
            {criticos.slice(0, 6).map((r) => {
              const req = REQUISITOS.find((x) => x.id === r.id)!;
              return (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <span className="w-48 shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">{req.area}</span>
                  <span className="flex-1 text-foreground">{req.texto}<span className="block text-xs text-muted-foreground">{r.detalle}</span></span>
                  {r.href ? <Link href={r.href} className="text-xs font-medium text-accent hover:underline">Resolver</Link> : <button className="text-xs font-medium text-accent hover:underline" onClick={() => setEditando(r.id)}>Registrar</button>}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Matriz de requisitos</h2>
            <p className="text-xs text-muted-foreground">Las normas chilenas son obligatorias (color); ARN y ARPANSA se citan como referencia comparada. Los requisitos con <span className="font-medium">↻</span> se evalúan solos con los datos del sistema.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-border p-0.5 text-xs" role="group" aria-label="Filtro">
              {(["todos", "pendientes"] as const).map((f) => (
                <button key={f} onClick={() => setFiltro(f)} className={"rounded px-2.5 py-1 " + (filtro === f ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>{f === "todos" ? "Todos" : "Pendientes"}</button>
              ))}
            </div>
            <button onClick={cargar} className={btnSec} aria-label="Actualizar"><RefreshCw className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-4 py-2 font-medium">Requisito</th><th className="px-2 py-2 font-medium">Fuente</th><th className="px-2 py-2 font-medium">Estado</th><th className="px-2 py-2 font-medium">Evidencia / detalle</th><th className="px-4 py-2" /></tr>
            </thead>
            {AREAS.map((area) => {
              const filas = REQUISITOS.filter((r) => r.area === area).filter((r) => filtro === "todos" || !["cumple", "no_aplica"].includes(porId.get(r.id)?.estado ?? ""));
              if (!filas.length) return null;
              return (
                <tbody key={area} className="divide-y divide-border">
                  <tr><td colSpan={5} className="bg-surface px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-accent">{area}</td></tr>
                  {filas.map((r) => {
                    const e = porId.get(r.id)!;
                    return (
                      <FilaRequisito key={r.id} texto={r.texto} auto={!!r.auto} fuentes={r.fuentes} e={e} revisionMeses={r.revisionMeses}
                        abierto={editando === r.id} onEditar={() => setEditando(editando === r.id ? null : r.id)} onGuardado={() => { setEditando(null); cargar(); }} />
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <ClasificadorEventos />
        <MarcoNormativo />
      </div>
    </div>
  );
}

function FilaRequisito({ texto, auto, fuentes, e, revisionMeses, abierto, onEditar, onGuardado }: {
  texto: string; auto: boolean; fuentes: Parameters<typeof Citas>[0]["fuentes"]; e: EstadoReq; revisionMeses?: number;
  abierto: boolean; onEditar: () => void; onGuardado: () => void;
}) {
  return (
    <>
      <tr className="align-top">
        <td className="px-4 py-2 text-foreground">{auto ? <span className="mr-1 text-accent" title="Se evalúa automáticamente">↻</span> : null}{texto}
          {revisionMeses ? <span className="ml-1 text-xs text-muted-foreground">(revisión cada {revisionMeses} meses)</span> : null}</td>
        <td className="px-2 py-2"><Citas fuentes={fuentes} /></td>
        <td className="px-2 py-2"><Chip estado={e.estado} /></td>
        <td className="px-2 py-2 text-xs text-muted-foreground">
          {e.detalle}
          {e.vence ? <span className="block">Próxima revisión: {fechaCl(e.vence)}</span> : null}
          {e.responsable ? <span className="block">Responsable: {e.responsable}</span> : null}
        </td>
        <td className="whitespace-nowrap px-4 py-2 text-right">
          {auto ? (e.href ? <Link href={e.href} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Ver <ArrowRight className="h-3 w-3" /></Link> : null)
            : <button onClick={onEditar} className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">{abierto ? <><X className="h-3 w-3" /> Cerrar</> : <><Pencil className="h-3 w-3" /> Evaluar</>}</button>}
        </td>
      </tr>
      {abierto ? <tr><td colSpan={5} className="bg-accent/5 px-4 py-3"><EditorRequisito e={e} onGuardado={onGuardado} /></td></tr> : null}
    </>
  );
}

function EditorRequisito({ e, onGuardado }: { e: EstadoReq; onGuardado: () => void }) {
  const { user } = useAuth();
  const [estado, setEstado] = useState<string>(e.estado === "sin_evaluar" ? "cumple" : e.estado);
  const [fecha, setFecha] = useState(e.fechaRevision ?? "");
  const [resp, setResp] = useState(e.responsable ?? "");
  const [evid, setEvid] = useState(e.evidencia ?? "");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const guardar = async () => {
    setGuardando(true); setMsg(null);
    const r = await fetch("/api/radioterapia/pr", { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: e.id, estado, fechaRevision: fecha || null, responsable: resp, evidencia: evid, actorEmail: user?.email ?? null }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Sin conexión." }));
    setGuardando(false);
    if (r.ok) onGuardado(); else setMsg(r.error);
  };
  return (
    <div className="grid gap-3 md:grid-cols-[160px_160px_1fr_2fr_auto] md:items-end">
      <label><span className={labelCls}>Estado</span>
        <select className={inputCls} value={estado} onChange={(x) => setEstado(x.target.value)}>
          {(["cumple", "parcial", "no_cumple", "no_aplica"] as const).map((k) => <option key={k} value={k}>{ESTADO_UI[k].label}</option>)}
        </select></label>
      <label><span className={labelCls}>Fecha del documento o revisión</span><input type="date" className={inputCls} value={fecha} onChange={(x) => setFecha(x.target.value)} /></label>
      <label><span className={labelCls}>Responsable</span><input className={inputCls} value={resp} onChange={(x) => setResp(x.target.value)} placeholder="Nombre" /></label>
      <label><span className={labelCls}>Evidencia (documento, código, resolución)</span><input className={inputCls} value={evid} onChange={(x) => setEvid(x.target.value)} placeholder="Ej.: MPRO‑RT v2, Res. CCHEN AD xxx" /></label>
      <button className={btnPrim} disabled={guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar"}</button>
      {msg ? <p className="text-sm text-danger md:col-span-5">{msg}</p> : null}
    </div>
  );
}

function ClasificadorEventos() {
  const [desv, setDesv] = useState("");
  const [total, setTotal] = useState(false);
  const [sist, setSist] = useState(false);
  const v = Number(desv.replace(",", "."));
  const c = desv.trim() && Number.isFinite(v) ? clasificarEventoDosis(v, { total, sistematico: sist }) : null;
  const cls = c?.nivel === "notificar" ? "border-danger/30 bg-danger/5" : c?.nivel === "investigar" ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5";
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold text-foreground">¿Este error de dosis se notifica?</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">Diferencia entre dosis administrada y prescrita. Umbrales de ARPANSA RPS 14.3 §7; en Chile todo evento anómalo va a CCHEN en 24 h (NS‑04.0 §1.3.10).</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="w-40"><span className={labelCls}>Desviación (%)</span><input inputMode="decimal" className={inputCls} value={desv} onChange={(e) => setDesv(e.target.value)} placeholder="Ej.: 7" /></label>
        <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={total} onChange={(e) => setTotal(e.target.checked)} /> Afecta la dosis total del curso</label>
        <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={sist} onChange={(e) => setSist(e.target.checked)} /> Error sistemático (varias fracciones o pacientes)</label>
      </div>
      {c ? (
        <div className={"mt-3 rounded-md border p-3 text-sm " + cls}>
          <p className="font-medium text-foreground">{c.titulo}</p>
          <ul className="mt-1 list-disc pl-5 text-foreground">{c.acciones.map((a) => <li key={a}>{a}</li>)}</ul>
          <Link href="/radioterapia/incidentes" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Registrar en Incidentes <ArrowRight className="h-3 w-3" /></Link>
        </div>
      ) : null}
    </section>
  );
}

function MarcoNormativo() {
  const ids: NormaId[] = ["NS040", "NS020", "DS18", "NT51", "MPRO", "AR822", "RPS143"];
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold text-foreground">Marco normativo y comparación</h2>
      <ul className="mt-2 space-y-1.5 text-sm">
        {ids.map((id) => (
          <li key={id} className="flex gap-2">
            <span className={"mt-0.5 h-2 w-2 shrink-0 rounded-full " + (NORMAS[id].vinculante ? "bg-accent" : "bg-muted-foreground/40")} />
            <span><span className="font-medium text-foreground">{NORMAS[id].corta}</span> <span className="text-muted-foreground">· {NORMAS[id].titulo} ({NORMAS[id].pais})</span></span>
          </li>
        ))}
      </ul>
      <table className="mt-3 w-full text-xs">
        <thead className="text-left text-muted-foreground"><tr><th className="py-1 font-medium">Valor de diseño (mSv/año)</th><th className="py-1 font-medium">POE</th><th className="py-1 font-medium">Público</th></tr></thead>
        <tbody className="divide-y divide-border text-foreground">
          <tr><td className="py-1 font-medium">CCHEN NS‑04.0 (obligatorio)</td><td>{RESTRICCION_DISENO.ocupacional}</td><td>{RESTRICCION_DISENO.publico}</td></tr>
          {REFERENCIAS.map((r) => <tr key={r.id}><td className="py-1">{r.etiqueta}</td><td>{r.mSvAnio.ocupacional}</td><td>{r.mSvAnio.publico}</td></tr>)}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">Las normas completas están en Ordenamiento N y R (NS‑04.0, NS‑02.0, DS 18, NT N°51, REX 034/2017).</p>
      <Link href="/ordenamiento?q=NS-040" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">Abrir NS‑04.0 <ArrowRight className="h-3 w-3" /></Link>
    </section>
  );
}

function Kpi({ icon: Icon, titulo, valor, detalle, tono, href }: { icon: typeof Scale; titulo: string; valor: string; detalle: string; tono: "ok" | "atencion" | "critico" | "neutro"; href?: string }) {
  const borde = { ok: "border-l-success", atencion: "border-l-warning", critico: "border-l-danger", neutro: "border-l-border" }[tono];
  const cuerpo = (
    <div className={"h-full rounded-lg border border-l-4 border-border bg-surface p-3 " + borde + (href ? " hover:bg-muted/40" : "")}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Icon className="h-4 w-4" /> {titulo}</p>
      <p className="mt-1 text-lg font-semibold text-foreground">{valor}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{detalle}</p>
    </div>
  );
  return href ? <Link href={href}>{cuerpo}</Link> : cuerpo;
}
