"use client";

import * as React from "react";
import { clsx } from "clsx";
import { Button, Card, CardContent } from "@/components/ui";
import { calcularDiseno, esAltaEnergia, normalizarDiseno, type DisenoLinac, type ResultadoDiseno } from "@/lib/blindaje-linac-wizard";
import dynamic from "next/dynamic";
import { PlanoBunker } from "./plano-bunker";

const Bunker3D = dynamic(() => import("./bunker-3d").then((m) => m.Bunker3D), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center text-sm text-muted-foreground">Cargando vista 3D…</div>,
});
import { PasoCarga, PasoColindancias, PasoLaberinto, PasoLevantamiento, PasoPrimaria, PasoRegistro, PasoSecundaria } from "./pasos";
import { exportarExcel, exportarPdf } from "./exportar";

const PASOS = [
  { n: 1, titulo: "Carga de trabajo" },
  { n: 2, titulo: "Colindancias y objetivos" },
  { n: 3, titulo: "Barrera primaria" },
  { n: 4, titulo: "Barrera secundaria" },
  { n: 5, titulo: "Laberinto y puerta" },
  { n: 6, titulo: "Levantamiento" },
  { n: 7, titulo: "Registro de diseño", simbolo: "∑" },
];

const ESTADOS: Record<string, string> = { borrador: "Borrador", en_revision: "En revisión", aprobado: "Aprobado" };

function pasoCompleto(n: number, d: DisenoLinac, r: ResultadoDiseno): boolean {
  switch (n) {
    case 1: return !!r.carga && !!d.general.nombre.trim();
    case 2: return d.barreras.length > 0 && d.barreras.every((b) => b.factorT && b.recinto.trim());
    case 3: return r.primarias.length > 0 && r.primarias.every((x) => x.r);
    case 4: return r.secundarias.length > 0 && r.secundarias.every((x) => x.r);
    case 5: return !d.laberinto.tieneLaberinto || !!r.puerta;
    case 6: return r.mediciones.length > 0 && r.mediciones.every((x) => x.r) && (!esAltaEnergia(d.general.energiaMV) || d.levantamiento.detectorNeutrones);
    case 7: return Object.values(d.proceso).every(Boolean);
    default: return false;
  }
}

export function LinacWizardApp({ disenoId, onVolver }: { disenoId: number; onVolver: () => void }) {
  const [actualId] = React.useState<number>(disenoId);
  const [diseno, setDiseno] = React.useState<DisenoLinac | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [estado, setEstado] = React.useState("borrador");
  const [paso, setPaso] = React.useState(1);
  const [guardado, setGuardado] = React.useState<"guardado" | "pendiente" | "guardando" | "error">("guardado");
  const [exportando, setExportando] = React.useState(false);
  const sucio = React.useRef(false);

  React.useEffect(() => {
    fetch(`/api/blindaje/linac-designs?id=${disenoId}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        const d = normalizarDiseno(j.design.data);
        if (!d.general.nombre) d.general.nombre = j.design.name;
        setDiseno(d);
        setEstado(j.design.status || "borrador");
        setPaso(j.design.current_step || 1);
      })
      .catch((e) => setError(e?.message || "No se pudo abrir el diseño."));
  }, [disenoId]);

  const actualizar = React.useCallback((fn: (d: DisenoLinac) => DisenoLinac) => {
    setDiseno((d) => (d ? fn(d) : d));
    sucio.current = true;
    setGuardado("pendiente");
  }, []);

  // Guardado automático (1,2 s después del último cambio).
  React.useEffect(() => {
    if (!diseno || !actualId || !sucio.current) return;
    const t = setTimeout(async () => {
      setGuardado("guardando");
      try {
        const j = await fetch("/api/blindaje/linac-designs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: actualId, name: diseno.general.nombre || "Sin nombre", energy_mv: diseno.general.energiaMV, current_step: paso, status: estado, data: diseno }),
        }).then((r) => r.json());
        if (!j.ok) throw new Error(j.error);
        sucio.current = false;
        setGuardado("guardado");
      } catch {
        setGuardado("error");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [diseno, actualId, paso, estado]);

  const irA = (n: number) => {
    setPaso(n);
    sucio.current = true;
    setGuardado("pendiente");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resultado = React.useMemo(() => (diseno ? calcularDiseno(diseno) : null), [diseno]);

  if (!diseno || !resultado) {
    return (
      <div className="space-y-5">
        <Encabezado />
        <Button variant="ghost" size="sm" onClick={onVolver}>‹ Mis diseños</Button>
        <p className={clsx("text-sm", error ? "text-danger" : "text-muted-foreground")}>{error || "Cargando diseño…"}</p>
      </div>
    );
  }

  // ---------------------------------------------------------------- Asistente
  const props = { diseno, actualizar, resultado };
  const textoGuardado = { guardado: "Todo guardado", pendiente: "Cambios sin guardar…", guardando: "Guardando…", error: "Error al guardar, reintentando al próximo cambio" }[guardado];

  return (
    <div className="space-y-5">
      <Encabezado />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onVolver}>‹ Mis diseños</Button>
          <span className="font-semibold">{diseno.general.nombre || "Sin nombre"}</span>
          <span className="text-xs text-muted-foreground">· {diseno.general.energiaMV} MV</span>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            value={estado}
            onChange={(e) => { setEstado(e.target.value); sucio.current = true; setGuardado("pendiente"); setDiseno((d) => (d ? { ...d } : d)); }}
            aria-label="Estado del diseño"
          >
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <span className={clsx("text-xs", guardado === "error" ? "text-danger" : "text-muted-foreground")}>{textoGuardado}</span>
        </div>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Pasos del diseño">
        {PASOS.map((p) => {
          const completo = pasoCompleto(p.n, diseno, resultado);
          const activo = p.n === paso;
          return (
            <button
              key={p.n}
              type="button"
              onClick={() => irA(p.n)}
              aria-current={activo ? "step" : undefined}
              className={clsx(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                activo ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface hover:bg-muted",
              )}
            >
              <span className={clsx("inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold", activo ? "bg-accent-foreground/20" : completo ? "bg-success text-success-foreground" : "bg-muted")}>
                {completo && !activo ? "✓" : p.simbolo || p.n}
              </span>
              {p.titulo}
            </button>
          );
        })}
      </nav>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="h-fit">
          <CardContent>
            <VistaBunker diseno={diseno} resultado={resultado} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Paso {paso} · {PASOS[paso - 1]?.titulo}</h3>
            {paso === 1 && <PasoCarga {...props} />}
            {paso === 2 && <PasoColindancias {...props} />}
            {paso === 3 && <PasoPrimaria {...props} />}
            {paso === 4 && <PasoSecundaria {...props} />}
            {paso === 5 && <PasoLaberinto {...props} />}
            {paso === 6 && <PasoLevantamiento {...props} />}
            {paso === 7 && (
              <PasoRegistro
                {...props}
                exportando={exportando}
                onExcel={async () => { setExportando(true); try { await exportarExcel(diseno, resultado); } finally { setExportando(false); } }}
                onPdf={async () => { setExportando(true); try { await exportarPdf(diseno, resultado); } finally { setExportando(false); } }}
              />
            )}
            <div className="flex justify-between border-t border-border pt-4">
              {paso > 1 ? <Button variant="outline" onClick={() => irA(paso - 1)}>‹ {PASOS[paso - 2]?.titulo}</Button> : <span />}
              {paso < 7 && <Button onClick={() => irA(paso + 1)}>{PASOS[paso]?.titulo} ›</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Encabezado() {
  return (
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Protección radiológica · Diseño de instalaciones · NCRP 151 · IAEA SRS 47</p>
      <h1 className="text-2xl font-semibold tracking-tight">Diseño de blindaje: búnker de acelerador lineal</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Diseñe el búnker paso a paso: calcule la carga de trabajo, evalúe cada recinto vecino, obtenga la franja primaria y los muros secundarios,
        dimensione el laberinto y la puerta, y verifique la sala terminada con el levantamiento radiométrico. El plano se actualiza a medida que avanza.
      </p>
    </header>
  );
}

function VistaBunker({ diseno, resultado }: { diseno: DisenoLinac; resultado: ResultadoDiseno }) {
  const [modo, setModo] = React.useState<"3d" | "2d">("3d");
  const [techo, setTecho] = React.useState(true);
  const [reinicio, setReinicio] = React.useState(0);
  const [sinWebGL, setSinWebGL] = React.useState(false);
  const es3d = modo === "3d" && !sinWebGL;
  const boton = (activo: boolean) =>
    clsx("rounded-md px-2.5 py-1 text-xs font-medium", activo ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Búnker {es3d ? "(3D, arrastre para girar)" : "(vista superior)"}</h3>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
          <button type="button" className={boton(es3d)} onClick={() => setModo("3d")} disabled={sinWebGL}>3D</button>
          <button type="button" className={boton(!es3d)} onClick={() => setModo("2d")}>Plano 2D</button>
        </div>
      </div>
      {es3d ? (
        <>
          <Bunker3D diseno={diseno} resultado={resultado} mostrarTecho={techo} reinicio={reinicio} onSinWebGL={() => setSinWebGL(true)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <Muestra color="#d97706" texto="Franja primaria" />
              <Muestra color="#94a3b8" texto="Muro secundario" />
              <Muestra color="#475569" texto="Sin calcular" />
              <Muestra color="#7c3aed" texto="Laberinto" />
              <Muestra color="#ef4444" texto="Puerta" />
              <Muestra color="#f59e0b" texto="Plano de giro del haz" />
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setTecho((t) => !t)}>{techo ? "Ocultar techo" : "Mostrar techo"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setReinicio((n) => n + 1)}>Restablecer vista</Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Esquema: interior fijo de 7 × 7 × 3,4 m; el espesor de cada muro, franja, techo y piso es el calculado. Arrastre para girar, rueda para acercar, clic derecho para desplazar.
          </p>
        </>
      ) : (
        <>
          {sinWebGL && <p className="text-xs text-warning">Este navegador no permite la vista 3D; se muestra el plano.</p>}
          <PlanoBunker diseno={diseno} resultado={resultado} />
        </>
      )}
    </div>
  );
}

function Muestra({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {texto}
    </span>
  );
}
