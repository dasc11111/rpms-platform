"use client";

import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { fmt, type UbicacionBarrera } from "@/lib/blindaje-linac-wizard";
import { etiquetaMaterial, type DisenoSala, type ResultadoSala } from "@/lib/blindaje-sala-wizard";

// Vista 3D esquemática de una sala de rayos X, tomografía, medicina nuclear o
// braquiterapia. El tamaño interior es fijo por tipo de sala. Los muros de
// hormigón se dibujan con su espesor real; las láminas de plomo o acero, que
// miden pocos milímetros, se dibujan engrosadas para que se vean, con su valor
// real en la etiqueta. El color indica el estado de cada barrera.

export const COLOR_SALA = {
  noRequiere: 0x22c55e,
  calculada: 0xf59e0b,
  insuficiente: 0xef4444,
  pendiente: 0x64748b,
  muro: 0xa9b6c8,
  equipo: 0xe2e8f0,
  oscuro: 0x334155,
  piso: 0xe2e8f0,
  fuente: 0xdc2626,
};

type Lado = "norte" | "sur" | "este" | "oeste";

export function dimensionesSala(d: DisenoSala) {
  if (d.modalidad === "braqui") return { x: 5, z: 5, alto: 3 };
  if (d.modalidad === "mn") return { x: 4.5, z: 4, alto: 2.8 };
  if (d.rx.tipoSala === "tc") return { x: 6, z: 4.5, alto: 2.8 };
  return { x: 5.5, z: 4.5, alto: 2.8 };
}

interface InfoBarrera {
  nombre: string;
  recinto: string;
  espesorMm: number | null;
  material: string;
  color: number;
  estado: string;
  /** Espesor dibujado (m). */
  visualM: number;
}

function esMaterialMasivo(material: string) {
  return ["Hormigon", "hormigon", "Tablero de yeso"].includes(material);
}

export function infoBarrera(d: DisenoSala, r: ResultadoSala, u: UbicacionBarrera): InfoBarrera | null {
  const fila = r.barreras.find((x) => x.barrera.ubicacion === u);
  if (!fila) return null;
  const b = fila.barrera;
  const e = fila.espesorMm;
  const cumple = fila.rx?.cumpleProyectado ?? fila.mn?.cumpleProyectado ?? fila.braqui?.cumpleProyectado ?? null;
  let color = COLOR_SALA.pendiente;
  let estado = "sin calcular";
  if (e !== null) {
    if (e === 0) { color = COLOR_SALA.noRequiere; estado = "no requiere"; }
    else if (cumple === false) { color = COLOR_SALA.insuficiente; estado = "proyectado insuficiente"; }
    else { color = COLOR_SALA.calculada; estado = "calculada"; }
  }
  const masivo = esMaterialMasivo(b.material);
  const visualM = e === null || e === 0 ? 0.04 : masivo ? Math.max(0.05, e / 1000) : Math.min(0.3, Math.max(0.04, e * 0.03));
  return { nombre: b.nombre, recinto: b.recinto, espesorMm: e, material: b.material, color, estado, visualM };
}

export function textoEspesor(i: InfoBarrera, dec = 1): string {
  if (i.espesorMm === null) return "sin calcular";
  if (i.espesorMm === 0) return "no requiere blindaje";
  return `${fmt(i.espesorMm, esMaterialMasivo(i.material) ? 0 : dec)} mm ${etiquetaMaterial(i.material).toLowerCase()}`;
}

function material(color: number, opacidad = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, transparent: opacidad < 1, opacity: opacidad });
}

function caja(w: number, h: number, dz: number, color: number, x: number, y: number, z: number, opacidad = 1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), material(color, opacidad));
  m.position.set(x, y, z);
  const bordes = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.3 }));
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
    for (const linea of sub.split("\n")) {
      const s = document.createElement("div");
      s.className = "text-muted-foreground";
      s.textContent = linea;
      div.appendChild(s);
    }
  }
  const o = new CSS2DObject(div);
  o.position.set(x, y, z);
  return o;
}

function equipo(d: DisenoSala, g: THREE.Group, dim: { x: number; z: number; alto: number }) {
  const C = COLOR_SALA;
  if (d.modalidad === "braqui") {
    g.add(caja(0.6, 0.12, 2.0, C.oscuro, 0, 0.8, 0)); // camilla
    g.add(caja(0.35, 0.74, 0.6, C.oscuro, 0, 0.37, 0.5));
    g.add(caja(0.55, 1.0, 0.55, C.equipo, 1.2, 0.5, -0.4)); // equipo de carga diferida
    const fuente = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: C.fuente }));
    fuente.position.set(0, 0.95, 0);
    g.add(fuente);
    g.add(etiqueta("Fuente", d.braqui.nuclido, 0, 1.35, 0));
    return;
  }
  if (d.modalidad === "mn") {
    if (d.mn.tipoSala === "lab_i131") {
      g.add(caja(1.6, 0.9, 0.7, C.oscuro, 0, 0.45, 0)); // mesa / campana
      g.add(caja(1.6, 1.0, 0.08, C.equipo, 0, 1.4, -0.31)); // panel trasero de la campana
      g.add(caja(0.5, 0.35, 0.08, C.equipo, 0, 1.08, 0.2)); // castillo de plomo
      const vial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), new THREE.MeshBasicMaterial({ color: C.fuente }));
      vial.position.set(0, 1.0, 0);
      g.add(vial);
      g.add(etiqueta("Fuente I-131", `${d.mn.actividadMCi ?? "—"} mCi`, 0, 2.15, 0));
      return;
    }
    if (d.mn.tipoSala === "desechos_i131") {
      g.add(caja(0.7, 0.9, 0.7, C.equipo, 0, 0.45, 0)); // contenedor
      const dep = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), new THREE.MeshBasicMaterial({ color: C.fuente }));
      dep.position.set(0, 1.0, 0);
      g.add(dep);
      g.add(etiqueta("Desechos I-131", `${d.mn.actividadMCi ?? "—"} mCi`, 0, 1.5, 0));
      return;
    }
    if (d.mn.tipoSala === "captacion") {
      g.add(caja(0.8, 0.45, 0.8, C.oscuro, 0, 0.225, 0)); // asiento
      g.add(caja(0.8, 0.8, 0.15, C.oscuro, 0, 0.75, -0.35)); // respaldo
      g.add(caja(0.12, 0.3, 0.8, C.oscuro, 0.4, 0.6, 0));
      g.add(caja(0.12, 0.3, 0.8, C.oscuro, -0.4, 0.6, 0));
      const pac = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), new THREE.MeshBasicMaterial({ color: C.fuente }));
      pac.position.set(0, 0.9, 0);
      g.add(pac);
      g.add(etiqueta("Paciente inyectado", d.mn.nuclido, 0, 1.45, 0));
    } else {
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.32, 16, 48), material(C.equipo));
      anillo.position.set(0, 1.05, -0.6);
      g.add(anillo);
      g.add(caja(0.55, 0.12, 2.4, C.oscuro, 0, 0.85, 0.6));
      g.add(caja(0.35, 0.8, 0.8, C.oscuro, 0, 0.4, 1.2));
      const pac = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), new THREE.MeshBasicMaterial({ color: C.fuente }));
      pac.position.set(0, 1.0, 0.2);
      g.add(pac);
      g.add(etiqueta("Tomógrafo PET/CT", "paciente inyectado", 0, 2.3, -0.6));
    }
    return;
  }
  const t = d.rx.tipoSala;
  if (t === "tc") {
    const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.35, 16, 48), material(C.equipo));
    anillo.position.set(0, 1.05, 0.0);
    g.add(anillo);
    g.add(caja(1.9, 2.0, 0.5, C.equipo, 0, 1.0, -0.3)); // carcasa del gantry
    g.add(caja(0.5, 0.12, 2.6, C.oscuro, 0, 0.9, 1.3));
    g.add(caja(0.4, 0.85, 1.0, C.oscuro, 0, 0.42, 1.9));
    const iso = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
    iso.position.set(0, 1.05, 0.35);
    g.add(iso);
    g.add(etiqueta("Tomógrafo", `${d.rx.tc.kvp} kVp`, 0, 2.4, 0));
    return;
  }
  if (t === "mamografia") {
    g.add(caja(0.5, 1.7, 0.5, C.equipo, 0, 0.85, -0.5));
    g.add(caja(0.35, 0.6, 0.45, C.equipo, 0, 1.2, -0.1));
    g.add(etiqueta("Mamógrafo", null, 0, 2.0, -0.5));
    return;
  }
  if (t === "angio_cardiaca" || t === "angio_periferica") {
    const arco = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 12, 48, Math.PI), material(C.equipo));
    arco.position.set(0, 1.0, 0);
    arco.rotation.z = Math.PI / 2;
    g.add(arco);
    g.add(caja(0.6, 0.1, 2.6, C.oscuro, 0, 0.95, 0.4));
    g.add(caja(0.35, 0.9, 0.6, C.oscuro, 0, 0.45, 1.2));
    g.add(etiqueta("Arco en C", null, 0, 2.2, 0));
    return;
  }
  // Sala general, tórax o R&F: mesa, columna con tubo y bucky mural
  if (t !== "torax") {
    g.add(caja(0.8, 0.1, 2.2, C.oscuro, 0, 0.75, 0));
    g.add(caja(0.5, 0.7, 0.8, C.oscuro, 0, 0.35, 0));
  }
  g.add(caja(0.15, 2.1, 0.15, C.equipo, t === "torax" ? 0 : -0.6, 1.05, t === "torax" ? 0.6 : 0)); // columna
  g.add(caja(0.35, 0.3, 0.4, C.equipo, t === "torax" ? 0 : -0.3, 1.7, t === "torax" ? 0.6 : 0)); // tubo
  g.add(caja(0.6, 0.6, 0.12, C.equipo, 0, 1.4, -dim.z / 2 + 0.15)); // bucky mural
  g.add(etiqueta(t === "torax" ? "Receptor de tórax" : "Bucky mural", null, 0, 1.95, -dim.z / 2 + 0.3));
}

export function construirEscenaSala(d: DisenoSala, r: ResultadoSala, mostrarTecho: boolean): THREE.Group {
  const g = new THREE.Group();
  const dim = dimensionesSala(d);
  const hx = dim.x / 2;
  const hz = dim.z / 2;

  const piso = new THREE.Mesh(new THREE.PlaneGeometry(dim.x, dim.z), material(COLOR_SALA.piso));
  piso.rotation.x = -Math.PI / 2;
  g.add(piso);
  const grilla = new THREE.GridHelper(Math.max(dim.x, dim.z), Math.round(Math.max(dim.x, dim.z)), 0x94a3b8, 0xb8c4d3);
  grilla.position.y = 0.002;
  g.add(grilla);

  const masivoModalidad = d.modalidad === "braqui";
  for (const lado of ["norte", "sur", "este", "oeste"] as Lado[]) {
    const info = infoBarrera(d, r, lado);
    const enX = lado === "este" || lado === "oeste";
    const signo = lado === "sur" || lado === "este" ? 1 : -1;
    const lim = enX ? hx : hz;
    const largo = enX ? dim.z : dim.x;
    // Muro base (tabique u hormigón existente), salvo en braquiterapia donde el muro es el blindaje
    const base = masivoModalidad ? 0 : 0.12;
    if (base > 0) {
      const pos = signo * (lim + (info?.visualM ?? 0.04) + base / 2);
      g.add(enX ? caja(base, dim.alto, largo + 2 * 0.3, COLOR_SALA.muro, pos, dim.alto / 2, 0, 0.9) : caja(largo + 2 * 0.3, dim.alto, base, COLOR_SALA.muro, 0, dim.alto / 2, pos, 0.9));
    }
    const t = info?.visualM ?? (masivoModalidad ? 0.3 : 0.04);
    const color = info?.color ?? COLOR_SALA.pendiente;
    const pos = signo * (lim + t / 2);
    const largoCapa = largo + (masivoModalidad ? 2 * t : 0);
    g.add(enX ? caja(t, dim.alto, largoCapa, color, pos, dim.alto / 2, 0, 0.95) : caja(largoCapa, dim.alto, t, color, 0, dim.alto / 2, pos, 0.95));
    const nombre = lado.charAt(0).toUpperCase() + lado.slice(1);
    const sub = info ? `${info.recinto || "—"}\n${textoEspesor(info)}` : "sin barrera";
    const dist = lim + t + base + 0.6;
    g.add(enX ? etiqueta(nombre, sub, signo * dist, dim.alto * 0.6, 0) : etiqueta(nombre, sub, 0, dim.alto * 0.6, signo * dist));
  }

  const techo = infoBarrera(d, r, "techo");
  if (techo) {
    if (mostrarTecho) g.add(caja(dim.x, techo.visualM, dim.z, techo.color, 0, dim.alto + techo.visualM / 2, 0, 0.35));
    g.add(etiqueta("Techo", `${techo.recinto || "—"}\n${textoEspesor(techo)}`, 0, dim.alto + techo.visualM + 0.5, 0));
  }
  const pisoB = infoBarrera(d, r, "piso");
  if (pisoB) {
    g.add(caja(dim.x, pisoB.visualM, dim.z, pisoB.color, 0, -pisoB.visualM / 2 - 0.01, 0, 0.5));
  }

  equipo(d, g, dim);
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

const CAMARA_INICIAL = new THREE.Vector3(7.5, 6.5, 9);

export function Sala3D({ diseno, resultado, mostrarTecho, onSinWebGL, reinicio }: {
  diseno: DisenoSala;
  resultado: ResultadoSala;
  mostrarTecho: boolean;
  onSinWebGL: () => void;
  reinicio: number;
}) {
  const contRef = React.useRef<HTMLDivElement>(null);
  const estado = React.useRef<{
    escena: THREE.Scene;
    camara: THREE.PerspectiveCamera;
    controles: OrbitControls;
    grupo: THREE.Group | null;
  } | null>(null);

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
    camara.position.copy(CAMARA_INICIAL);
    const controles = new OrbitControls(camara, renderer.domElement);
    controles.target.set(0, 1, 0);
    controles.enableDamping = true;
    controles.minDistance = 4;
    controles.maxDistance = 30;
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

    const st = { escena, camara, controles, grupo: null as THREE.Group | null };
    estado.current = st;
    let raf = 0;
    const bucle = () => {
      raf = requestAnimationFrame(bucle);
      controles.update();
      renderer.render(escena, camara);
      etiquetas.render(escena, camara);
    };
    bucle();

    return () => {
      cancelAnimationFrame(raf);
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

  React.useEffect(() => {
    const st = estado.current;
    if (!st) return;
    if (st.grupo) {
      st.escena.remove(st.grupo);
      liberar(st.grupo);
    }
    st.grupo = construirEscenaSala(diseno, resultado, mostrarTecho);
    st.escena.add(st.grupo);
  }, [diseno, resultado, mostrarTecho]);

  React.useEffect(() => {
    const st = estado.current;
    if (!st || reinicio === 0) return;
    st.camara.position.copy(CAMARA_INICIAL);
    st.controles.target.set(0, 1, 0);
    st.controles.update();
  }, [reinicio]);

  return (
    <div
      ref={contRef}
      className="relative h-[420px] w-full cursor-grab overflow-hidden rounded-md bg-gradient-to-b from-muted/40 to-transparent active:cursor-grabbing"
      role="img"
      aria-label="Vista 3D de la sala. Arrastre para girar, use la rueda para acercar."
    />
  );
}
