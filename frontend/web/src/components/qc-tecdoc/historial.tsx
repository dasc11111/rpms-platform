"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { ChevronDown, ChevronRight, Download, FileDown, Trash2 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";
import {
  PRUEBAS, prueba as buscarPrueba, pruebasDeTipo, toleranciasEfectivas, referenciaA, ESTADOS, fmt,
  type Estado, type EquipoQC, type Prueba,
} from "@/lib/qc-tecdoc";
import type { RegistroQC } from "@/lib/qc-tecdoc-db";
import { useDatosQC, ChipEstado, fechaCl, Cargando, ErrorCarga, Seccion } from "./comun";
import { PdfConVistaPrevia } from "./pdf-vista-previa";
import { inputCls } from "@/components/residuos/residuos-formularios";

export function HistorialQC() {
  const sp = useSearchParams();
  const router = useRouter();
  const equipo = sp.get("equipo") ?? "";
  const codigo = sp.get("prueba") ?? "";
  const estado = sp.get("estado") ?? "";
  const desde = sp.get("desde") ?? "";
  const params = new URLSearchParams();
  if (equipo) params.set("equipo", equipo);
  if (codigo) params.set("prueba", codigo);
  if (desde) params.set("desde", desde);
  const { datos, error, cargando, cargar } = useDatosQC(params.toString());

  const filtrar = (k: string, v: string) => {
    const u = new URLSearchParams(sp.toString());
    if (v) u.set(k, v); else u.delete(k);
    if (k === "equipo") u.delete("prueba");
    router.replace(`/quality-control/historial${u.toString() ? "?" + u : ""}`);
  };

  if (!datos && cargando) return <Cargando />;
  if (error || !datos) return <ErrorCarga error={error ?? "Sin datos"} reintentar={cargar} />;

  const eq = datos.equipos.find((e) => String(e.id) === equipo) ?? null;
  const pruebas = eq ? pruebasDeTipo(eq.tipo).filter((p) => !p.externo) : PRUEBAS.filter((p) => !p.externo);
  const p = codigo ? buscarPrueba(codigo) : null;
  const regs = datos.registros.filter((r) => !estado || r.estado === estado);
  const hayFiltros = equipo || codigo || estado || desde;

  function csv() {
    const filas = [["Fecha", "Hora", "Equipo", "Prueba", "Sección TECDOC", "Resultado", "Valor", "Unidad", "Detalle", "Observaciones", "Acción", "Operador"]];
    for (const r of regs) {
      const pr = buscarPrueba(r.prueba), e = datos!.equipos.find((x) => x.id === r.equipo_id);
      filas.push([r.fecha, r.hora ?? "", e?.nombre ?? "", pr?.nombre ?? r.prueba, pr?.seccion ?? "", ESTADOS[r.estado].label,
        r.resultado?.principal?.valor != null ? String(r.resultado.principal.valor) : "", r.resultado?.principal?.unidad ?? "",
        (r.resultado?.chequeos ?? []).map((c) => `${c.label}: ${c.detalle}`).join(" | "), r.observaciones ?? "", r.accion ?? "", r.operador ?? ""]);
    }
    const txt = "﻿" + filas.map((f) => f.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
    a.download = `control-calidad-tecdoc602-${datos!.hoy}.csv`;
    a.click();
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Historial y tendencias</h1>
          <p className="mt-1 text-sm text-muted-foreground">Elige un equipo y una prueba para ver la tendencia contra su tolerancia y línea base.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={csv} disabled={!regs.length} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"><Download className="h-4 w-4" />Exportar CSV</button>
          <button onClick={() => import("@/lib/qc-tecdoc-pdf").then((m) => m.informePeriodo({ registros: regs, equipos: datos!.equipos, filtros: { equipo: eq?.nombre ?? null, prueba: p?.nombre ?? null, desde: desde || null }, hoy: datos!.hoy }))}
            disabled={!regs.length} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><FileDown className="h-4 w-4" />Informe PDF</button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-3">
        <Filtro label="Equipo">
          <select value={equipo} onChange={(e) => filtrar("equipo", e.target.value)} className={inputCls}>
            <option value="">Todos</option>
            {datos.equipos.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </Filtro>
        <Filtro label="Prueba">
          <select value={codigo} onChange={(e) => filtrar("prueba", e.target.value)} className={inputCls}>
            <option value="">Todas</option>
            {pruebas.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}</option>)}
          </select>
        </Filtro>
        <Filtro label="Resultado">
          <select value={estado} onChange={(e) => filtrar("estado", e.target.value)} className={inputCls}>
            <option value="">Todos</option>
            {(Object.keys(ESTADOS) as Estado[]).map((k) => <option key={k} value={k}>{ESTADOS[k].label}</option>)}
          </select>
        </Filtro>
        <Filtro label="Desde"><input type="date" value={desde} onChange={(e) => filtrar("desde", e.target.value)} className={inputCls} /></Filtro>
        {hayFiltros ? <button onClick={() => router.replace("/quality-control/historial")} className="mb-0.5 rounded-md px-3 py-2 text-sm text-primary hover:bg-muted">Limpiar filtros</button> : null}
        <span className="mb-2 ml-auto text-xs text-muted-foreground">{regs.length} registro(s)</span>
      </div>

      {eq && p ? <Tendencia eq={eq} p={p} regs={regs} /> : (
        <p className="rounded-lg border border-dashed border-border bg-surface px-4 py-3 text-sm text-muted-foreground">Para ver el gráfico de tendencia, filtra por un equipo y una prueba.</p>
      )}

      <Seccion titulo="Registros">
        {regs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="w-8" />
                  <th className="px-2 py-2 font-medium">Fecha</th>
                  <th className="px-2 py-2 font-medium">Equipo</th>
                  <th className="px-2 py-2 font-medium">Prueba</th>
                  <th className="px-2 py-2 text-right font-medium">Valor</th>
                  <th className="px-2 py-2 font-medium">Resultado</th>
                  <th className="px-2 py-2 font-medium">Realizado por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {regs.map((r) => <Fila key={r.id} r={r} eq={datos.equipos.find((e) => e.id === r.equipo_id) ?? null} onCambio={cargar} />)}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            {hayFiltros ? "Ningún registro coincide con los filtros." : "Aún no hay controles registrados."}
            <div className="mt-2"><Link href="/quality-control/registrar" className="font-medium text-primary hover:underline">Registrar un control</Link></div>
          </div>
        )}
      </Seccion>
    </div>
  );
}

function Filtro({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-44 text-xs"><span className="mb-1 block font-medium text-muted-foreground">{label}</span>{children}</label>;
}

function Tendencia({ eq, p, regs }: { eq: EquipoQC; p: Prueba; regs: RegistroQC[] }) {
  const puntos = regs.filter((r) => r.valor_principal != null).slice().reverse()
    .map((r) => ({ fecha: fechaCl(r.fecha).slice(0, 5) + "-" + r.fecha.slice(2, 4), valor: r.valor_principal, estado: r.estado }));
  const tol = toleranciasEfectivas(p, eq);
  const unidad = regs.find((r) => r.resultado?.principal)?.resultado?.principal?.unidad ?? "";
  const label = regs.find((r) => r.resultado?.principal)?.resultado?.principal?.label ?? "Valor";
  const lineas: { y: number; label: string; color: string }[] = [];
  for (const [k, t] of Object.entries(p.tolerancias)) {
    if (t.unidad !== unidad) continue;
    const v = tol[k];
    if (v == null) continue;
    lineas.push({ y: v, label: `${t.label} ${v} ${t.unidad}`, color: "hsl(var(--danger))" });
    if (["desvio", "hu"].includes(k)) lineas.push({ y: -v, label: `−${v} ${t.unidad}`, color: "hsl(var(--danger))" });
  }
  if (p.lineaBase) {
    const r = referenciaA(eq, p.lineaBase.ref, new Date().toISOString().slice(0, 10));
    if (r) lineas.push({ y: r.valor, label: `Línea base ${fmt(r.valor, 2)}`, color: "hsl(var(--primary))" });
  }
  const color: Record<Estado, string> = { cumple: "#15803d", advertencia: "#d97706", no_cumple: "#dc2626", incompleto: "#94a3b8" };
  return (
    <Seccion titulo={`Tendencia: ${p.nombre} · ${eq.nombre}`} extra={<span className="text-xs text-muted-foreground">{label}{unidad ? ` (${unidad})` : ""}</span>}>
      {puntos.length >= 2 ? (
        <div className="h-72 px-2 py-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={puntos} margin={{ top: 10, right: 24, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={56} domain={["auto", "auto"]} tickFormatter={(v: number) => fmt(v, Math.abs(v) < 10 ? 2 : 0)} />
              <Tooltip formatter={(v: number) => [`${fmt(v, 3)} ${unidad}`, label]} />
              {lineas.map((l, i) => <ReferenceLine key={i} y={l.y} stroke={l.color} strokeDasharray="5 4" label={{ value: l.label, fontSize: 10, position: "insideTopRight", fill: l.color }} />)}
              <Line type="monotone" dataKey="valor" stroke="hsl(var(--primary))" strokeWidth={2}
                dot={(d: { cx: number; cy: number; payload: { estado: Estado }; index: number }) => <circle key={d.index} cx={d.cx} cy={d.cy} r={4} fill={color[d.payload.estado]} stroke="#fff" strokeWidth={1.5} />} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="px-4 py-4 text-sm text-muted-foreground">Se necesitan al menos 2 registros con valor numérico para dibujar la tendencia.</p>}
    </Seccion>
  );
}

function Fila({ r, eq, onCambio }: { r: RegistroQC; eq: EquipoQC | null; onCambio: () => void }) {
  const [abierta, setAbierta] = React.useState(false);
  const p = buscarPrueba(r.prueba);
  async function anular() {
    const motivo = window.prompt("Motivo para anular este registro (queda en el historial):");
    if (!motivo) return;
    const res = await fetch(`/api/qc-tecdoc/registros/${r.id}?motivo=${encodeURIComponent(motivo)}`, { method: "DELETE" });
    if (res.ok) onCambio();
  }
  return (
    <>
      <tr className="cursor-pointer hover:bg-muted/30" onClick={() => setAbierta(!abierta)}>
        <td className="pl-3 text-muted-foreground">{abierta ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
        <td className="px-2 py-2 tabular-nums">{fechaCl(r.fecha)}{r.hora ? <span className="ml-1 text-xs text-muted-foreground">{r.hora}</span> : null}</td>
        <td className="px-2 py-2">{eq?.nombre ?? "—"}</td>
        <td className="px-2 py-2">{p?.nombre ?? r.prueba}</td>
        <td className="px-2 py-2 text-right tabular-nums">{r.resultado?.principal?.valor != null ? `${fmt(r.resultado.principal.valor, 2)} ${r.resultado.principal.unidad}` : "—"}</td>
        <td className="px-2 py-2"><ChipEstado estado={r.estado} /></td>
        <td className="px-2 py-2 text-xs text-muted-foreground">{r.operador ?? "—"}</td>
      </tr>
      {abierta ? (
        <tr className="bg-muted/20">
          <td />
          <td colSpan={6} className="px-2 py-3">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 text-sm">
                <ul className="space-y-1">
                  {(r.resultado?.chequeos ?? []).map((c, i) => <li key={i} className="flex gap-2"><span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", ESTADOS[c.estado].punto)} /><span><span className="font-medium">{c.label}:</span> {c.detalle}</span></li>)}
                </ul>
                {r.resultado?.derivados?.length ? (
                  <p className="text-xs text-muted-foreground">{r.resultado.derivados.map((d) => `${d.label} ${fmt(d.valor, d.dec ?? 2)} ${d.unidad}`).join(" · ")}</p>
                ) : null}
                {r.observaciones ? <p className="whitespace-pre-line text-xs"><span className="font-medium">Observaciones:</span> {r.observaciones}</p> : null}
                {r.accion ? <p className="text-xs"><span className="font-medium">Acción correctiva:</span> {r.accion}</p> : null}
                <div className="flex gap-2 pt-1">
                  <button onClick={(e) => { e.stopPropagation(); import("@/lib/qc-tecdoc-pdf").then((m) => m.informeRegistro(r, eq)); }} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs hover:bg-muted"><FileDown className="h-3.5 w-3.5" />Informe PDF</button>
                  <button onClick={(e) => { e.stopPropagation(); anular(); }} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-danger hover:bg-danger-subtle"><Trash2 className="h-3.5 w-3.5" />Anular</button>
                </div>
              </div>
              <div onClick={(e) => e.stopPropagation()}>
                <PdfConVistaPrevia module="qc-tecdoc" ownerType="registro" ownerId={String(r.id)} titulo="Evidencia PDF" vacio="Sin evidencia adjunta." alto="45vh" />
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
