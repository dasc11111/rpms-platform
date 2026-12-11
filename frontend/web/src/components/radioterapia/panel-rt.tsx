"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertOctagon, AlertTriangle, ArrowRight, CheckCircle2, Info, ShieldCheck, Activity, FileCheck2,
  Users, Gauge, Boxes, Siren, Wrench, RefreshCw,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { PanelRT, AlertaRT } from "@/lib/rt-panel";
import { FRECUENCIAS } from "@/lib/rt-qc";
import { Esqueleto } from "./rt-contexto";
import { HOSPITAL_RT } from "@/lib/rt-hospital";

type Veredicto = "ok" | "atencion" | "critico" | "sin_datos";
const VER: Record<Veredicto, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  ok: { label: "En orden", cls: "bg-success/10 text-success border-success/30", icon: CheckCircle2 },
  atencion: { label: "Requiere atención", cls: "bg-warning/10 text-warning border-warning/30", icon: AlertTriangle },
  critico: { label: "Crítico", cls: "bg-danger/10 text-danger border-danger/30", icon: AlertOctagon },
  sin_datos: { label: "Sin datos", cls: "bg-muted text-muted-foreground border-border", icon: Info },
};

const fecha = (s: string | null | undefined) => (s ? s.split("-").reverse().join("-") : "—");

function veredicto(alertas: AlertaRT[], areas: string[], hayDatos: boolean): Veredicto {
  const a = alertas.filter((x) => areas.includes(x.area));
  if (a.some((x) => x.nivel === "critica")) return "critico";
  if (a.some((x) => x.nivel === "media")) return "atencion";
  return hayDatos ? "ok" : "sin_datos";
}

export function PanelRadioterapia() {
  const [p, setP] = useState<PanelRT | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = () => {
    setCargando(true); setError(null);
    fetch("/api/radioterapia/panel").then((r) => r.json()).then((d) => {
      if (d.ok) setP(d.panel); else setError(d.error || "No se pudo cargar el panel.");
    }).catch(() => setError("No se pudo conectar con el servidor.")).finally(() => setCargando(false));
  };
  useEffect(cargar, []);

  if (cargando && !p) return <div className="mx-auto max-w-[1400px] px-4 py-4 md:px-6"><Esqueleto /></div>;
  if (error || !p) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 py-6 md:px-6">
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {error} <button onClick={cargar} className="ml-2 underline">Reintentar</button>
        </div>
      </div>
    );
  }

  const v1 = veredicto(p.alertas, ["Equipo", "Control de calidad", "Instrumentos"], !!p.cc && p.cc.registros30 > 0);
  const v2 = veredicto(p.alertas, ["Regulatorio", "Capacitación"], !!p.autorizaciones?.length);
  const v3 = veredicto(p.alertas, ["Seguridad", "Protección radiológica", "Dosimetría"], !!p.seguridad?.dispositivos || !!p.levantamientos?.ultimo);
  const v4 = veredicto(p.alertas, ["Eventos", "CAPA", "Riesgos", "Emergencias"], !!p.eventos);
  const sinServicio = p.unidades === 0 && p.instalaciones === 0;
  const autVig = (p.autorizaciones ?? []).filter((a) => a.dias === null || a.dias >= 0).length;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Panel de Radioterapia</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            {sinServicio
              ? `${HOSPITAL_RT.nombre}: el hospital aún no tiene un servicio de radioterapia propio. Esta vista muestra qué preparar para cuando se habilite.`
              : "Estado del acelerador, del programa de garantía de calidad y de la protección radiológica del servicio, en una sola vista."}{" "}
            Datos al {fecha(p.hoy)}; se calculan a partir de los registros del módulo y de Trabajadores, Dosimetría, Instrumentos, Blindaje y Emergencias.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {p.linac ? (
            <span className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground">
              <span className="font-medium">{p.linac.nombre}</span>
              {p.linac.sala ? <span className="text-muted-foreground"> · {p.linac.sala}</span> : null}
              <span className={"ml-2 rounded px-1.5 py-0.5 text-xs font-medium " + (p.linac.estado === "activo" ? "bg-success/10 text-success" : "bg-danger/10 text-danger")}>
                {p.linac.estado === "activo" ? "Operativo" : p.linac.estado.replace(/_/g, " ")}
              </span>
            </span>
          ) : null}
          <button onClick={cargar} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground hover:bg-muted" aria-label="Actualizar">
            <RefreshCw className={"h-4 w-4 " + (cargando ? "animate-spin" : "")} /> Actualizar
          </button>
        </div>
      </div>

      {sinServicio ? <Preparacion p={p} /> : (<>
      {/* Qué hacer ahora */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-semibold text-foreground">Qué hacer ahora</h2>
          <span className="text-xs text-muted-foreground">{p.alertas.length ? `${p.alertas.length} pendiente(s), lo crítico primero` : "Sin pendientes"}</span>
        </div>
        {p.alertas.length ? (
          <ul className="divide-y divide-border">
            {p.alertas.slice(0, 8).map((a, i) => {
              const Icon = a.nivel === "critica" ? AlertOctagon : a.nivel === "media" ? AlertTriangle : Info;
              const cls = a.nivel === "critica" ? "text-danger" : a.nivel === "media" ? "text-warning" : "text-info";
              return (
                <li key={i}>
                  <Link href={a.href} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50">
                    <Icon className={"h-4 w-4 shrink-0 " + cls} />
                    <span className="w-36 shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">{a.area}</span>
                    <span className="flex-1 text-foreground">{a.texto}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="flex items-center gap-2 px-4 py-3 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> Todo al día según los registros.</p>
        )}
      </section>

      {/* Cuatro preguntas */}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Pregunta icon={Activity} titulo="¿Apto para tratar hoy?" v={v1} href="/linac/qc" accion="Abrir control de calidad"
          datos={[
            ["Controles TG‑142 al día", p.cc ? `${p.cc.alDia} de ${p.cc.total}` : "—"],
            ["Fuera de tolerancia (30 d)", p.cc ? String(p.cc.fuera30) : "—"],
            ["Último CC", fecha(p.cc?.ultima)],
          ]} />
        <Pregunta icon={FileCheck2} titulo="¿Vigente lo regulatorio?" v={v2} href="/linac/authorizations" accion="Ver autorizaciones"
          datos={[
            ["Autorizaciones vigentes", p.autorizaciones ? `${autVig} de ${p.autorizaciones.length}` : "—"],
            ["Próximo vencimiento", proximoVenc(p)],
            ["Capacitaciones vencidas", p.capacitacion ? String(p.capacitacion.vencidas) : "—"],
          ]} />
        <Pregunta icon={ShieldCheck} titulo="¿Protección radiológica controlada?" v={v3} href="/radioterapia/proteccion" accion="Ver protección radiológica"
          datos={[
            ["Dispositivos no conformes", p.seguridad ? `${p.seguridad.noConformes} de ${p.seguridad.dispositivos}` : "—"],
            ["Último levantamiento", fecha(p.levantamientos?.ultimo)],
            ["Dosis máx. POE (12 m)", p.personal?.maxAnual != null ? `${p.personal.maxAnual.toFixed(2)} mSv` : "Sin lecturas"],
          ]} />
        <Pregunta icon={Siren} titulo="¿Eventos y acciones abiertos?" v={v4} href="/radioterapia/incidentes" accion="Ver eventos"
          datos={[
            ["Incidentes abiertos", p.eventos ? String(p.eventos.incidentesAbiertos) : "—"],
            ["Cuasi incidentes (12 m)", p.eventos ? String(p.eventos.cuasi12) : "—"],
            ["CAPA abiertas / vencidas", p.eventos ? `${p.eventos.capaAbiertas} / ${p.eventos.capaVencidas}` : "—"],
          ]} />
      </div>

      {/* Plan TG-142 + tendencia */}
      <div className="grid gap-3 xl:grid-cols-5">
        <section className="rounded-lg border border-border bg-surface p-4 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Programa de CC (AAPM TG‑142)</h2>
            <Link href="/linac/qc" className="text-xs font-medium text-accent hover:underline">Registrar</Link>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Controles mínimos recomendados al día, por frecuencia.</p>
          {p.cc ? (
            <ul className="mt-3 space-y-2.5">
              {FRECUENCIAS.filter((f) => p.cc!.plan.some((x) => x.prueba.frecuencia === f.value)).map((f) => {
                const g = p.cc!.plan.filter((x) => x.prueba.frecuencia === f.value);
                const ok = g.filter((x) => x.estado === "al_dia" || x.estado === "vence_pronto").length;
                const venc = g.filter((x) => x.estado === "vencida").length;
                const pct = Math.round((ok / g.length) * 100);
                return (
                  <li key={f.value}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">{f.label}</span>
                      <span className="tabular-nums text-muted-foreground">{ok}/{g.length} al día{venc ? ` · ${venc} vencido(s)` : ""}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${f.label}: ${pct}% al día`}>
                      <div className={"h-full rounded-full " + (pct === 100 ? "bg-success" : venc ? "bg-danger" : "bg-warning")} style={{ width: `${Math.max(pct, 2)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 text-sm text-muted-foreground">Registre el acelerador para ver el programa.</p>}
        </section>
        <section className="rounded-lg border border-border bg-surface p-4 xl:col-span-3">
          <h2 className="text-sm font-semibold text-foreground">Resultados de CC por semana</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Últimas 12 semanas, clasificados con la tolerancia de cada prueba.</p>
          {p.cc && p.cc.serie.some((s) => s.verde + s.amarillo + s.rojo > 0) ? (
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.cc.serie} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="semana" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip contentStyle={{ fontSize: 12 }} />
                  <Bar isAnimationActive={false} dataKey="verde" name="Dentro de tolerancia" stackId="a" fill="hsl(var(--success))" />
                  <Bar isAnimationActive={false} dataKey="amarillo" name="Acción programada" stackId="a" fill="hsl(var(--warning))" />
                  <Bar isAnimationActive={false} dataKey="rojo" name="Acción inmediata" stackId="a" fill="hsl(var(--danger))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="mt-6 text-center text-sm text-muted-foreground">Sin mediciones en las últimas 12 semanas.</p>}
        </section>
      </div>

      </>)}

      {/* Interconexión */}
      <section>
        <h2 className="text-sm font-semibold text-foreground">Datos de otros módulos del sistema</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">No se vuelven a ingresar aquí: se leen de donde ya están registrados.</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Enlace icon={Users} titulo="Personal y dosimetría" href="/radioterapia/personal"
            valor={p.personal ? `${p.personal.poe} POE` : "—"} detalle={p.personal?.trimestre ? `Última lectura ${p.personal.trimestre}` : "Sin lecturas de radioterapia en Dosimetría"} />
          <Enlace icon={Gauge} titulo="Instrumentos y calibraciones" href="/linac/instrument-validation"
            valor={p.instrumentos ? `${p.instrumentos.total} equipos` : "—"} detalle={p.instrumentos ? `${p.instrumentos.vencidos} vencido(s) · ${p.instrumentos.porVencer60} por vencer` : "Sin instrumentos asociados"} />
          <Enlace icon={Boxes} titulo="Diseño de blindaje del búnker" href="/blindaje"
            valor={p.blindaje ? `${p.blindaje.disenos} diseño(s)` : "—"} detalle={p.blindaje?.ultimo ? `Actualizado ${fecha(p.blindaje.ultimo)}` : "NCRP 151 en el módulo Blindaje"} />
          <Enlace icon={Siren} titulo="Simulacros de emergencia" href="/emergency-drills"
            valor={p.simulacro?.ultimo ? fecha(p.simulacro.ultimo) : "Sin registro"} detalle={p.simulacro?.dias != null ? `Hace ${p.simulacro.dias} días` : "Plan de emergencia del hospital"} />
        </div>
      </section>

      {!sinServicio && (<>
      {/* Ciclo de vida */}
      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-foreground">Ciclo de vida del acelerador</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Cada etapa alimenta la siguiente: la línea base aprobada es la referencia contra la que se comparan todos los controles.</p>
        <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { n: 1, t: "Aceptación", d: "Verificar especificaciones del contrato con el fabricante.", h: "/linac/acceptance" },
            { n: 2, t: "Comisionamiento", d: "Medir los datos de haz que usará el TPS (TG‑106).", h: "/linac/commissioning" },
            { n: 3, t: "Línea base", d: "Aprobar los valores de referencia oficiales.", h: "/linac/baseline" },
            { n: 4, t: "Control de calidad", d: "Diario, mensual y anual contra la línea base (TG‑142).", h: "/linac/qc" },
            { n: 5, t: "Mantención", d: "Toda intervención exige verificar antes de volver a tratar.", h: "/linac/maintenance" },
          ].map((e) => (
            <li key={e.n}>
              <Link href={e.h} className="flex h-full gap-3 rounded-md border border-border p-3 hover:border-accent/50 hover:bg-accent/5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{e.n}</span>
                <span>
                  <span className="block text-sm font-medium text-foreground">{e.t}</span>
                  <span className="block text-xs text-muted-foreground">{e.d}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        {p.mantencion ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Wrench className="h-3.5 w-3.5" /> Última mantención {fecha(p.mantencion.ultima)} · próxima {fecha(p.mantencion.proxima)} ·
            {" "}{p.mantencion.correctivas12} correctiva(s) y {p.mantencion.detencionH12} h detenido en 12 meses.
          </p>
        ) : null}
      </section>
      </>)}
    </div>
  );
}

function proximoVenc(p: PanelRT): string {
  const v = (p.autorizaciones ?? []).filter((a) => a.vence).sort((a, b) => String(a.vence).localeCompare(String(b.vence)));
  const f = v.find((a) => (a.dias ?? 0) >= 0) ?? v[v.length - 1];
  if (!f) return "—";
  return f.dias! < 0 ? `Vencida ${fecha(f.vence)}` : `${fecha(f.vence)} (${f.dias} d)`;
}

function Pregunta({ icon: Icon, titulo, v, datos, href, accion }: {
  icon: typeof Activity; titulo: string; v: Veredicto; datos: [string, string][]; href: string; accion: string;
}) {
  const ver = VER[v];
  const VIcon = ver.icon;
  return (
    <section className="flex flex-col rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-accent" />
        <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
      </div>
      <span className={"mt-2 inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium " + ver.cls}>
        <VIcon className="h-3.5 w-3.5" /> {ver.label}
      </span>
      <dl className="mt-3 space-y-1.5 text-sm">
        {datos.map(([k, val]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="whitespace-nowrap text-right font-medium tabular-nums text-foreground">{val}</dd>
          </div>
        ))}
      </dl>
      <Link href={href} className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-medium text-accent hover:underline">
        {accion} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

function Enlace({ icon: Icon, titulo, valor, detalle, href }: { icon: typeof Users; titulo: string; valor: string; detalle: string; href: string }) {
  return (
    <Link href={href} className="group rounded-lg border border-border bg-surface p-3 hover:border-accent/50">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Icon className="h-4 w-4 text-accent" /> {titulo}</div>
      <p className="mt-1 text-lg font-semibold text-foreground">{valor}</p>
      <p className="text-xs text-muted-foreground">{detalle}</p>
    </Link>
  );
}

function Preparacion({ p }: { p: PanelRT }) {
  const pasos: { t: string; d: string; h: string; hecho: boolean; ref: string }[] = [
    { t: "Diseño de blindaje del búnker", d: "Calcular barreras primarias, secundarias, laberinto y puerta con la carga de trabajo prevista.", h: "/blindaje", hecho: (p.blindaje?.disenos ?? 0) > 0, ref: "NCRP 151 · IAEA SRS 47" },
    { t: "Autorización de construcción y operación", d: "Instalación de 1ª categoría: la otorga la CCHEN. Registre la resolución en Equipos › CCHEN.", h: "/equipment", hecho: false, ref: "DS 133/1984 · DS 3/1985" },
    { t: "Registrar la instalación y el acelerador", d: "Ficha de la instalación (búnkeres, responsable de PR) y del equipo (marca, modelo, serie, energías).", h: "/linac", hecho: p.instalaciones > 0 || p.unidades > 0, ref: "IAEA SSG‑46" },
    { t: "Personal ocupacionalmente expuesto", d: "Asignar el servicio Radioterapia a cada trabajador en Trabajadores: su dosimetría y capacitación aparecen solas aquí.", h: "/radioterapia/personal", hecho: (p.personal?.poe ?? 0) > 0, ref: "DS 3/1985 · GSR Part 3" },
    { t: "Aceptación, comisionamiento y línea base", d: "Pruebas del contrato, datos de haz para el TPS y valores de referencia aprobados.", h: "/linac/acceptance", hecho: false, ref: "AAPM TG‑106 · MPPG 8.b" },
    { t: "Programa de control de calidad", d: "Plan TG‑142 ya cargado (diario, semanal, mensual, anual) con tolerancias y evaluación automática.", h: "/linac/qc", hecho: false, ref: "AAPM TG‑142 · TG‑198" },
  ];
  return (
    <>
      <section className="rounded-lg border border-info/30 bg-info/5 p-4">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" />
          <div className="text-sm text-foreground">
            <p className="font-medium">{HOSPITAL_RT.nombre} · {HOSPITAL_RT.direccion}</p>
            <p className="mt-1 text-muted-foreground">{HOSPITAL_RT.situacion}</p>
            <p className="mt-1 text-muted-foreground">No hay registros de radioterapia en el sistema: no se muestran indicadores para no presentar datos que no existen. Siga los pasos de abajo cuando el proyecto avance; cada paso se marca solo a partir de lo que registre.</p>
          </div>
        </div>
      </section>
      <section className="rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-semibold text-foreground">Ruta para habilitar el servicio</h2>
          <p className="text-xs text-muted-foreground">Orden recomendado. El blindaje y la autorización van antes de instalar el equipo.</p>
        </div>
        <ol className="divide-y divide-border">
          {pasos.map((x, i) => (
            <li key={i}>
              <Link href={x.h} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50">
                <span className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold " + (x.hecho ? "bg-success text-white" : "bg-muted text-foreground")}>
                  {x.hecho ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-medium text-foreground">{x.t}</span>
                  <span className="block text-xs text-muted-foreground">{x.d}</span>
                </span>
                <span className="hidden shrink-0 text-xs text-muted-foreground md:block">{x.ref}</span>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
