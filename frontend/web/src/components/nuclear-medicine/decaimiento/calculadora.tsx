"use client";

/**
 * Calculadora de decaimiento radiactivo.
 * Tres modos (actividad final, tiempo, actividad inicial), tiempo por
 * intervalo o por fechas de calibración/medición, conversor de unidades y
 * tabla de referencia de radioisótopos.
 */
import * as React from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceDot, ReferenceLine } from "recharts";
import { RotateCcw, ArrowRight, Info, FlaskConical } from "lucide-react";
import {
  ISOTOPOS, UNIDADES_TIEMPO, UNIDADES_ACTIVIDAD, isotopo, aHoras, desdeHoras, calcular, horasEntre, convertirActividad,
  unidadLegible, fmt, fmtTiempo, type Modo, type UnidadTiempo, type UnidadActividad,
} from "@/lib/decaimiento";
import { inputCls, BotonSecundario, Campo } from "@/components/residuos/residuos-formularios";
import { Seccion, Segmentado, Dato, COLOR, CajaTooltip, ahoraLocal, localAIso, numOrNull } from "./comun";

const MODOS: { id: Modo; label: string }[] = [
  { id: "final", label: "Calcular actividad final" },
  { id: "tiempo", label: "Calcular tiempo" },
  { id: "inicial", label: "Calcular actividad inicial" },
];

const UNIDADES_ACT_CALC: UnidadActividad[] = ["MBq", "GBq", "kBq", "Bq", "Ci", "mCi", "uCi"];
const labelAct = (u: UnidadActividad) => UNIDADES_ACTIVIDAD.find((x) => x.id === u)?.label ?? u;

function SelectUnidad<T extends string>({ valor, opciones, onChange, etiqueta }: { valor: T; opciones: { id: T; label: string }[]; onChange: (v: T) => void; etiqueta: string }) {
  return (
    <select aria-label={etiqueta} value={valor} onChange={(e) => onChange(e.target.value as T)}
      className="rounded-md border border-input bg-surface-elevated px-2 py-2 text-sm outline-none focus:border-accent">
      {opciones.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

export function CalculadoraDecaimiento() {
  const [modo, setModo] = React.useState<Modo>("final");
  const [isoId, setIsoId] = React.useState<string>("");
  const [tMedia, setTMedia] = React.useState("");
  const [tMediaU, setTMediaU] = React.useState<UnidadTiempo>("h");
  const [a0, setA0] = React.useState("");
  const [a0U, setA0U] = React.useState<UnidadActividad>("MBq");
  const [a, setA] = React.useState("");
  const [aU, setAU] = React.useState<UnidadActividad>("MBq");
  const [via, setVia] = React.useState<"intervalo" | "fechas">("intervalo");
  const [t, setT] = React.useState("");
  const [tU, setTU] = React.useState<UnidadTiempo>("h");
  const [fCal, setFCal] = React.useState("");
  const [fMed, setFMed] = React.useState("");
  const [tResU, setTResU] = React.useState<UnidadTiempo | "auto">("auto");

  const elegirIsotopo = (id: string) => {
    setIsoId(id);
    const i = isotopo(id);
    if (i) { setTMedia(String(i.tMedia)); setTMediaU(i.unidad); }
    else if (id === "custom") setTMedia("");
  };

  const limpiar = () => {
    setIsoId(""); setTMedia(""); setTMediaU("h"); setA0(""); setA(""); setT(""); setFCal(""); setFMed(""); setTResU("auto");
  };

  const tMediaH = (() => { const v = numOrNull(tMedia); return v && v > 0 ? aHoras(v, tMediaU) : null; })();
  const tH = (() => {
    if (via === "intervalo") { const v = numOrNull(t); return v == null ? null : aHoras(v, tU); }
    const c = localAIso(fCal), m = localAIso(fMed);
    return c && m ? horasEntre(c, m) : null;
  })();

  // Todas las actividades se resuelven en la unidad de A₀ y se convierten para mostrar.
  const res = tMediaH == null ? null : calcular(modo, {
    tMediaH,
    a0: numOrNull(a0),
    a: (() => { const v = numOrNull(a); return v == null ? null : convertirActividad(v, aU, a0U); })(),
    tH,
  });
  const ok = res && typeof res !== "string" ? res : null;
  const error = tMediaH == null ? (isoId ? "Ingrese una vida media mayor que cero." : "Seleccione un radioisótopo o ingrese la vida media.") : typeof res === "string" ? res : null;

  const nombreIso = isotopo(isoId)?.nombre ?? (isoId === "custom" ? "Personalizado" : "—");
  const uTRes: UnidadTiempo = tResU === "auto" ? unidadLegible(ok?.tH ?? 1) : tResU;
  const lblT = (u: UnidadTiempo) => UNIDADES_TIEMPO.find((x) => x.id === u)?.label.toLowerCase() ?? u;

  const principal = !ok ? null
    : modo === "final" ? { titulo: "Actividad final (A)", valor: fmt(convertirActividad(ok.a, a0U, aU)), unidad: labelAct(aU) }
    : modo === "inicial" ? { titulo: "Actividad inicial (A₀)", valor: fmt(ok.a0), unidad: labelAct(a0U) }
    : { titulo: "Tiempo transcurrido", valor: fmt(desdeHoras(ok.tH, uTRes)), unidad: lblT(uTRes) };

  return (
    <div className="space-y-5">
      <Segmentado etiqueta="Modo de cálculo" valor={modo} opciones={MODOS} onChange={setModo} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* ── Entradas ── */}
        <div className="space-y-5">
          <Seccion titulo="Parámetros de entrada" accion={<BotonSecundario type="button" onClick={limpiar}><RotateCcw className="h-4 w-4" /> Limpiar</BotonSecundario>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Radioisótopo" className="sm:col-span-2">
                <select className={inputCls} value={isoId} onChange={(e) => elegirIsotopo(e.target.value)}>
                  <option value="">Seleccione un radioisótopo</option>
                  {ISOTOPOS.map((i) => <option key={i.id} value={i.id}>{i.nombre} ({i.simbolo})</option>)}
                  <option value="custom">Personalizado…</option>
                </select>
              </Campo>
              <Campo label="Vida media (T½)">
                <div className="flex gap-2">
                  <input className={inputCls} inputMode="decimal" value={tMedia} placeholder="Ej. 6,01"
                    onChange={(e) => { setTMedia(e.target.value); if (isoId && isoId !== "custom") setIsoId("custom"); }} aria-label="Vida media" />
                  <SelectUnidad etiqueta="Unidad de vida media" valor={tMediaU} onChange={(u) => { setTMediaU(u); if (isoId && isoId !== "custom") setIsoId("custom"); }}
                    opciones={UNIDADES_TIEMPO.map((u) => ({ id: u.id, label: u.label }))} />
                </div>
              </Campo>
              <Campo label="Constante de decaimiento (λ)">
                <div className="rounded-md border border-dashed border-border bg-muted/50 px-3 py-2 text-sm tabular-nums">
                  {tMediaH ? <>{fmt(Math.LN2 / desdeHoras(tMediaH, tMediaU))} {UNIDADES_TIEMPO.find((u) => u.id === tMediaU)?.id === "a" ? "año" : tMediaU}⁻¹</> : "—"}
                </div>
              </Campo>
              {modo !== "inicial" ? (
                <Campo label="Actividad inicial (A₀)">
                  <div className="flex gap-2">
                    <input className={inputCls} inputMode="decimal" value={a0} onChange={(e) => setA0(e.target.value)} placeholder="0" aria-label="Actividad inicial" />
                    <SelectUnidad etiqueta="Unidad de actividad inicial" valor={a0U} onChange={setA0U} opciones={UNIDADES_ACT_CALC.map((u) => ({ id: u, label: labelAct(u) }))} />
                  </div>
                </Campo>
              ) : (
                <Campo label="Unidad del resultado (A₀)">
                  <SelectUnidad etiqueta="Unidad de actividad inicial" valor={a0U} onChange={setA0U} opciones={UNIDADES_ACT_CALC.map((u) => ({ id: u, label: labelAct(u) }))} />
                </Campo>
              )}
              {modo !== "final" ? (
                <Campo label="Actividad final (A)">
                  <div className="flex gap-2">
                    <input className={inputCls} inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} placeholder="0" aria-label="Actividad final" />
                    <SelectUnidad etiqueta="Unidad de actividad final" valor={aU} onChange={setAU} opciones={UNIDADES_ACT_CALC.map((u) => ({ id: u, label: labelAct(u) }))} />
                  </div>
                </Campo>
              ) : (
                <Campo label="Unidad del resultado (A)">
                  <SelectUnidad etiqueta="Unidad de actividad final" valor={aU} onChange={setAU} opciones={UNIDADES_ACT_CALC.map((u) => ({ id: u, label: labelAct(u) }))} />
                </Campo>
              )}
            </div>
          </Seccion>

          {modo !== "tiempo" ? (
            <Seccion titulo="Tiempo" descripcion="Indique el tiempo transcurrido, o la fecha y hora de calibración y de medición."
              accion={<Segmentado tamano="sm" etiqueta="Forma de indicar el tiempo" valor={via} onChange={setVia}
                opciones={[{ id: "intervalo", label: "Tiempo transcurrido" }, { id: "fechas", label: "Fecha y hora" }]} />}>
              {via === "intervalo" ? (
                <Campo label="Tiempo transcurrido">
                  <div className="flex gap-2 sm:max-w-sm">
                    <input className={inputCls} inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} placeholder="0" aria-label="Tiempo transcurrido" />
                    <SelectUnidad etiqueta="Unidad de tiempo" valor={tU} onChange={setTU}
                      opciones={UNIDADES_TIEMPO.filter((u) => ["min", "h", "d"].includes(u.id)).map((u) => ({ id: u.id, label: u.label }))} />
                  </div>
                </Campo>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo label="Fecha y hora de calibración">
                    <div className="flex gap-2">
                      <input type="datetime-local" className={inputCls} value={fCal} onChange={(e) => setFCal(e.target.value)} />
                      <BotonSecundario type="button" onClick={() => setFCal(ahoraLocal())} className="px-2.5">Ahora</BotonSecundario>
                    </div>
                  </Campo>
                  <Campo label="Fecha y hora de medición">
                    <div className="flex gap-2">
                      <input type="datetime-local" className={inputCls} value={fMed} onChange={(e) => setFMed(e.target.value)} />
                      <BotonSecundario type="button" onClick={() => setFMed(ahoraLocal())} className="px-2.5">Ahora</BotonSecundario>
                    </div>
                  </Campo>
                  {tH != null ? <p className="text-xs text-muted-foreground sm:col-span-2">Intervalo: <span className="font-medium text-foreground tabular-nums">{fmtTiempo(tH)}</span>{tH < 0 ? " (la medición es anterior a la calibración: se calcula la actividad previa)" : ""}</p> : null}
                </div>
              )}
            </Seccion>
          ) : null}
        </div>

        {/* ── Resultados ── */}
        <div className="space-y-5">
          <Seccion titulo="Resultados">
            <div aria-live="polite">
              {principal ? (
                <div className="rounded-lg bg-accent-subtle/60 px-5 py-4">
                  <p className="text-sm font-medium text-muted-foreground">{principal.titulo}</p>
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-4xl font-bold tabular-nums tracking-tight">{principal.valor}</span>
                    <span className="text-lg font-semibold text-muted-foreground">{principal.unidad}</span>
                    {modo === "tiempo" ? (
                      <select aria-label="Unidad del tiempo calculado" value={tResU} onChange={(e) => setTResU(e.target.value as UnidadTiempo | "auto")}
                        className="ml-auto rounded-md border border-input bg-surface px-2 py-1 text-xs">
                        <option value="auto">Unidad automática</option>
                        {UNIDADES_TIEMPO.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                      </select>
                    ) : null}
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
                  <Info className="h-4 w-4 shrink-0" /> {error}
                </div>
              )}

              <h3 className="mb-1 mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Detalles del cálculo</h3>
              <dl>
                <Dato label="Radioisótopo" valor={nombreIso} />
                <Dato label="Vida media" valor={tMediaH ? `${fmt(numOrNull(tMedia))} ${lblT(tMediaU)}` : "—"} />
                <Dato label="Tiempo transcurrido" valor={ok ? fmtTiempo(ok.tH) : "—"} />
                <Dato label="Número de vidas medias" valor={ok ? fmt(ok.vidasMedias) : "—"} />
                <Dato label="Factor de decaimiento" valor={ok ? fmt(ok.factor, 5) : "—"} detalle={ok ? `${fmt(ok.factor * 100, 4)} % de la actividad inicial` : undefined} />
                {ok && modo !== "final" ? <Dato label="Actividad final (A)" valor={`${fmt(convertirActividad(ok.a, a0U, aU))} ${labelAct(aU)}`} /> : null}
                {ok && modo !== "inicial" ? <Dato label="Actividad inicial (A₀)" valor={`${fmt(ok.a0)} ${labelAct(a0U)}`} /> : null}
              </dl>
            </div>
          </Seccion>
          {ok ? <CurvaCalculo a0={ok.a0} tMediaH={ok.tMediaH} tH={ok.tH} unidad={labelAct(a0U)} /> : null}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Fórmula utilizada">
          <div className="space-y-2 rounded-md bg-muted/60 px-4 py-3 font-mono text-sm">
            <p>A = A₀ × e<sup>−λt</sup></p>
            <p>A = A₀ × (½)<sup>t/T½</sup></p>
          </div>
          <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
            <li><b className="text-foreground">A</b>: actividad final</li>
            <li><b className="text-foreground">A₀</b>: actividad inicial</li>
            <li><b className="text-foreground">λ</b>: constante de decaimiento = ln(2) / T½</li>
            <li><b className="text-foreground">t</b>: tiempo transcurrido</li>
            <li><b className="text-foreground">T½</b>: vida media del radioisótopo</li>
          </ul>
        </Seccion>
        <ConversorUnidades />
      </div>

      <TablaReferencia />

      <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span><b>Aviso:</b> esta calculadora es una herramienta de referencia. Los valores deben ser verificados por profesionales calificados antes de su uso clínico.</span>
      </p>
    </div>
  );
}

function CurvaCalculo({ a0, tMediaH, tH, unidad }: { a0: number; tMediaH: number; tH: number; unidad: string }) {
  const fin = Math.max(Math.abs(tH) * 1.3, tMediaH * 2);
  const inicio = Math.min(0, tH * 1.1);
  const u = unidadLegible(fin);
  const datos = Array.from({ length: 81 }, (_, i) => {
    const h = inicio + ((fin - inicio) * i) / 80;
    return { x: desdeHoras(h, u), a: a0 * Math.exp((-Math.LN2 / tMediaH) * h) };
  });
  const lblU = { s: "s", min: "min", h: "h", d: "días", a: "años" }[u];
  const aT = a0 * Math.exp((-Math.LN2 / tMediaH) * tH);
  // Marcas "redondas" del eje X (1, 2 o 5 × 10ⁿ).
  const x0 = desdeHoras(inicio, u), x1 = desdeHoras(fin, u);
  const crudo = (x1 - x0) / 6, mag = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= crudo) ?? crudo;
  const ticks: number[] = [];
  for (let v = Math.ceil(x0 / paso) * paso; v <= x1 + 1e-9; v += paso) ticks.push(Number(v.toPrecision(10)));
  return (
    <Seccion titulo="Curva de decaimiento" descripcion={`Actividad (${unidad}) en función del tiempo (${lblU}); el punto marca el resultado.`}>
      <div className="h-56">
        <ResponsiveContainer>
          <LineChart data={datos} margin={{ top: 22, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid stroke={COLOR.grilla} vertical={false} />
            <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} ticks={ticks} tick={{ fontSize: 11, fill: COLOR.eje }} tickFormatter={(v) => fmt(v, 3)} axisLine={{ stroke: COLOR.grilla }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: COLOR.eje }} tickFormatter={(v) => fmt(v, 3)} width={56} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ stroke: COLOR.eje, strokeWidth: 1 }} content={({ active, payload }) => active && payload?.length ? (
              <CajaTooltip titulo={`t = ${fmt(payload[0]!.payload.x)} ${lblU}`} filas={[{ color: COLOR.medida, label: "Actividad", valor: `${fmt(payload[0]!.payload.a)} ${unidad}` }]} />
            ) : null} />
            <ReferenceLine x={desdeHoras(tMediaH, u)} stroke={COLOR.eje} strokeDasharray="3 3" label={{ value: "T½", position: "top", fontSize: 11, fill: COLOR.eje }} />
            <Line dataKey="a" stroke={COLOR.medida} strokeWidth={2} dot={false} isAnimationActive={false} />
            <ReferenceDot x={desdeHoras(tH, u)} y={aT} r={5} fill={COLOR.medida} stroke="#fff" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Seccion>
  );
}

function ConversorUnidades() {
  const [v, setV] = React.useState("");
  const [de, setDe] = React.useState<UnidadActividad>("MBq");
  const [a, setA] = React.useState<UnidadActividad>("GBq");
  const n = numOrNull(v);
  const r = n == null ? null : convertirActividad(n, de, a);
  const ops = UNIDADES_ACTIVIDAD.map((u) => ({ id: u.id, label: u.label }));
  return (
    <Seccion titulo="Conversor de unidades de actividad" descripcion="1 Ci = 37 GBq · 1 mCi = 37 MBq · 1 µCi = 37 kBq">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-2">
          <input className={inputCls} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="Valor" aria-label="Valor a convertir" />
          <SelectUnidad etiqueta="Unidad de origen" valor={de} onChange={setDe} opciones={ops} />
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
        <div className="flex flex-1 gap-2">
          <output className="flex w-full items-center rounded-md border border-dashed border-border bg-muted/50 px-3 py-2 text-sm font-semibold tabular-nums" aria-label="Resultado de la conversión">{r == null ? "—" : fmt(r, 6)}</output>
          <SelectUnidad etiqueta="Unidad de destino" valor={a} onChange={setA} opciones={ops} />
        </div>
      </div>
    </Seccion>
  );
}

function TablaReferencia() {
  return (
    <Seccion titulo="Tabla de referencia de radioisótopos" accion={<FlaskConical className="h-4 w-4 text-accent" aria-hidden />}>
      <div className="-mx-5 -my-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-5 py-2.5 font-semibold">Radioisótopo</th>
              <th className="px-3 py-2.5 font-semibold">Símbolo</th>
              <th className="px-3 py-2.5 text-right font-semibold">Vida media</th>
              <th className="px-3 py-2.5 font-semibold">Tipo de emisión</th>
              <th className="px-5 py-2.5 font-semibold">Aplicación principal</th>
            </tr>
          </thead>
          <tbody>
            {ISOTOPOS.map((i) => (
              <tr key={i.id} className="border-b border-border/70 last:border-0 hover:bg-muted/40">
                <td className="px-5 py-2.5 font-medium">{i.nombre}</td>
                <td className="px-3 py-2.5 font-mono text-xs">{i.simbolo}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{i.tMedia.toLocaleString("es-CL", { maximumFractionDigits: 4 })} {UNIDADES_TIEMPO.find((u) => u.id === i.unidad)?.label.toLowerCase()}</td>
                <td className="px-3 py-2.5">{i.emision}</td>
                <td className="px-5 py-2.5 text-muted-foreground">{i.aplicacion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Seccion>
  );
}
