"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Loader2, Lock, Minus, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PdfConVistaPrevia } from "@/components/qc-tecdoc/pdf-vista-previa";
import {
  DEPENDENCIAS, FRECUENCIAS, evaluarMedicion30, evaluarVerificacion, estadoDependencias, itemsPara, verificacionVigente,
  type EstadoItem, type Frecuencia, type Medicion30, type Poblacion,
} from "@/lib/mn-ns06";
import { actaVerificacionPdf } from "@/lib/mn-ns06-pdf";
import { FUERA_DEL_PLANO, salasDe } from "@/lib/mn-ns06-plano";
import { Aviso, BarraFraccion, BotonPdf, Campo, Citas, MODULO_PDF, ZonaChip, api, btnPrim, btnSec, fcl, inputCls, leer, num, tarjeta } from "./comun";
import { PlanoInstalacion } from "./plano-instalacion";
import { PlanoHabitacion } from "@/components/room-release/plano-habitacion";
import { medicionesPorDependencia, useEstadoNs06 } from "./programa";

type Res = Record<string, { estado: EstadoItem; nota?: string }>;
type FilaMed = { dependencia: string; punto: string; poblacion: Poblacion; tasa: string; fondo: string; ocupacion: string; horas: string };

const OPCIONES: { v: EstadoItem; label: string; icon: React.ReactNode; on: string }[] = [
  { v: "conforme", label: "Conforme", icon: <Check className="h-3.5 w-3.5" />, on: "border-success bg-success text-white" },
  { v: "no_conforme", label: "No conforme", icon: <X className="h-3.5 w-3.5" />, on: "border-danger bg-danger text-white" },
  { v: "no_aplica", label: "No aplica", icon: <Minus className="h-3.5 w-3.5" />, on: "border-muted-foreground bg-muted-foreground text-white" },
];

/** Puntos típicos del levantamiento a 30 cm; el usuario los ajusta a su servicio. */
const PUNTOS_BASE: FilaMed[] = [
  { dependencia: "laboratorio", punto: "Frente al visor del módulo blindado (posición del operador)", poblacion: "poe", tasa: "", fondo: "", ocupacion: "1", horas: "10" },
  { dependencia: "laboratorio", punto: "Puerta del laboratorio hacia el pasillo", poblacion: "publico", tasa: "", fondo: "", ocupacion: "0.25", horas: "40" },
  { dependencia: "espera", punto: "Puerta de la sala de inyectados hacia el pasillo", poblacion: "publico", tasa: "", fondo: "", ocupacion: "0.25", horas: "40" },
  { dependencia: "laboratorio", punto: "Puerta del almacén de material radiactivo (sala de inyectados)", poblacion: "poe", tasa: "", fondo: "", ocupacion: "0.25", horas: "40" },
  { dependencia: "imagenes", punto: "Consola de la gammacámara (paciente inyectado en camilla)", poblacion: "poe", tasa: "", fondo: "", ocupacion: "1", horas: "40" },
  { dependencia: "desechos", punto: "Puerta de la bodega en zona controlada (sector baño H)", poblacion: "publico", tasa: "", fondo: "", ocupacion: "0.05", horas: "168" },
];

export function InstalacionNs06() {
  const { user } = useAuth();
  const { d, cargar } = useEstadoNs06();
  const [frec, setFrec] = React.useState<Frecuencia>("diaria");
  const [res, setRes] = React.useState<Res>({});
  const [dep, setDep] = React.useState<string | null>(null);
  const [fecha, setFecha] = React.useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" }));
  const [responsable, setResponsable] = React.useState("");
  const [instrumento, setInstrumento] = React.useState("");
  const [obs, setObs] = React.useState("");
  const [meds, setMeds] = React.useState<FilaMed[]>(PUNTOS_BASE);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; t: string; id?: number } | null>(null);
  const [hist, setHist] = React.useState<Record<string, unknown>[]>([]);

  React.useEffect(() => { if (user?.name && !responsable) setResponsable(user.name); }, [user, responsable]);
  const cargarHist = React.useCallback(async () => { const j = await api<{ verificaciones: Record<string, unknown>[] }>("/api/nuclear-medicine/ns06/verificaciones"); if (j.ok) setHist(j.verificaciones); }, []);
  React.useEffect(() => { void cargarHist(); }, [cargarHist]);

  const items = itemsPara(frec);
  const ev = evaluarVerificacion(frec, Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.estado])));
  const conMediciones = frec !== "diaria";
  const medsValidas: Medicion30[] = conMediciones ? meds.filter((m) => m.punto.trim() && leer(m.tasa) != null).map((m) => ({
    dependencia: m.dependencia, punto: m.punto.trim(), poblacion: m.poblacion, tasaUsvH: leer(m.tasa)!, fondoUsvH: leer(m.fondo) ?? 0, ocupacion: leer(m.ocupacion) ?? 1, horasSemana: leer(m.horas) ?? 40,
  })) : [];
  // Plano: lo que se está marcando ahora prima sobre la última verificación guardada.
  const estadosPlano = estadoDependencias({ ...(d?.verificacion.items ?? {}), ...Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.estado])) });
  const medPlano = medicionesPorDependencia(medsValidas.length ? medsValidas : d?.verificacion.mediciones ?? []);
  const grupos = DEPENDENCIAS.map((x) => ({ dep: x, items: items.filter((i) => i.dependencia === x.id) })).filter((g) => g.items.length && (!dep || g.dep.id === dep));
  const esHabitacion = dep === "hospitalizacion";
  const marcar = (id: string, estado: EstadoItem) => setRes((r) => ({ ...r, [id]: { ...r[id], estado } }));
  const todoConforme = () => setRes((r) => { const n = { ...r }; for (const i of items) if (!n[i.id] && (!dep || i.dependencia === dep)) n[i.id] = { estado: "conforme" }; return n; });

  const guardar = async () => {
    setBusy(true); setMsg(null);
    const j = await api<{ id: number; apto: boolean }>("/api/nuclear-medicine/ns06/verificaciones", { method: "POST", body: JSON.stringify({
      fecha, frecuencia: frec, responsable, instrumento, observaciones: obs, resultados: res, mediciones: medsValidas, actorEmail: user?.email ?? null }) });
    setBusy(false);
    if (!j.ok) { setMsg({ ok: false, t: j.error ?? "No se pudo guardar." }); return; }
    setMsg({ ok: true, t: j.apto ? "Verificación guardada: instalación apta para operar." : "Verificación guardada: la instalación NO está apta. Corrija las fallas críticas antes de manipular.", id: j.id });
    void cargar(); void cargarHist();
  };

  const v = d?.verificacion;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <section className={tarjeta + " p-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">{esHabitacion ? "Plano de la habitación de hospitalización I‑131" : "Plano del laboratorio de alta radiotoxicidad"}</h2>
            {esHabitacion ? <button className={btnSec} onClick={() => setDep(null)}>Volver al plano del laboratorio</button>
              : dep ? <button className="text-xs text-accent hover:underline" onClick={() => setDep(null)}>Ver todos los recintos</button> : <span className="text-xs text-muted-foreground">Toque un recinto para ver sus exigencias</span>}
          </div>
          {esHabitacion ? (
            <figure className="mt-2">
              <PlanoHabitacion puntos={[]} zonaControlada etiqueta="Plano de la habitación de hospitalización I‑131" className="mx-auto max-h-[560px] w-full" />
              <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border-2" style={{ borderColor: "rgb(200 30 30)" }} />Zona controlada (según plano)</span>
                <span>Sala 3,40 × 3,57 m (8,69 m²) · baño 2,41 m² con lavamanos, ducha y WC · ventanilla de traspaso · señal de radiación en el acceso</span>
              </figcaption>
            </figure>
          ) : <div className="mt-2"><PlanoInstalacion estados={estadosPlano} mediciones={medPlano} seleccion={dep} onSelect={setDep} /></div>}
        </section>
        <section className={tarjeta + " space-y-3 p-4"}>
          {dep ? (() => {
            const x = DEPENDENCIAS.find((y) => y.id === dep)!;
            return (
              <>
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold text-foreground">{x.letra}) {x.nombre}</h2><ZonaChip zona={x.zona} /></div>
                <p className="text-sm text-muted-foreground">{x.texto}</p>
                {salasDe(dep).length ? (
                  <ul className="space-y-1 text-sm">
                    {salasDe(dep).map((s) => (
                      <li key={s.id} className="rounded-md border border-border px-3 py-2">
                        <span className="font-medium text-foreground">En el plano: {s.nombre}{s.m2 ? ` (${s.m2.toLocaleString("es-CL")} m²)` : ""}</span>
                        <span className="block text-xs text-muted-foreground">{s.controlada ? "Zona controlada." : "Fuera de la zona controlada."} {s.confirmado ? (s.nota ? "" : "Identificado por su rótulo.") : "Vínculo propuesto: confírmelo en la verificación anual."} {s.nota ?? ""}</span>
                      </li>
                    ))}
                  </ul>
                ) : esHabitacion ? (
                  <ul className="space-y-1 text-sm">
                    <li className="rounded-md border border-border px-3 py-2">
                      <span className="font-medium text-foreground">En el plano: Habitación de aislamiento (8,69 m²)</span>
                      <span className="block text-xs text-muted-foreground">Zona controlada. Baño propio de 2,41 m², ventanilla de traspaso y señal de zona de radiación ionizante en la puerta. El mismo plano se usa en el acta de alta de habitación I‑131.</span>
                    </li>
                  </ul>
                ) : <Aviso tono="warn">{FUERA_DEL_PLANO[dep] ?? "No se identifica en el plano del servicio."}</Aviso>}
                <p className="text-xs text-muted-foreground">Exigido por NS‑06.0 §2.1.1 {x.letra}). Los ítems de este recinto quedan filtrados abajo.</p>
                {medPlano[dep] ? <Aviso tono={medPlano[dep]!.semaforo === "rojo" ? "error" : medPlano[dep]!.semaforo === "amarillo" ? "warn" : "ok"}>Peor punto a 30 cm: {num(medPlano[dep]!.anualMsv, 3)} mSv/año ({num(medPlano[dep]!.fraccion * 100, 0)} % del límite de diseño).</Aviso> : null}
              </>
            );
          })() : (
            <>
              <h2 className="text-base font-semibold text-foreground">Estado de las verificaciones</h2>
              <ul className="space-y-2 text-sm">
                {FRECUENCIAS.map((f) => {
                  const ult = v?.[f.value] ?? null;
                  const ok = d ? verificacionVigente(f.value, ult, d.hoy) : false;
                  return (
                    <li key={f.value} className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                      <span><span className="font-medium">{f.corta}</span><span className="block text-xs text-muted-foreground">{f.label}</span></span>
                      <span className={"whitespace-nowrap text-xs font-medium " + (ok ? "text-success" : "text-warning")}>{ult ? (ok ? `Al día (${fcl(ult)})` : `Vencida (${fcl(ult)})`) : "Nunca realizada"}</span>
                    </li>
                  );
                })}
              </ul>
              {v?.aptoUltima === false ? <Aviso tono="error"><b>Última verificación: no apta.</b> {v.bloqueantes.join(" · ")}</Aviso> : null}
              <p className="text-xs text-muted-foreground">La verificación diaria del viernes cubre el fin de semana. La anual incluye la mensual y la diaria. Una falla marcada <Lock className="inline h-3 w-3" /> impide iniciar la manipulación (fallo seguro, §1.3.5.4).</p>
            </>
          )}
        </section>
      </div>

      {/* Formulario */}
      <section className={tarjeta}>
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
          <div className="mr-auto">
            <h2 className="text-base font-semibold text-foreground">Nueva verificación</h2>
            <div className="mt-2 inline-flex rounded-md border border-border p-0.5" role="tablist">
              {FRECUENCIAS.map((f) => (
                <button key={f.value} role="tab" aria-selected={frec === f.value} onClick={() => { setFrec(f.value); setMsg(null); }}
                  className={"rounded px-3 py-1 text-sm " + (frec === f.value ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>{f.corta}</button>
              ))}
            </div>
          </div>
          <Campo label="Fecha" className="w-40"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputCls} /></Campo>
          <Campo label="Responsable" className="w-56"><input value={responsable} onChange={(e) => setResponsable(e.target.value)} className={inputCls} /></Campo>
          {conMediciones ? <Campo label="Instrumento (levantamiento)" className="w-56"><input value={instrumento} onChange={(e) => setInstrumento(e.target.value)} className={inputCls} placeholder="Marca, modelo, N° serie" /></Campo> : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 text-sm">
          <span className="tabular-nums text-muted-foreground">{items.length - ev.pendientes.length} de {items.length} ítems</span>
          <div className="h-1.5 w-40 rounded-full bg-border"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${((items.length - ev.pendientes.length) / items.length) * 100}%` }} /></div>
          {ev.pendientes.length === 0 ? (
            <span className={"font-medium " + (ev.aptoParaOperar ? "text-success" : "text-danger")}>{ev.aptoParaOperar ? (ev.noConformes.length ? "Apta para operar con observaciones" : "Apta para operar") : "No apta: no iniciar la manipulación"}</span>
          ) : ev.bloqueantes.length ? <span className="font-medium text-danger">Falla crítica: no apta</span> : null}
          <button onClick={todoConforme} className="ml-auto text-xs text-accent hover:underline">Marcar pendientes{dep ? " de este recinto" : ""} como conformes</button>
        </div>

        <div className="divide-y divide-border">
          {grupos.map((g) => (
            <div key={g.dep.id} className="px-4 py-3">
              <div className="mb-2 flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-foreground">{g.dep.letra}) {g.dep.nombre}</h3><ZonaChip zona={g.dep.zona} /></div>
              <ul className="space-y-2">
                {g.items.map((i) => {
                  const r = res[i.id];
                  return (
                    <li key={i.id} className={"rounded-md border px-3 py-2 " + (r?.estado === "no_conforme" ? (i.bloquea ? "border-danger/50 bg-danger/5" : "border-warning/50 bg-warning/5") : "border-border")}>
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="min-w-[240px] flex-1">
                          <p className="text-sm text-foreground">{i.bloquea ? <Lock className="mr-1 inline h-3.5 w-3.5 text-danger" aria-label="Crítico" /> : null}{i.texto}
                            {i.frecuencia !== frec ? <span className="ml-1.5 rounded bg-muted px-1 text-[10px] text-muted-foreground">{i.frecuencia}</span> : null}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{i.como}</p>
                          <div className="mt-1"><Citas fuentes={i.fuentes} /></div>
                        </div>
                        <div className="flex gap-1" role="radiogroup" aria-label={i.texto}>
                          {OPCIONES.map((o) => (
                            <button key={o.v} role="radio" aria-checked={r?.estado === o.v} onClick={() => marcar(i.id, o.v)} title={o.label}
                              className={"inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs " + (r?.estado === o.v ? o.on : "border-border text-muted-foreground hover:bg-muted")}>
                              {o.icon}<span className="hidden sm:inline">{o.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      {r?.estado === "no_conforme" ? (
                        <input value={r.nota ?? ""} onChange={(e) => setRes((x) => ({ ...x, [i.id]: { ...x[i.id]!, nota: e.target.value } }))} className={inputCls + " mt-2"} placeholder="Qué falló y qué acción se tomó" />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {conMediciones ? (
          <div className="border-t border-border p-4">
            <h3 className="text-sm font-semibold text-foreground">Levantamiento de tasa de dosis a 30 cm (§2.3.4 f‑ii)</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Mida a 30 cm de muros, puertas y visores con la carga habitual de fuentes. La dosis anual = (Ḣ − fondo) × horas con fuente por semana × T × 50 semanas, contra 5 mSv (POE) o 1 mSv (público) de diseño (§1.3.6).</p>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-2 font-medium">Recinto</th><th className="px-1 font-medium">Punto</th><th className="px-1 font-medium">Población</th><th className="px-1 font-medium">Ḣ µSv/h</th><th className="px-1 font-medium">Fondo</th><th className="px-1 font-medium">Horas/sem</th><th className="px-1 font-medium">T</th><th className="px-1 font-medium">mSv/año</th><th /></tr></thead>
                <tbody>
                  {meds.map((m, k) => {
                    const set = (p: Partial<FilaMed>) => setMeds((a) => a.map((x, j) => (j === k ? { ...x, ...p } : x)));
                    const t = leer(m.tasa);
                    const e = t != null ? evaluarMedicion30({ dependencia: m.dependencia, punto: m.punto, poblacion: m.poblacion, tasaUsvH: t, fondoUsvH: leer(m.fondo) ?? 0, ocupacion: leer(m.ocupacion) ?? 1, horasSemana: leer(m.horas) ?? 40 }) : null;
                    return (
                      <tr key={k} className="align-top">
                        <td className="py-1 pr-2"><select value={m.dependencia} onChange={(x) => set({ dependencia: x.target.value })} className={inputCls + " w-40"}>{DEPENDENCIAS.map((x) => <option key={x.id} value={x.id}>{x.letra}) {x.nombre}</option>)}</select></td>
                        <td className="px-1 py-1"><input value={m.punto} onChange={(x) => set({ punto: x.target.value })} className={inputCls + " min-w-[220px]"} /></td>
                        <td className="px-1 py-1"><select value={m.poblacion} onChange={(x) => set({ poblacion: x.target.value as Poblacion })} className={inputCls + " w-24"}><option value="poe">POE</option><option value="publico">Público</option></select></td>
                        <td className="px-1 py-1"><input value={m.tasa} onChange={(x) => set({ tasa: x.target.value })} inputMode="decimal" className={inputCls + " w-20"} /></td>
                        <td className="px-1 py-1"><input value={m.fondo} onChange={(x) => set({ fondo: x.target.value })} inputMode="decimal" className={inputCls + " w-20"} placeholder="0,1" /></td>
                        <td className="px-1 py-1"><input value={m.horas} onChange={(x) => set({ horas: x.target.value })} inputMode="decimal" className={inputCls + " w-20"} /></td>
                        <td className="px-1 py-1"><input value={m.ocupacion} onChange={(x) => set({ ocupacion: x.target.value })} inputMode="decimal" className={inputCls + " w-20"} /></td>
                        <td className="w-40 px-1 py-1">{e ? <div className="space-y-1 pt-1"><span className={"text-sm font-semibold tabular-nums " + (e.cumple ? (e.semaforo === "amarillo" ? "text-warning" : "text-success") : "text-danger")}>{num(e.anualMsv, 3)}</span><span className="text-xs text-muted-foreground"> / {e.limiteMsv}</span><BarraFraccion fraccion={e.fraccion} /></div> : <span className="text-xs text-muted-foreground">—</span>}</td>
                        <td className="py-1"><button onClick={() => setMeds((a) => a.filter((_, j) => j !== k))} className="rounded p-1.5 text-muted-foreground hover:bg-muted" title="Quitar punto"><Trash2 className="h-4 w-4" /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button onClick={() => setMeds((a) => [...a, { dependencia: dep ?? "laboratorio", punto: "", poblacion: "poe", tasa: "", fondo: "", ocupacion: "1", horas: "40" }])} className={btnSec + " mt-2"}><Plus className="h-4 w-4" /> Agregar punto</button>
          </div>
        ) : null}

        <div className="space-y-3 border-t border-border p-4">
          <Campo label="Observaciones"><textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} className={inputCls} /></Campo>
          {ev.pendientes.length ? <p className="text-xs text-muted-foreground">Faltan {ev.pendientes.length} ítem(s){dep ? " (algunos en otros recintos: quite el filtro del plano)" : ""}.</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={guardar} disabled={busy || ev.pendientes.length > 0 || !responsable.trim()} className={btnPrim}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar verificación</button>
            <BotonPdf nombre={`Verificacion-${frec}-${fecha}.pdf`} etiqueta="Vista previa del acta" disabled={ev.pendientes.length > 0}
              generar={() => actaVerificacionPdf({ id: msg?.id ?? null, fecha, frecuencia: frec, responsable, instrumento, observaciones: obs, resultados: res, mediciones: medsValidas })}
              guardarEn={msg?.id ? { ownerType: "verificacion", ownerId: String(msg.id), descripcion: `Acta verificación ${frec} ${fecha}` } : null} actor={user?.email} />
            {msg ? <span className={"text-sm " + (msg.ok ? "text-success" : "text-danger")}>{msg.t}</span> : null}
          </div>
          {msg?.id ? (
            <div className="pt-2">
              <PdfConVistaPrevia module={MODULO_PDF} ownerType="verificacion" ownerId={String(msg.id)} titulo="Respaldo firmado (PDF)" alto="40vh"
                vacio="Puede adjuntar el acta firmada o el informe del mantenedor. Lo verá antes de subirlo." />
            </div>
          ) : null}
        </div>
      </section>

      <section className={tarjeta}>
        <h2 className="border-b border-border p-4 text-base font-semibold text-foreground">Historial de verificaciones</h2>
        {hist.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Fecha</th><th className="px-2 font-medium">Tipo</th><th className="px-2 font-medium">Resultado</th><th className="px-2 font-medium">No conformes</th><th className="px-2 font-medium">Puntos 30 cm</th><th className="px-2 font-medium">Responsable</th><th className="px-2 font-medium">Acta</th></tr></thead>
              <tbody className="divide-y divide-border">
                {hist.map((h) => {
                  const resultados = Object.fromEntries((h.items as { item: string; estado: EstadoItem; nota?: string }[]).map((i) => [i.item, { estado: i.estado, nota: i.nota }]));
                  const mediciones = (h.mediciones as Medicion30[]) ?? [];
                  return (
                    <tr key={String(h.id)}>
                      <td className="px-4 py-2 tabular-nums">{fcl(String(h.fecha))}</td>
                      <td className="px-2 capitalize">{String(h.frecuencia)}</td>
                      <td className="px-2">{h.apto ? <span className="text-success">Apta</span> : <span className="font-medium text-danger">No apta</span>}</td>
                      <td className="px-2 tabular-nums">{String(h.no_conformes)}</td>
                      <td className="px-2 tabular-nums">{mediciones.length || "—"}</td>
                      <td className="px-2">{String(h.responsable)}</td>
                      <td className="px-2 py-1">
                        <BotonPdf className={btnSec + " !px-2 !py-1 text-xs"} etiqueta="PDF" nombre={`Verificacion-${h.frecuencia}-${h.fecha}.pdf`}
                          generar={() => actaVerificacionPdf({ id: Number(h.id), fecha: String(h.fecha), frecuencia: h.frecuencia as Frecuencia, responsable: String(h.responsable), instrumento: (h.instrumento as string) ?? null, observaciones: (h.observaciones as string) ?? null, resultados, mediciones })}
                          guardarEn={{ ownerType: "verificacion", ownerId: String(h.id), descripcion: `Acta verificación ${h.frecuencia} ${h.fecha}` }} actor={user?.email} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6 text-center text-sm text-muted-foreground">Aún no hay verificaciones. Comience con la diaria de hoy: toma menos de cinco minutos.</p>}
      </section>
      <p className="text-xs text-muted-foreground">El diseño del blindaje de la instalación se gestiona en <Link href="/blindaje" className="text-accent hover:underline">Blindaje y diseño</Link> (memoria de cálculo, §2.2.1 c‑v).</p>
    </div>
  );
}
