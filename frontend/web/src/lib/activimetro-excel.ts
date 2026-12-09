/**
 * Lectura de la planilla "Anexo QA 08 — Activímetro TECDOC‑602" (xlsx) para
 * cargarla en el sistema. Se lee celda por celda según la estructura de la
 * planilla del servicio (Portada, Precision_Exactitud, Linealidad,
 * Respuesta_Fondo y Geometria_Volumen). La hoja Registro_Historico NO se
 * importa: en el sistema el historial se arma solo con los controles guardados.
 */
import { num, normalizarUnidad, calcularPrecision, UNIDADES_ACTIVIDAD, type UnidadTiempo, type EntradaPrecision } from "@/lib/activimetro-tecdoc";

type Celda = unknown;
export type LeerCelda = (hoja: string, celda: string) => Celda;

export interface PlanillaLeida {
  equipo: Record<string, unknown>;
  /** Unidad de la actividad certificada que hace coherente la exactitud, si difiere de la planilla. */
  sugerenciaUnidadCert: { planilla: string; propuesta: string } | null;
  controles: Record<string, unknown>[];
  avisos: string[];
  hojas: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Fecha (YYYY-MM-DD) desde Date, número de serie Excel o texto dd-mm-aaaa. */
export function fechaCelda(v: Celda): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return null;
}

/** Fecha‑hora local (YYYY-MM-DDTHH:mm). */
export function fechaHoraCelda(v: Celda): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}T${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === "number" && v > 20000) {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 16);
  }
  const s = String(v ?? "").trim();
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})[ T](\d{1,2}):(\d{2})/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}T${pad(Number(m[4]))}:${m[5]}`;
  const f = fechaCelda(v);
  return f ? `${f}T00:00` : null;
}

function horaCelda(v: Celda): string | undefined {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === "number" && v >= 0 && v < 1) { const m = Math.round(v * 1440); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
  const s = String(v ?? "").trim();
  return /^\d{1,2}:\d{2}/.test(s) ? s.slice(0, 5) : undefined;
}

const texto = (v: Celda) => (v == null ? "" : String(v).trim());
const unidadT = (v: Celda): UnidadTiempo => {
  const s = texto(v).toLowerCase();
  return s.startsWith("a") ? "años" : s.startsWith("h") ? "horas" : s.startsWith("m") ? "minutos" : "días";
};

export function leerPlanilla(leer: LeerCelda, hojas: string[]): PlanillaLeida {
  const avisos: string[] = [];
  const tiene = (h: string) => hojas.includes(h);
  const controles: Record<string, unknown>[] = [];

  // ── Portada ──
  const P = "Portada";
  const equipo = tiene(P) ? {
    fisico_medico: texto(leer(P, "B5")) || null,
    institucion: texto(leer(P, "B6")) || null,
    servicio: texto(leer(P, "B7")) || "Medicina Nuclear",
    tipo: texto(leer(P, "B10")) || "Calibrador de dosis (cámara de pozo)",
    marca: texto(leer(P, "E10")) || null,
    modelo: texto(leer(P, "B11")) || null,
    serie: texto(leer(P, "E11")) || null,
    ultima_calibracion: fechaCelda(leer(P, "B12")) ?? fechaCelda(leer(P, "C12")),
    proxima_calibracion: fechaCelda(leer(P, "E12")) ?? fechaCelda(leer(P, "F12")),
  } : {};
  const fechaPortada = tiene(P) ? fechaCelda(leer(P, "E5")) : null;

  // ── Precisión y exactitud ──
  const PE = "Precision_Exactitud";
  if (tiene(PE)) {
    const lecturas: { hora?: string; valor: number | null }[] = [];
    for (let r = 11; r <= 20; r++) {
      const v = num(leer(PE, `C${r}`));
      if (v != null) lecturas.push({ hora: horaCelda(leer(PE, `B${r}`)), valor: v });
    }
    const fecha = fechaCelda(leer(PE, "B7")) ?? fechaPortada;
    if (lecturas.length) {
      if (!fecha) avisos.push("Precisión y exactitud: falta la fecha de la medición (celda B7).");
      const unidadCert = normalizarUnidad(leer(PE, "D5"));
      const vm = num(leer(PE, "D6"));
      if (typeof leer(PE, "D6") === "string") avisos.push(`Precisión y exactitud: la vida media está escrita como texto ("${texto(leer(PE, "D6"))}"), por eso Excel no calcula la exactitud. El sistema la lee como ${String(vm).replace(".", ",")}.`);
      controles.push({
        tipo: "precision", fecha, responsable: equipo.fisico_medico ?? null,
        entrada: {
          radionuclido: texto(leer(PE, "B4")) || "Cs-137",
          certificado: texto(leer(PE, "D4")) || undefined,
          actividad_cert: num(leer(PE, "B5")), unidad_cert: unidadCert ?? "µCi",
          fecha_cert: fechaCelda(leer(PE, "B6")) ?? "",
          vida_media: vm, unidad_vida_media: unidadT(leer(PE, "F6")),
          fondo: num(leer(PE, "D7")), unidad_lectura: unidadCert ?? "µCi",
          lecturas,
        },
      });
    }
  }

  // ── Linealidad ──
  const L = "Linealidad";
  if (tiene(L)) {
    const lecturas: { fecha: string; valor: number | null }[] = [];
    for (let r = 10; r <= 21; r++) {
      if (num(leer(L, `A${r}`)) == null) continue;
      const f = fechaHoraCelda(leer(L, `B${r}`));
      const v = num(leer(L, `D${r}`));
      if (f && v != null) lecturas.push({ fecha: f, valor: v });
    }
    if (lecturas.length) {
      const inicio = fechaHoraCelda(leer(L, "B6")) ?? lecturas[0]!.fecha;
      controles.push({
        tipo: "linealidad", fecha: inicio.slice(0, 10), responsable: equipo.fisico_medico ?? null,
        entrada: {
          radionuclido: texto(leer(L, "B4")) || "Tc-99m", vida_media_h: num(leer(L, "D4")) ?? 6.0067,
          actividad_inicial: num(leer(L, "B5")) ?? lecturas[0]!.valor, unidad: normalizarUnidad(leer(L, "D5")) ?? "mCi",
          inicio, fondo: num(leer(L, "D6")), lecturas,
        },
      });
    }
  }

  // ── Respuesta al fondo (una fila por semana) ──
  const F = "Respuesta_Fondo";
  if (tiene(F)) {
    const unidad = texto(leer(F, "B5")) || "cps";
    for (let r = 9; r <= 24; r++) {
      if (num(leer(F, `A${r}`)) == null) continue;
      const v = num(leer(F, `C${r}`));
      const f = fechaCelda(leer(F, `B${r}`));
      if (v == null) continue;
      if (!f) { avisos.push(`Respuesta al fondo: la fila ${r} tiene lectura pero no fecha; se omitió.`); continue; }
      controles.push({ tipo: "fondo", fecha: f, observaciones: texto(leer(F, `F${r}`)) || null, entrada: { lectura: v, unidad } });
    }
  }

  // ── Geometría / volumen ──
  const G = "Geometria_Volumen";
  if (tiene(G)) {
    const lecturas: { volumen: number | null; valor: number | null }[] = [];
    for (let r = 9; r <= 16; r++) {
      if (num(leer(G, `A${r}`)) == null) continue;
      const v = num(leer(G, `C${r}`));
      if (v != null) lecturas.push({ volumen: num(leer(G, `B${r}`)), valor: v });
    }
    if (lecturas.length >= 2) {
      controles.push({
        tipo: "geometria", fecha: fechaPortada, responsable: equipo.fisico_medico ?? null,
        entrada: { radionuclido: texto(leer(G, "B5")) || "Tc-99m", actividad_nominal: num(leer(G, "D5")), unidad: "mCi", lecturas },
      });
      if (!fechaPortada) avisos.push("Geometría/volumen: la planilla no tiene fecha (Portada E5); indíquela antes de importar.");
    }
  }

  // Coherencia de unidades de la exactitud (p. ej. "0,219 uCi" con lecturas ≈ 173).
  let sugerenciaUnidadCert: PlanillaLeida["sugerenciaUnidadCert"] = null;
  const pe = controles.find((c) => c.tipo === "precision");
  if (pe) {
    const e = pe.entrada as EntradaPrecision;
    const prueba = (u: (typeof UNIDADES_ACTIVIDAD)[number]) => calcularPrecision({ ...e, unidad_cert: u, fecha_medicion: String(pe.fecha ?? "") });
    if (prueba(e.unidad_cert).avisoUnidades) {
      const ok = UNIDADES_ACTIVIDAD.find((u) => { const r = prueba(u); return r.exactitud != null && Math.abs(r.exactitud) <= 50; });
      if (ok) {
        sugerenciaUnidadCert = { planilla: e.unidad_cert, propuesta: ok };
        avisos.push(`Exactitud: con la actividad certificada en ${e.unidad_cert} la lectura promedio resulta ~1000 veces distinta; todo indica que el certificado está en ${ok} (exactitud ${prueba(ok).exactitud!.toFixed(2).replace(".", ",")} %).`);
      }
    }
  }

  return { equipo, sugerenciaUnidadCert, controles, avisos, hojas };
}
