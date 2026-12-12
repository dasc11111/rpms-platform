"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, History, Loader2, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PdfConVistaPrevia } from "@/components/qc-tecdoc/pdf-vista-previa";
import {
  AREAS, CITAS_CORREGIDAS, LIMITES_DISENO, LIMITES_PRIMARIOS, REQUISITOS, SUPERFICIES_ANEXO_B, estadoDependencias, evaluarMedicion30,
  grupoRadiotoxicidad, limiteSuperficial, normalizarNuclido, verificacionVigente,
  type Area, type EstadoItem, type EstadoRequisito, type Medicion30, type SuperficieAnexoB,
} from "@/lib/mn-ns06";
import type { EstadoNs06, EstadoReq } from "@/lib/mn-ns06-db";
import { informeCumplimientoPdf } from "@/lib/mn-ns06-pdf";
import { Aviso, BarraFraccion, BotonPdf, Campo, Chip, Citas, ESTADO_UI, Enlaces, MODULO_PDF, api, btnPrim, btnSec, fcl, inputCls, num, tarjeta } from "./comun";
import { PlanoInstalacion } from "./plano-instalacion";

export function useEstadoNs06() {
  const [d, setD] = React.useState<EstadoNs06 | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [cargando, setCargando] = React.useState(true);
  const cargar = React.useCallback(async () => {
    setCargando(true);
    const j = await api<EstadoNs06>("/api/nuclear-medicine/ns06");
    if (j.ok) { setD(j); setError(null); } else setError(j.error ?? "No se pudo cargar el estado.");
    setCargando(false);
  }, []);
  React.useEffect(() => { void cargar(); }, [cargar]);
  return { d, error, cargando, cargar };
}

/** Mediciones a 30 cm agrupadas por recinto: peor punto. */
export function medicionesPorDependencia(m: Medicion30[]) {
  const out: Record<string, { anualMsv: number; semaforo: "verde" | "amarillo" | "rojo"; n: number; fraccion: number }> = {};
  for (const x of m) {
    const e = evaluarMedicion30(x);
    const p = out[x.dependencia];
    if (!p || e.fraccion > p.fraccion) out[x.dependencia] = { anualMsv: e.anualMsv, semaforo: e.semaforo, n: (p?.n ?? 0) + 1, fraccion: e.fraccion };
    else p.n += 1;
  }
  return out;
}

function Anillo({ pct }: { pct: number | null }) {
  const r = 42, c = 2 * Math.PI * r;
  const v = pct ?? 0;
  const color = pct == null ? "#b8c4ca" : v >= 85 ? "#15803d" : v >= 60 ? "#b45309" : "#b91c1c";
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0" role="img" aria-label={pct == null ? "Sin evaluar" : `${pct} % de cumplimiento`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="9" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 50 50)" />
      <text x="50" y="50" textAnchor="middle" fontSize="22" fontWeight="700" fill="hsl(var(--foreground))">{pct == null ? "—" : pct}</text>
      <text x="50" y="66" textAnchor="middle" fontSize="9" fill="hsl(var(--muted-foreground))">{pct == null ? "sin evaluar" : "% cumple"}</text>
    </svg>
  );
}

export function ProgramaNs06() {
  const { user } = useAuth();
  const { d, error, cargando, cargar } = useEstadoNs06();
  const [area, setArea] = React.useState<Area | "todas">("todas");
  const [filtro, setFiltro] = React.useState<EstadoRequisito | "todos" | "brechas">("todos");
  const [q, setQ] = React.useState("");
  const [abierto, setAbierto] = React.useState<string | null>(null);

  if (cargando && !d) return <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Calculando el cumplimiento con los registros del servicio…</div>;
  if (error && !d) return <Aviso tono="error">{error} <button onClick={cargar} className="ml-2 underline">Reintentar</button></Aviso>;
  if (!d) return null;

  const est = new Map(d.requisitos.map((r) => [r.id, r]));
  const cuenta = (e: EstadoRequisito) => d.requisitos.filter((r) => r.estado === e).length;
  const brechas = REQUISITOS.filter((r) => { const e = est.get(r.id)?.estado; return e === "no_cumple" || e === "parcial"; });
  const visibles = REQUISITOS.filter((r) => {
    const e = est.get(r.id)?.estado ?? "sin_evaluar";
    if (area !== "todas" && r.area !== area) return false;
    if (filtro === "brechas" && !(e === "no_cumple" || e === "parcial")) return false;
    if (filtro !== "todos" && filtro !== "brechas" && e !== filtro) return false;
    if (q.trim()) { const t = (r.texto + " " + r.fuentes.map((f) => f.ref).join(" ")).toLowerCase(); if (!t.includes(q.trim().toLowerCase())) return false; }
    return true;
  });
  const v = d.verificacion;
  const diariaHoy = verificacionVigente("diaria", v.diaria, d.hoy);
  const estadosPlano = estadoDependencias(v.items as Record<string, EstadoItem>);

  return (
    <div className="space-y-5">
      {/* Resumen */}
      <section className={tarjeta + " p-4"}>
        <div className="flex flex-wrap items-center gap-5">
          <Anillo pct={d.porcentaje} />
          <div className="min-w-[220px] flex-1 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {(["cumple", "parcial", "no_cumple", "sin_evaluar", "no_aplica"] as EstadoRequisito[]).map((e) => (
                <button key={e} onClick={() => setFiltro(filtro === e ? "todos" : e)} className={"rounded border px-2 py-1 text-xs font-medium " + ESTADO_UI[e].cls + (filtro === e ? " ring-2 ring-accent/40" : "")}>
                  {ESTADO_UI[e].label} <span className="tabular-nums">{cuenta(e)}</span>
                </button>
              ))}
            </div>
            <p className="text-sm text-foreground">{d.alcance.motivo}</p>
            <p className="text-xs text-muted-foreground">{REQUISITOS.length} requisitos de la norma. Los marcados ↻ se evalúan solos con los registros de RPMS; el resto los evalúa el OPR con su evidencia en PDF.</p>
          </div>
          <div className="grid min-w-[260px] gap-2 text-sm">
            <Link href="/nuclear-medicine/ns06/instalacion" className={"flex items-center justify-between gap-3 rounded-md border px-3 py-2 " + (v.aptoUltima === false ? "border-danger/40 bg-danger/5" : diariaHoy ? "border-success/30 bg-success/5" : "border-warning/40 bg-warning/5")}>
              <span>
                <span className="block font-medium">{v.aptoUltima === false ? "Instalación no apta para operar" : diariaHoy ? "Verificación diaria al día" : "Falta la verificación diaria de hoy"}</span>
                <span className="text-xs text-muted-foreground">Última: {fcl(v.diaria)} · mensual {fcl(v.mensual)} · anual {fcl(v.anual)}</span>
              </span>
              <span className="text-xs text-accent">Verificar</span>
            </Link>
            <div className="flex flex-wrap gap-2">
              <BotonPdf etiqueta="Informe de cumplimiento PDF" className={btnPrim} nombre={`Informe-NS06-${d.hoy}.pdf`}
                generar={() => informeCumplimientoPdf({ hoy: d.hoy, porcentaje: d.porcentaje, alcance: d.alcance, requisitos: d.requisitos, responsable: user?.name ?? null })}
                guardarEn={{ ownerType: "informe", ownerId: d.hoy.slice(0, 7), descripcion: `Informe de cumplimiento NS-06.0 ${d.hoy}` }} actor={user?.email} />
              <button onClick={cargar} className={btnSec} title="Recalcular"><RefreshCw className={"h-4 w-4 " + (cargando ? "animate-spin" : "")} /></button>
            </div>
          </div>
        </div>
        {v.bloqueantes.length ? (
          <div className="mt-3"><Aviso tono="error"><b>No inicie la manipulación:</b> {v.bloqueantes.join(" · ")} (fallo seguro, §1.3.5.4).</Aviso></div>
        ) : null}
      </section>

      {/* Brechas + plano */}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className={tarjeta + " p-4"}>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground"><AlertTriangle className="h-4 w-4 text-danger" /> Brechas que impiden cumplir</h2>
          {brechas.length ? (
            <ul className="mt-3 divide-y divide-border">
              {brechas.slice(0, 10).map((r) => {
                const e = est.get(r.id)!;
                return (
                  <li key={r.id} className="flex items-start gap-3 py-2">
                    <Chip estado={e.estado} />
                    <div className="min-w-0 flex-1">
                      <button onClick={() => { setAbierto(r.id); setArea("todas"); setFiltro("todos"); requestAnimationFrame(() => document.getElementById(`req-${r.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })); }}
                        className="text-left text-sm font-medium text-foreground hover:text-accent">{r.texto}</button>
                      <p className="text-xs text-muted-foreground">{e.detalle}</p>
                    </div>
                    {e.href ? <Link href={e.href} className="whitespace-nowrap text-xs text-accent hover:underline">Resolver</Link> : null}
                  </li>
                );
              })}
              {brechas.length > 10 ? <li className="pt-2 text-xs text-muted-foreground">y {brechas.length - 10} más. <button className="text-accent underline" onClick={() => setFiltro("brechas")}>Ver todas</button></li> : null}
            </ul>
          ) : <p className="mt-3 text-sm text-muted-foreground">Sin brechas registradas. Revise los requisitos «Sin evaluar».</p>}
        </section>
        <section className={tarjeta + " p-4"}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Recintos de la instalación (§2.1.1)</h2>
            <Link href="/nuclear-medicine/ns06/instalacion" className="text-xs text-accent hover:underline">Abrir plano y verificación</Link>
          </div>
          <div className="mt-2"><PlanoInstalacion compacto estados={estadosPlano} mediciones={medicionesPorDependencia(v.mediciones)} /></div>
        </section>
      </div>

      {/* Matriz */}
      <section className={tarjeta}>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <h2 className="mr-auto text-base font-semibold text-foreground">Matriz de requisitos NS‑06.0</h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar requisito o cláusula" className={inputCls + " w-56 pl-8"} data-rpms-linker="off" />
          </div>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} className={inputCls + " w-40"} aria-label="Estado">
            <option value="todos">Todos los estados</option>
            <option value="brechas">Solo brechas</option>
            {(Object.keys(ESTADO_UI) as EstadoRequisito[]).map((e) => <option key={e} value={e}>{ESTADO_UI[e].label}</option>)}
          </select>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2">
          {[{ id: "todas" as const, clausula: "" }, ...AREAS].map((a) => {
            const reqs = a.id === "todas" ? REQUISITOS : REQUISITOS.filter((r) => r.area === a.id);
            const ok = reqs.filter((r) => est.get(r.id)?.estado === "cumple").length;
            return (
              <button key={a.id} onClick={() => setArea(a.id)} className={"whitespace-nowrap rounded-md px-2.5 py-1 text-xs " + (area === a.id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                {a.id === "todas" ? "Todas" : a.id} <span className="tabular-nums opacity-80">{ok}/{reqs.length}</span>
              </button>
            );
          })}
        </div>
        <ul className="divide-y divide-border">
          {visibles.map((r) => (
            <FilaRequisito key={r.id} r={r} e={est.get(r.id)} abierto={abierto === r.id} onToggle={() => setAbierto(abierto === r.id ? null : r.id)} onGuardado={cargar} actor={user?.email ?? null} nombre={user?.name ?? ""} />
          ))}
          {!visibles.length ? <li className="p-6 text-center text-sm text-muted-foreground">Ningún requisito coincide con el filtro.</li> : null}
        </ul>
      </section>

      <PersonalYDosis d={d} />
      <Herramientas />

      <section className={tarjeta + " p-4"}>
        <h2 className="text-base font-semibold text-foreground">Citas corregidas en otras pantallas</h2>
        <p className="mt-1 text-sm text-muted-foreground">La revisión encontró referencias a NS‑06.0 que no existen en la norma. Se corrigieron así:</p>
        <ul className="mt-2 space-y-1 text-sm">
          {CITAS_CORREGIDAS.map((c) => (
            <li key={c.pantalla} className="flex flex-wrap gap-x-2"><Link href={c.pantalla} className="font-mono text-xs text-accent">{c.pantalla}</Link><span className="text-muted-foreground line-through">{c.antes}</span><span>→ {c.ahora}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function FilaRequisito({ r, e, abierto, onToggle, onGuardado, actor, nombre }: {
  r: (typeof REQUISITOS)[number]; e?: EstadoReq; abierto: boolean; onToggle: () => void; onGuardado: () => void; actor: string | null; nombre: string;
}) {
  const estado = e?.estado ?? "sin_evaluar";
  return (
    <li id={`req-${r.id}`} className={abierto ? "bg-accent/[0.03]" : undefined}>
      <button onClick={onToggle} aria-expanded={abierto} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
        <span className="w-[86px] shrink-0 pt-0.5"><Chip estado={estado} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-foreground">{r.auto ? <span title="Se evalúa automáticamente" className="mr-1 text-accent">↻</span> : null}{r.texto}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{e?.detalle}{e?.vence ? ` · revisar antes de ${fcl(e.vence)}` : ""}</span>
        </span>
        <span className="hidden max-w-[260px] shrink-0 md:block"><Citas fuentes={r.fuentes} /></span>
        {e?.docs ? <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" title="PDF de evidencia">{e.docs} PDF</span> : null}
        <ChevronDown className={"mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform " + (abierto ? "rotate-180" : "")} />
      </button>
      {abierto ? <EditorRequisito r={r} e={e} onGuardado={onGuardado} actor={actor} nombre={nombre} /> : null}
    </li>
  );
}

function EditorRequisito({ r, e, onGuardado, actor, nombre }: { r: (typeof REQUISITOS)[number]; e?: EstadoReq; onGuardado: () => void; actor: string | null; nombre: string }) {
  const manual = e && !e.auto && e.estado !== "sin_evaluar" && !(r.condicional && !e.evidencia);
  const [estado, setEstado] = React.useState<string>(manual ? e!.estado : "cumple");
  const [fecha, setFecha] = React.useState(e?.fechaRevision ?? new Date().toISOString().slice(0, 10));
  const [resp, setResp] = React.useState(e?.responsable ?? nombre);
  const [evid, setEvid] = React.useState(e?.evidencia ?? "");
  const [msg, setMsg] = React.useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [hist, setHist] = React.useState<Record<string, unknown>[] | null>(null);
  const guardar = async () => {
    setBusy(true); setMsg(null);
    const j = await api("/api/nuclear-medicine/ns06", { method: "PUT", body: JSON.stringify({ id: r.id, estado, fechaRevision: fecha || null, responsable: resp, evidencia: evid, actorEmail: actor }) });
    setBusy(false);
    setMsg(j.ok ? { ok: true, t: "Evaluación guardada." } : { ok: false, t: j.error ?? "No se pudo guardar." });
    if (j.ok) onGuardado();
  };
  const verHist = async () => { const j = await api<{ historial: Record<string, unknown>[] }>(`/api/nuclear-medicine/ns06?historial=${encodeURIComponent(r.id)}`); setHist(j.ok ? j.historial : []); };
  return (
    <div className="grid gap-4 border-t border-border px-3 pb-4 pt-3 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-3">
        <div className="md:hidden"><Citas fuentes={r.fuentes} /></div>
        {r.donde?.length ? (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Dónde se gestiona en RPMS</p>
            <div className="mt-1"><Enlaces enlaces={r.donde} /></div>
          </div>
        ) : null}
        {e?.auto ? <Aviso tono="info">Evaluación automática: {e.detalle} Si registra una evaluación manual, esta prevalece.</Aviso> : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo label="Estado">
            <select value={estado} onChange={(x) => setEstado(x.target.value)} className={inputCls}>
              <option value="cumple">Cumple</option><option value="parcial">Parcial</option><option value="no_cumple">No cumple</option><option value="no_aplica">No aplica</option>
            </select>
          </Campo>
          <Campo label="Fecha de revisión" ayuda={r.revisionMeses ? `Se revisa cada ${r.revisionMeses} meses` : undefined}><input type="date" value={fecha} onChange={(x) => setFecha(x.target.value)} className={inputCls} /></Campo>
          <Campo label="Responsable"><input value={resp} onChange={(x) => setResp(x.target.value)} className={inputCls} placeholder="Nombre del OPR" /></Campo>
        </div>
        <Campo label="Evidencia" ayuda="Documento, resolución, acta o registro que demuestra el cumplimiento. Adjunte el PDF a la derecha.">
          <textarea value={evid} onChange={(x) => setEvid(x.target.value)} rows={3} className={inputCls} placeholder="Ej.: Manual de operación v3, aprobado por Res. Ex. N° … del …" />
        </Campo>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={guardar} disabled={busy} className={btnPrim}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar evaluación</button>
          <button onClick={verHist} className={btnSec}><History className="h-4 w-4" /> Historial</button>
          {msg ? <span className={"text-sm " + (msg.ok ? "text-success" : "text-danger")}>{msg.t}</span> : null}
        </div>
        {hist ? (
          hist.length ? (
            <ul className="space-y-1 rounded-md border border-border p-2 text-xs">
              {hist.map((h, i) => <li key={i} className="flex flex-wrap gap-2"><span className="text-muted-foreground">{fcl(String(h.created_at))}</span><Chip estado={h.estado as EstadoRequisito} /><span>{String(h.evidencia ?? "")}</span><span className="text-muted-foreground">{String(h.responsable ?? h.updated_by ?? "")}</span></li>)}
            </ul>
          ) : <p className="text-xs text-muted-foreground">Sin evaluaciones anteriores.</p>
        ) : null}
      </div>
      <PdfConVistaPrevia module={MODULO_PDF} ownerType="requisito" ownerId={r.id} titulo="Evidencia en PDF" alto="42vh"
        vacio="Adjunte el documento que respalda este requisito. Lo verá antes de subirlo." descripcion={r.texto} onCambio={() => undefined} />
    </div>
  );
}

const baseRut = (s: string) => (String(s).split("-")[0] ?? "").replace(/[^0-9]/g, "");

function PersonalYDosis({ d }: { d: EstadoNs06 }) {
  const t = d.dosis?.trabajadores ?? [];
  const vigentes = d.personal.filter((p) => p.autorizacionVigente).length;
  const filas: { k: "cuerpo12" | "cristalino12" | "extremidad12"; label: string; diseno: number; limite: number }[] = [
    { k: "cuerpo12", label: "Cuerpo entero", diseno: LIMITES_DISENO.poe.cuerpo, limite: LIMITES_PRIMARIOS.poe.efectiva },
    { k: "cristalino12", label: "Cristalino", diseno: LIMITES_DISENO.poe.cristalino, limite: LIMITES_PRIMARIOS.poe.cristalino },
    { k: "extremidad12", label: "Extremidades", diseno: LIMITES_DISENO.poe.extremidad, limite: LIMITES_PRIMARIOS.poe.extremidades },
  ];
  return (
    <section className={tarjeta + " p-4"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Personal y dosis frente a los límites de diseño (§1.3.6, §2.3.1)</h2>
        <span className="text-xs text-muted-foreground">Dosimetría últimos 12 meses{d.dosis?.periodo ? ` hasta ${d.dosis.periodo}` : ""} · <Link href="/dosimetry/quarterly" className="text-accent hover:underline">Dosimetría trimestral</Link></span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {d.personal.length} POE activos en Medicina Nuclear, {vigentes} con autorización de desempeño vigente. La barra marca el 50 % y el 100 % del límite de diseño (5 mSv cuerpo y cristalino, 125 mSv extremidades); el límite legal es 20/20/500 mSv.
      </p>
      {t.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1.5 pr-3 font-medium">Trabajador</th>{filas.map((f) => <th key={f.k} className="px-2 py-1.5 font-medium">{f.label} <span className="font-normal">(diseño {f.diseno})</span></th>)}<th className="px-2 font-medium">Autorización</th></tr></thead>
            <tbody className="divide-y divide-border">
              {t.map((w) => {
                const p = d.personal.find((x) => baseRut(x.rut) === baseRut(w.rut) || x.nombre === w.nombre);
                return (
                  <tr key={w.rut}>
                    <td className="py-2 pr-3"><span className="font-medium text-foreground">{w.nombre}</span><span className="block text-xs text-muted-foreground">{w.trimestres} trimestre(s)</span></td>
                    {filas.map((f) => (
                      <td key={f.k} className="px-2 py-2">
                        <div className="flex items-center gap-2"><span className="w-12 text-right tabular-nums">{num(w[f.k], 2)}</span><div className="w-28"><BarraFraccion fraccion={w[f.k] / f.diseno} titulo={`${num((w[f.k] / f.limite) * 100, 0)} % del límite legal`} /></div></div>
                      </td>
                    ))}
                    <td className="px-2 py-2 text-xs">{p ? (p.autorizacionVigente ? <span className="text-success">Vigente {fcl(p.autorizacionVence)}</span> : <span className="text-danger">{p.autorizacionVence ? `Vencida ${fcl(p.autorizacionVence)}` : "Sin registro"}</span>) : <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="mt-3 text-sm text-muted-foreground">No hay lecturas de dosimetría del servicio en los últimos 12 meses.</p>}
      {d.personal.some((p) => !p.autorizacionVigente) ? (
        <div className="mt-3"><Aviso tono="warn">Sin autorización de desempeño vigente: {d.personal.filter((p) => !p.autorizacionVigente).map((p) => p.nombre).join(", ")}. Actualícela en <Link className="text-accent underline" href="/workers">Trabajadores POE</Link> (§2.3.1.3).</Aviso></div>
      ) : null}
    </section>
  );
}

function Herramientas() {
  const [nuc, setNuc] = React.useState("I-131");
  const [sup, setSup] = React.useState<SuperficieAnexoB>("controlada");
  const nn = normalizarNuclido(nuc);
  const g = grupoRadiotoxicidad(nn);
  const l = limiteSuperficial(nn, sup);
  return (
    <section className={tarjeta + " p-4"}>
      <h2 className="text-base font-semibold text-foreground">Consulta rápida: radiotoxicidad (Anexo A) y contaminación superficial (Anexo B)</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,240px)_minmax(0,240px)_1fr]">
        <Campo label="Radionúclido"><input value={nuc} onChange={(e) => setNuc(e.target.value)} className={inputCls} placeholder="I-131, Tc-99m, Lu-177…" data-rpms-linker="off" /></Campo>
        <Campo label="Superficie">
          <select value={sup} onChange={(e) => setSup(e.target.value as SuperficieAnexoB)} className={inputCls}>{SUPERFICIES_ANEXO_B.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        </Campo>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">Grupo de radiotoxicidad</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{g ? `Grupo ${g}` : "No listado"}</p>
            <p className="text-xs text-muted-foreground">{g == null ? "Revise el Anexo A." : g <= 2 ? "Alta radiotoxicidad: aplica NS‑06.0." : "Por sí solo no activa NS‑06.0."}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs text-muted-foreground">Límite derivado (clase {l.clase})</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{num(l.bqcm2, 0)} Bq/cm²</p>
            <p className="text-xs text-muted-foreground">{l.supuesto ? "No figura en el Anexo B: se usa la clase A (más restrictiva)." : "Anexo B, ICRP 57."}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
