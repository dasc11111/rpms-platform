"use client";

import * as React from "react";
import { Button } from "@/components/ui";
import { fmt } from "@/lib/blindaje-linac-wizard";
import { distanciaDigitalizada, type EtiquetaIsodosis, type PuntoExtraido } from "@/lib/blindaje-isodosis-extraccion";
import { CampoNumero, Resultado } from "../blindaje-linac/campos";

/** Pagina del PDF dibujada como imagen, con lo necesario para ubicar los textos sobre ella. */
export interface PaginaImagen {
  pagina: number;
  url: string;
  ancho: number;
  alto: number;
  /** Pixeles de la imagen por unidad PDF. */
  escala: number;
  /** Alto de la pagina en unidades PDF (el origen PDF esta abajo a la izquierda). */
  altoPdf: number;
}

type Modo = "isocentro" | "escala1" | "escala2" | "punto";
type Pt = { x: number; y: number };

const INSTRUCCION: Record<Modo, string> = {
  isocentro: "1. Haga clic en el isocentro del tomógrafo (centro del gantry) en el dibujo.",
  escala1: "2. Haga clic en el inicio de una distancia conocida (por ejemplo una marca de 0 m o una línea de la grilla).",
  escala2: "3. Haga clic en el final de esa distancia conocida.",
  punto: "4. Elija el valor de una curva y haga clic donde la curva cruza el eje que le interesa. Repita con cada curva.",
};

/**
 * Digitalizador gratuito: sobre la imagen del mapa el usuario marca el isocentro,
 * una distancia conocida para la escala y luego cada curva de isodosis. La
 * distancia de cada punto se calcula con la escala; el valor lo elige el usuario
 * (o un rotulo leido del PDF).
 */
export function DigitalizadorIsodosis({
  paginas,
  etiquetas,
  onAgregar,
  onPedirPagina,
  totalPaginas,
}: {
  paginas: PaginaImagen[];
  etiquetas: EtiquetaIsodosis[];
  onAgregar: (p: PuntoExtraido) => void;
  onPedirPagina: (n: number) => Promise<void>;
  totalPaginas: number;
}) {
  const [idx, setIdx] = React.useState(0);
  const [modo, setModo] = React.useState<Modo>("isocentro");
  const [iso, setIso] = React.useState<Pt | null>(null);
  const [esc1, setEsc1] = React.useState<Pt | null>(null);
  const [esc2, setEsc2] = React.useState<Pt | null>(null);
  const [largoM, setLargoM] = React.useState<number | null>(1);
  const [valor, setValor] = React.useState<number | null>(null);
  const [marcas, setMarcas] = React.useState<{ p: Pt; d: number; v: number }[]>([]);
  const [otra, setOtra] = React.useState<number | null>(null);
  const [cargando, setCargando] = React.useState(false);
  const img = React.useRef<HTMLImageElement>(null);

  const pag = paginas[Math.min(idx, paginas.length - 1)];
  React.useEffect(() => {
    setModo("isocentro"); setIso(null); setEsc1(null); setEsc2(null); setMarcas([]);
  }, [pag?.pagina]);

  if (!pag) return null;
  const pxPorM = esc1 && esc2 && largoM && largoM > 0 ? Math.hypot(esc2.x - esc1.x, esc2.y - esc1.y) / largoM : null;
  const rotulos = etiquetas.filter((e) => e.pagina === pag.pagina);

  const clic = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = img.current?.getBoundingClientRect();
    if (!r) return;
    const p = { x: ((e.clientX - r.left) / r.width) * pag.ancho, y: ((e.clientY - r.top) / r.height) * pag.alto };
    if (modo === "isocentro") { setIso(p); setModo(esc1 && esc2 ? "punto" : "escala1"); return; }
    if (modo === "escala1") { setEsc1(p); setEsc2(null); setModo("escala2"); return; }
    if (modo === "escala2") { setEsc2(p); setModo("punto"); return; }
    if (!iso || !pxPorM || !valor || valor <= 0) return;
    const d = distanciaDigitalizada(iso, p, pxPorM);
    if (d <= 0.05 || d > 20) return;
    const ang = Math.round((Math.atan2(-(p.y - iso.y), p.x - iso.x) * 180) / Math.PI);
    setMarcas((m) => [...m, { p, d, v: valor }]);
    onAgregar({ distanciaM: Math.round(d * 100) / 100, kermaUGy: valor, direccion: `${ang}° en el dibujo`, original: `digitalizado, pág. ${pag.pagina}` });
  };

  const cargarOtra = async () => {
    if (!otra || otra < 1 || otra > totalPaginas) return;
    const ya = paginas.findIndex((x) => x.pagina === otra);
    if (ya >= 0) return setIdx(ya);
    setCargando(true);
    try {
      await onPedirPagina(otra);
      setIdx(paginas.length);
    } finally {
      setCargando(false);
    }
  };

  const r = 6 * (pag.ancho / 900);
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">Digitalizador del mapa (gratuito, funciona sin internet)</div>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {paginas.map((p, i) => (
            <Button key={p.pagina} type="button" size="sm" variant={i === idx ? "primary" : "outline"} onClick={() => setIdx(i)}>Pág. {p.pagina}</Button>
          ))}
          <span className="ml-2 text-muted-foreground">otra:</span>
          <input type="number" min={1} max={totalPaginas} aria-label="Número de página" className="h-8 w-16 rounded border border-border bg-background px-2" value={otra ?? ""} onChange={(e) => setOtra(e.target.value ? Number(e.target.value) : null)} />
          <Button type="button" size="sm" variant="outline" onClick={cargarOtra} loading={cargando}>Ver</Button>
        </div>
      </div>
      <Resultado estado="info">{INSTRUCCION[modo]}</Resultado>
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoNumero etiqueta="Distancia conocida entre los 2 clics de escala" unidad="m" valor={largoM} onCambio={setLargoM} ayuda={pxPorM ? `Escala: ${fmt(pxPorM, 1)} px por metro` : "Ej. 1 m entre dos líneas de la grilla."} />
        <CampoNumero etiqueta="Valor de la curva a marcar" unidad="µGy" valor={valor} onCambio={setValor} ayuda="Escríbalo o elija un rótulo leído del PDF (marcados en naranjo)." />
        <div className="flex flex-wrap items-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setModo("isocentro")}>Marcar isocentro</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setModo("escala1")}>Marcar escala</Button>
        </div>
      </div>
      {rotulos.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="text-muted-foreground">Rótulos leídos en esta página:</span>
          {rotulos.map((e, i) => (
            <Button key={i} type="button" size="sm" variant={valor === e.kermaUGy ? "primary" : "outline"} onClick={() => { setValor(e.kermaUGy); if (iso && pxPorM) setModo("punto"); }}>
              {e.original}
            </Button>
          ))}
        </div>
      )}
      <div className="relative cursor-crosshair overflow-auto rounded border border-border bg-white" onClick={clic}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={pag.url} alt={`Página ${pag.pagina} del PDF`} className="block w-full select-none" draggable={false} />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${pag.ancho} ${pag.alto}`} preserveAspectRatio="none">
          {rotulos.map((e, i) => (
            <circle key={i} cx={e.x * pag.escala} cy={(pag.altoPdf - e.y) * pag.escala} r={r * 1.6} fill="none" stroke="#f59e0b" strokeWidth={r / 2.5} />
          ))}
          {esc1 && esc2 && <line x1={esc1.x} y1={esc1.y} x2={esc2.x} y2={esc2.y} stroke="#2563eb" strokeWidth={r / 2} />}
          {esc1 && <circle cx={esc1.x} cy={esc1.y} r={r} fill="#2563eb" />}
          {esc2 && <circle cx={esc2.x} cy={esc2.y} r={r} fill="#2563eb" />}
          {iso && <circle cx={iso.x} cy={iso.y} r={r * 1.3} fill="#dc2626" />}
          {iso && marcas.map((m, i) => <line key={`l${i}`} x1={iso.x} y1={iso.y} x2={m.p.x} y2={m.p.y} stroke="#16a34a" strokeWidth={r / 3} strokeDasharray={`${r} ${r}`} />)}
          {marcas.map((m, i) => (
            <g key={i}>
              <circle cx={m.p.x} cy={m.p.y} r={r} fill="#16a34a" />
              <text x={m.p.x + r * 1.5} y={m.p.y - r} fontSize={r * 2.4} fill="#16a34a" fontWeight="bold">{`${fmt(m.v)} µGy · ${fmt(m.d, 2)} m`}</text>
            </g>
          ))}
        </svg>
      </div>
      <p className="text-xs text-muted-foreground">
        Rojo: isocentro · azul: escala · verde: puntos agregados a la tabla. Cada punto queda en la tabla de revisión, donde puede corregirlo o quitarlo.
        Para mayor precisión use una escala larga (por ejemplo 2 o 3 m) y marque los cruces sobre el mismo eje.
      </p>
    </div>
  );
}
