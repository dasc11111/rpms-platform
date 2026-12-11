"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, FileDown, Info, AlertTriangle } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  OCUPACION, CONTENIDO_INFORME, RESTRICCION_DISENO, evaluarPunto, resumirLevantamiento, horasHazSemana, diasEntre, type Poblacion,
} from "@/lib/rt-pr";
import { hoyChile } from "@/lib/rt-qc";
import { informeLevantamientoPdf } from "@/lib/rt-pr-pdf";
import { inputCls, labelCls, btnPrim, btnSec, fechaCl } from "./comun";
import { useUnidadLinac, SelectorLinac, nombreLinac } from "../rt-contexto";

type Fila = { punto: string; descripcion: string; barrera: string; poblacion: Poblacion; ocupacion: string; uso: string; gantryDeg: string; tasaUsvH: string; fondoUsvH: string };

const PLANTILLA: Fila[] = [
  { punto: "A", descripcion: "Barrera primaria (pasillo)", barrera: "primaria", poblacion: "publico", ocupacion: String(1 / 5), uso: "0.25", gantryDeg: "90", tasaUsvH: "", fondoUsvH: "0.1" },
  { punto: "B", descripcion: "Barrera primaria opuesta", barrera: "primaria", poblacion: "publico", ocupacion: String(1 / 20), uso: "0.25", gantryDeg: "270", tasaUsvH: "", fondoUsvH: "0.1" },
  { punto: "C", descripcion: "Sala de control (consola)", barrera: "secundaria", poblacion: "ocupacional", ocupacion: "1", uso: "1", gantryDeg: "", tasaUsvH: "", fondoUsvH: "0.1" },
  { punto: "D", descripcion: "Puerta del laberinto", barrera: "puerta", poblacion: "ocupacional", ocupacion: String(1 / 8), uso: "1", gantryDeg: "", tasaUsvH: "", fondoUsvH: "0.1" },
  { punto: "E", descripcion: "Techo / piso superior", barrera: "techo", poblacion: "publico", ocupacion: String(1 / 40), uso: "0.25", gantryDeg: "180", tasaUsvH: "", fondoUsvH: "0.1" },
];
const BARRERAS = [["primaria", "Primaria"], ["secundaria", "Secundaria"], ["puerta", "Puerta / laberinto"], ["techo", "Techo / piso"], ["otra", "Otra"]];
const MOTIVOS = [["inicial", "Inicial (puesta en marcha)"], ["modificacion", "Tras modificación"], ["periodico", "Periódico"], ["otro", "Otro"]];
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));
const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toLocaleString("es-CL", { maximumFractionDigits: d }) : "—");

export function LevantamientoPR() {
  const { user } = useAuth();
  const ctx = useUnidadLinac();
  const [fecha, setFecha] = useState(hoyChile());
  const [motivo, setMotivo] = useState("inicial");
  const [energia, setEnergia] = useState("6");
  const [tasa, setTasa] = useState("6");
  const [carga, setCarga] = useState("1000");
  const [campo, setCampo] = useState("40 × 40 cm, sin maniquí en el haz");
  const [instrumentos, setInstrumentos] = useState<any[]>([]);
  const [instId, setInstId] = useState("");
  const [instTexto, setInstTexto] = useState("");
  const [calFecha, setCalFecha] = useState("");
  const [opr, setOpr] = useState("");
  const [aviso, setAviso] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [filas, setFilas] = useState<Fila[]>(PLANTILLA);
  const [hist, setHist] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargarHist = () => fetch("/api/radioterapia/pr/levantamientos").then((r) => r.json()).then((d) => d.ok && setHist(d.levantamientos)).catch(() => {});
  useEffect(() => {
    cargarHist();
    fetch("/api/instruments").then((r) => r.json()).then((d) => setInstrumentos(d.instruments ?? d.data ?? [])).catch(() => {});
  }, []);
  useEffect(() => { if (!opr && user?.name) setOpr(user.name); }, [user, opr]);
  useEffect(() => {
    const u = ctx.unidad;
    if (u?.photon_energies) { const m = String(u.photon_energies).match(/\d+(?:[.,]\d+)?/g); if (m) setEnergia(String(Math.max(...m.map((x) => Number(x.replace(",", ".")))))); }
  }, [ctx.unidad]);

  const elegirInstrumento = (id: string) => {
    setInstId(id);
    const i = instrumentos.find((x) => String(x.id) === id);
    if (i) { setInstTexto([i.name, i.brand, i.model, i.serial_number ? `S/N ${i.serial_number}` : ""].filter(Boolean).join(" · ")); setCalFecha(i.last_calibration_date ? String(i.last_calibration_date).slice(0, 10) : ""); }
  };

  const cond = { cargaGySemana: num(carga), tasaIsocentroGyMin: num(tasa) };
  const puntos = useMemo(() => filas.filter((f) => f.punto.trim() && f.tasaUsvH.trim() !== "").map((f) => ({
    punto: f.punto.trim(), descripcion: f.descripcion, barrera: f.barrera, poblacion: f.poblacion, ocupacion: num(f.ocupacion), uso: num(f.uso),
    gantryDeg: f.gantryDeg.trim() === "" ? null : num(f.gantryDeg), tasaUsvH: num(f.tasaUsvH), fondoUsvH: f.fondoUsvH.trim() === "" ? 0 : num(f.fondoUsvH),
  })), [filas]);
  const resumen = resumirLevantamiento(puntos, cond);
  const horas = horasHazSemana(cond);
  const calVieja = calFecha ? diasEntre(calFecha, fecha) > 365 : false;
  const avisoTarde = motivo === "inicial" && aviso ? diasEntre(aviso, fecha) < 10 : false;
  const set = (i: number, k: keyof Fila, v: string) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, [k]: v } : f)));

  const datosInforme = () => ({ fecha, motivo, equipo: ctx.unidad ? nombreLinac(ctx.unidad) : "Acelerador (no registrado)", energiaMv: num(energia), tasaIsocentroGyMin: cond.tasaIsocentroGyMin,
    cargaGySemana: cond.cargaGySemana, campo, instrumento: instTexto || "—", calibracionFecha: calFecha || null, opr, avisoCchen: aviso || null, conclusion: conclusion || null, puntos });

  const pdf = async (datos = datosInforme()) => {
    const blob = await informeLevantamientoPdf(datos);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `levantamiento-radiometrico-${datos.fecha}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const guardar = async () => {
    setGuardando(true); setMsg(null);
    const r = await fetch("/api/radioterapia/pr/levantamientos", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linacId: ctx.id, fecha, motivo, energiaMv: energia, tasaIsocentroGyMin: tasa, cargaGySemana: carga, campo, instrumentoId: instId || null, instrumento: instTexto,
        calibracionFecha: calFecha || null, opr, avisoCchen: aviso || null, conclusion, puntos, actorEmail: user?.email ?? null }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Sin conexión." }));
    setGuardando(false);
    if (r.ok) { setMsg({ tipo: "ok", texto: "Levantamiento guardado." }); cargarHist(); } else setMsg({ tipo: "error", texto: r.error });
  };

  const eliminar = async (id: number) => {
    if (!window.confirm("¿Eliminar este levantamiento y sus puntos?")) return;
    await fetch(`/api/radioterapia/pr/levantamientos?id=${id}`, { method: "DELETE" }); cargarHist();
  };

  const veredictoUI = { conforme: ["Conforme", "border-success/40 bg-success/10 text-success"], observaciones: ["Conforme con observaciones", "border-warning/40 bg-warning/10 text-warning"], no_conforme: ["No conforme", "border-danger/40 bg-danger/10 text-danger"], incompleto: ["Ingrese las mediciones", "border-border bg-surface text-muted-foreground"] }[resumen.veredicto];

  return (
    <div className="space-y-4">
      {!ctx.cargando && !ctx.id ? (
        <p className="flex gap-2 rounded-lg border border-info/30 bg-info/5 px-4 py-2.5 text-sm text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" /> Sin acelerador registrado: la calculadora y el PDF funcionan (útil para revisar la memoria de cálculo o la propuesta del proveedor), pero el registro se guarda cuando el equipo exista.
        </p>
      ) : null}

      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-foreground">1 · Condiciones de medición <span className="font-normal text-muted-foreground">(NS‑04.0 §3.3.4: máxima tasa y mayor campo)</span></h2>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <label><span className={labelCls}>Fecha</span><input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
          <label><span className={labelCls}>Motivo</span><select className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)}>{MOTIVOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label><span className={labelCls}>Energía de fotones (MV)</span><input inputMode="decimal" className={inputCls} value={energia} onChange={(e) => setEnergia(e.target.value)} /></label>
          <label><span className={labelCls}>Campo</span><input className={inputCls} value={campo} onChange={(e) => setCampo(e.target.value)} /></label>
          <label><span className={labelCls}>Tasa en el isocentro (Gy/min)</span><input inputMode="decimal" className={inputCls} value={tasa} onChange={(e) => setTasa(e.target.value)} /></label>
          <label><span className={labelCls}>Carga de trabajo W (Gy/semana en el isocentro)</span><input inputMode="decimal" className={inputCls} value={carga} onChange={(e) => setCarga(e.target.value)} /></label>
          <div className="md:col-span-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Haz encendido ≈ <span className="font-semibold text-foreground">{fmt(horas)} h/semana</span> (W ÷ tasa). Use la W autorizada por CCHEN; valores menores a 40 h/semana de uso deben estar justificados (NS‑02.0 §6.1.1 b).
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <label className="md:col-span-2"><span className={labelCls}>Instrumento (desde Instrumentos)</span>
            <select className={inputCls} value={instId} onChange={(e) => elegirInstrumento(e.target.value)}>
              <option value="">— Elegir o escribir abajo —</option>
              {instrumentos.map((i) => <option key={i.id} value={i.id}>{[i.code, i.name, i.brand, i.model].filter(Boolean).join(" · ")}</option>)}
            </select>
            <input className={inputCls + " mt-1"} value={instTexto} onChange={(e) => setInstTexto(e.target.value)} placeholder="Tipo, modelo y serie" /></label>
          <label><span className={labelCls}>Última calibración</span><input type="date" className={inputCls} value={calFecha} onChange={(e) => setCalFecha(e.target.value)} />
            {calVieja ? <span className="mt-1 flex items-center gap-1 text-xs text-danger"><AlertTriangle className="h-3 w-3" /> Más de 1 año (NS‑04.0 §3.1.5)</span> : null}</label>
          <label><span className={labelCls}>Oficial de Protección Radiológica</span><input className={inputCls} value={opr} onChange={(e) => setOpr(e.target.value)} /></label>
          <label><span className={labelCls}>Aviso a CCHEN (fecha)</span><input type="date" className={inputCls} value={aviso} onChange={(e) => setAviso(e.target.value)} />
            {avisoTarde ? <span className="mt-1 flex items-center gap-1 text-xs text-warning"><AlertTriangle className="h-3 w-3" /> Debe avisarse con 10 días (§3.3.3)</span> : null}</label>
          <div className="md:col-span-3 flex items-end">{ctx.unidades.length > 1 ? <SelectorLinac ctx={ctx} /> : null}</div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">2 · Puntos de medición</h2>
            <p className="text-xs text-muted-foreground">Use los mismos puntos de la memoria de cálculo. T según NS‑02.0 §6.1.1 d; U = 1 en barreras secundarias.</p>
          </div>
          <button className={btnSec} onClick={() => setFilas((f) => [...f, { punto: String.fromCharCode(65 + f.length), descripcion: "", barrera: "secundaria", poblacion: "publico", ocupacion: String(1 / 5), uso: "1", gantryDeg: "", tasaUsvH: "", fondoUsvH: "0.1" }])}><Plus className="h-4 w-4" /> Punto</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Punto</th><th className="px-2 py-2 font-medium">Ubicación</th><th className="px-2 py-2 font-medium">Barrera</th><th className="px-2 py-2 font-medium">Gantry °</th>
                <th className="px-2 py-2 font-medium">Población</th><th className="px-2 py-2 font-medium">Ocupación T</th><th className="px-2 py-2 font-medium">Uso U</th>
                <th className="px-2 py-2 font-medium">Ḣ medida <span className="normal-case">(µSv/h)</span></th><th className="px-2 py-2 font-medium">Fondo <span className="normal-case">(µSv/h)</span></th><th className="px-2 py-2 text-right font-medium normal-case">mSv/año</th><th className="px-2 py-2 font-medium">Restricción</th><th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filas.map((f, i) => {
                const p = puntos.find((x) => x.punto === f.punto.trim());
                const e = p ? evaluarPunto(p, cond) : null;
                const barra = e && Number.isFinite(e.fraccion) ? Math.min(100, e.fraccion * 100) : 0;
                return (
                  <tr key={i} className={e && !e.cumple ? "bg-danger/5" : ""}>
                    <td className="px-3 py-1.5"><input className={inputCls + " w-14"} value={f.punto} onChange={(x) => set(i, "punto", x.target.value)} aria-label="Punto" /></td>
                    <td className="px-2 py-1.5"><input className={inputCls + " min-w-[190px]"} value={f.descripcion} onChange={(x) => set(i, "descripcion", x.target.value)} aria-label="Ubicación" /></td>
                    <td className="px-2 py-1.5"><select className={inputCls + " min-w-[140px]"} value={f.barrera} onChange={(x) => set(i, "barrera", x.target.value)} aria-label="Barrera">{BARRERAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                    <td className="px-2 py-1.5"><input inputMode="decimal" className={inputCls + " w-16"} value={f.gantryDeg} onChange={(x) => set(i, "gantryDeg", x.target.value)} aria-label="Gantry" /></td>
                    <td className="px-2 py-1.5"><select className={inputCls + " min-w-[96px]"} value={f.poblacion} onChange={(x) => set(i, "poblacion", x.target.value)} aria-label="Población"><option value="publico">Público</option><option value="ocupacional">POE</option></select></td>
                    <td className="px-2 py-1.5"><select className={inputCls + " min-w-[190px]"} value={f.ocupacion} onChange={(x) => set(i, "ocupacion", x.target.value)} aria-label="Ocupación" title={OCUPACION.find((o) => String(o.valor) === f.ocupacion)?.ejemplos}>
                      {OCUPACION.map((o) => <option key={o.valor} value={String(o.valor)}>{o.etiqueta}</option>)}</select></td>
                    <td className="px-2 py-1.5"><input inputMode="decimal" className={inputCls + " w-16"} value={f.uso} onChange={(x) => set(i, "uso", x.target.value)} aria-label="Uso" /></td>
                    <td className="px-2 py-1.5"><input inputMode="decimal" className={inputCls + " w-24"} value={f.tasaUsvH} onChange={(x) => set(i, "tasaUsvH", x.target.value)} placeholder="0,00" aria-label="Tasa medida" /></td>
                    <td className="px-2 py-1.5"><input inputMode="decimal" className={inputCls + " w-16"} value={f.fondoUsvH} onChange={(x) => set(i, "fondoUsvH", x.target.value)} aria-label="Fondo" /></td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums font-medium text-foreground">{e ? fmt(e.anualMsv, 3) : "—"}</td>
                    <td className="min-w-[150px] px-2 py-1.5" title={e?.texto}>
                      {e ? (
                        <div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${fmt(e.fraccion * 100, 0)} % de la restricción`}>
                            <div className={"h-full rounded-full " + (e.semaforo === "verde" ? "bg-success" : e.semaforo === "amarillo" ? "bg-warning" : "bg-danger")} style={{ width: `${Math.max(barra, 2)}%` }} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{fmt(e.fraccion * 100, 0)} % de {RESTRICCION_DISENO[f.poblacion]} mSv{e.prohibida ? " · zona prohibida" : ""}</p>
                        </div>
                      ) : <span className="text-xs text-muted-foreground">Falta la medición</span>}
                    </td>
                    <td className="px-2 py-1.5"><button onClick={() => setFilas((fs) => fs.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-danger" aria-label={`Quitar punto ${f.punto}`}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        <div className={"rounded-lg border p-4 " + veredictoUI[1]}>
          <p className="text-base font-semibold">3 · Resultado: {veredictoUI[0]}</p>
          {resumen.veredicto !== "incompleto" ? (
            <ul className="mt-1 space-y-0.5 text-sm text-foreground">
              <li>{resumen.conformes} de {resumen.puntos} puntos dentro de la restricción de diseño{resumen.peor ? `; el más exigido es ${resumen.peor.punto} con ${fmt(resumen.peor.fraccion * 100, 0)} %` : ""}.</li>
              {resumen.publicoComoControlada.length ? <li>Los puntos {resumen.publicoComoControlada.join(", ")} superan 1 mSv/año para público: refuerce el blindaje o trate el área como zona controlada.</li> : null}
              {puntos.some((p) => evaluarPunto(p, cond).prohibida) ? <li>Hay tasas sobre 1 mSv/h: zona prohibida durante la operación (NS‑02.0 §4.2.1).</li> : null}
            </ul>
          ) : null}
          <label className="mt-3 block"><span className={labelCls}>Conclusiones y recomendaciones del OPR (g)</span><textarea rows={2} className={inputCls} value={conclusion} onChange={(e) => setConclusion(e.target.value)} /></label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={btnSec} disabled={!puntos.length} onClick={() => pdf()}><FileDown className="h-4 w-4" /> Informe PDF</button>
            <button className={btnPrim} disabled={guardando || !ctx.id || !puntos.length} onClick={guardar} title={!ctx.id ? "Registre el acelerador primero" : ""}>{guardando ? "Guardando…" : "Guardar levantamiento"}</button>
          </div>
          {msg ? <p className={"mt-2 text-sm " + (msg.tipo === "ok" ? "text-success" : "text-danger")}>{msg.texto}</p> : null}
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-sm font-semibold text-foreground">Contenido del informe (NS‑04.0 §3.3.5)</p>
          <ul className="mt-2 space-y-1 text-xs">
            {CONTENIDO_INFORME.map((c) => {
              const ok = c.id === "d" ? null : c.id === "e" ? !!instTexto && !!calFecha : c.id === "g" ? resumen.veredicto !== "incompleto" : puntos.length > 0 && Number.isFinite(horas);
              return <li key={c.id} className="flex gap-2"><span className={"font-semibold " + (ok === null ? "text-muted-foreground" : ok ? "text-success" : "text-warning")}>{ok === null ? "○" : ok ? "✓" : "!"}</span><span className="text-foreground">{c.id}) {c.texto}{c.id === "d" ? " (adjuntar plano)" : ""}</span></li>;
            })}
          </ul>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface">
        <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold text-foreground">Levantamientos registrados</h2>
        {hist.length ? (
          <ul className="divide-y divide-border">
            {hist.map((h) => {
              const r = resumirLevantamiento(h.puntos, { cargaGySemana: Number(h.carga_gy_semana), tasaIsocentroGyMin: Number(h.tasa_isocentro_gy_min) });
              return (
                <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
                  <span className="w-24 font-medium text-foreground">{fechaCl(h.fecha)}</span>
                  <span className="text-muted-foreground">{MOTIVOS.find((m) => m[0] === h.motivo)?.[1]} · {h.puntos.length} puntos · OPR {h.opr}</span>
                  <span className={"rounded px-1.5 py-0.5 text-xs font-medium " + (r.veredicto === "conforme" ? "bg-success/10 text-success" : r.veredicto === "observaciones" ? "bg-warning/10 text-warning" : "bg-danger/10 text-danger")}>{r.veredicto.replace("_", " ")}</span>
                  <span className="ml-auto flex gap-3">
                    <button className="text-xs font-medium text-accent hover:underline" onClick={() => pdf({ fecha: String(h.fecha).slice(0, 10), motivo: h.motivo, equipo: nombreLinac(ctx.unidades.find((u) => u.id === h.linac_id)), energiaMv: Number(h.energia_mv),
                      tasaIsocentroGyMin: Number(h.tasa_isocentro_gy_min), cargaGySemana: Number(h.carga_gy_semana), campo: h.campo, instrumento: h.instrumento, calibracionFecha: h.calibracion_fecha, opr: h.opr, avisoCchen: h.aviso_cchen, conclusion: h.conclusion, puntos: h.puntos })}>PDF</button>
                    <button className="text-xs text-muted-foreground hover:text-danger" onClick={() => eliminar(h.id)}>Eliminar</button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : <p className="px-4 py-3 text-sm text-muted-foreground">Sin levantamientos registrados.</p>}
      </section>
    </div>
  );
}
