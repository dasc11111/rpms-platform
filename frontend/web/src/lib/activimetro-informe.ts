/**
 * Modelo del informe de un control del activímetro (TECDOC‑602). Lo usan la
 * vista previa en pantalla (impresión) y el PDF, para que ambos muestren
 * exactamente lo mismo.
 */
import {
  NOMBRE_CONTROL, TOLERANCIAS, FRECUENCIAS, fmt, fmtFecha,
  calcularPrecision, calcularLinealidad, calcularGeometria,
  type EntradaPrecision, type EntradaLinealidad, type EntradaGeometria, type TipoControl,
} from "@/lib/activimetro-tecdoc";

export interface FilaFondoInforme { fecha: string; lectura: number; unidad?: string; variacion: number | null; estado: string; observacion?: string | null }

export interface DatosInforme {
  tipo: TipoControl;
  fecha: string;
  responsable: string | null;
  observaciones: string | null;
  estado: string;
  entrada: Record<string, unknown>;
  equipo: { marca: string | null; modelo: string | null; serie: string | null; institucion: string | null; servicio: string } | null;
  /** Fondo: línea base y todas las lecturas de la categoría. */
  fondo?: { lineaBase: number | null; filas: FilaFondoInforme[]; maxVariacion: number | null };
  /** true si el informe sale del formulario sin guardar. */
  borrador?: boolean;
}

export interface SeccionInforme {
  titulo?: string;
  kv?: [string, string][];
  tabla?: { head: string[]; body: string[][]; resaltar?: number[] };
}

export interface Informe {
  titulo: string;
  subtitulo: string;
  resultado: string;
  secciones: SeccionInforme[];
  archivo: string;
}

export function armarInforme(d: DatosInforme): Informe {
  const secciones: SeccionInforme[] = [];
  const eq = d.equipo;
  secciones.push({
    kv: [
      ["Institución / servicio", [eq?.institucion, eq?.servicio].filter(Boolean).join(" · ") || "—"],
      ["Equipo", [eq?.marca, eq?.modelo].filter(Boolean).join(" ") || "—"],
      ["N° de serie", eq?.serie ?? "—"],
      [d.tipo === "fondo" ? "Período" : "Fecha del control", d.tipo === "fondo" && d.fondo?.filas.length ? `${fmtFecha(d.fondo.filas[0]!.fecha)} a ${fmtFecha(d.fondo.filas[d.fondo.filas.length - 1]!.fecha)}` : fmtFecha(d.fecha)],
      ["Responsable", d.responsable || "—"],
      ["Frecuencia recomendada", FRECUENCIAS[d.tipo].label],
    ],
  });

  let resultado = d.estado;

  if (d.tipo === "precision") {
    const e = d.entrada as unknown as EntradaPrecision;
    const r = calcularPrecision({ ...e, fecha_medicion: d.fecha });
    resultado = r.resultado;
    secciones.push({
      titulo: "Datos de entrada",
      kv: [
        ["Radionúclido de referencia", `${e.radionuclido}${e.certificado ? ` · certificado ${e.certificado}` : ""}`],
        ["Actividad certificada (A_cert)", `${fmt(e.actividad_cert, 4)} ${e.unidad_cert} al ${fmtFecha(e.fecha_cert)}`],
        ["Vida media (T½)", `${fmt(e.vida_media, 4)} ${e.unidad_vida_media}`],
        ["Lectura de fondo", `${fmt(e.fondo, 3)} ${e.unidad_lectura}`],
      ],
    });
    const filas = e.lecturas.filter((l) => l.valor != null);
    secciones.push({
      titulo: "Lecturas sucesivas (misma geometría y radionúclido)",
      tabla: {
        head: ["N°", "Hora", `Lectura bruta (${e.unidad_lectura})`, "Lectura neta", "Precisión_i (%)"],
        body: filas.map((l, i) => [String(i + 1), l.hora ?? "", fmt(l.valor, 3), fmt(r.netas[e.lecturas.indexOf(l)], 3), fmt(r.precisiones[e.lecturas.indexOf(l)], 3)]),
        resaltar: filas.map((l, i) => (Math.abs(r.precisiones[e.lecturas.indexOf(l)] ?? 0) > TOLERANCIAS.precision ? i : -1)).filter((i) => i >= 0),
      },
    });
    secciones.push({
      titulo: "Precisión",
      kv: [
        ["Promedio de lecturas netas (Ā)", `${fmt(r.media, 3)} ${e.unidad_lectura}`],
        ["Desviación estándar (s)", fmt(r.desviacion, 4)],
        ["Coeficiente de variación", `${fmt(r.cv, 3)} %`],
        ["Máximo |Precisión_i|", `${fmt(r.maxPrecision, 3)} % (tolerancia ± ${TOLERANCIAS.precision} %)`],
        ["Resultado precisión", r.resultadoPrecision],
      ],
    });
    secciones.push({
      titulo: "Exactitud",
      kv: [
        ["Días desde la certificación", fmt(r.diasTranscurridos, 0)],
        ["Vida media en días", fmt(r.vidaMediaDias, 2)],
        ["Actividad certificada corregida (C_corr)", `${fmt(r.actividadCorregida, 3)} ${e.unidad_lectura}`],
        ["Exactitud = 100·(Ā − C_corr)/C_corr", `${fmt(r.exactitud, 3)} % (tolerancia ± ${TOLERANCIAS.exactitud} %)`],
        ["Resultado exactitud", r.resultadoExactitud],
      ],
    });
  } else if (d.tipo === "linealidad") {
    const e = d.entrada as unknown as EntradaLinealidad;
    const lect = e.lecturas.filter((l) => l.fecha && l.valor != null);
    const r = calcularLinealidad({ ...e, lecturas: lect });
    resultado = r.resultado;
    secciones.push({
      titulo: "Datos de entrada",
      kv: [
        ["Radionúclido", `${e.radionuclido} · T½ nominal ${fmt(e.vida_media_h, 4)} h`],
        ["Actividad inicial (A0)", `${fmt(e.actividad_inicial, 3)} ${e.unidad}`],
        ["Inicio (t = 0)", (e.inicio || "—").replace("T", " ")],
        ["Lectura de fondo", fmt(e.fondo, 3)],
      ],
    });
    secciones.push({
      titulo: "Lecturas seriadas",
      tabla: {
        head: ["N°", "Fecha / hora", "t (h)", "Bruta", "Neta", "Teórica", "Desv. (%)"],
        body: lect.map((l, i) => { const f = r.filas[i]!; return [String(i + 1), l.fecha.replace("T", " "), fmt(f.t, 2), fmt(l.valor, 3), fmt(f.neta, 3), fmt(f.teorica, 3), fmt(f.desviacion, 2)]; }),
        resaltar: r.filas.map((f, i) => (Math.abs(f.desviacion ?? 0) > TOLERANCIAS.linealidad ? i : -1)).filter((i) => i >= 0),
      },
    });
    secciones.push({
      titulo: "Resultados",
      kv: [
        ["Máxima |desviación| vs teórica", `${fmt(r.maxDesviacion, 2)} % (tolerancia ± ${TOLERANCIAS.linealidad} %)`],
        ["Pendiente ln(neta) vs t", `${fmt(r.pendiente, 6)} h⁻¹`],
        ["Vida media medida", `${fmt(r.vidaMediaMedida, 3)} h (${fmt(r.difVidaMedia, 2)} % vs nominal)`],
        ["Rango verificado", r.rangoActividad ? `${fmt(r.rangoActividad.max, 2)} → ${fmt(r.rangoActividad.min, 3)} ${e.unidad}` : "—"],
        ["Resultado linealidad", r.resultado],
      ],
    });
  } else if (d.tipo === "geometria") {
    const e = d.entrada as unknown as EntradaGeometria;
    const r = calcularGeometria({ ...e, lecturas: e.lecturas.filter((l) => l.valor != null) });
    resultado = r.resultado;
    secciones.push({
      titulo: "Datos de entrada",
      kv: [["Radionúclido / actividad nominal", `${e.radionuclido} · ${fmt(e.actividad_nominal, 3)} ${e.unidad}`], ["Contenedor", e.contenedor || "—"]],
    });
    secciones.push({
      titulo: "Lecturas por volumen (fila 1 = referencia clínica)",
      tabla: {
        head: ["N°", "Volumen (mL)", "Lectura", "Desv. vs referencia (%)", "Resultado"],
        body: r.filas.map((f, i) => [String(i + 1), fmt(f.volumen, 1), fmt(f.valor, 3), i === 0 ? "referencia" : fmt(f.desviacion, 2), i === 0 ? "—" : f.resultado]),
        resaltar: r.filas.map((f, i) => (i > 0 && f.resultado === "NO PASO" ? i : -1)).filter((i) => i >= 0),
      },
    });
    secciones.push({ titulo: "Resultados", kv: [["Máxima |desviación|", `${fmt(r.maxDesviacion, 2)} % (tolerancia ± ${TOLERANCIAS.geometria} %)`], ["Resultado geometría / volumen", r.resultado]] });
  } else {
    const f = d.fondo;
    secciones.push({
      titulo: "Lecturas semanales de fondo",
      tabla: {
        head: ["N°", "Fecha", "Lectura", "Variación vs base (%)", "Estado", "Observación"],
        body: (f?.filas ?? []).map((x, i) => [String(i + 1) + (i < 4 ? " (base)" : ""), fmtFecha(x.fecha), `${fmt(x.lectura, 3)} ${x.unidad ?? ""}`.trim(), fmt(x.variacion, 1), x.estado === "DENTRO" ? "Dentro" : x.estado, x.observacion ?? ""]),
        resaltar: (f?.filas ?? []).map((x, i) => (x.estado === "INVESTIGAR" ? i : -1)).filter((i) => i >= 0),
      },
    });
    resultado = !f?.filas.length ? "PENDIENTE" : (f.maxVariacion ?? 0) >= TOLERANCIAS.fondo ? "INVESTIGAR" : "DENTRO";
    secciones.push({
      titulo: "Resultados",
      kv: [
        ["Línea base (promedio primeras 4 lecturas)", fmt(f?.lineaBase, 3)],
        ["LSC (+20 %) / LIC (−20 %)", f?.lineaBase ? `${fmt(f.lineaBase * 1.2, 3)} / ${fmt(f.lineaBase * 0.8, 3)}` : "—"],
        ["Máxima |variación| registrada", `${fmt(f?.maxVariacion, 1)} % (investigar si ≥ ${TOLERANCIAS.fondo} %)`],
        ["Resultado global", resultado === "DENTRO" ? "DENTRO DE RANGO" : resultado],
      ],
    });
  }

  if (d.observaciones) secciones.push({ kv: [["Observaciones", d.observaciones]] });

  return {
    titulo: `Control de calidad del activímetro — ${NOMBRE_CONTROL[d.tipo]}`,
    subtitulo: "OIEA TECDOC‑602 · Anexo QA 08",
    resultado,
    secciones,
    archivo: `QA08_activimetro_${d.tipo}_${d.fecha}.pdf`,
  };
}
