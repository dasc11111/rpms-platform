"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PdfConVistaPrevia } from "@/components/qc-tecdoc/pdf-vista-previa";
import { I131, OCUPACION_REFERENCIA, RESTRICCION_EGRESO, evaluarEgresoI131, instruccionesPaciente, periodoEfectivoHoras, type ResultadoEgreso } from "@/lib/mn-ns06";
import { constanciaEgresoPdf, type DatosEgresoPdf } from "@/lib/mn-ns06-pdf";
import { Aviso, BarraFraccion, BotonPdf, Campo, MODULO_PDF, ahoraLocal, api, btnPrim, btnSec, fhcl, inputCls, leer, localAIso, num, tarjeta } from "./comun";

interface Candidatos { administraciones: Record<string, unknown>[]; actas: Record<string, unknown>[] }

const vacio = () => ({
  fecha: ahoraLocal(), pacienteNombre: "", pacienteRun: "", fichaClinica: "", i131Id: "", roomReleaseId: "", indicacion: "cdt", fechaAdministracion: "",
  actividadMci: "", tasa: "", distancia: "1", tasaInicial: "", cuidadorD: "1", cuidadorT: String(OCUPACION_REFERENCIA), publicoD: "1", publicoT: String(OCUPACION_REFERENCIA),
  instrumento: "", responsableOpr: "", medico: "", observaciones: "", instrucciones: false,
});

/** Número desde texto libre de las tablas antiguas («150 mCi», «5,55 GBq»). Devuelve mCi. */
function aMci(v: unknown, unidad?: unknown): number | null {
  const s = String(v ?? "").replace(",", ".");
  const n = Number(s.replace(/[^0-9.]/g, ""));
  if (!(n > 0)) return null;
  const u = `${s} ${String(unidad ?? "")}`.toLowerCase();
  if (u.includes("gbq")) return (n * 1000) / 37;
  if (u.includes("mbq")) return n / 37;
  return n;
}

/** Curva de dosis acumulada a terceros desde el egreso: D(t) = D∞ · (1 − e^(−t/τ)). */
function CurvaDosis({ r }: { r: ResultadoEgreso }) {
  const W = 560, H = 230, L = 46, B = 34, T = 14, R = 14;
  const tauD = r.periodoH / Math.LN2 / 24;
  const dias = Math.max(14, Math.min(60, Math.ceil(tauD * 4)));
  const ymax = Math.max(RESTRICCION_EGRESO.cuidador * 1.15, r.cuidador.dosisMsv * 1.1, 1.5);
  const x = (d: number) => L + (d / dias) * (W - L - R);
  const y = (v: number) => H - B - (v / ymax) * (H - B - T);
  const curva = (dinf: number, desde = 0) => Array.from({ length: 61 }, (_, i) => { const d = (i / 60) * dias; const v = d < desde ? 0 : dinf * (1 - Math.exp(-(d - desde) / tauD)); return `${i ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`; }).join(" ");
  // Con restricción: la dosis al público empieza a acumularse al terminar los días de restricción.
  const dPubRestr = r.publico.dosisMsv * Math.exp(-r.publico.diasRestriccion / tauD);
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((dias / 4) * i));
  const yt = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20].filter((v) => v <= ymax);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Dosis acumulada a cuidador y público según los días desde el egreso">
      {yt.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="hsl(var(--border))" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="hsl(var(--muted-foreground))">{v}</text></g>)}
      {ticks.map((d) => <text key={d} x={x(d)} y={H - B + 16} textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">{d} d</text>)}
      <text x={12} y={T + 6} fontSize="10" fill="hsl(var(--muted-foreground))">mSv</text>
      <line x1={L} x2={W - R} y1={y(RESTRICCION_EGRESO.cuidador)} y2={y(RESTRICCION_EGRESO.cuidador)} stroke="#b45309" strokeDasharray="5 4" strokeWidth="1.5" />
      <text x={W - R} y={y(RESTRICCION_EGRESO.cuidador) - 4} textAnchor="end" fontSize="10" fill="#b45309">Restricción cuidador 5 mSv</text>
      <line x1={L} x2={W - R} y1={y(RESTRICCION_EGRESO.publico)} y2={y(RESTRICCION_EGRESO.publico)} stroke="#7b2d8e" strokeDasharray="5 4" strokeWidth="1.5" />
      <text x={W - R} y={y(RESTRICCION_EGRESO.publico) - 4} textAnchor="end" fontSize="10" fill="#7b2d8e">Restricción público 1 mSv</text>
      <path d={curva(r.cuidador.dosisMsv)} fill="none" stroke="#007481" strokeWidth="2.5" />
      <path d={curva(r.publico.dosisMsv)} fill="none" stroke="#5d7480" strokeWidth="1.5" strokeDasharray="2 3" />
      {r.publico.diasRestriccion > 0 ? (
        <>
          <path d={curva(dPubRestr, r.publico.diasRestriccion)} fill="none" stroke="#7b2d8e" strokeWidth="2.5" />
          <line x1={x(r.publico.diasRestriccion)} x2={x(r.publico.diasRestriccion)} y1={T} y2={H - B} stroke="#7b2d8e" strokeOpacity="0.4" />
          <text x={x(r.publico.diasRestriccion) + 4} y={T + 10} fontSize="10" fill="#7b2d8e">fin de restricciones ({r.publico.diasRestriccion} d)</text>
        </>
      ) : null}
      <g transform={`translate(${L + 6} ${H - 8})`} fontSize="10" fill="hsl(var(--foreground))">
        <line x1="0" x2="18" y1="-3" y2="-3" stroke="#007481" strokeWidth="2.5" /><text x="22" y="0">Cuidador</text>
        <line x1="90" x2="108" y1="-3" y2="-3" stroke="#5d7480" strokeWidth="1.5" strokeDasharray="2 3" /><text x="112" y="0">Público sin instrucciones</text>
        {r.publico.diasRestriccion > 0 ? <><line x1="250" x2="268" y1="-3" y2="-3" stroke="#7b2d8e" strokeWidth="2.5" /><text x="272" y="0">Público siguiendo instrucciones</text></> : null}
      </g>
    </svg>
  );
}

export function EgresoNs06() {
  const { user } = useAuth();
  const [f, setF] = React.useState(vacio);
  const [lect, setLect] = React.useState<{ horas: string; tasa: string }[]>([]);
  const [cand, setCand] = React.useState<Candidatos | null>(null);
  const [hist, setHist] = React.useState<Record<string, unknown>[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; t: string } | null>(null);
  const [guardado, setGuardado] = React.useState<DatosEgresoPdf | null>(null);
  const set = (p: Partial<ReturnType<typeof vacio>>) => setF((x) => ({ ...x, ...p }));

  const cargar = React.useCallback(async () => {
    const j = await api<{ egresos: Record<string, unknown>[]; candidatos: Candidatos }>("/api/nuclear-medicine/ns06/egresos");
    if (j.ok) { setHist(j.egresos); setCand(j.candidatos); }
  }, []);
  React.useEffect(() => { void cargar(); }, [cargar]);
  React.useEffect(() => { if (user?.name) setF((x) => (x.responsableOpr ? x : { ...x, responsableOpr: user.name! })); }, [user]);

  const usarAdministracion = (id: string) => {
    const a = cand?.administraciones.find((x) => String(x.id) === id);
    if (!a) return;
    const dx = String(a.diagnostico ?? "").toLowerCase();
    set({ i131Id: id, pacienteNombre: String(a.paciente_nombre ?? ""), pacienteRun: String(a.paciente_run ?? ""), fichaClinica: String(a.ficha_clinica ?? ""),
      fechaAdministracion: a.fecha ? `${String(a.fecha).slice(0, 10)}T10:00` : "", actividadMci: String(aMci(a.dosis_administrada) ?? ""),
      indicacion: /hiper|graves|basedow|bocio/.test(dx) ? "hiper" : /c[aá]ncer|carcin|cdt|papilar|folicular/.test(dx) ? "cdt" : "otra" });
  };
  const usarActa = (id: string) => {
    const a = cand?.actas.find((x) => String(x.id) === id);
    if (!a) return;
    set({ roomReleaseId: id, pacienteNombre: String(a.paciente_nombre ?? f.pacienteNombre), pacienteRun: String(a.paciente_run ?? f.pacienteRun), fichaClinica: String(a.ficha_clinica ?? f.fichaClinica),
      actividadMci: String(aMci(a.actividad_administrada, a.unidad_actividad) ?? f.actividadMci), instrumento: String(a.detector ?? f.instrumento) });
  };

  const lecturas = lect.map((l) => ({ horas: leer(l.horas) ?? NaN, tasa: leer(l.tasa) ?? NaN })).filter((l) => Number.isFinite(l.horas) && l.tasa > 0).sort((a, b) => a.horas - b.horas);
  const tef = lecturas.length >= 2 ? periodoEfectivoHoras(lecturas[0]!, lecturas[lecturas.length - 1]!) : null;
  const act = leer(f.actividadMci), tasa = leer(f.tasa), dist = leer(f.distancia);
  const r = act && tasa != null && dist ? evaluarEgresoI131({
    actividadAdministradaMBq: act * 37, tasaMedidaUsvH: tasa, distanciaMedicionM: dist, tasaInicial1mUsvH: leer(f.tasaInicial), periodoEfectivoH: tef,
    cuidador: { distanciaM: leer(f.cuidadorD) ?? 1, ocupacion: Math.min(1, leer(f.cuidadorT) ?? OCUPACION_REFERENCIA) },
    publico: { distanciaM: leer(f.publicoD) ?? 1, ocupacion: Math.min(1, leer(f.publicoT) ?? OCUPACION_REFERENCIA) },
  }) : null;
  const valido = !!(r && Number.isFinite(r.cuidador.dosisMsv));
  const pdf = (id: number | null): DatosEgresoPdf | null => r ? ({
    id, fecha: localAIso(f.fecha), pacienteNombre: f.pacienteNombre || "(sin nombre)", pacienteRun: f.pacienteRun, fichaClinica: f.fichaClinica, indicacion: f.indicacion,
    fechaAdministracion: f.fechaAdministracion ? localAIso(f.fechaAdministracion) : null, actividadMci: act!, tasaMedidaUsvH: tasa!, distanciaM: dist!, tasaInicial1mUsvH: leer(f.tasaInicial),
    cuidadorDistanciaM: leer(f.cuidadorD) ?? 1, cuidadorOcupacion: leer(f.cuidadorT) ?? OCUPACION_REFERENCIA, publicoDistanciaM: leer(f.publicoD) ?? 1, publicoOcupacion: leer(f.publicoT) ?? OCUPACION_REFERENCIA,
    instrumento: f.instrumento, responsableOpr: f.responsableOpr, medico: f.medico, observaciones: f.observaciones, instruccionesEntregadas: f.instrucciones, resultado: r,
  }) : null;

  const guardar = async () => {
    if (!r) return;
    setBusy(true); setMsg(null);
    const j = await api<{ id: number }>("/api/nuclear-medicine/ns06/egresos", { method: "POST", body: JSON.stringify({
      fecha: localAIso(f.fecha), pacienteNombre: f.pacienteNombre, pacienteRun: f.pacienteRun, fichaClinica: f.fichaClinica, i131Id: f.i131Id, roomReleaseId: f.roomReleaseId,
      indicacion: f.indicacion, fechaAdministracion: f.fechaAdministracion ? localAIso(f.fechaAdministracion) : null, actividadMci: f.actividadMci, tasaMedidaUsvH: f.tasa, distanciaM: f.distancia,
      tasaInicial1mUsvH: f.tasaInicial, periodoEfectivoH: tef, lecturas, cuidadorDistanciaM: f.cuidadorD, cuidadorOcupacion: f.cuidadorT, publicoDistanciaM: f.publicoD, publicoOcupacion: f.publicoT,
      instruccionesEntregadas: f.instrucciones, instrumento: f.instrumento, responsableOpr: f.responsableOpr, medico: f.medico, observaciones: f.observaciones, actorEmail: user?.email ?? null }) });
    setBusy(false);
    if (!j.ok) { setMsg({ ok: false, t: j.error ?? "No se pudo guardar." }); return; }
    setGuardado(pdf(j.id));
    setMsg({ ok: true, t: `Evaluación de egreso N° ${j.id} guardada.` });
    void cargar();
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <section className={tarjeta}>
          <div className="border-b border-border p-4">
            <h2 className="text-base font-semibold text-foreground">Evaluar el egreso de un paciente tratado con I‑131</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Mida la tasa de dosis al paciente justo antes del alta. El cálculo estima la dosis a quien lo cuide y al público y propone las instrucciones.</p>
          </div>
          <div className="space-y-5 p-4">
            {cand && (cand.administraciones.length || cand.actas.length) ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label="Tomar datos de una terapia registrada" ayuda="Terapia I‑131 de los últimos 120 días">
                  <select value={f.i131Id} onChange={(e) => usarAdministracion(e.target.value)} className={inputCls}>
                    <option value="">Elegir…</option>
                    {cand.administraciones.map((a) => <option key={String(a.id)} value={String(a.id)}>{String(a.fecha ?? "").slice(0, 10)} · {String(a.paciente_nombre ?? "")} · {String(a.dosis_administrada ?? "")}</option>)}
                  </select>
                </Campo>
                <Campo label="o de un acta de alta de habitación" ayuda="Alta de habitación I‑131">
                  <select value={f.roomReleaseId} onChange={(e) => usarActa(e.target.value)} className={inputCls}>
                    <option value="">Elegir…</option>
                    {cand.actas.map((a) => <option key={String(a.id)} value={String(a.id)}>{String(a.fecha ?? "").slice(0, 10)} · {String(a.paciente_nombre ?? "")}</option>)}
                  </select>
                </Campo>
              </div>
            ) : null}

            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-2 text-sm font-semibold text-foreground">Paciente y tratamiento</legend>
              <Campo label="Nombre del paciente" className="sm:col-span-2"><input value={f.pacienteNombre} onChange={(e) => set({ pacienteNombre: e.target.value })} className={inputCls} /></Campo>
              <Campo label="RUN"><input value={f.pacienteRun} onChange={(e) => set({ pacienteRun: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Ficha clínica"><input value={f.fichaClinica} onChange={(e) => set({ fichaClinica: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Indicación">
                <select value={f.indicacion} onChange={(e) => set({ indicacion: e.target.value })} className={inputCls}><option value="cdt">Cáncer diferenciado de tiroides</option><option value="hiper">Hipertiroidismo</option><option value="otra">Otra</option></select>
              </Campo>
              <Campo label="Actividad administrada (mCi)" ayuda={act ? `${num(act * 37, 0)} MBq` : undefined}><input value={f.actividadMci} onChange={(e) => set({ actividadMci: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Fecha y hora de administración"><input type="datetime-local" value={f.fechaAdministracion} onChange={(e) => set({ fechaAdministracion: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Tasa a 1 m tras administrar (µSv/h)" ayuda="Opcional: mejora la estimación de actividad retenida"><input value={f.tasaInicial} onChange={(e) => set({ tasaInicial: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
            </fieldset>

            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-2 text-sm font-semibold text-foreground">Medición al alta</legend>
              <Campo label="Fecha y hora del egreso"><input type="datetime-local" value={f.fecha} onChange={(e) => set({ fecha: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Tasa de dosis medida (µSv/h)"><input value={f.tasa} onChange={(e) => set({ tasa: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Distancia de la medición (m)" ayuda="Bajo 3 m se corrige con x^‑1,5 (SRS 63)"><input value={f.distancia} onChange={(e) => set({ distancia: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Instrumento"><input value={f.instrumento} onChange={(e) => set({ instrumento: e.target.value })} className={inputCls} placeholder="Marca, modelo, N° serie" /></Campo>
              <Campo label="OPR o profesional que mide"><input value={f.responsableOpr} onChange={(e) => set({ responsableOpr: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Médico tratante"><input value={f.medico} onChange={(e) => set({ medico: e.target.value })} className={inputCls} /></Campo>
            </fieldset>

            <details className="rounded-md border border-border px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium text-foreground">Lecturas seriadas (opcional) para el período efectivo</summary>
              <p className="mt-1 text-xs text-muted-foreground">Dos o más lecturas a la misma distancia durante la hospitalización. Si no las ingresa se usa el semiperíodo físico de 8,02 días, que es conservador.</p>
              <div className="mt-2 space-y-1.5">
                {lect.map((l, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input value={l.horas} onChange={(e) => setLect((a) => a.map((x, j) => (j === i ? { ...x, horas: e.target.value } : x)))} className={inputCls + " w-32"} placeholder="Horas desde dosis" inputMode="decimal" />
                    <input value={l.tasa} onChange={(e) => setLect((a) => a.map((x, j) => (j === i ? { ...x, tasa: e.target.value } : x)))} className={inputCls + " w-32"} placeholder="µSv/h" inputMode="decimal" />
                    <button onClick={() => setLect((a) => a.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted-foreground hover:bg-muted" title="Quitar"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <button onClick={() => setLect((a) => [...a, { horas: "", tasa: "" }])} className={btnSec + " text-xs"}><Plus className="h-3.5 w-3.5" /> Agregar lectura</button>
                {lecturas.length >= 2 ? <p className="text-sm">{tef ? <>Período efectivo: <b>{num(tef / 24, 2)} días</b> ({num(tef, 1)} h).</> : <span className="text-warning">Las lecturas no muestran descenso: se usa el período físico.</span>}</p> : null}
              </div>
            </details>

            <fieldset className="grid gap-3 sm:grid-cols-4">
              <legend className="mb-1 text-sm font-semibold text-foreground">Supuestos de exposición</legend>
              <p className="text-xs text-muted-foreground sm:col-span-4">Por defecto, 1 m con ocupación 0,25 (6 h al día), igual que la Tabla II‑1 de SRS 63. Ajústelos si la situación del hogar es distinta.</p>
              <Campo label="Cuidador: distancia (m)"><input value={f.cuidadorD} onChange={(e) => set({ cuidadorD: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Cuidador: ocupación"><input value={f.cuidadorT} onChange={(e) => set({ cuidadorT: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Público: distancia (m)"><input value={f.publicoD} onChange={(e) => set({ publicoD: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Público: ocupación"><input value={f.publicoT} onChange={(e) => set({ publicoT: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
            </fieldset>
            <Campo label="Observaciones"><textarea value={f.observaciones} onChange={(e) => set({ observaciones: e.target.value })} rows={2} className={inputCls} /></Campo>
          </div>
        </section>

        <aside className="space-y-4">
          <section className={tarjeta + " p-4"}>
            {valido && r ? (
              <>
                <p className={"text-lg font-semibold " + (!r.egresoAutorizable ? "text-danger" : r.publico.cumple ? "text-success" : "text-warning")}>
                  {!r.egresoAutorizable ? "No egresar todavía" : r.publico.cumple ? "Egreso autorizable" : "Egreso autorizable con instrucciones"}
                </p>
                <p className="mt-1 text-sm text-foreground">{r.texto}</p>
                <div className="mt-4 space-y-3 text-sm">
                  {([["Cuidador o familiar", r.cuidador], ["Público", r.publico]] as const).map(([l, g]) => (
                    <div key={l}>
                      <div className="flex items-baseline justify-between"><span className="text-muted-foreground">{l}</span><span className="tabular-nums"><b>{num(g.dosisMsv, 2)}</b> / {g.restriccionMsv} mSv</span></div>
                      <BarraFraccion fraccion={g.dosisMsv / g.restriccionMsv} titulo="Marcas: 50 % y 100 % de la restricción" />
                    </div>
                  ))}
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Tasa equivalente a 1 m</dt><dd className="text-right tabular-nums">{num(r.tasa1mUsvH, 1)} µSv/h</dd>
                  <dt className="text-muted-foreground">Actividad retenida</dt><dd className="text-right tabular-nums">{num(r.retenidaMBq, 0)} MBq ({num(r.retenidaMBq / 37, 1)} mCi)</dd>
                  <dt className="text-muted-foreground">Tabla II‑1 SRS 63</dt><dd className="text-right">{r.tabla.cumple5 ? `≤ ${I131.mbqPara5mSv} MBq` : `> ${I131.mbqPara5mSv} MBq`}</dd>
                  <dt className="text-muted-foreground">Período usado</dt><dd className="text-right">{num(r.periodoH / 24, 2)} d {r.periodoFisico ? "(físico)" : "(efectivo)"}</dd>
                </dl>
                <div className="mt-3"><CurvaDosis r={r} /></div>
              </>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">Ingrese la actividad administrada, la tasa medida y la distancia para ver el resultado.</p>}
          </section>
          {valido && r && r.egresoAutorizable ? (
            <section className={tarjeta + " p-4"}>
              <h3 className="text-sm font-semibold text-foreground">Instrucciones que se entregan al paciente (§2.3.2 d‑iv)</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm">{instruccionesPaciente(r.publico.diasRestriccion, r.cuidador.diasRestriccion).map((x) => <li key={x}>{x}</li>)}</ol>
              <label className="mt-3 flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={f.instrucciones} onChange={(e) => set({ instrucciones: e.target.checked })} className="accent-[hsl(var(--accent))]" />Entregué estas instrucciones por escrito y las expliqué</label>
            </section>
          ) : null}
          <section className={tarjeta + " space-y-3 p-4"}>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={guardar} disabled={busy || !valido || !f.pacienteNombre.trim() || !f.responsableOpr.trim() || (!!r?.egresoAutorizable && !f.instrucciones)} className={btnPrim}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar evaluación
              </button>
              <BotonPdf nombre={`Egreso-I131-${f.fecha.slice(0, 10)}.pdf`} etiqueta="Vista previa de la constancia" disabled={!valido} generar={async () => constanciaEgresoPdf(pdf(null)!)} />
            </div>
            {r?.egresoAutorizable && !f.instrucciones ? <p className="text-xs text-muted-foreground">Confirme la entrega de instrucciones para guardar.</p> : null}
            {msg ? <p className={"text-sm " + (msg.ok ? "text-success" : "text-danger")}>{msg.t}</p> : null}
            {guardado?.id ? (
              <>
                <BotonPdf className={btnPrim} nombre={`Egreso-I131-${guardado.id}.pdf`} etiqueta="Constancia definitiva PDF" generar={() => constanciaEgresoPdf(guardado)}
                  guardarEn={{ ownerType: "egreso", ownerId: String(guardado.id), descripcion: "Constancia de egreso I-131 generada por RPMS" }} actor={user?.email} />
                <PdfConVistaPrevia module={MODULO_PDF} ownerType="egreso" ownerId={String(guardado.id)} titulo="Constancia firmada (PDF)" alto="40vh"
                  vacio="Adjunte la constancia firmada por el paciente. La verá antes de subirla." />
              </>
            ) : null}
          </section>
        </aside>
      </div>

      <section className={tarjeta}>
        <h2 className="border-b border-border p-4 text-base font-semibold text-foreground">Evaluaciones de egreso registradas</h2>
        {hist.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Egreso</th><th className="px-2 font-medium">Paciente</th><th className="px-2 text-right font-medium">Actividad</th><th className="px-2 text-right font-medium">Tasa</th><th className="px-2 text-right font-medium">Cuidador</th><th className="px-2 text-right font-medium">Público</th><th className="px-2 font-medium">Resultado</th><th className="px-2 font-medium">Constancia</th></tr></thead>
              <tbody className="divide-y divide-border">
                {hist.map((h) => {
                  const tefH = h.periodo_efectivo_h != null ? Number(h.periodo_efectivo_h) : null;
                  const res = evaluarEgresoI131({ actividadAdministradaMBq: Number(h.actividad_mci) * 37, tasaMedidaUsvH: Number(h.tasa_medida_usv_h), distanciaMedicionM: Number(h.distancia_m),
                    tasaInicial1mUsvH: h.tasa_inicial_1m_usv_h != null ? Number(h.tasa_inicial_1m_usv_h) : null, periodoEfectivoH: tefH,
                    cuidador: { distanciaM: Number(h.cuidador_distancia_m), ocupacion: Number(h.cuidador_ocupacion) }, publico: { distanciaM: Number(h.publico_distancia_m), ocupacion: Number(h.publico_ocupacion) } });
                  const d: DatosEgresoPdf = { id: Number(h.id), fecha: String(h.fecha), pacienteNombre: String(h.paciente_nombre), pacienteRun: h.paciente_run as string, fichaClinica: h.ficha_clinica as string,
                    indicacion: h.indicacion as string, fechaAdministracion: h.fecha_administracion as string, actividadMci: Number(h.actividad_mci), tasaMedidaUsvH: Number(h.tasa_medida_usv_h), distanciaM: Number(h.distancia_m),
                    tasaInicial1mUsvH: h.tasa_inicial_1m_usv_h != null ? Number(h.tasa_inicial_1m_usv_h) : null, cuidadorDistanciaM: Number(h.cuidador_distancia_m), cuidadorOcupacion: Number(h.cuidador_ocupacion),
                    publicoDistanciaM: Number(h.publico_distancia_m), publicoOcupacion: Number(h.publico_ocupacion), instrumento: h.instrumento as string, responsableOpr: String(h.responsable_opr), medico: h.medico as string,
                    observaciones: h.observaciones as string, instruccionesEntregadas: !!h.instrucciones_entregadas, resultado: res };
                  return (
                    <tr key={String(h.id)}>
                      <td className="px-4 py-2 tabular-nums">{fhcl(String(h.fecha))}</td>
                      <td className="px-2">{String(h.paciente_nombre)}<span className="block text-xs text-muted-foreground">{String(h.paciente_run ?? "")}</span></td>
                      <td className="px-2 text-right tabular-nums">{num(Number(h.actividad_mci), 1)} mCi</td>
                      <td className="px-2 text-right tabular-nums">{num(Number(h.tasa_medida_usv_h), 1)} µSv/h a {num(Number(h.distancia_m))} m</td>
                      <td className="px-2 text-right tabular-nums">{num(Number(h.dosis_cuidador_msv), 2)} mSv</td>
                      <td className="px-2 text-right tabular-nums">{num(Number(h.dosis_publico_msv), 2)} mSv</td>
                      <td className="px-2">{h.autorizado ? (Number(h.dias_restriccion_publico) > 0 ? <span className="text-warning">Con instrucciones ({String(h.dias_restriccion_publico)} d)</span> : <span className="text-success">Autorizado</span>) : <span className="font-medium text-danger">No egresar</span>}</td>
                      <td className="px-2 py-1"><BotonPdf className={btnSec + " !px-2 !py-1 text-xs"} etiqueta="PDF" nombre={`Egreso-I131-${h.id}.pdf`} generar={() => constanciaEgresoPdf(d)}
                        guardarEn={{ ownerType: "egreso", ownerId: String(h.id), descripcion: "Constancia de egreso I-131 generada por RPMS" }} actor={user?.email} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6 text-center text-sm text-muted-foreground">Aún no hay evaluaciones de egreso. Las terapias de I‑131 hospitalizadas aparecen arriba para precargar los datos.</p>}
      </section>
      <Aviso tono="info">La liberación de la habitación después del egreso se registra en <Link href="/room-release" className="text-accent underline">Alta de habitación I‑131</Link>. Los registros de egreso no se pueden borrar: se conservan durante toda la vida útil de la instalación (§2.3.6 b).</Aviso>
    </div>
  );
}
