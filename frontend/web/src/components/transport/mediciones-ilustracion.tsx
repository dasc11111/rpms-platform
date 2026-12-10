"use client";

/**
 * Guía visual de las mediciones de tasa de dosis al registrar un envío de
 * material radiactivo:
 *
 *   1. Contacto con el bulto
 *   2. A 1 metro del bulto
 *   3. Contacto con el vehículo (furgón compacto rotulado con panel naranja
 *      NU 2915 y etiqueta clase 7)
 *
 * Es un SVG esquemático en línea. Los visores de los detectores muestran en
 * vivo lo que se va escribiendo en el formulario, y los mismos números 1-2-3
 * aparecen junto a cada campo.
 */

import { useEffect, useId, useState } from "react";

const INK = "#0b2b33";
const LINE = "#5b6f78";
const TEAL = "#007481";
const ORANGE = "#f08a00";
const YELLOW = "#ffd200";
const DANGER = "#c3102f";

export type PasoMedicion = 1 | 2 | 3;

/* ─────────────────────────── Piezas del dibujo ─────────────────────────── */

/** Trébol radiactivo centrado en (0,0), radio exterior r. */
function Trebol({ r, color = INK }: { r: number; color?: string }) {
  const inner = r * 0.3;
  const hub = r * 0.17;
  const pala = (a: number) => {
    const a1 = ((a - 30) * Math.PI) / 180;
    const a2 = ((a + 30) * Math.PI) / 180;
    const p = (rad: number, ang: number) => `${(rad * Math.cos(ang)).toFixed(2)} ${(rad * Math.sin(ang)).toFixed(2)}`;
    return `M ${p(inner, a1)} L ${p(r, a1)} A ${r} ${r} 0 0 1 ${p(r, a2)} L ${p(inner, a2)} A ${inner} ${inner} 0 0 0 ${p(inner, a1)} Z`;
  };
  return (
    <g fill={color}>
      <circle r={hub} />
      <path d={pala(-90)} />
      <path d={pala(30)} />
      <path d={pala(150)} />
    </g>
  );
}

/** Etiqueta / placa clase 7: rombo con mitad superior amarilla y "7" abajo. */
function RomboClase7({ x, y, size, conNumero = true }: { x: number; y: number; size: number; conNumero?: boolean }) {
  const h = size / 2;
  const uid = useId().replace(/:/g, "");
  return (
    <g transform={`translate(${x} ${y})`}>
      <clipPath id={`r7-${uid}`}>
        <path d={`M 0 ${-h} L ${h} 0 L 0 ${h} L ${-h} 0 Z`} />
      </clipPath>
      <g clipPath={`url(#r7-${uid})`}>
        <rect x={-h} y={-h} width={size} height={h} fill={YELLOW} />
        <rect x={-h} y={0} width={size} height={h} fill="#fff" />
      </g>
      <path d={`M 0 ${-h} L ${h} 0 L 0 ${h} L ${-h} 0 Z`} fill="none" stroke={INK} strokeWidth={1.4} />
      <path
        d={`M 0 ${-h + 3} L ${h - 3} 0 L 0 ${h - 3} L ${-h + 3} 0 Z`}
        fill="none"
        stroke={INK}
        strokeWidth={0.6}
      />
      <g transform={`translate(0 ${-h * 0.4})`}>
        <Trebol r={h * 0.36} />
      </g>
      {conNumero && (
        <text y={h * 0.78} textAnchor="middle" fontSize={h * 0.42} fontWeight={700} fill={INK}>
          7
        </text>
      )}
    </g>
  );
}

/** Panel naranja con el número NU. */
function PanelNaranja({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill={ORANGE} stroke={INK} strokeWidth={1.6} />
      <text
        x={x + w / 2}
        y={y + h / 2 + 4.5}
        textAnchor="middle"
        fontSize={13}
        fontWeight={800}
        letterSpacing={0.6}
        fill={INK}
      >
        2915
      </text>
    </g>
  );
}

function fmt(v: string) {
  if (v.trim() === "") return "– –";
  const n = Number(v);
  if (Number.isNaN(n)) return "– –";
  if (n >= 1000) return Math.round(n).toString();
  if (n >= 100) return n.toFixed(0);
  if (n >= 10) return n.toFixed(1);
  return n.toFixed(2);
}

/**
 * Detector portátil (tipo monitor de área con sonda). La punta de la sonda
 * queda exactamente en (tx, ty).
 */
function Detector({
  tx,
  ty,
  sonda,
  valor,
  alerta,
  paso,
  activo,
}: {
  tx: number;
  ty: number;
  sonda: "abajo" | "izquierda";
  valor: string;
  alerta: boolean;
  paso: PasoMedicion;
  activo: boolean;
}) {
  const W = 62;
  const H = 38;
  const L = 16; // largo de la sonda
  // Esquina superior izquierda del cuerpo
  const bx = sonda === "abajo" ? tx - W / 2 : tx + L;
  const by = sonda === "abajo" ? ty - L - H : ty - H / 2;
  const visor = alerta ? DANGER : TEAL;
  return (
    <g>
      {/* halo de contacto */}
      <circle cx={tx} cy={ty} r={activo ? 9 : 6} fill={TEAL} opacity={activo ? 0.22 : 0.14} />
      {/* sonda */}
      {sonda === "abajo" ? (
        <rect x={tx - 5} y={ty - L} width={10} height={L} rx={2} fill="#dfe6ea" stroke={INK} strokeWidth={1.3} />
      ) : (
        <rect x={tx} y={ty - 5} width={L} height={10} rx={2} fill="#dfe6ea" stroke={INK} strokeWidth={1.3} />
      )}
      {/* asa */}
      <path
        d={`M ${bx + 12} ${by} V ${by - 9} Q ${bx + 12} ${by - 13} ${bx + 16} ${by - 13} H ${bx + W - 16} Q ${bx + W - 12} ${by - 13} ${bx + W - 12} ${by - 9} V ${by}`}
        fill="none"
        stroke={INK}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {/* cuerpo */}
      <rect x={bx} y={by} width={W} height={H} rx={6} fill="#fff" stroke={INK} strokeWidth={1.6} />
      <rect x={bx + 5} y={by + 5} width={W - 10} height={20} rx={2.5} fill={visor} />
      <text
        x={bx + W / 2}
        y={by + 19.5}
        textAnchor="middle"
        fontSize={12}
        fontWeight={700}
        fill="#fff"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {fmt(valor)}
      </text>
      <text x={bx + W / 2} y={by + 34} textAnchor="middle" fontSize={7.5} fontWeight={600} fill={INK}>
        µSv/h
      </text>
      {/* número del paso */}
      <g transform={`translate(${bx + W} ${by})`}>
        <circle r={10} fill={activo ? TEAL : "#fff"} stroke={TEAL} strokeWidth={2} />
        <text y={4.3} textAnchor="middle" fontSize={12} fontWeight={800} fill={activo ? "#fff" : TEAL}>
          {paso}
        </text>
      </g>
    </g>
  );
}

/* ─────────────────────────────── Escenas ─────────────────────────────── */

const SUELO = 218;

function EscenaBulto({
  contacto,
  unMetro,
  alerta1m,
  activo,
}: {
  contacto: string;
  unMetro: string;
  alerta1m: boolean;
  activo: PasoMedicion | null;
}) {
  // Bulto: caja de 92 × 78 apoyada en el suelo
  const x0 = 34;
  const w = 92;
  const h = 78;
  const y0 = SUELO - h;
  const caraDer = x0 + w;
  const sonda1m = caraDer + 128; // distancia esquemática equivalente a 1 m
  const cy = y0 + h / 2;
  return (
    <g>
      {/* caja con un poco de volumen */}
      <path d={`M ${x0} ${y0} l 12 -10 h ${w} l -12 10 Z`} fill="#e3d2b4" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <path d={`M ${caraDer} ${y0} l 12 -10 v ${h} l -12 10 Z`} fill="#d2bd98" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <rect x={x0} y={y0} width={w} height={h} fill="#efe2c8" stroke={INK} strokeWidth={1.6} />
      <RomboClase7 x={x0 + w / 2} y={cy + 2} size={44} />

      {/* 1: contacto, sonda apoyada sobre la tapa */}
      <Detector tx={x0 + w / 2 + 6} ty={y0 - 5} sonda="abajo" valor={contacto} alerta={false} paso={1} activo={activo === 1} />

      {/* 2: a 1 m de la superficie */}
      <Detector tx={sonda1m} ty={cy} sonda="izquierda" valor={unMetro} alerta={alerta1m} paso={2} activo={activo === 2} />

      {/* cota de 1 m */}
      <g stroke={TEAL} strokeWidth={1.3}>
        <line x1={caraDer + 12} y1={cy} x2={sonda1m - 3} y2={cy} strokeDasharray="4 4" opacity={0.75} />
        <line x1={caraDer + 12} y1={SUELO + 6} x2={caraDer + 12} y2={SUELO + 24} />
        <line x1={sonda1m} y1={cy + 8} x2={sonda1m} y2={SUELO + 24} strokeDasharray="2 3" />
        <line x1={caraDer + 16} y1={SUELO + 15} x2={sonda1m - 4} y2={SUELO + 15} />
      </g>
      <path d={`M ${caraDer + 12} ${SUELO + 15} l 7 -4 v 8 Z`} fill={TEAL} />
      <path d={`M ${sonda1m} ${SUELO + 15} l -7 -4 v 8 Z`} fill={TEAL} />
      <rect x={(caraDer + 12 + sonda1m) / 2 - 17} y={SUELO + 7} width={34} height={16} rx={3} fill="#fff" />
      <text x={(caraDer + 12 + sonda1m) / 2} y={SUELO + 19.5} textAnchor="middle" fontSize={13} fontWeight={800} fill={TEAL}>
        1 m
      </text>
    </g>
  );
}

function EscenaFurgon({
  vehiculo,
  alertaVehiculo,
  activo,
}: {
  vehiculo: string;
  alertaVehiculo: boolean;
  activo: PasoMedicion | null;
}) {
  // Furgón compacto mirando a la izquierda, silueta genérica
  const ox = 352;
  const r = 19; // radio de rueda
  const rd = ox + 66; // rueda delantera
  const rt = ox + 288; // rueda trasera
  const piso = SUELO - r; // eje
  const base = SUELO - 12; // borde inferior de la carrocería
  const trasera = ox + 352;
  const carroceria = [
    `M ${ox + 4} ${base}`,
    `V ${base - 30}`,
    `Q ${ox + 4} ${base - 44} ${ox + 18} ${base - 47}`, // morro
    `L ${ox + 64} ${base - 58}`, // capó
    `Q ${ox + 72} ${base - 60} ${ox + 78} ${base - 66}`,
    `L ${ox + 118} ${base - 108}`, // parabrisas
    `Q ${ox + 124} ${base - 114} ${ox + 134} ${base - 114}`,
    `H ${trasera - 10}`, // techo
    `Q ${trasera} ${base - 114} ${trasera} ${base - 104}`,
    `V ${base}`, // portón trasero
    `H ${rt + r + 8}`,
    `A ${r + 7} ${r + 7} 0 0 0 ${rt - r - 8} ${base}`,
    `H ${rd + r + 8}`,
    `A ${r + 7} ${r + 7} 0 0 0 ${rd - r - 8} ${base}`,
    "Z",
  ].join(" ");
  const cyCarga = base - 48;
  return (
    <g>
      {/* carrocería */}
      <path d={carroceria} fill="#fff" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      {/* parachoques */}
      <rect x={ox} y={base - 16} width={24} height={10} rx={3} fill="#c9d3d8" stroke={INK} strokeWidth={1.2} />
      <rect x={trasera - 6} y={base - 16} width={12} height={10} rx={3} fill="#c9d3d8" stroke={INK} strokeWidth={1.2} />
      {/* faro */}
      <path d={`M ${ox + 10} ${base - 40} l 18 -4 v 8 l -16 2 Z`} fill="#eef3f5" stroke={INK} strokeWidth={1} />
      {/* ventana delantera y puerta */}
      <path
        d={`M ${ox + 92} ${base - 66} L ${ox + 120} ${base - 102} H ${ox + 170} V ${base - 66} Z`}
        fill="#cfe2e8"
        stroke={INK}
        strokeWidth={1.3}
        strokeLinejoin="round"
      />
      <path d={`M ${ox + 84} ${base - 66} V ${base - 4} M ${ox + 176} ${base - 110} V ${base - 4}`} stroke={LINE} strokeWidth={1.2} fill="none" />
      <rect x={ox + 156} y={base - 58} width={10} height={3} rx={1.5} fill={LINE} />
      {/* puerta lateral corredera */}
      <path d={`M ${ox + 248} ${base - 110} V ${base - 4}`} stroke={LINE} strokeWidth={1.2} />
      <path d={`M ${ox + 182} ${base - 104} H ${ox + 244}`} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />
      <rect x={ox + 186} y={base - 58} width={10} height={3} rx={1.5} fill={LINE} />
      {/* espejo */}
      <path d={`M ${ox + 92} ${base - 66} l -6 -8 h -6 v 8 Z`} fill="#c9d3d8" stroke={INK} strokeWidth={1} />

      {/* bulto dentro del área de carga (oculto) */}
      <rect
        x={trasera - 54}
        y={base - 68}
        width={42}
        height={40}
        fill="none"
        stroke={LINE}
        strokeWidth={1.2}
        strokeDasharray="4 3"
      />
      <g transform={`translate(${trasera - 33} ${base - 48})`} opacity={0.55}>
        <Trebol r={9} color={LINE} />
      </g>

      {/* rotulación: placa clase 7 y panel naranja NU 2915 */}
      <RomboClase7 x={ox + 212} y={base - 52} size={50} />
      <PanelNaranja x={ox + 262} y={base - 98} w={58} h={24} />

      {/* ruedas */}
      {[rd, rt].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={piso} r={r} fill={INK} />
          <circle cx={cx} cy={piso} r={r * 0.5} fill="#c9d3d8" />
          <circle cx={cx} cy={piso} r={r * 0.15} fill={INK} />
        </g>
      ))}

      {/* 3: contacto con el vehículo, a la altura del bulto */}
      <Detector tx={trasera} ty={cyCarga} sonda="izquierda" valor={vehiculo} alerta={alertaVehiculo} paso={3} activo={activo === 3} />
    </g>
  );
}

/* ─────────────────────────────── Componente ─────────────────────────────── */

const CLAVE_VISIBLE = "rpms.transporte.guiaMediciones";

export function MedicionesIlustracion({
  contacto,
  unMetro,
  vehiculo,
  alerta1m = false,
  alertaVehiculo = false,
  activo = null,
}: {
  contacto: string;
  unMetro: string;
  vehiculo: string;
  alerta1m?: boolean;
  alertaVehiculo?: boolean;
  /** Paso cuyo campo tiene el foco; se resalta en el dibujo. */
  activo?: PasoMedicion | null;
}) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(CLAVE_VISIBLE) === "0") setVisible(false);
    } catch {
      /* sin almacenamiento local */
    }
  }, []);
  function alternar() {
    const v = !visible;
    setVisible(v);
    try {
      window.localStorage.setItem(CLAVE_VISIBLE, v ? "1" : "0");
    } catch {
      /* sin almacenamiento local */
    }
  }

  return (
    <section className="rounded-md border border-border bg-surface-elevated">
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <h3 className="text-sm font-semibold text-foreground">Cómo tomar las mediciones</h3>
        <button
          type="button"
          onClick={alternar}
          aria-expanded={visible}
          className="rounded px-2 py-1 text-xs font-medium text-accent hover:bg-accent-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {visible ? "Ocultar guía" : "Ver guía"}
        </button>
      </div>

      {visible && (
        <div className="border-t border-border px-3 pb-3 pt-2">
          <svg
            viewBox="0 0 800 262"
            className="h-auto w-full"
            role="img"
            aria-labelledby="guia-mediciones-titulo guia-mediciones-desc"
            fontFamily="inherit"
          >
            <title id="guia-mediciones-titulo">Puntos de medición de tasa de dosis en un envío</title>
            <desc id="guia-mediciones-desc">
              1: detector con la sonda apoyada sobre el bulto. 2: detector a 1 metro de la superficie del bulto. 3: detector
              con la sonda apoyada en la carrocería del furgón, rotulado con placa clase 7 y panel naranja NU 2915, a la
              altura donde va el bulto.
            </desc>
            {/* suelo */}
            <line x1={14} y1={SUELO} x2={318} y2={SUELO} stroke={LINE} strokeWidth={1.2} />
            <line x1={344} y1={SUELO} x2={792} y2={SUELO} stroke={LINE} strokeWidth={1.2} />
            <line x1={332} y1={24} x2={332} y2={250} stroke="#c7d1d6" strokeWidth={1} strokeDasharray="3 4" />

            <text x={16} y={30} fontSize={13} fontWeight={700} fill={INK}>
              Bulto
            </text>
            <text x={348} y={30} fontSize={13} fontWeight={700} fill={INK}>
              Vehículo de transporte
            </text>

            <EscenaBulto contacto={contacto} unMetro={unMetro} alerta1m={alerta1m} activo={activo} />
            <EscenaFurgon vehiculo={vehiculo} alertaVehiculo={alertaVehiculo} activo={activo} />

            {/* rótulos del furgón */}
            <text x={566} y={250} textAnchor="middle" fontSize={10.5} fill={LINE}>
              Placa clase 7 y panel NU 2915 en ambos costados
            </text>
          </svg>

          <ol className="mt-2 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
            <li className="flex gap-2">
              <PasoNumero n={1} />
              <span>
                <b className="font-semibold text-foreground">Contacto con el bulto.</b> Sonda apoyada en la superficie;
                anota el valor más alto.
              </span>
            </li>
            <li className="flex gap-2">
              <PasoNumero n={2} />
              <span>
                <b className="font-semibold text-foreground">A 1 m del bulto.</b> Debe ser menor a 100 µSv/h. El IT es
                este valor dividido por 10.
              </span>
            </li>
            <li className="flex gap-2">
              <PasoNumero n={3} />
              <span>
                <b className="font-semibold text-foreground">Contacto con el vehículo.</b> Recorre la carrocería frente
                al bulto; debe ser menor a 2000 µSv/h.
              </span>
            </li>
          </ol>
        </div>
      )}
    </section>
  );
}

/** Número de paso, igual al del dibujo; se usa también en las etiquetas del formulario. */
export function PasoNumero({ n }: { n: PasoMedicion }) {
  return (
    <span
      aria-hidden
      className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 border-accent text-[10px] font-extrabold leading-none text-accent"
    >
      {n}
    </span>
  );
}
