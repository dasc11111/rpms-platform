"use client";

import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { fmt, type DisenoLinac, type ResultadoDiseno, type UbicacionBarrera } from "@/lib/blindaje-linac-wizard";

// Vista 3D esquemática del búnker (no a escala de planos reales): el interior
// es fijo (7 × 7 × 3,4 m) y el espesor de cada muro, franja, techo y piso es el
// espesor calculado en el asistente, en metros. Se puede girar (arrastrar),
// acercar (rueda) y desplazar (clic derecho).

const COLOR = {
  primaria: 0xd97706,
  secundaria: 0x94a3b8,
  sinCalcular: 0x475569,
  laberinto: 0x7c3aed,
  puerta: 0xef4444,
  linac: 0xe2e8f0,
  camilla: 0x475569,
  piso: 0xdbe3ec,
};

const INT = { largoX: 7, largoZ: 7, alto: 3.4 };
const ISO_Y = 1.3;
const ESPESOR_DEFECTO_M = 0.6;

type Lado = "norte" | "sur" | "este" | "oeste";

interface DatosBarrera {
  espesorM: number | null;
  franjaM: number | null;
  primaria: boolean;
  recinto: string;
  nombre: string;
}

function datosBarrera(d: DisenoLinac, r: ResultadoDiseno, u: UbicacionBarrera): DatosBarrera | null {
  const b = d.barreras.find((x) => x.ubicacion === u);
  if (!b) return null;
  if (b.tipo === "primaria") {
    const p = r.primarias.find((x) => x.barrera.id === b.id)?.r;
    return { espesorM: p ? p.espesorCm / 100 : null, franjaM: p ? p.anchoFranjaM : null, primaria: true, recinto: b.recinto, nombre: b.nombre };
  }
  const s = r.secundarias.find((x) => x.barrera.id === b.id)?.r;
  return { espesorM: s ? s.espesorFinalCm / 100 : null, franjaM: null, primaria: false, recinto: b.recinto, nombre: b.nombre };
}

function material(color: number, opacidad = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, transparent: opacidad < 1, opacity: opacidad });
}

function caja(w: number, h: number, dz: number, color: number, x: number, y: number, z: number, opacidad = 1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), material(color, opacidad));
  m.position.set(x, y, z);
  const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.35 }));
  m.add(bordes);
  return m;
}

function etiqueta(texto: string, sub: string | null, x: number, y: number, z: number) {
  const div = document.createElement("div");
  div.className = "pointer-events-none select-none rounded-md border border-border bg-surface/90 px-1.5 py-0.5 text-center text-[10px] leading-tight text-foreground shadow-sm";
  const t = document.createElement("div");
  t.className = "font-semibold";
  t.textContent = texto;
  div.appendChild(t);
  if (sub) {
    const s = document.createElement("div");
    s.className = "text-muted-foreground";
    s.textContent = sub;
    div.appendChild(s);
  }
  const o = new CSS2DObject(div);
  o.position.set(x, y, z);
  return o;
}

function construirEscena(d: DisenoLinac, r: ResultadoDiseno, mostrarTecho: boolean): THREE.Group {
  const g = new THREE.Group();
  const hx = INT.largoX / 2;
  const hz = INT.largoZ / 2;
  const ejeNS = d.general.ejeGiro === "norte_sur";

  // Espesor "base" de los tramos de un muro primario fuera de la franja: el
  // mayor espesor secundario calculado, o el 60 % de la franja si no hay.
  const secundarios = (["norte", "sur", "este", "oeste"] as Lado[])
    .map((l) => datosBarrera(d, r, l))
    .filter((x): x is DatosBarrera => !!x && !x.primaria && x.espesorM !== null)
    .map((x) => x.espesorM as number);
  const baseSecundaria = secundarios.length ? Math.max(...secundarios) : null;

  // Piso interior
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(INT.largoX, INT.largoZ), material(COLOR.piso));
  piso.rotation.x = -Math.PI / 2;
  g.add(piso);
  const grilla = new THREE.GridHelper(Math.max(INT.largoX, INT.largoZ), 7, 0x94a3b8, 0xb8c4d3);
  grilla.position.y = 0.002;
  g.add(grilla);

  // Muros
  for (const lado of ["norte", "sur", "este", "oeste"] as Lado[]) {
    const info = datosBarrera(d, r, lado);
    const t = info?.espesorM ?? ESPESOR_DEFECTO_M;
    const calculado = info?.espesorM !== null && info?.espesorM !== undefined;
    const largo = lado === "norte" || lado === "sur" ? INT.largoX : INT.largoZ;
    const signo = lado === "sur" || lado === "este" ? 1 : -1;
    const enX = lado === "este" || lado === "oeste";

    const colocar = (espesor: number, ancho: number, offset: number, color: number) => {
      // offset: desplazamiento a lo largo del muro desde el centro
      const centroNormal = signo * ((enX ? hx : hz) + espesor / 2);
      const m = enX
        ? caja(espesor, INT.alto, ancho, color, centroNormal, INT.alto / 2, offset)
        : caja(ancho, INT.alto, espesor, color, offset, INT.alto / 2, centroNormal);
      g.add(m);
    };

    if (info?.primaria) {
      // Solo hay franja si el haz apunta a este muro
      const franja = Math.min(info.franjaM ?? largo * 0.55, largo + 2 * t);
      const base = Math.min(baseSecundaria ?? t * 0.6, t);
      const largoTotal = largo + 2 * t; // cubre las esquinas
      const tramo = (largoTotal - franja) / 2;
      if (tramo > 0.01) {
        colocar(base, tramo, -(franja / 2 + tramo / 2), calculado ? COLOR.secundaria : COLOR.sinCalcular);
        colocar(base, tramo, franja / 2 + tramo / 2, calculado ? COLOR.secundaria : COLOR.sinCalcular);
      }
      colocar(t, franja, 0, calculado ? COLOR.primaria : COLOR.sinCalcular);
    } else {
      colocar(t, largo + (enX ? 0 : 0), 0, info ? (calculado ? COLOR.secundaria : COLOR.sinCalcular) : COLOR.sinCalcular);
    }

    const distEtiqueta = (enX ? hx : hz) + t + 0.7;
    const nombreLado = lado.charAt(0).toUpperCase() + lado.slice(1);
    const sub = info ? `${info.recinto || "—"} · ${calculado ? `${fmt((info.espesorM as number) * 100, 0)} cm` : "sin calcular"}` : "sin barrera";
    g.add(enX ? etiqueta(nombreLado, sub, signo * distEtiqueta, INT.alto * 0.6, 0) : etiqueta(nombreLado, sub, 0, INT.alto * 0.6, signo * distEtiqueta));
  }

  // Esquinas (rellenan el encuentro de muros)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = datosBarrera(d, r, sx > 0 ? "este" : "oeste");
      const tz = datosBarrera(d, r, sz > 0 ? "sur" : "norte");
      const ex = tx?.primaria ? Math.min(baseSecundaria ?? (tx.espesorM ?? ESPESOR_DEFECTO_M) * 0.6, tx.espesorM ?? ESPESOR_DEFECTO_M) : tx?.espesorM ?? ESPESOR_DEFECTO_M;
      const ez = tz?.primaria ? Math.min(baseSecundaria ?? (tz.espesorM ?? ESPESOR_DEFECTO_M) * 0.6, tz.espesorM ?? ESPESOR_DEFECTO_M) : tz?.espesorM ?? ESPESOR_DEFECTO_M;
      if (!(tz?.primaria) && !(tx?.primaria)) {
        g.add(caja(ex, INT.alto, ez, COLOR.secundaria, sx * (hx + ex / 2), INT.alto / 2, sz * (hz + ez / 2)));
      }
    }
  }

  // Techo
  const techo = datosBarrera(d, r, "techo");
  if (mostrarTecho) {
    const t = techo?.espesorM ?? ESPESOR_DEFECTO_M;
    const franja = techo?.franjaM ?? INT.largoX * 0.55;
    const base = Math.min(baseSecundaria ?? t * 0.6, t);
    // losa base
    g.add(caja(INT.largoX, base, INT.largoZ, COLOR.secundaria, 0, INT.alto + base / 2, 0, 0.35));
    // franja: con eje N-S el haz barre el plano E-O, la franja va de este a oeste centrada en z = 0
    if (techo?.primaria) {
      const extra = t - base;
      if (extra > 0) {
        const m = ejeNS
          ? caja(INT.largoX, extra, Math.min(franja, INT.largoZ), COLOR.primaria, 0, INT.alto + base + extra / 2, 0, 0.55)
          : caja(Math.min(franja, INT.largoX), extra, INT.largoZ, COLOR.primaria, 0, INT.alto + base + extra / 2, 0, 0.55);
        g.add(m);
      }
    }
  }
  if (techo) {
    g.add(etiqueta("Techo", `${techo.recinto || "—"} · ${techo.espesorM !== null ? `${fmt(techo.espesorM * 100, 0)} cm` : "sin calcular"}`, 0, INT.alto + (techo.espesorM ?? 0.6) + 0.8, 0));
  }

  // Piso (solo si hay barrera de piso: losa bajo la sala)
  const pisoB = datosBarrera(d, r, "piso");
  if (pisoB) {
    const t = pisoB.espesorM ?? ESPESOR_DEFECTO_M;
    g.add(caja(INT.largoX, t, INT.largoZ, pisoB.primaria && pisoB.espesorM !== null ? COLOR.primaria : COLOR.secundaria, 0, -t / 2 - 0.01, 0, 0.45));
  }

  // Laberinto y puerta
  const lab = d.laberinto;
  if (lab.tieneLaberinto && ["norte", "sur", "este", "oeste"].includes(lab.ubicacionPuerta)) {
    const l = lab.ubicacionPuerta as Lado;
    const anchoLab = 1.6;
    const grosorLab = 0.5;
    const largoLab = (l === "norte" || l === "sur" ? INT.largoX : INT.largoZ) - 1.8;
    const enX = l === "este" || l === "oeste";
    const s = l === "sur" || l === "este" ? 1 : -1;
    const lim = enX ? hx : hz;
    const posNormal = s * (lim - anchoLab - grosorLab / 2);
    const off = (enX ? INT.largoZ : INT.largoX) / 2 - largoLab / 2; // pegado a un extremo
    g.add(enX
      ? caja(grosorLab, INT.alto, largoLab, COLOR.laberinto, posNormal, INT.alto / 2, off)
      : caja(largoLab, INT.alto, grosorLab, COLOR.laberinto, off, INT.alto / 2, posNormal));
    // Puerta en el extremo opuesto, sobre la cara exterior del muro
    const t = datosBarrera(d, r, l)?.espesorM ?? ESPESOR_DEFECTO_M;
    const pos = s * (lim + t + 0.1);
    const lat = -((enX ? INT.largoZ : INT.largoX) / 2 - 0.8);
    g.add(enX ? caja(0.2, 2.2, 1.4, COLOR.puerta, pos, 1.1, lat) : caja(1.4, 2.2, 0.2, COLOR.puerta, lat, 1.1, pos));
    g.add(enX ? etiqueta("Puerta", lab.recintoPuerta || null, pos + s * 0.6, 2.6, lat) : etiqueta("Puerta", lab.recintoPuerta || null, lat, 2.6, pos + s * 0.6));
  }

  // Acelerador: estativo, brazo (gantry) con cabezal sobre el isocentro, y camilla
  const linac = new THREE.Group();
  const estativo = caja(1.4, 2.4, 1.0, COLOR.linac, 0, 1.2, -1.9);
  const brazo = caja(0.6, 0.5, 1.9, COLOR.linac, 0, ISO_Y + 1.25, -0.95);
  const cabezal = caja(0.7, 0.6, 0.7, COLOR.linac, 0, ISO_Y + 0.95, 0);
  const camilla = caja(0.55, 0.12, 2.2, COLOR.camilla, 0, ISO_Y - 0.25, 1.1);
  const pedestal = caja(0.35, ISO_Y - 0.3, 0.6, COLOR.camilla, 0, (ISO_Y - 0.3) / 2, 1.6);
  linac.add(estativo, brazo, cabezal, camilla, pedestal);
  // El eje de giro del gantry va a lo largo de la camilla: con eje N-S queda en z.
  if (!ejeNS) linac.rotation.y = Math.PI / 2;
  g.add(linac);
  const iso = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
  iso.position.set(0, ISO_Y, 0);
  g.add(iso);
  // Plano de rotación del haz
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.012, 8, 64), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  anillo.position.set(0, ISO_Y, 0);
  if (ejeNS) anillo.rotation.y = 0; // anillo en el plano x-y (gira alrededor de z)
  else anillo.rotation.y = Math.PI / 2;
  g.add(anillo);

  return g;
}

function liberar(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) mat.dispose();
    if (o instanceof CSS2DObject) o.element.remove();
  });
}

export function Bunker3D({ diseno, resultado, mostrarTecho, onSinWebGL, reinicio }: {
  diseno: DisenoLinac;
  resultado: ResultadoDiseno;
  mostrarTecho: boolean;
  onSinWebGL: () => void;
  reinicio: number;
}) {
  const contRef = React.useRef<HTMLDivElement>(null);
  const estado = React.useRef<{
    renderer: THREE.WebGLRenderer;
    etiquetas: CSS2DRenderer;
    escena: THREE.Scene;
    camara: THREE.PerspectiveCamera;
    controles: OrbitControls;
    grupo: THREE.Group | null;
    raf: number;
  } | null>(null);

  // Inicialización única
  React.useEffect(() => {
    const cont = contRef.current;
    if (!cont) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      onSinWebGL();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    cont.appendChild(renderer.domElement);
    const etiquetas = new CSS2DRenderer();
    etiquetas.domElement.style.position = "absolute";
    etiquetas.domElement.style.inset = "0";
    etiquetas.domElement.style.pointerEvents = "none";
    cont.appendChild(etiquetas.domElement);

    const escena = new THREE.Scene();
    escena.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.3));
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(6, 12, 8);
    escena.add(sol);

    const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camara.position.set(11, 8.5, 13.5);
    const controles = new OrbitControls(camara, renderer.domElement);
    controles.target.set(0, 1.2, 0);
    controles.enableDamping = true;
    controles.minDistance = 6;
    controles.maxDistance = 40;
    controles.maxPolarAngle = Math.PI / 2.05;
    controles.update();

    const ajustar = () => {
      const w = cont.clientWidth;
      const h = cont.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      etiquetas.setSize(w, h);
      camara.aspect = w / Math.max(h, 1);
      camara.updateProjectionMatrix();
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    ro.observe(cont);

    const st = { renderer, etiquetas, escena, camara, controles, grupo: null as THREE.Group | null, raf: 0 };
    estado.current = st;
    const bucle = () => {
      st.raf = requestAnimationFrame(bucle);
      controles.update();
      renderer.render(escena, camara);
      etiquetas.render(escena, camara);
    };
    bucle();

    return () => {
      cancelAnimationFrame(st.raf);
      ro.disconnect();
      if (st.grupo) liberar(st.grupo);
      controles.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      etiquetas.domElement.remove();
      estado.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconstrucción cuando cambia el diseño
  React.useEffect(() => {
    const st = estado.current;
    if (!st) return;
    if (st.grupo) {
      st.escena.remove(st.grupo);
      liberar(st.grupo);
    }
    st.grupo = construirEscena(diseno, resultado, mostrarTecho);
    st.escena.add(st.grupo);
  }, [diseno, resultado, mostrarTecho]);

  // Restablecer cámara
  React.useEffect(() => {
    const st = estado.current;
    if (!st || reinicio === 0) return;
    st.camara.position.set(11, 8.5, 13.5);
    st.controles.target.set(0, 1.2, 0);
    st.controles.update();
  }, [reinicio]);

  return (
    <div
      ref={contRef}
      className="relative h-[420px] w-full cursor-grab overflow-hidden rounded-md bg-gradient-to-b from-muted/40 to-transparent active:cursor-grabbing"
      role="img"
      aria-label="Vista 3D del búnker. Arrastre para girar, use la rueda para acercar."
    />
  );
}
