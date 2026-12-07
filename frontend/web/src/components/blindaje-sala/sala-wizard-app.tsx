"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { clsx } from "clsx";
import { Button, Card, CardContent } from "@/components/ui";
import { calcularDisenoSala, normalizarDisenoSala, TIPOS_BRAQUI, TIPOS_SALA_MN, TIPOS_SALA_RX, type DisenoSala, type ModalidadSala, type ResultadoSala } from "@/lib/blindaje-sala-wizard";
import { PasoSalaCarga, PasoSalaColindancias, PasoSalaEspesores, PasoSalaPrimaria, PasoSalaRegistro, PasoSalaVerificacion } from "./pasos-sala";
import { exportarExcelSala, exportarPdfSala } from "./exportar-sala";
import { infoBarrera, textoEspesor, dimensionesSala } from "./sala-3d";

const Sala3D = dynamic(() => import("./sala-3d").then((m) => m.Sala3D), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center text-sm text-muted-foreground">Cargando vista 3D…</div>,
});

const ESTADOS: Record<string, string> = { borrador: "Borrador", en_revision: "En revisión", aprobado: "Aprobado" };

function pasos(d: DisenoSala) {
  const rx = d.modalidad === "rx";
  return [
    { n: 1, titulo: rx ? (d.rx.tipoSala === "tc" ? "Sala y método TC" : "Sala y carga de trabajo") : d.modalidad === "mn" ? "Sala y actividad" : "Fuente y carga de trabajo" },
    { n: 2, titulo: "Colindancias y objetivos" },
    { n: 3, titulo: rx ? "Haz primario" : d.modalidad === "mn" ? "Dosis sin blindaje" : "Transmisión requerida" },
    { n: 4, titulo: rx ? "Radiación secundaria y espesores" : "Espesores" },
    { n: 5, titulo: "Verificación" },
    { n: 6, titulo: "Registro de diseño", simbolo: "∑" },
  ];
}

function pasoCompleto(n: number, d: DisenoSala, r: ResultadoSala): boolean {
  const barrerasOk = r.barreras.length > 0 && r.barreras.every((x) => x.espesorMm !== null);
  switch (n) {
    case 1:
      if (!d.general.nombre.trim()) return false;
      if (d.modalidad === "rx") return d.rx.tipoSala === "tc" ? !!r.cargaTc : !!d.rx.pacientesSemana;
      return d.modalidad === "mn" ? !!r.cargaMn : !!r.cargaBraqui;
    case 2: return d.barreras.length > 0 && d.barreras.every((b) => b.factorT && b.recinto.trim() && b.distanciaM);
    case 3: return barrerasOk && (d.modalidad !== "rx" || d.barreras.every((b) => !b.primaria || !!r.barreras.find((x) => x.barrera.id === b.id)?.rx?.primaria));
    case 4: return barrerasOk;
    case 5: return r.mediciones.length > 0 && r.mediciones.every((x) => x.r);
    case 6: return Object.values(d.proceso).every(Boolean);
    default: return false;
  }
}

export const ENCABEZADO_SALA: Record<ModalidadSala, { norma: string; titulo: string; texto: string }> = {
  rx: {
    norma: "Protección radiológica · Diseño de instalaciones · NCRP 147",
    titulo: "Diseño de blindaje: sala de rayos X y tomografía",
    texto: "Calcule el blindaje de una sala de radiodiagnóstico paso a paso: carga de trabajo por tipo de sala, recintos vecinos, haz primario, radiación secundaria y espesor de plomo, hormigón o yeso. En tomografía elija el método: CTDI₁₀₀, DLP o mapa de isodosis.",
  },
  mn: {
    norma: "Protección radiológica · Diseño de instalaciones · AAPM TG-108 · I-131",
    titulo: "Diseño de blindaje: medicina nuclear",
    texto: "Calcule el blindaje de las salas PET (captación y tomógrafo, 511 keV) y de las salas con I-131 (laboratorio y sala de desechos): dosis semanal de la fuente, transmisión requerida por cada recinto vecino y espesor de plomo, hormigón o acero.",
  },
  braqui: {
    norma: "Protección radiológica · Diseño de instalaciones · IAEA SRS 47 · NCRP 151",
    titulo: "Diseño de blindaje: sala de braquiterapia",
    texto: "Calcule el blindaje de una sala de braquiterapia de alta o baja tasa con cobalto-60 o iridio-192: carga semanal, criterio semanal e instantáneo, y espesor de hormigón, plomo o acero de cada barrera.",
  },
};

export function SalaWizardApp({ disenoId, modalidad, onVolver }: { disenoId: number; modalidad: ModalidadSala; onVolver: () => void }) {
  const [diseno, setDiseno] = React.useState<DisenoSala | null>(null);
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
        const d = normalizarDisenoSala(j.design.data, modalidad);
        if (!d.general.nombre) d.general.nombre = j.design.name;
        setDiseno(d);
        setEstado(j.design.status || "borrador");
        setPaso(Math.min(j.design.current_step || 1, 6));
      })
      .catch((e) => setError(e?.message || "No se pudo abrir el diseño."));
  }, [disenoId, modalidad]);

  const actualizar = React.useCallback((fn: (d: DisenoSala) => DisenoSala) => {
    setDiseno((d) => (d ? fn(d) : d));
    sucio.current = true;
    setGuardado("pendiente");
  }, []);

  React.useEffect(() => {
    if (!diseno || !sucio.current) return;
    const t = setTimeout(async () => {
      setGuardado("guardando");
      try {
        const j = await fetch("/api/blindaje/linac-designs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: disenoId, name: diseno.general.nombre || "Sin nombre", current_step: paso, status: estado, data: diseno }),
        }).then((r) => r.json());
        if (!j.ok) throw new Error(j.error);
        sucio.current = false;
        setGuardado("guardado");
      } catch {
        setGuardado("error");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [diseno, disenoId, paso, estado]);

  const irA = (n: number) => {
    setPaso(n);
    sucio.current = true;
    setGuardado("pendiente");
    setDiseno((d) => (d ? { ...d } : d));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resultado = React.useMemo(() => (diseno ? calcularDisenoSala(diseno) : null), [diseno]);
  const enc = ENCABEZADO_SALA[modalidad];

  if (!diseno || !resultado) {
    return (
      <div className="space-y-5">
        <Encabezado modalidad={modalidad} />
        <Button variant="ghost" size="sm" onClick={onVolver}>‹ Mis diseños</Button>
        <p className={clsx("text-sm", error ? "text-danger" : "text-muted-foreground")}>{error || "Cargando diseño…"}</p>
      </div>
    );
  }

  const lista = pasos(diseno);
  const props = { diseno, actualizar, resultado };
  const textoGuardado = { guardado: "Todo guardado", pendiente: "Cambios sin guardar…", guardando: "Guardando…", error: "Error al guardar, reintentando al próximo cambio" }[guardado];
  const subtitulo =
    modalidad === "rx" ? TIPOS_SALA_RX[diseno.rx.tipoSala].etiqueta : modalidad === "mn" ? TIPOS_SALA_MN[diseno.mn.tipoSala] : `${TIPOS_BRAQUI[diseno.braqui.tipo].split(",")[0]} · ${diseno.braqui.nuclido}`;

  return (
    <div className="space-y-5">
      <Encabezado modalidad={modalidad} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onVolver}>‹ Mis diseños</Button>
          <span className="font-semibold">{diseno.general.nombre || "Sin nombre"}</span>
          <span className="text-xs text-muted-foreground">· {subtitulo}</span>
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
        {lista.map((p) => {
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
            <VistaSala diseno={diseno} resultado={resultado} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Paso {paso} · {lista[paso - 1]?.titulo}</h3>
            {paso === 1 && <PasoSalaCarga {...props} />}
            {paso === 2 && <PasoSalaColindancias {...props} />}
            {paso === 3 && <PasoSalaPrimaria {...props} />}
            {paso === 4 && <PasoSalaEspesores {...props} />}
            {paso === 5 && <PasoSalaVerificacion {...props} />}
            {paso === 6 && (
              <PasoSalaRegistro
                {...props}
                exportando={exportando}
                onExcel={async () => { setExportando(true); try { await exportarExcelSala(diseno, resultado); } finally { setExportando(false); } }}
                onPdf={async () => { setExportando(true); try { await exportarPdfSala(diseno, resultado); } finally { setExportando(false); } }}
              />
            )}
            <div className="flex justify-between border-t border-border pt-4">
              {paso > 1 ? <Button variant="outline" onClick={() => irA(paso - 1)}>‹ {lista[paso - 2]?.titulo}</Button> : <span />}
              {paso < 6 && <Button onClick={() => irA(paso + 1)}>{lista[paso]?.titulo} ›</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
      <p className="sr-only">{enc.titulo}</p>
    </div>
  );
}

function Encabezado({ modalidad }: { modalidad: ModalidadSala }) {
  const e = ENCABEZADO_SALA[modalidad];
  return (
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">{e.norma}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{e.titulo}</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">{e.texto}</p>
    </header>
  );
}

function VistaSala({ diseno, resultado }: { diseno: DisenoSala; resultado: ResultadoSala }) {
  const [modo, setModo] = React.useState<"3d" | "2d">("3d");
  const [techo, setTecho] = React.useState(true);
  const [reinicio, setReinicio] = React.useState(0);
  const [sinWebGL, setSinWebGL] = React.useState(false);
  const es3d = modo === "3d" && !sinWebGL;
  const dim = dimensionesSala(diseno);
  const boton = (activo: boolean) => clsx("rounded-md px-2.5 py-1 text-xs font-medium", activo ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sala {es3d ? "(3D, arrastre para girar)" : "(vista superior)"}</h3>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
          <button type="button" className={boton(es3d)} onClick={() => setModo("3d")} disabled={sinWebGL}>3D</button>
          <button type="button" className={boton(!es3d)} onClick={() => setModo("2d")}>Plano 2D</button>
        </div>
      </div>
      {es3d ? (
        <>
          <Sala3D diseno={diseno} resultado={resultado} mostrarTecho={techo} reinicio={reinicio} onSinWebGL={() => setSinWebGL(true)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <Muestra color="#f59e0b" texto="Requiere blindaje" />
              <Muestra color="#22c55e" texto="No requiere" />
              <Muestra color="#ef4444" texto="Proyectado insuficiente" />
              <Muestra color="#64748b" texto="Sin calcular" />
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setTecho((t) => !t)}>{techo ? "Ocultar techo" : "Mostrar techo"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setReinicio((n) => n + 1)}>Restablecer vista</Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Esquema: interior de {dim.x.toLocaleString("es-CL")} × {dim.z.toLocaleString("es-CL")} × {dim.alto.toLocaleString("es-CL")} m. El hormigón se dibuja con su espesor real; las láminas de plomo y acero se dibujan engrosadas para que se vean (su valor real está en la etiqueta).
          </p>
        </>
      ) : (
        <>
          {sinWebGL && <p className="text-xs text-warning">Este navegador no permite la vista 3D; se muestra el plano.</p>}
          <PlanoSala diseno={diseno} resultado={resultado} />
        </>
      )}
    </div>
  );
}

function PlanoSala({ diseno, resultado }: { diseno: DisenoSala; resultado: ResultadoSala }) {
  const dim = dimensionesSala(diseno);
  const esc = 300 / Math.max(dim.x, dim.z);
  const w = dim.x * esc;
  const h = dim.z * esc;
  const x0 = (640 - w) / 2;
  const y0 = (400 - h) / 2;
  const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  const muro = (lado: "norte" | "sur" | "este" | "oeste") => {
    const i = infoBarrera(diseno, resultado, lado);
    const color = i ? hex(i.color) : "#64748b";
    const g = 12;
    const rect = { norte: [x0 - g, y0 - g, w + 2 * g, g], sur: [x0 - g, y0 + h, w + 2 * g, g], oeste: [x0 - g, y0, g, h], este: [x0 + w, y0, g, h] }[lado] as [number, number, number, number];
    const txt = { norte: [320, y0 - 40], sur: [320, y0 + h + 30], oeste: [x0 - 75, 200], este: [x0 + w + 75, 200] }[lado] as [number, number];
    return (
      <g key={lado}>
        <rect x={rect[0]} y={rect[1]} width={rect[2]} height={rect[3]} fill={color} />
        <text x={txt[0]} y={txt[1]} textAnchor="middle" className="fill-foreground text-[11px] font-semibold">{lado.charAt(0).toUpperCase() + lado.slice(1)}</text>
        <text x={txt[0]} y={txt[1] + 13} textAnchor="middle" className="fill-muted-foreground text-[10px]">{i ? (i.recinto || "—").slice(0, 22) : "sin barrera"}</text>
        <text x={txt[0]} y={txt[1] + 25} textAnchor="middle" className="fill-muted-foreground text-[10px]">{i ? textoEspesor(i) : ""}</text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 640 400" className="h-auto w-full" role="img" aria-label="Plano de la sala con el blindaje de cada muro">
      <rect x={x0} y={y0} width={w} height={h} className="fill-muted/40" />
      {(["norte", "sur", "este", "oeste"] as const).map(muro)}
      <circle cx={320} cy={200} r={6} fill="#dc2626" />
    </svg>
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
