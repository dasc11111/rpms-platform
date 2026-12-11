"use client";

import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  AlertOctagon, AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, Gauge, Plus, RefreshCw, Sun, ExternalLink,
} from "lucide-react";
import {
  programaEquipo, cumplimiento, tipoEquipo, FRECUENCIAS, APTITUD, TIPOS_EQUIPO, prueba as buscarPrueba, fmt,
  type FilaPrograma, type EquipoQC, type Aptitud,
} from "@/lib/qc-tecdoc";
import { useDatosQC, ChipEstado, ChipPlazo, ChipAptitud, fechaCl, Cargando, ErrorCarga, Seccion } from "./comun";

const hrefRegistrar = (eq: EquipoQC, f: FilaPrograma) =>
  f.prueba.externo ? f.prueba.externo.href : `/quality-control/registrar?equipo=${eq.id}&prueba=${f.prueba.codigo}`;

export function PanelQC() {
  const { datos, error, cargando, cargar } = useDatosQC("limite=12");
  if (!datos && cargando) return <Cargando />;
  if (error || !datos) return <ErrorCarga error={error ?? "Sin datos"} reintentar={cargar} />;

  const { hoy, equipos, ultimos, registros } = datos;
  const prog = equipos.map((e) => ({ e, ...programaEquipo(e, ultimos[e.id] ?? [], hoy) }));
  const enServicio = prog.filter((p) => p.e.estado === "en_servicio");
  const diarias = enServicio.flatMap((p) => p.filas.filter((f) => f.frecuencia === "diaria").map((f) => ({ eq: p.e, f })));
  const diariasHechas = diarias.filter((x) => x.f.plazo.estado === "al_dia").length;
  const vencidas = enServicio.flatMap((p) => p.filas.filter((f) => f.frecuencia !== "diaria" && (f.plazo.estado === "vencido" || f.plazo.estado === "sin_registro")).map((f) => ({ eq: p.e, f })));
  const fuera = enServicio.flatMap((p) => p.filas.filter((f) => f.ultimo && (f.ultimo.estado === "no_cumple" || f.ultimo.estado === "advertencia")).map((f) => ({ eq: p.e, f })));
  const todas = enServicio.flatMap((p) => p.filas);
  const cump = cumplimiento(todas);
  const soloActivimetro = equipos.every((e) => e.tipo === "activimetro");

  const pendientesHoy = [
    ...fuera.sort((a, b) => (a.f.ultimo!.estado === "no_cumple" ? -1 : 1) - (b.f.ultimo!.estado === "no_cumple" ? -1 : 1)).map((x) => ({ ...x, motivo: x.f.ultimo!.estado === "no_cumple" ? "No cumple: corregir y repetir" : "Investigar / repetir", nivel: x.f.ultimo!.estado === "no_cumple" ? 3 : 2 })),
    ...diarias.filter((x) => x.f.plazo.estado !== "al_dia").map((x) => ({ ...x, motivo: "Control diario pendiente", nivel: 1 })),
    ...vencidas.map((x) => ({ ...x, motivo: x.f.plazo.estado === "vencido" ? `Vencido desde ${fechaCl(x.f.plazo.proxima)}` : "Nunca realizado", nivel: 0 })),
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Control de calidad de instrumentos de medicina nuclear</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Programa según OIEA TECDOC‑602: qué controles tocan hoy, si cada equipo está apto para pacientes y cómo evolucionan sus
            parámetros respecto de la línea base. Datos al {fechaCl(hoy)}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={cargar} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm hover:bg-muted" aria-label="Actualizar">
            <RefreshCw className={clsx("h-4 w-4", cargando && "animate-spin")} /> Actualizar
          </button>
          <Link href="/quality-control/registrar" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            <ClipboardCheck className="h-4 w-4" /> Registrar control
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Sun} titulo="Controles diarios de hoy" valor={diarias.length ? `${diariasHechas} de ${diarias.length}` : "—"}
          nota={diarias.length ? (diariasHechas === diarias.length ? "Todos hechos" : "Antes del primer paciente") : "Sin equipos en servicio"}
          tono={!diarias.length ? "neutro" : diariasHechas === diarias.length ? "ok" : "aviso"} />
        <Kpi icon={AlertOctagon} titulo="Fuera de tolerancia" valor={String(fuera.length)}
          nota={fuera.length ? `${fuera.filter((x) => x.f.ultimo!.estado === "no_cumple").length} no cumplen · ${fuera.filter((x) => x.f.ultimo!.estado === "advertencia").length} por investigar` : "Último resultado de cada prueba"}
          tono={fuera.some((x) => x.f.ultimo!.estado === "no_cumple") ? "malo" : fuera.length ? "aviso" : "ok"} />
        <Kpi icon={CalendarClock} titulo="Controles periódicos vencidos" valor={String(vencidas.length)}
          nota={vencidas.length ? `${vencidas.filter((x) => x.f.plazo.estado === "sin_registro").length} nunca realizados` : "Semanales a anuales"}
          tono={vencidas.length ? "malo" : "ok"} />
        <Kpi icon={Gauge} titulo="Cumplimiento del programa" valor={cump.pct != null ? `${cump.pct} %` : "—"}
          nota={cump.total ? `${cump.alDia} de ${cump.total} pruebas periódicas al día` : "Sin pruebas periódicas"}
          tono={cump.pct == null ? "neutro" : cump.pct >= 90 ? "ok" : cump.pct >= 70 ? "aviso" : "malo"} />
      </div>

      {soloActivimetro ? (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
          <p className="text-sm font-semibold text-foreground">Registra los demás equipos del servicio para activar su programa</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Hoy solo está el activímetro (viene de su módulo). Al agregar cada equipo, el sistema arma su calendario de controles del TECDOC‑602.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {TIPOS_EQUIPO.filter((t) => t.id !== "activimetro").map((t) => (
              <Link key={t.id} href={`/quality-control/equipos?nuevo=${t.id}`} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-muted">
                <Plus className="h-3.5 w-3.5 text-primary" />{t.corto}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Seccion titulo="Qué hacer ahora" extra={<span className="text-xs text-muted-foreground">{pendientesHoy.length ? `${pendientesHoy.length} pendiente(s), lo crítico primero` : "Sin pendientes"}</span>}>
          {pendientesHoy.length ? (
            <ul className="divide-y divide-border">
              {pendientesHoy.slice(0, 12).map((x, i) => {
                const Icon = x.nivel === 3 ? AlertOctagon : x.nivel >= 1 ? AlertTriangle : CalendarClock;
                const cls = x.nivel === 3 ? "text-danger" : x.nivel >= 1 ? "text-warning" : "text-danger";
                return (
                  <li key={i}>
                    <Link href={hrefRegistrar(x.eq, x.f)} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/50">
                      <Icon className={clsx("h-4 w-4 shrink-0", cls)} />
                      <span className="w-40 shrink-0 truncate text-xs font-medium text-muted-foreground" title={x.eq.nombre}>{x.eq.nombre}</span>
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground">{x.f.prueba.nombre}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{x.motivo}</span>
                      </span>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{FRECUENCIAS[x.f.frecuencia].label}</span>
                      {x.f.prueba.externo ? <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> Todo al día según los registros.</p>
          )}
          {pendientesHoy.length > 12 ? <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Y {pendientesHoy.length - 12} más: revisa cada equipo abajo.</p> : null}
        </Seccion>

        <Seccion titulo="Últimos controles" extra={<Link href="/quality-control/historial" className="text-xs font-medium text-primary hover:underline">Ver historial</Link>}>
          {registros.length ? (
            <ul className="divide-y divide-border">
              {registros.slice(0, 8).map((r) => {
                const p = buscarPrueba(r.prueba);
                const e = equipos.find((x) => x.id === r.equipo_id);
                return (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="w-20 shrink-0 tabular-nums text-xs text-muted-foreground">{fechaCl(r.fecha)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-foreground">{p?.nombre ?? r.prueba}</span>
                      <span className="block truncate text-xs text-muted-foreground">{e?.nombre ?? "—"}{r.resultado?.principal?.valor != null ? ` · ${r.resultado.principal.label} ${fmt(r.resultado.principal.valor, 2)} ${r.resultado.principal.unidad}` : ""}</span>
                    </span>
                    <ChipEstado estado={r.estado} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="px-4 py-3 text-sm text-muted-foreground">Aún no hay controles registrados en el nuevo programa.</p>}
        </Seccion>
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Estado por equipo</h2>
        {prog.map((p) => <TarjetaEquipo key={p.e.id} eq={p.e} filas={p.filas} aptitud={p.aptitud} motivos={p.motivos} />)}
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, titulo, valor, nota, tono }: { icon: typeof Sun; titulo: string; valor: string; nota: string; tono: "ok" | "aviso" | "malo" | "neutro" }) {
  const c = { ok: "text-success", aviso: "text-warning", malo: "text-danger", neutro: "text-muted-foreground" }[tono];
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{titulo}</p>
        <Icon className={clsx("h-4 w-4", c)} />
      </div>
      <p className={clsx("mt-1 text-2xl font-semibold tabular-nums", tono === "neutro" ? "text-foreground" : c)}>{valor}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
    </div>
  );
}

function TarjetaEquipo({ eq, filas, aptitud, motivos }: { eq: EquipoQC; filas: FilaPrograma[]; aptitud: Aptitud; motivos: string[] }) {
  const t = tipoEquipo(eq.tipo);
  const [abierto, setAbierto] = React.useState(aptitud !== "apto");
  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{eq.nombre}</p>
          <p className="text-xs text-muted-foreground">
            {t?.nombre}{eq.marca || eq.modelo ? ` · ${[eq.marca, eq.modelo].filter(Boolean).join(" ")}` : ""}{eq.serie ? ` · N° serie ${eq.serie}` : ""}{eq.ubicacion ? ` · ${eq.ubicacion}` : ""}
          </p>
        </div>
        <ChipAptitud a={aptitud} grande />
        <button onClick={() => setAbierto(!abierto)} className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted" aria-expanded={abierto}>
          {abierto ? "Ocultar programa" : `Ver programa (${filas.length})`}
        </button>
      </div>
      {motivos.length && aptitud !== "apto" ? (
        <p className="border-t border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{APTITUD[aptitud].detalle}</span> {motivos.slice(0, 4).join(" ")}{motivos.length > 4 ? ` (+${motivos.length - 4})` : ""}
        </p>
      ) : null}
      {abierto ? (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Prueba</th>
                <th className="px-2 py-2 font-medium">TECDOC</th>
                <th className="px-2 py-2 font-medium">Frecuencia</th>
                <th className="px-2 py-2 font-medium">Último</th>
                <th className="px-2 py-2 font-medium">Resultado</th>
                <th className="px-2 py-2 font-medium">Plazo</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filas.map((f) => (
                <tr key={f.prueba.codigo} className="hover:bg-muted/30">
                  <td className="px-4 py-2 text-foreground">
                    {f.prueba.nombre}
                    {f.prueba.bloqueante ? <span className="ml-1.5 rounded bg-danger/10 px-1 text-[10px] font-medium text-danger" title="Si no cumple, el equipo no se usa en pacientes">crítica</span> : null}
                  </td>
                  <td className="px-2 py-2 text-xs text-muted-foreground">{f.prueba.seccion}</td>
                  <td className="px-2 py-2 text-xs">{FRECUENCIAS[f.frecuencia].label}</td>
                  <td className="px-2 py-2 tabular-nums text-xs">{fechaCl(f.ultimo?.fecha)}</td>
                  <td className="px-2 py-2">{f.ultimo ? <ChipEstado estado={f.ultimo.estado} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                  <td className="px-2 py-2"><ChipPlazo estado={f.plazo.estado} /></td>
                  <td className="px-4 py-2 text-right">
                    <Link href={hrefRegistrar(eq, f)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      {f.prueba.externo ? <>Abrir en activímetro <ExternalLink className="h-3 w-3" /></> : <>Registrar <ArrowRight className="h-3 w-3" /></>}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
