"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCheck, ShieldAlert, ShieldCheck, Info } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { FRECUENCIAS_PR, ITEMS_VERIFICACION, evaluarVerificacion, itemsPara, type EstadoItem, type Frecuencia, type GrupoBarrera } from "@/lib/rt-pr";
import { hoyChile } from "@/lib/rt-qc";
import { Citas, inputCls, labelCls, btnPrim, btnSec, fechaCl } from "./comun";
import { useUnidadLinac, SelectorLinac, nombreLinac } from "../rt-contexto";

type Res = Record<string, { estado: EstadoItem; nota?: string }>;

const BOTONES: { v: EstadoItem; label: string; on: string }[] = [
  { v: "conforme", label: "Conforme", on: "bg-success text-white border-success" },
  { v: "no_conforme", label: "No conforme", on: "bg-danger text-white border-danger" },
  { v: "no_aplica", label: "N/A", on: "bg-muted-foreground text-white border-muted-foreground" },
];

export function VerificacionPR() {
  const { user } = useAuth();
  const ctx = useUnidadLinac();
  const [frecuencia, setFrecuencia] = useState<Frecuencia>("diaria");
  const [fecha, setFecha] = useState(hoyChile());
  const [responsable, setResponsable] = useState("");
  const [obs, setObs] = useState("");
  const [res, setRes] = useState<Res>({});
  const [hist, setHist] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargarHist = () => fetch("/api/radioterapia/pr/verificaciones").then((r) => r.json()).then((d) => d.ok && setHist(d.verificaciones)).catch(() => {});
  useEffect(() => { cargarHist(); }, []);
  useEffect(() => { if (!responsable && user?.name) setResponsable(user.name); }, [user, responsable]);

  const items = useMemo(() => itemsPara(frecuencia), [frecuencia]);
  const grupos = useMemo(() => Array.from(new Set(items.map((i) => i.grupo))) as GrupoBarrera[], [items]);
  const ev = evaluarVerificacion(frecuencia, Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.estado])));
  const hechos = items.length - ev.pendientes.length;

  const marcar = (id: string, estado: EstadoItem) => setRes((r) => ({ ...r, [id]: { ...r[id], estado } }));
  const todoConforme = () => setRes((r) => ({ ...Object.fromEntries(items.map((i) => [i.id, { estado: "conforme" as EstadoItem }])), ...Object.fromEntries(Object.entries(r).filter(([, v]) => v.estado !== "conforme")) }));

  const guardar = async () => {
    setGuardando(true); setMsg(null);
    const r = await fetch("/api/radioterapia/pr/verificaciones", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linacId: ctx.id, fecha, frecuencia, responsable, observaciones: obs, resultados: res, actorEmail: user?.email ?? null }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Sin conexión." }));
    setGuardando(false);
    if (!r.ok) { setMsg({ tipo: "error", texto: r.error }); return; }
    setMsg({ tipo: r.apto ? "ok" : "error", texto: r.apto ? "Verificación guardada: equipo apto para tratar." : `Guardada. Equipo NO apto: ${r.bloqueantes.join("; ")}. Registre la acción correctiva y repita la verificación tras reparar.` });
    setRes({}); setObs(""); cargarHist();
  };

  return (
    <div className="space-y-4">
      {!ctx.cargando && !ctx.id ? (
        <p className="flex gap-2 rounded-lg border border-info/30 bg-info/5 px-4 py-2.5 text-sm text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" /> Sin acelerador registrado: puede revisar la lista para preparar el procedimiento, pero solo se guarda cuando el equipo exista.
        </p>
      ) : null}

      <section className="rounded-lg border border-border bg-surface p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_160px_1fr_auto] md:items-end">
          <label><span className={labelCls}>Tipo de verificación</span>
            <select className={inputCls} value={frecuencia} onChange={(e) => { setFrecuencia(e.target.value as Frecuencia); }}>
              {FRECUENCIAS_PR.map((f) => <option key={f.value} value={f.value}>{f.label} · {itemsPara(f.value).length} ítems</option>)}
            </select></label>
          <label><span className={labelCls}>Fecha</span><input type="date" className={inputCls} value={fecha} max={hoyChile()} onChange={(e) => setFecha(e.target.value)} /></label>
          <label><span className={labelCls}>Realizada por</span><input className={inputCls} value={responsable} onChange={(e) => setResponsable(e.target.value)} placeholder="Nombre del TM, físico u OPR" /></label>
          <div className="flex items-center gap-2">{ctx.unidades.length ? <SelectorLinac ctx={ctx} /> : null}</div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">La mensual incluye los ítems diarios y la anual incluye todos. Un ítem marcado <span className="font-medium text-danger">bloquea</span> impide tratar pacientes si no es conforme (diseño de «fallo seguro», NS‑04.0 §2.1.4).</p>
      </section>

      <div className={"sticky top-2 z-10 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-2.5 text-sm shadow-sm " + (ev.bloqueantes.length ? "border-danger/40 bg-danger/10" : ev.pendientes.length ? "border-border bg-surface" : "border-success/40 bg-success/10")}>
        {ev.bloqueantes.length ? <ShieldAlert className="h-5 w-5 text-danger" /> : <ShieldCheck className={"h-5 w-5 " + (ev.pendientes.length ? "text-muted-foreground" : "text-success")} />}
        <span className="font-medium text-foreground">
          {ev.bloqueantes.length ? `No apto para tratar: ${ev.bloqueantes.length} barrera(s) crítica(s) no conforme(s)` : ev.pendientes.length ? `${hechos} de ${items.length} ítems verificados` : ev.noConformes.length ? "Apto para tratar, con observaciones" : "Apto para tratar"}
        </span>
        <div className="ml-auto flex gap-2">
          <button className={btnSec} onClick={todoConforme}><CheckCheck className="h-4 w-4" /> Marcar pendientes conformes</button>
          <button className={btnPrim} disabled={guardando || !ctx.id || ev.pendientes.length > 0} onClick={guardar} title={!ctx.id ? "Registre el acelerador primero" : ev.pendientes.length ? "Complete todos los ítems" : ""}>{guardando ? "Guardando…" : "Guardar verificación"}</button>
        </div>
      </div>
      {msg ? <p className={"rounded-md border px-3 py-2 text-sm " + (msg.tipo === "ok" ? "border-success/30 bg-success/5 text-success" : "border-danger/30 bg-danger/5 text-danger")}>{msg.texto}</p> : null}

      {grupos.map((g) => (
        <section key={g} className="rounded-lg border border-border bg-surface">
          <h2 className="border-b border-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-accent">{g}</h2>
          <ul className="divide-y divide-border">
            {items.filter((i) => i.grupo === g).map((i) => {
              const r = res[i.id];
              return (
                <li key={i.id} className={"grid gap-2 px-4 py-2.5 md:grid-cols-[1fr_auto] " + (r?.estado === "no_conforme" ? "bg-danger/5" : "")}>
                  <div>
                    <p className="text-sm text-foreground">
                      {i.texto}
                      {i.bloquea ? <span className="ml-2 rounded bg-danger/10 px-1.5 py-0.5 text-[11px] font-medium text-danger">bloquea</span> : null}
                      <span className="ml-2 text-[11px] text-muted-foreground">{i.frecuencia}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{i.como}</p>
                    <div className="mt-1"><Citas fuentes={i.fuentes} /></div>
                    {r?.estado === "no_conforme" ? (
                      <input className={inputCls + " mt-2"} placeholder="¿Qué falló? (queda en el registro)" value={r.nota ?? ""} onChange={(e) => setRes((x) => ({ ...x, [i.id]: { ...x[i.id]!, nota: e.target.value } }))} />
                    ) : null}
                  </div>
                  <div className="flex items-start gap-1" role="radiogroup" aria-label={i.texto}>
                    {BOTONES.map((b) => (
                      <button key={b.v} role="radio" aria-checked={r?.estado === b.v} onClick={() => marcar(i.id, b.v)}
                        className={"rounded-md border px-2.5 py-1 text-xs font-medium " + (r?.estado === b.v ? b.on : "border-border bg-surface text-muted-foreground hover:bg-muted")}>{b.label}</button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <label className="block"><span className={labelCls}>Observaciones generales</span><textarea className={inputCls} rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></label>

      <section className="rounded-lg border border-border bg-surface">
        <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold text-foreground">Historial</h2>
        {hist.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Fecha</th><th className="px-2 py-2 font-medium">Tipo</th><th className="px-2 py-2 font-medium">Equipo</th><th className="px-2 py-2 font-medium">Realizada por</th><th className="px-2 py-2 font-medium">Resultado</th><th className="px-4 py-2 font-medium">No conformidades</th></tr></thead>
              <tbody className="divide-y divide-border">
                {hist.map((h) => {
                  const nc = (h.items as { item: string; estado: string; nota: string | null }[]).filter((x) => x.estado === "no_conforme");
                  return (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-4 py-2">{fechaCl(h.fecha)}</td>
                      <td className="px-2 py-2 capitalize">{h.frecuencia}</td>
                      <td className="px-2 py-2">{nombreLinac(ctx.unidades.find((u) => u.id === h.linac_id)) || "—"}</td>
                      <td className="px-2 py-2">{h.responsable}</td>
                      <td className="px-2 py-2"><span className={"rounded px-1.5 py-0.5 text-xs font-medium " + (h.apto ? "bg-success/10 text-success" : "bg-danger/10 text-danger")}>{h.apto ? "Apto" : "No apto"}</span></td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">{nc.length ? nc.map((x) => `${ITEMS_VERIFICACION.find((i) => i.id === x.item)?.texto ?? x.item}${x.nota ? ` (${x.nota})` : ""}`).join(" · ") : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="px-4 py-3 text-sm text-muted-foreground">Sin verificaciones registradas.</p>}
      </section>
    </div>
  );
}
