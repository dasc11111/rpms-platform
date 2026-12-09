"use client";

/**
 * EPP radiológico: dashboard del programa de control, inventario único
 * (antes había dos páginas y dos tablas), inspecciones de integridad,
 * criterios técnicos y vínculo con QR.
 */
import * as React from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { Plus, ScanLine, Printer, Search, ShieldCheck, ClipboardCheck, AlertTriangle, ChevronRight, QrCode } from "lucide-react";
import { BotonPrimario, BotonSecundario, inputCls } from "@/components/residuos/residuos-formularios";
import { FormularioEpp, FormularioInspeccion, FormularioAsignacion, DetalleEpp, QrNoEncontrado, ChipControl, ChipResultado } from "./epp-formularios";
import { EscanerQr, ModalEtiquetasEpp, IconoQr } from "./epp-qr";
import {
  TIPOS_EPP, tipoEpp, SERVICIOS, SERVICIOS_INTERVENCIONALES, ESTADO_CONTROL, ZONAS_DEFECTO,
  estadoControl, proximaInspeccion, cumplePlomo, edadAnios, vidaUtil, servicioDe,
  hoyIso, fmtFecha, fmtNum, num, diasEntre, codigoDesdeQr, nombreMetodo,
  type ItemEpp, type InspeccionEpp, type AsignacionEpp, type VistaEpp, type EstadoControl,
} from "@/lib/epp-radiologico";

const RUTA: Record<VistaEpp, string> = {
  dashboard: "/ppe-radiation", inventario: "/ppe-radiation/inventario", inspecciones: "/ppe-radiation/inspecciones", criterios: "/ppe-radiation/criterios",
};
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const selectCls = inputCls + " bg-surface";
const filtroCls = "rounded-md border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-ring/25";

type Modal =
  | { k: "nuevo"; qr?: string | null }
  | { k: "editar"; it: ItemEpp }
  | { k: "inspeccion"; it?: ItemEpp | null }
  | { k: "asignar"; it: ItemEpp }
  | { k: "detalle"; id: number }
  | { k: "escaner"; vincularA?: ItemEpp }
  | { k: "qr_libre"; codigo: string }
  | { k: "etiquetas"; items: ItemEpp[] }
  | null;

function Seccion({ titulo, descripcion, accion, children, className }: { titulo: string; descripcion?: string; accion?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-lg border border-border bg-surface", className)}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">{titulo}</h2>
          {descripcion ? <p className="text-xs text-muted-foreground">{descripcion}</p> : null}
        </div>
        {accion}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Indicador({ titulo, valor, detalle, acento, destacado, children }: { titulo: string; valor: React.ReactNode; detalle: string; acento: string; destacado?: boolean; children?: React.ReactNode }) {
  return (
    <div className={clsx("relative overflow-hidden rounded-lg border bg-surface px-5 py-4", destacado ? "border-danger" : "border-border")}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: acento }} />
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-4xl font-bold tabular-nums tracking-tight">{valor}</p>
      {children}
      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={detalle}>{detalle}</p>
    </div>
  );
}

function Barra({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

const colorCumplimiento = (p: number) => (p >= 95 ? "hsl(var(--success))" : p >= 80 ? "hsl(var(--warning))" : "hsl(var(--danger))");

export function EppApp({ vista }: { vista: VistaEpp }) {
  const [items, setItems] = React.useState<ItemEpp[]>([]);
  const [inspecciones, setInspecciones] = React.useState<InspeccionEpp[]>([]);
  const [asignaciones, setAsignaciones] = React.useState<AsignacionEpp[]>([]);
  const [trabajadores, setTrabajadores] = React.useState<string[]>([]);
  const [cargando, setCargando] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const [modal, setModal] = React.useState<Modal>(null);
  const qrInicial = React.useRef<string | null>(null);
  const hoy = hoyIso();

  const cargar = React.useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/ppe-radiation", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo cargar el inventario.");
      setItems(j.items); setInspecciones(j.inspecciones); setAsignaciones(j.asignaciones);
    } catch (e) { setError((e as Error).message); } finally { setCargando(false); }
  }, []);

  React.useEffect(() => {
    qrInicial.current = new URLSearchParams(window.location.search).get("qr");
    cargar();
    fetch("/api/workers").then((r) => r.json()).then((j) => setTrabajadores((j.workers ?? []).map((w: { name: string }) => w.name).filter(Boolean))).catch(() => undefined);
  }, [cargar]);
  React.useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 6000); return () => clearTimeout(t); }, [aviso]);

  const buscarQr = React.useCallback((texto: string) => {
    const c = codigoDesdeQr(texto).toLowerCase();
    const it = items.find((i) => i.qr_code?.toLowerCase() === c) ?? items.find((i) => i.ppe_code.toLowerCase() === c || i.serial_number?.toLowerCase() === c);
    setModal(it ? { k: "detalle", id: it.id } : { k: "qr_libre", codigo: codigoDesdeQr(texto) });
  }, [items]);

  // Apertura directa desde una etiqueta QR (…/ppe-radiation/inventario?qr=DEL-001)
  React.useEffect(() => {
    if (cargando || !qrInicial.current) return;
    const q = qrInicial.current;
    qrInicial.current = null;
    buscarQr(q);
    window.history.replaceState(null, "", window.location.pathname);
  }, [cargando, buscarQr]);

  const cerrarYRecargar = (msg: string) => { setAviso(msg); setModal(null); cargar(); };
  const inspectorSugerido = inspecciones[0]?.inspector ?? "";
  const detalle = modal?.k === "detalle" ? items.find((i) => i.id === modal.id) ?? null : null;
  const usables = items.filter((i) => i.status !== "decommissioned" && i.status !== "lost");

  const tabs: { k: VistaEpp; label: string; n?: number }[] = [
    { k: "dashboard", label: "Dashboard" },
    { k: "inventario", label: "Inventario", n: usables.length },
    { k: "inspecciones", label: "Inspecciones", n: inspecciones.length },
    { k: "criterios", label: "Criterios técnicos" },
  ];

  const abrir = (it: ItemEpp) => setModal({ k: "detalle", id: it.id });
  const inspeccionar = (it?: ItemEpp | null) => setModal({ k: "inspeccion", it: it ?? null });

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground"><ShieldCheck className="h-6 w-6" /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">EPP radiológico</h1>
            <p className="text-sm text-muted-foreground">Inventario, control de integridad y asignación de delantales, protectores tiroideos, lentes y barreras por servicio clínico.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonSecundario onClick={() => setModal({ k: "escaner" })}><ScanLine className="h-4 w-4" />Escanear QR</BotonSecundario>
          <BotonSecundario onClick={() => inspeccionar(null)} disabled={!items.length}><ClipboardCheck className="h-4 w-4" />Registrar inspección</BotonSecundario>
          <BotonPrimario onClick={() => setModal({ k: "nuevo" })}><Plus className="h-4 w-4" />Nuevo EPP</BotonPrimario>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones">
        {tabs.map((t) => (
          <Link key={t.k} href={RUTA[t.k]} aria-current={vista === t.k ? "page" : undefined}
            className={clsx("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
              vista === t.k ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            {t.n != null ? <span className={clsx("rounded-full px-1.5 text-xs tabular-nums", vista === t.k ? "bg-accent text-accent-foreground" : "bg-muted")}>{t.n}</span> : null}
          </Link>
        ))}
      </nav>

      {aviso ? <p className="rounded-md bg-success-subtle px-4 py-2.5 text-sm text-success" role="status">{aviso}</p> : null}
      {error ? <p className="rounded-md bg-danger-subtle px-4 py-2.5 text-sm text-danger">{error}</p> : null}

      {cargando ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Cargando inventario…</p>
      ) : items.length === 0 && vista !== "criterios" ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-16 text-center">
          <p className="text-lg font-semibold">Aún no hay EPP registrados</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">Registre cada delantal, protector tiroideo, lentes y barrera con su servicio clínico. Si el EPP tiene QR, escanéelo para vincularlo desde el inicio.</p>
          <div className="mt-5 flex justify-center gap-2">
            <BotonSecundario onClick={() => setModal({ k: "escaner" })}><ScanLine className="h-4 w-4" />Escanear QR</BotonSecundario>
            <BotonPrimario onClick={() => setModal({ k: "nuevo" })}><Plus className="h-4 w-4" />Nuevo EPP</BotonPrimario>
          </div>
        </div>
      ) : vista === "dashboard" ? (
        <Panel items={items} inspecciones={inspecciones} hoy={hoy} abrir={abrir} inspeccionar={inspeccionar} />
      ) : vista === "inventario" ? (
        <Inventario items={items} hoy={hoy} abrir={abrir} inspeccionar={inspeccionar} etiquetas={(l) => setModal({ k: "etiquetas", items: l })} />
      ) : vista === "inspecciones" ? (
        <Inspecciones items={items} inspecciones={inspecciones} hoy={hoy} abrir={abrir} inspeccionar={inspeccionar} />
      ) : (
        <Criterios />
      )}

      {modal?.k === "nuevo" || modal?.k === "editar" ? (
        <FormularioEpp item={modal.k === "editar" ? modal.it : null} qrInicial={modal.k === "nuevo" ? modal.qr : null} trabajadores={trabajadores} onClose={() => setModal(null)} onGuardado={cerrarYRecargar} />
      ) : null}
      {modal?.k === "inspeccion" ? (
        <FormularioInspeccion item={modal.it} items={items} inspectorSugerido={inspectorSugerido} onClose={() => setModal(null)} onGuardado={cerrarYRecargar} />
      ) : null}
      {modal?.k === "asignar" ? (
        <FormularioAsignacion item={modal.it} trabajadores={trabajadores} onClose={() => setModal(null)} onGuardado={cerrarYRecargar} />
      ) : null}
      {detalle ? (
        <DetalleEpp it={detalle} inspecciones={inspecciones} asignaciones={asignaciones} hoy={hoy} onClose={() => setModal(null)}
          acciones={{
            inspeccionar: () => inspeccionar(detalle),
            editar: () => setModal({ k: "editar", it: detalle }),
            asignar: () => setModal({ k: "asignar", it: detalle }),
            etiqueta: () => setModal({ k: "etiquetas", items: [detalle] }),
            vincularQr: () => setModal({ k: "escaner", vincularA: detalle }),
          }} />
      ) : null}
      {modal?.k === "escaner" ? (
        <EscanerQr
          titulo={modal.vincularA ? `Vincular QR a ${modal.vincularA.ppe_code}` : "Escanear QR del EPP"}
          onClose={() => setModal(null)}
          onLeido={async (texto) => {
            if (!modal.vincularA) { buscarQr(texto); return; }
            const it = modal.vincularA;
            const r = await fetch("/api/ppe-radiation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "vincular_qr", id: it.id, qr_code: codigoDesdeQr(texto) }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) { setError(j.error || "No se pudo vincular el QR."); setModal({ k: "detalle", id: it.id }); return; }
            setAviso(`QR vinculado a ${it.ppe_code}.`); await cargar(); setModal({ k: "detalle", id: it.id });
          }} />
      ) : null}
      {modal?.k === "qr_libre" ? (
        <QrNoEncontrado codigo={modal.codigo} items={items} onClose={() => setModal(null)}
          onNuevo={() => setModal({ k: "nuevo", qr: modal.codigo })}
          onVinculado={async (msg, it) => { setAviso(msg); await cargar(); setModal({ k: "detalle", id: it.id }); }} />
      ) : null}
      {modal?.k === "etiquetas" ? <ModalEtiquetasEpp items={modal.items} onClose={() => setModal(null)} /> : null}
    </div>
  );
}

/* ───────────────────────── Dashboard ───────────────────────── */

type Accion = { sev: number; it: ItemEpp; texto: string; tag: string; cls: string };

function accionesPrioritarias(items: ItemEpp[], hoy: string): Accion[] {
  const out: Accion[] = [];
  for (const it of items) {
    if (it.status !== "active") continue;
    const e = estadoControl(it, hoy);
    const prox = proximaInspeccion(it);
    if (e === "rechazado") out.push({ sev: 0, it, tag: "Rechazado en uso", cls: "bg-danger-subtle text-danger", texto: "Falló la última inspección y sigue marcado en uso: retirar, reparar o dar de baja." });
    else if (e === "vencida" && prox) out.push({ sev: 1, it, tag: `Vencida hace ${diasEntre(prox, hoy)} d`, cls: "bg-danger-subtle text-danger", texto: `Inspección vencida el ${fmtFecha(prox)}.` });
    else if (e === "sin_inspeccion") out.push({ sev: 2, it, tag: "Sin línea base", cls: "bg-warning-subtle text-warning", texto: "Nunca inspeccionado: hacer inspección de recepción con imagen." });
    const pb = cumplePlomo(it);
    if (pb.ok === false) out.push({ sev: 3, it, tag: "Pb bajo mínimo", cls: "bg-warning-subtle text-warning", texto: `${fmtNum(num(it.lead_equivalent) ?? 0, 2)} mm Pb; se recomienda ≥ ${fmtNum(pb.minimo, 2)} mm Pb en ${servicioDe(it)}.` });
    const edad = edadAnios(it, hoy);
    if (edad != null && edad > vidaUtil(it)) out.push({ sev: 4, it, tag: "Vida útil cumplida", cls: "bg-muted text-foreground", texto: `${fmtNum(edad, 1)} años de uso: evaluar reemplazo en el próximo presupuesto.` });
    if (e === "proxima" && prox) out.push({ sev: 5, it, tag: `En ${diasEntre(hoy, prox)} d`, cls: "bg-info-subtle text-info", texto: `Inspección programada el ${fmtFecha(prox)}.` });
  }
  return out.sort((a, b) => a.sev - b.sev);
}

const ESENCIALES = [
  { id: "cuerpo", nombre: "Delantal", tipos: ["apron", "vest_skirt"] },
  { id: "tiroides", nombre: "Tiroideo", tipos: ["thyroid_collar"] },
  { id: "lentes", nombre: "Lentes", tipos: ["glasses"] },
  { id: "barrera", nombre: "Faldón / mampara", tipos: ["table_skirt", "ceiling_shield", "screen"] },
];
function requerido(servicio: string, esencial: string): boolean {
  if (SERVICIOS_INTERVENCIONALES.includes(servicio)) return true;
  if (servicio === "Medicina Nuclear") return esencial === "barrera" || esencial === "cuerpo";
  return esencial === "cuerpo" || esencial === "tiroides";
}

function Panel({ items, inspecciones, hoy, abrir, inspeccionar }: {
  items: ItemEpp[]; inspecciones: InspeccionEpp[]; hoy: string; abrir: (it: ItemEpp) => void; inspeccionar: (it?: ItemEpp | null) => void;
}) {
  const [verTodas, setVerTodas] = React.useState(false);
  const activos = items.filter((i) => i.status === "active");
  const estados = new Map(items.map((i) => [i.id, estadoControl(i, hoy)]));
  const cuenta = (e: EstadoControl, lista = activos) => lista.filter((i) => estados.get(i.id) === e).length;
  const alDia = cuenta("vigente") + cuenta("proxima");
  const cumplimiento = activos.length ? (alDia / activos.length) * 100 : 0;
  const requierenAccion = cuenta("vencida") + cuenta("sin_inspeccion") + cuenta("rechazado");
  const fuera = items.filter((i) => i.status !== "active").length;
  const usables = items.filter((i) => i.status !== "decommissioned" && i.status !== "lost");
  const conQr = usables.filter((i) => i.qr_code).length;
  const delantales = activos.filter((i) => i.ppe_type === "apron" || i.ppe_type === "vest_skirt").length;

  const hace12 = `${Number(hoy.slice(0, 4)) - 1}${hoy.slice(4)}`;
  const ins12 = inspecciones.filter((i) => i.inspection_date > hace12);
  const rechazos12 = ins12.filter((i) => i.result === "fail").length;
  const conImagen12 = ins12.filter((i) => i.method !== "visual").length;

  const acciones = accionesPrioritarias(items, hoy);
  const accionesVisibles = verTodas ? acciones : acciones.slice(0, 7);

  // Por servicio
  const servicios = [...SERVICIOS, ...Array.from(new Set(items.map(servicioDe))).filter((s) => !(SERVICIOS as readonly string[]).includes(s))];
  const porServicio = servicios.map((s) => {
    const its = activos.filter((i) => servicioDe(i) === s);
    const ok = its.filter((i) => ["vigente", "proxima"].includes(estados.get(i.id)!)).length;
    return {
      s, n: its.length, ok,
      pend: its.filter((i) => ["vencida", "sin_inspeccion"].includes(estados.get(i.id)!)).length,
      rech: its.filter((i) => estados.get(i.id) === "rechazado").length,
      fuera: items.filter((i) => i.status !== "active" && servicioDe(i) === s).length,
      pct: its.length ? (ok / its.length) * 100 : null,
    };
  });

  // Inspecciones por mes (12 meses)
  const serie = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 12 + k, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const del = inspecciones.filter((i) => i.inspection_date.startsWith(key));
    return {
      mes: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      Aprobado: del.filter((i) => i.result === "pass").length,
      Condicional: del.filter((i) => i.result === "conditional").length,
      Rechazado: del.filter((i) => i.result === "fail").length,
    };
  });

  // Próximas 90 días por mes
  const proximas = activos
    .map((i) => ({ i, p: proximaInspeccion(i) }))
    .filter((x): x is { i: ItemEpp; p: string } => !!x.p && x.p >= hoy && diasEntre(hoy, x.p) <= 90)
    .sort((a, b) => a.p.localeCompare(b.p));

  // Antigüedad
  const tramos = [
    { l: "< 3 años", f: (a: number) => a < 3 },
    { l: "3 – 5 años", f: (a: number) => a >= 3 && a < 6 },
    { l: "6 – 9 años", f: (a: number) => a >= 6 && a < 10 },
    { l: "≥ 10 años", f: (a: number) => a >= 10 },
  ].map((t) => ({ ...t, n: activos.filter((i) => { const a = edadAnios(i, hoy); return a != null && t.f(a); }).length }));
  const sinFecha = activos.filter((i) => edadAnios(i, hoy) == null).length;
  const maxTramo = Math.max(1, ...tramos.map((t) => t.n), sinFecha);

  // Composición por tipo
  const porTipo = TIPOS_EPP.map((t) => ({ t, n: activos.filter((i) => i.ppe_type === t.id).length })).filter((x) => x.n > 0);
  const maxTipo = Math.max(1, ...porTipo.map((x) => x.n));

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Indicador titulo="Cumplimiento de inspección" valor={activos.length ? `${fmtNum(cumplimiento)} %` : "—"} detalle={`${alDia} de ${activos.length} EPP en uso al día · meta ≥ 95 %`} acento={colorCumplimiento(cumplimiento)}>
          <div className="mt-2"><Barra pct={cumplimiento} color={colorCumplimiento(cumplimiento)} /></div>
        </Indicador>
        <Indicador titulo="Requieren acción" valor={requierenAccion} detalle={`${cuenta("vencida")} vencidas · ${cuenta("sin_inspeccion")} sin inspección · ${cuenta("rechazado")} rechazados`} acento="hsl(var(--danger))" destacado={cuenta("rechazado") > 0} />
        <Indicador titulo="EPP en uso" valor={activos.length} detalle={`${delantales} delantales · ${fuera} fuera de servicio`} acento="hsl(var(--accent))" />
        <Indicador titulo="Tasa de rechazo (12 meses)" valor={ins12.length ? `${fmtNum((rechazos12 / ins12.length) * 100)} %` : "—"} detalle={`${ins12.length} inspecciones · ${ins12.length ? fmtNum((conImagen12 / ins12.length) * 100) : 0} % con imagen`} acento="hsl(var(--warning))" />
        <Indicador titulo="Trazabilidad QR" valor={usables.length ? `${fmtNum((conQr / usables.length) * 100)} %` : "—"} detalle={`${conQr} de ${usables.length} EPP con QR vinculado`} acento="hsl(var(--info))">
          <div className="mt-2"><Barra pct={usables.length ? (conQr / usables.length) * 100 : 0} color="hsl(var(--info))" /></div>
        </Indicador>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.05fr_1fr]">
        <Seccion titulo="Acciones prioritarias" descripcion="Ordenadas por riesgo para el trabajador" accion={acciones.length > 7 ? <button onClick={() => setVerTodas((v) => !v)} className="text-sm font-medium text-accent hover:underline">{verTodas ? "Ver menos" : `Ver las ${acciones.length}`}</button> : null}>
          {acciones.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-sm text-success"><ShieldCheck className="h-5 w-5" />Todo el EPP en uso está inspeccionado y dentro de criterio.</p>
          ) : (
            <ul className="-my-2 divide-y divide-border">
              {accionesVisibles.map((a, k) => (
                <li key={k} className="flex items-center gap-3 py-2.5">
                  <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: tipoEpp(a.it.ppe_type).color }} />
                  <button onClick={() => abrir(a.it)} className="min-w-0 flex-1 text-left">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {a.it.ppe_code} <span className="font-normal text-muted-foreground">· {tipoEpp(a.it.ppe_type).nombre} · {servicioDe(a.it)}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{a.texto}</p>
                  </button>
                  <span className={clsx("hidden whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold sm:inline", a.cls)}>{a.tag}</span>
                  {a.sev <= 2 || a.sev === 5 ? (
                    <button onClick={() => inspeccionar(a.it)} className="rounded-md p-1.5 text-accent hover:bg-muted" title="Registrar inspección" aria-label={`Inspeccionar ${a.it.ppe_code}`}><ClipboardCheck className="h-4 w-4" /></button>
                  ) : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        <Seccion titulo="Cumplimiento por servicio clínico" descripcion="EPP en uso con inspección al día" accion={<Link href="/ppe-radiation/inventario" className="text-sm font-medium text-accent hover:underline">Ver inventario</Link>}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Servicio</th>
                  <th className="whitespace-nowrap pb-2 text-right font-medium">En uso</th>
                  <th className="pb-2 text-right font-medium">Pendientes</th>
                  <th className="pb-2 text-right font-medium">Rechaz.</th>
                  <th className="w-32 pb-2 pl-3 font-medium">Al día</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {porServicio.map((r) => (
                  <tr key={r.s} className={clsx(r.n === 0 && "text-muted-foreground")}>
                    <td className="py-2 pr-2">{r.s}{SERVICIOS_INTERVENCIONALES.includes(r.s) ? <span className="ml-1.5 rounded bg-muted px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground" title="Servicio intervencional">int</span> : null}</td>
                    <td className="py-2 text-right tabular-nums">{r.n}</td>
                    <td className={clsx("py-2 text-right tabular-nums", r.pend > 0 && "font-semibold text-danger")}>{r.pend}</td>
                    <td className={clsx("py-2 text-right tabular-nums", r.rech > 0 && "font-semibold text-danger")}>{r.rech}</td>
                    <td className="py-2 pl-3">
                      {r.pct == null ? <span className="text-xs">Sin EPP registrado</span> : (
                        <div className="flex items-center gap-2"><Barra pct={r.pct} color={colorCumplimiento(r.pct)} /><span className="w-10 text-right text-xs font-semibold tabular-nums">{fmtNum(r.pct)}%</span></div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>
      </div>

      <Seccion titulo="Cobertura de protección por servicio" descripcion="EPP en uso y aprobado por categoría. “Falta” = protección esperada para ese servicio sin ningún EPP registrado (ICRP 117/120, OIEA SRS 59).">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Servicio</th>
                {ESENCIALES.map((e) => <th key={e.id} className="pb-2 text-center font-medium">{e.nombre}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(SERVICIOS as readonly string[]).map((s) => (
                <tr key={s}>
                  <td className="py-2 pr-2">{s}</td>
                  {ESENCIALES.map((e) => {
                    const n = activos.filter((i) => servicioDe(i) === s && e.tipos.includes(i.ppe_type) && estados.get(i.id) !== "rechazado").length;
                    const req = requerido(s, e.id);
                    return (
                      <td key={e.id} className="py-1.5 text-center">
                        {n > 0 ? <span className="inline-flex min-w-9 justify-center rounded-md bg-success-subtle px-2 py-0.5 font-semibold tabular-nums text-success">{n}</span>
                          : req ? <span className="inline-flex min-w-9 justify-center rounded-md bg-danger-subtle px-2 py-0.5 text-xs font-semibold text-danger">Falta</span>
                          : <span className="text-muted-foreground">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Seccion titulo="Inspecciones por mes" descripcion="Últimos 12 meses, según resultado">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serie} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="mes" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 6, border: "1px solid hsl(var(--border))", fontSize: 12 }} cursor={{ fill: "hsl(var(--muted))" }} />
                <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Aprobado" stackId="a" fill="hsl(var(--success))" isAnimationActive={false} />
                <Bar dataKey="Condicional" stackId="a" fill="hsl(var(--warning))" isAnimationActive={false} />
                <Bar dataKey="Rechazado" stackId="a" fill="hsl(var(--danger))" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Seccion>
        <Seccion titulo="Próximas inspecciones" descripcion="Programadas en los próximos 90 días" accion={<Link href="/ppe-radiation/inspecciones" className="text-sm font-medium text-accent hover:underline">Plan completo</Link>}>
          {proximas.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No hay inspecciones programadas en 90 días.</p> : (
            <ul className="-my-1.5 max-h-64 divide-y divide-border overflow-y-auto pr-1">
              {proximas.map(({ i, p }) => (
                <li key={i.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <button onClick={() => abrir(i)} className="min-w-0 truncate text-left"><strong>{i.ppe_code}</strong> <span className="text-muted-foreground">· {tipoEpp(i.ppe_type).nombre} · {servicioDe(i)}</span></button>
                  <span className="whitespace-nowrap tabular-nums">{fmtFecha(p)} <span className="text-xs text-muted-foreground">({diasEntre(hoy, p)} d)</span></span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Inventario en uso por tipo">
          <ul className="space-y-2.5">
            {porTipo.map(({ t, n }) => (
              <li key={t.id} className="grid grid-cols-[10rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="flex items-center gap-2 truncate"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />{t.nombre}</span>
                <div className="h-3 overflow-hidden rounded-sm bg-muted"><div className="h-full rounded-sm" style={{ width: `${(n / maxTipo) * 100}%`, background: t.color }} /></div>
                <span className="text-right font-semibold tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </Seccion>
        <Seccion titulo="Antigüedad del EPP en uso" descripcion="Desde la fecha de compra. Vida útil de referencia de un delantal: ~10 años o hasta fallar una inspección.">
          <ul className="space-y-2.5">
            {[...tramos.map((t) => ({ l: t.l, n: t.n, c: t.l.startsWith("≥") ? "hsl(var(--warning))" : "hsl(var(--accent))" })), { l: "Sin fecha de compra", n: sinFecha, c: "hsl(var(--muted-foreground))" }].map((t) => (
              <li key={t.l} className="grid grid-cols-[10rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span>{t.l}</span>
                <div className="h-3 overflow-hidden rounded-sm bg-muted"><div className="h-full rounded-sm" style={{ width: `${(t.n / maxTramo) * 100}%`, background: t.c }} /></div>
                <span className="text-right font-semibold tabular-nums">{t.n}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      </div>
    </div>
  );
}

/* ───────────────────────── Inventario ───────────────────────── */

function Inventario({ items, hoy, abrir, inspeccionar, etiquetas }: {
  items: ItemEpp[]; hoy: string; abrir: (it: ItemEpp) => void; inspeccionar: (it?: ItemEpp | null) => void; etiquetas: (l: ItemEpp[]) => void;
}) {
  const [q, setQ] = React.useState("");
  const [servicio, setServicio] = React.useState("");
  const [tipo, setTipo] = React.useState("");
  const [control, setControl] = React.useState("");
  const [qr, setQr] = React.useState("");
  const [bajas, setBajas] = React.useState(false);
  const [sel, setSel] = React.useState<Set<number>>(new Set());

  const servicios = Array.from(new Set([...SERVICIOS, ...items.map(servicioDe)]));
  const filtrados = items
    .filter((i) => bajas || (i.status !== "decommissioned" && i.status !== "lost"))
    .filter((i) => !servicio || servicioDe(i) === servicio)
    .filter((i) => !tipo || i.ppe_type === tipo)
    .filter((i) => !control || estadoControl(i, hoy) === control)
    .filter((i) => !qr || (qr === "si" ? !!i.qr_code : !i.qr_code))
    .filter((i) => {
      if (!q.trim()) return true;
      const t = q.trim().toLowerCase();
      return [i.ppe_code, i.description, i.brand, i.model, i.serial_number, i.qr_code, i.assigned_to_name, i.location].some((v) => v?.toLowerCase().includes(t));
    })
    .sort((a, b) => ESTADO_CONTROL[estadoControl(a, hoy)].orden - ESTADO_CONTROL[estadoControl(b, hoy)].orden || a.ppe_code.localeCompare(b.ppe_code));
  const todos = filtrados.length > 0 && filtrados.every((i) => sel.has(i.id));
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} className={clsx(inputCls, "pl-9")} placeholder="Buscar código, serie, QR, marca, trabajador…" aria-label="Buscar" />
        </label>
        <select className={filtroCls} value={servicio} onChange={(e) => setServicio(e.target.value)} aria-label="Servicio">
          <option value="">Todos los servicios</option>
          {servicios.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className={filtroCls} value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
          <option value="">Todos los tipos</option>
          {TIPOS_EPP.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <select className={filtroCls} value={control} onChange={(e) => setControl(e.target.value)} aria-label="Estado de control">
          <option value="">Todo estado</option>
          {(Object.keys(ESTADO_CONTROL) as EstadoControl[]).map((k) => <option key={k} value={k}>{ESTADO_CONTROL[k].nombre}</option>)}
        </select>
        <select className={filtroCls} value={qr} onChange={(e) => setQr(e.target.value)} aria-label="QR">
          <option value="">Con y sin QR</option>
          <option value="si">Con QR</option>
          <option value="no">Sin QR</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2 text-muted-foreground"><input type="checkbox" checked={bajas} onChange={(e) => setBajas(e.target.checked)} className="h-4 w-4" />Mostrar dados de baja y extraviados</label>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground">{filtrados.length} EPP{sel.size ? ` · ${sel.size} seleccionados` : ""}</span>
          <BotonSecundario onClick={() => etiquetas(items.filter((i) => sel.has(i.id)))} disabled={!sel.size}><Printer className="h-4 w-4" />Etiquetas QR</BotonSecundario>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5"><input type="checkbox" checked={todos} onChange={() => setSel(todos ? new Set() : new Set(filtrados.map((i) => i.id)))} aria-label="Seleccionar todos" className="h-4 w-4" /></th>
              <th className="px-3 py-2.5 font-medium">Código</th>
              <th className="px-3 py-2.5 font-medium">Tipo</th>
              <th className="px-3 py-2.5 font-medium">Servicio / ubicación</th>
              <th className="px-3 py-2.5 text-right font-medium">mm Pb</th>
              <th className="px-3 py-2.5 font-medium">Asignado a</th>
              <th className="px-3 py-2.5 font-medium">Última insp.</th>
              <th className="px-3 py-2.5 font-medium">Próxima</th>
              <th className="px-3 py-2.5 font-medium">Estado</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtrados.map((i) => {
              const pb = cumplePlomo(i);
              const prox = proximaInspeccion(i);
              return (
                <tr key={i.id} className="cursor-pointer hover:bg-muted/40" onClick={() => abrir(i)}>
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label={`Seleccionar ${i.ppe_code}`} className="h-4 w-4" /></td>
                  <td className="whitespace-nowrap px-3 py-2 font-semibold"><span className="inline-flex items-center gap-1.5">{i.ppe_code}<IconoQr it={i} /></span>{i.serial_number ? <span className="block text-xs font-normal text-muted-foreground">S/N {i.serial_number}</span> : null}</td>
                  <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="h-3 w-1.5 rounded-full" style={{ background: tipoEpp(i.ppe_type).color }} />{tipoEpp(i.ppe_type).nombre}</span>{i.size_category ? <span className="block text-xs text-muted-foreground">Talla {i.size_category}</span> : null}</td>
                  <td className="px-3 py-2">{servicioDe(i)}{i.location && i.location !== servicioDe(i) ? <span className="block text-xs text-muted-foreground">{i.location}</span> : null}</td>
                  <td className={clsx("px-3 py-2 text-right tabular-nums", pb.ok === false && "font-semibold text-warning")} title={pb.ok === false ? `Bajo el mínimo recomendado (${fmtNum(pb.minimo, 2)} mm Pb)` : undefined}>
                    {num(i.lead_equivalent) != null ? fmtNum(num(i.lead_equivalent)!, 2) : "—"}{pb.ok === false ? <AlertTriangle className="ml-1 inline h-3.5 w-3.5" /> : null}
                  </td>
                  <td className="px-3 py-2">{i.assigned_to_name ?? <span className="text-muted-foreground">Compartido</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{fmtFecha(i.last_inspection_date)}{i.inspection_result ? <span className="ml-1.5"><ChipResultado r={i.inspection_result} /></span> : null}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{fmtFecha(prox)}</td>
                  <td className="px-3 py-2"><ChipControl it={i} hoy={hoy} /></td>
                  <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => inspeccionar(i)} className="rounded-md p-1.5 text-accent hover:bg-muted" title="Registrar inspección" aria-label={`Inspeccionar ${i.ppe_code}`}><ClipboardCheck className="h-4 w-4" /></button>
                  </td>
                </tr>
              );
            })}
            {filtrados.length === 0 ? <tr><td colSpan={10} className="px-3 py-10 text-center text-muted-foreground">Ningún EPP coincide con los filtros.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────── Inspecciones ───────────────────────── */

function Inspecciones({ items, inspecciones, hoy, abrir, inspeccionar }: {
  items: ItemEpp[]; inspecciones: InspeccionEpp[]; hoy: string; abrir: (it: ItemEpp) => void; inspeccionar: (it?: ItemEpp | null) => void;
}) {
  const [resultado, setResultado] = React.useState("");
  const [servicio, setServicio] = React.useState("");
  const [anio, setAnio] = React.useState("");
  const plan = items
    .filter((i) => i.status === "active")
    .map((i) => ({ i, e: estadoControl(i, hoy), p: proximaInspeccion(i) }))
    .filter((x) => x.e === "vencida" || x.e === "sin_inspeccion" || x.e === "proxima" || x.e === "rechazado")
    .sort((a, b) => ESTADO_CONTROL[a.e].orden - ESTADO_CONTROL[b.e].orden || (a.p ?? "").localeCompare(b.p ?? ""));
  const anios = Array.from(new Set(inspecciones.map((i) => i.inspection_date.slice(0, 4)))).sort().reverse();
  const porId = new Map(items.map((i) => [i.id, i]));
  const hist = inspecciones
    .filter((i) => !resultado || i.result === resultado)
    .filter((i) => !anio || i.inspection_date.startsWith(anio))
    .filter((i) => { const it = porId.get(i.item_id); return !servicio || (it && servicioDe(it) === servicio); });

  return (
    <div className="space-y-5">
      <Seccion titulo="Plan de inspección" descripcion="EPP en uso vencidos, sin inspección de recepción, rechazados o que vencen en 30 días">
        {plan.length === 0 ? <p className="flex items-center gap-2 text-sm text-success"><ShieldCheck className="h-5 w-5" />No hay inspecciones pendientes.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {plan.map(({ i, e, p }) => (
              <li key={i.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
                <button onClick={() => abrir(i)} className="min-w-0 flex-1 text-left">
                  <p className="text-sm font-semibold">{i.ppe_code} <span className="font-normal text-muted-foreground">· {tipoEpp(i.ppe_type).nombre}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{servicioDe(i)}{p ? ` · ${fmtFecha(p)}` : ""}</p>
                </button>
                <span className={clsx("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", ESTADO_CONTROL[e].cls)}>{ESTADO_CONTROL[e].nombre}</span>
                <button onClick={() => inspeccionar(i)} className="rounded-md p-1.5 text-accent hover:bg-muted" title="Registrar inspección" aria-label={`Inspeccionar ${i.ppe_code}`}><ClipboardCheck className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <Seccion titulo="Historial de inspecciones" descripcion="Registro auditable de cada control de integridad"
        accion={
          <div className="flex flex-wrap gap-2">
            <select className={clsx(filtroCls, "py-1.5")} value={servicio} onChange={(e) => setServicio(e.target.value)} aria-label="Servicio"><option value="">Todos los servicios</option>{SERVICIOS.map((s) => <option key={s}>{s}</option>)}</select>
            <select className={clsx(filtroCls, "py-1.5")} value={resultado} onChange={(e) => setResultado(e.target.value)} aria-label="Resultado"><option value="">Todo resultado</option><option value="pass">Aprobado</option><option value="conditional">Condicional</option><option value="fail">Rechazado</option></select>
            <select className={clsx(filtroCls, "py-1.5")} value={anio} onChange={(e) => setAnio(e.target.value)} aria-label="Año"><option value="">Todos los años</option>{anios.map((a) => <option key={a}>{a}</option>)}</select>
          </div>
        }>
        {hist.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Sin inspecciones para estos filtros.</p> : (
          <div className="-mx-5 -my-5 overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr><th className="px-5 py-2.5 font-medium">Fecha</th><th className="px-3 py-2.5 font-medium">EPP</th><th className="px-3 py-2.5 font-medium">Servicio</th><th className="px-3 py-2.5 font-medium">Método</th><th className="px-3 py-2.5 text-right font-medium">Defecto</th><th className="px-3 py-2.5 font-medium">Resultado</th><th className="px-3 py-2.5 font-medium">Hallazgos</th><th className="px-3 py-2.5 font-medium">Inspector</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {hist.map((i) => {
                  const it = porId.get(i.item_id);
                  return (
                    <tr key={i.id} className="align-top">
                      <td className="whitespace-nowrap px-5 py-2 tabular-nums">{fmtFecha(i.inspection_date)}</td>
                      <td className="px-3 py-2">{it ? <button onClick={() => abrir(it)} className="font-semibold text-accent hover:underline">{i.ppe_code}</button> : i.ppe_code}<span className="block text-xs text-muted-foreground">{tipoEpp(i.ppe_type).nombre}</span></td>
                      <td className="px-3 py-2">{it ? servicioDe(it) : "—"}</td>
                      <td className="px-3 py-2">{nombreMetodo(i.method)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{num(i.defect_area_mm2) != null ? `${fmtNum(num(i.defect_area_mm2)!, 1)} mm²` : "—"}{i.defect_zone ? <span className="block text-xs text-muted-foreground">{ZONAS_DEFECTO.find((z) => z.id === i.defect_zone)?.nombre.split(" (")[0]}</span> : null}</td>
                      <td className="px-3 py-2"><ChipResultado r={i.result} /></td>
                      <td className="max-w-xs px-3 py-2 text-xs">{i.findings}{i.action_taken ? <span className="block text-muted-foreground">↳ {i.action_taken}</span> : null}</td>
                      <td className="px-3 py-2 text-xs">{i.inspector}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>
    </div>
  );
}

/* ───────────────────────── Criterios ───────────────────────── */

function Criterios() {
  const fila = "border-t border-border";
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Seccion titulo="Criterio de rechazo por imagen" descripcion="Lambert & McKeon, Health Phys 2001;80(5 Suppl):S67-69">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium">Zona del defecto</th><th className="pb-2 text-right font-medium">Se rechaza si supera</th></tr></thead>
          <tbody>
            {ZONAS_DEFECTO.map((z) => <tr key={z.id} className={fila}><td className="py-2">{z.nombre}</td><td className="py-2 text-right font-semibold tabular-nums">{z.limite} mm²</td></tr>)}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">15 mm² equivale a un orificio de ~4 mm de diámetro; 670 mm² a ~26 × 26 mm. Una fisura lineal se mide como largo × ancho visible en la imagen.</p>
      </Seccion>

      <Seccion titulo="Equivalencia mínima en plomo" descripcion="ICRP 117/120, OIEA SRS 59 y GSG-7">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-2 font-medium">EPP</th><th className="pb-2 text-right font-medium">General</th><th className="pb-2 text-right font-medium">Intervencional</th></tr></thead>
          <tbody>
            {TIPOS_EPP.filter((t) => t.pbMin > 0).map((t) => (
              <tr key={t.id} className={fila}><td className="py-2">{t.nombre}</td><td className="py-2 text-right tabular-nums">{fmtNum(t.pbMin, 2)} mm</td><td className="py-2 text-right font-semibold tabular-nums">{fmtNum(t.pbMinIntervencional, 2)} mm</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">Intervencionales: {SERVICIOS_INTERVENCIONALES.join(", ")}. Lentes plomados: límite de dosis equivalente al cristalino de 20 mSv/año (ICRP 118).</p>
      </Seccion>

      <Seccion titulo="Programa de inspección">
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li><strong>Recepción (línea base):</strong> todo EPP nuevo se inspecciona visual-táctil y con imagen antes de entrar en uso, aunque venga sellado.</li>
          <li><strong>Periódica:</strong> cada 12 meses; cada 6 meses en servicios intervencionales o de uso intensivo. El sistema propone el intervalo según el servicio.</li>
          <li><strong>Visual-táctil:</strong> extender el EPP sobre una mesa, palpar buscando quiebres, pliegues duros o zonas blandas; revisar costuras, broches y velcro.</li>
          <li><strong>Imagen:</strong> fluoroscopía en modo manual (≈ 80 kV, mA bajos) o radiografía CR/DR recorriendo toda la superficie; guardar la imagen si hay hallazgos.</li>
          <li><strong>Condicional:</strong> defecto bajo el límite o desgaste: sigue en uso con seguimiento a 6 meses como máximo.</li>
          <li><strong>Rechazo:</strong> retirar de inmediato, rotular “NO USAR” y decidir reparación o baja. La baja queda registrada (no se borra del historial).</li>
        </ol>
      </Seccion>

      <Seccion titulo="Cuidado y almacenamiento">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>Colgar siempre en percheros diseñados para EPP plomado; nunca doblar, apilar ni dejar sobre sillas o camillas.</li>
          <li>Limpiar con paño húmedo y detergente neutro; no usar autoclave ni solventes.</li>
          <li>Cada servicio debe tener tallas suficientes: un delantal mal ajustado deja zonas sin protección.</li>
          <li><strong>Medicina Nuclear:</strong> un delantal de 0,5 mm Pb atenúa solo ~50 % de los fotones de 140 keV (Tc-99m) y casi nada a 364 keV (I-131) o 511 keV (PET). Ahí priman la distancia, el tiempo, los protectores de jeringa y las barreras fijas.</li>
        </ul>
      </Seccion>

      <Seccion titulo="QR del EPP" className="xl:col-span-2">
        <div className="grid gap-4 text-sm md:grid-cols-3">
          <div className="flex gap-3"><ScanLine className="mt-0.5 h-5 w-5 shrink-0 text-accent" /><p><strong>Escanear:</strong> el botón “Escanear QR” usa la cámara del teléfono o computador (o un lector USB). Si el QR ya está vinculado, abre la ficha del EPP.</p></div>
          <div className="flex gap-3"><QrCode className="mt-0.5 h-5 w-5 shrink-0 text-accent" /><p><strong>Vincular:</strong> si el QR del fabricante no está en el inventario, se ofrece vincularlo a un EPP existente sin QR o registrar uno nuevo con ese código.</p></div>
          <div className="flex gap-3"><Printer className="mt-0.5 h-5 w-5 shrink-0 text-accent" /><p><strong>Etiqueta propia:</strong> para los EPP sin QR, imprima etiquetas 50 × 30 mm desde el inventario. La cámara del teléfono abre directamente la ficha en el sistema.</p></div>
        </div>
      </Seccion>
    </div>
  );
}

