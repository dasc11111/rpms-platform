/**
 * Esquemas didácticos (SVG) de cada montaje de prueba del TECDOC‑602.
 * Colores fijos del tema «Clínico intenso» para que se impriman igual.
 */
import type * as React from "react";
import type { Diagrama } from "@/lib/qc-tecdoc";

const T = "#007481"; // teal
const P = "#0b2b33"; // petróleo
const G = "#94a3b8"; // gris
const L = "#e6eef0"; // fondo claro
const R = "#d97706"; // fuente / radiación
const txt = { fontSize: 10, fill: "#334155", fontFamily: "Inter, system-ui, sans-serif" } as const;

function Fuente({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r + 5} fill={R} opacity={0.15} />
      <circle cx={x} cy={y} r={r} fill={R} />
    </g>
  );
}

function Rayos({ x, y, a0, a1, len = 40 }: { x: number; y: number; a0: number; a1: number; len?: number }) {
  const out = [];
  for (let a = a0; a <= a1; a += (a1 - a0) / 4) {
    const r = (a * Math.PI) / 180;
    out.push(<line key={a} x1={x} y1={y} x2={x + Math.cos(r) * len} y2={y + Math.sin(r) * len} stroke={R} strokeWidth={1} strokeDasharray="3 3" />);
  }
  return <g>{out}</g>;
}

const D: Record<Diagrama, () => React.ReactElement> = {
  pozo: () => (
    <>
      <rect x={110} y={30} width={100} height={120} rx={6} fill={G} opacity={0.35} />
      <text x={215} y={45} {...txt}>Blindaje de plomo</text>
      <rect x={130} y={60} width={60} height={60} rx={4} fill={T} opacity={0.85} />
      <text x={138} y={135} {...txt} fill="#fff">NaI(Tl)</text>
      <rect x={150} y={40} width={20} height={55} rx={3} fill="#fff" stroke={P} />
      <rect x={153} y={70} width={14} height={20} rx={2} fill={R} opacity={0.8} />
      <text x={30} y={80} {...txt}>Vial con la fuente</text>
      <line x1={110} y1={77} x2={150} y2={80} stroke={P} strokeWidth={0.8} />
      <rect x={140} y={120} width={40} height={22} fill={P} />
      <text x={186} y={136} {...txt}>Fotomultiplicador</text>
    </>
  ),
  sonda: () => (
    <>
      <ellipse cx={70} cy={95} rx={28} ry={40} fill={L} stroke={G} />
      <text x={36} y={150} {...txt}>Fantoma de cuello</text>
      <Fuente x={78} y={95} />
      <Rayos x={78} y={95} a0={-12} a1={12} len={120} />
      <rect x={200} y={75} width={70} height={40} rx={4} fill={T} />
      <polygon points="200,70 180,60 180,130 200,120" fill={G} />
      <text x={205} y={100} {...txt} fill="#fff">Detector</text>
      <line x1={78} y1={150} x2={190} y2={150} stroke={P} markerEnd="url(#fl)" markerStart="url(#fl)" />
      <text x={110} y={165} {...txt}>Distancia fija (p. ej. 25 cm)</text>
    </>
  ),
  flood: () => (
    <>
      <rect x={70} y={30} width={180} height={50} rx={6} fill={P} />
      <text x={120} y={60} {...txt} fill="#fff">Cabezal (detector)</text>
      <rect x={70} y={80} width={180} height={12} fill={G} />
      <text x={255} y={90} {...txt}>Colimador</text>
      <rect x={75} y={115} width={170} height={8} rx={2} fill={R} opacity={0.85} />
      <text x={95} y={140} {...txt}>Fuente plana de Co‑57 (extrínseca)</text>
      <text x={40} y={160} {...txt} fill={T}>o fuente puntual a ≥ 5 × el campo,</text>
      <text x={40} y={173} {...txt} fill={T}>sin colimador (intrínseca)</text>
      {[90, 130, 170, 210].map((x) => <line key={x} x1={x} y1={113} x2={x} y2={95} stroke={R} strokeDasharray="3 2" />)}
    </>
  ),
  barras: () => (
    <>
      <rect x={100} y={20} width={140} height={140} fill={L} stroke={P} />
      {[0, 1, 2, 3].map((q) => {
        const x0 = 100 + (q % 2) * 70, y0 = 20 + Math.floor(q / 2) * 70;
        const w = [3, 4, 5, 6][q] ?? 4;
        const lines = [];
        for (let i = 0; i < 70 / (w * 2); i++) {
          lines.push(q % 3 === 0
            ? <rect key={i} x={x0 + i * w * 2 + 2} y={y0 + 4} width={w} height={62} fill={P} />
            : <rect key={i} x={x0 + 4} y={y0 + i * w * 2 + 2} width={62} height={w} fill={P} />);
        }
        return <g key={q}>{lines}</g>;
      })}
      <text x={20} y={60} {...txt}>4 cuadrantes</text>
      <text x={20} y={74} {...txt}>de barras de</text>
      <text x={20} y={88} {...txt}>plomo (mm)</text>
      <text x={248} y={70} {...txt}>Rotar 90°</text>
      <text x={248} y={84} {...txt}>entre adquisiciones</text>
    </>
  ),
  espectro: () => (
    <>
      <line x1={30} y1={150} x2={300} y2={150} stroke={P} />
      <line x1={30} y1={150} x2={30} y2={20} stroke={P} />
      <rect x={170} y={25} width={60} height={125} fill={T} opacity={0.12} />
      <text x={175} y={20} {...txt} fill={T}>Ventana ±10 %</text>
      <path d="M30,140 C70,120 110,115 140,120 C160,122 170,110 185,60 C192,35 208,35 215,60 C230,110 240,140 300,148" fill="none" stroke={T} strokeWidth={2.2} />
      <line x1={200} y1={40} x2={200} y2={150} stroke={R} strokeDasharray="3 3" />
      <line x1={186} y1={87} x2={214} y2={87} stroke={P} />
      <text x={218} y={90} {...txt}>FWHM</text>
      <text x={60} y={110} {...txt}>Dispersión Compton</text>
      <text x={190} y={165} {...txt}>Fotopico</text>
      <text x={270} y={165} {...txt}>keV</text>
    </>
  ),
  cor: () => (
    <>
      <circle cx={210} cy={92} r={55} fill="none" stroke={G} strokeDasharray="4 4" />
      <circle cx={210} cy={92} r={3} fill={P} />
      <text x={216} y={89} {...txt}>Eje de rotación</text>
      <Fuente x={245} y={72} r={4} />
      <rect x={190} y={17} width={40} height={14} fill={P} />
      <rect x={190} y={153} width={40} height={14} fill={P} />
      <text x={236} y={28} {...txt}>Cabezal 1</text>
      <text x={236} y={165} {...txt}>Cabezal 2 (180°)</text>
      <path d="M150,92 A60,60 0 0 1 210,32" fill="none" stroke={T} strokeWidth={1.5} markerEnd="url(#fl)" />
      <text x={16} y={60} {...txt}>Fuente puntual fuera</text>
      <text x={16} y={74} {...txt}>del eje; el software</text>
      <text x={16} y={88} {...txt}>ajusta la sinusoide y</text>
      <text x={16} y={102} {...txt}>entrega el</text>
      <text x={16} y={116} {...txt}>desplazamiento (píxel)</text>
    </>
  ),
  jaszczak: () => (
    <>
      <ellipse cx={160} cy={45} rx={80} ry={16} fill={L} stroke={P} />
      <rect x={80} y={45} width={160} height={100} fill={L} stroke="none" />
      <line x1={80} y1={45} x2={80} y2={145} stroke={P} />
      <line x1={240} y1={45} x2={240} y2={145} stroke={P} />
      <ellipse cx={160} cy={145} rx={80} ry={16} fill={L} stroke={P} />
      {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={110 + i * 20} cy={80} r={3 + i} fill="#fff" stroke={P} />)}
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={100 + i * 22} y={110} width={2 + i * 1.5} height={30} fill={P} opacity={0.75} />)}
      <text x={250} y={84} {...txt}>Esferas frías</text>
      <text x={250} y={128} {...txt}>Varillas (sectores)</text>
      <text x={95} y={175} {...txt}>Fantoma lleno de Tc‑99m homogéneo</text>
    </>
  ),
  cilindro: () => (
    <>
      <rect x={60} y={30} width={200} height={120} rx={60} fill="none" stroke={P} strokeWidth={10} opacity={0.85} />
      <text x={110} y={22} {...txt}>Anillo de detectores PET</text>
      <rect x={120} y={70} width={80} height={40} rx={8} fill={T} opacity={0.35} stroke={T} />
      <circle cx={160} cy={90} r={14} fill="none" stroke={R} strokeWidth={1.5} />
      <text x={110} y={130} {...txt}>Cilindro uniforme + ROI</text>
      <text x={60} y={170} {...txt}>SUV = C(imagen) ÷ (A decaída / V) → debe ser 1,00</text>
    </>
  ),
  agua: () => (
    <>
      <circle cx={160} cy={90} r={60} fill={L} stroke={P} strokeWidth={2} />
      <circle cx={160} cy={90} r={15} fill="none" stroke={T} strokeWidth={2} />
      <text x={180} y={88} {...txt} fill={T}>ROI central</text>
      <text x={100} y={168} {...txt}>Fantoma de agua: media 0 HU, ruido σ</text>
    </>
  ),
  chi2: () => (
    <>
      <line x1={30} y1={150} x2={300} y2={150} stroke={P} />
      {[96, 101, 99, 104, 98, 100, 102, 97, 103, 100].map((h, i) => (
        <rect key={i} x={40 + i * 25} y={150 - (h - 80) * 5} width={16} height={(h - 80) * 5} fill={T} opacity={0.8} />
      ))}
      <line x1={30} y1={50} x2={300} y2={50} stroke={R} strokeDasharray="4 3" />
      <text x={36} y={44} {...txt}>Media</text>
      <text x={40} y={168} {...txt}>10 conteos sin mover la fuente → χ² = Σ(N − N̄)² / N̄</text>
    </>
  ),
  checklist: () => (
    <>
      <rect x={110} y={20} width={110} height={145} rx={6} fill="#fff" stroke={P} />
      <rect x={140} y={12} width={50} height={16} rx={3} fill={P} />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x={122} y={42 + i * 24} width={12} height={12} rx={2} fill="none" stroke={T} />
          <path d={`M124,${48 + i * 24} l3,4 l6,-8`} fill="none" stroke={T} strokeWidth={2} />
          <rect x={142} y={45 + i * 24} width={64} height={6} rx={3} fill={G} opacity={0.5} />
        </g>
      ))}
      <text x={230} y={90} {...txt}>Inspección visual</text>
      <text x={230} y={104} {...txt}>y funcional</text>
    </>
  ),
  fondo: () => (
    <>
      <rect x={110} y={50} width={100} height={70} rx={6} fill={T} opacity={0.85} />
      <text x={130} y={90} {...txt} fill="#fff">Detector</text>
      <text x={95} y={140} {...txt}>Sin fuentes en la sala ni cerca</text>
      <line x1={40} y1={40} x2={80} y2={60} stroke={G} strokeDasharray="3 3" />
      <line x1={280} y1={45} x2={235} y2={65} stroke={G} strokeDasharray="3 3" />
      <text x={30} y={30} {...txt}>Radiación de fondo</text>
      <text x={60} y={168} {...txt} fill={R}>Aumento ≥ 20 % → buscar contaminación</text>
    </>
  ),
  activimetro: () => (
    <>
      <rect x={100} y={30} width={90} height={125} rx={10} fill={G} opacity={0.35} />
      <rect x={125} y={30} width={40} height={95} rx={4} fill="#fff" stroke={P} />
      <rect x={132} y={70} width={26} height={40} rx={3} fill={R} opacity={0.8} />
      <text x={30} y={80} {...txt}>Vial / fuente</text>
      <text x={30} y={94} {...txt}>en el inserto</text>
      <rect x={210} y={60} width={90} height={50} rx={6} fill={P} />
      <text x={222} y={90} {...txt} fill="#7dd3c0" fontSize={14}>370,2 MBq</text>
      <text x={210} y={128} {...txt}>Lectura</text>
      <text x={95} y={172} {...txt}>Cámara de ionización de pozo</text>
    </>
  ),
  registro: () => (
    <>
      <circle cx={130} cy={90} r={40} fill={T} opacity={0.25} stroke={T} />
      <circle cx={142} cy={86} r={40} fill={R} opacity={0.18} stroke={R} />
      <circle cx={130} cy={90} r={3} fill={T} />
      <circle cx={142} cy={86} r={3} fill={R} />
      <line x1={130} y1={90} x2={142} y2={86} stroke={P} />
      <text x={190} y={80} {...txt}>Centroides de cada</text>
      <text x={190} y={94} {...txt}>ventana / modalidad:</text>
      <text x={190} y={108} {...txt}>se mide el desplazamiento</text>
    </>
  ),
};

export function DiagramaPrueba({ tipo, className }: { tipo: Diagrama; className?: string }) {
  const C = D[tipo] ?? D.checklist;
  return (
    <svg viewBox="0 0 320 180" role="img" aria-label="Esquema del montaje de la prueba" className={className ?? "h-auto w-full"}>
      <defs>
        <marker id="fl" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={P} />
        </marker>
      </defs>
      <rect x={0} y={0} width={320} height={180} rx={8} fill="#f6f9fa" />
      <C />
    </svg>
  );
}
