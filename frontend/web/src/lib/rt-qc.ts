/**
 * Control de calidad del acelerador lineal: evaluación de tolerancias y plan
 * de controles según AAPM TG‑142 (Klein et al., Med. Phys. 36, 2009) y su
 * complemento para MLC/imagen, con las tolerancias de la tabla "no IMRT /
 * IMRT / SRS‑SBRT" resumidas al caso IMRT/VMAT (el más exigente de uso
 * habitual).
 *
 * Reglas físicas que corrige este módulo (antes todo se comparaba como %):
 *  - Magnitudes dosimétricas (salida, MU, factores): desviación RELATIVA
 *      d = (obtenido − esperado) / esperado × 100 %
 *  - Magnitudes geométricas (mm, °) y cambios de un índice expresado en %
 *    (planicidad, simetría, "pp"): diferencia ABSOLUTA |obtenido − esperado|
 *  - Pruebas funcionales (interlocks, alarmas): pasa / no pasa.
 *
 * Niveles (TG‑142 §II.C y TG‑100): dentro de tolerancia = verde; entre 1 y
 * 1,5 veces la tolerancia = amarillo (acción programada, inspeccionar y
 * repetir); sobre 1,5 veces = rojo (acción inmediata: detener tratamientos
 * afectados y avisar al físico médico).
 *
 * Puro: no accede a la base de datos (se usa en API y en el navegador).
 */

export type Frecuencia = "diario" | "semanal" | "mensual" | "trimestral" | "semestral" | "anual";
export type Modo = "relativa" | "absoluta" | "funcional";
export type Semaforo = "verde" | "amarillo" | "rojo" | "sin_dato";

export const FRECUENCIAS: { value: Frecuencia; label: string; dias: number }[] = [
  { value: "diario", label: "Diario", dias: 1 },
  { value: "semanal", label: "Semanal", dias: 7 },
  { value: "mensual", label: "Mensual", dias: 31 },
  { value: "trimestral", label: "Trimestral", dias: 92 },
  { value: "semestral", label: "Semestral", dias: 183 },
  { value: "anual", label: "Anual", dias: 366 },
];

/** Unidades admitidas y cómo se evalúan. */
export const UNIDADES: { value: string; label: string; modo: Modo }[] = [
  { value: "%", label: "% (desviación relativa al valor esperado)", modo: "relativa" },
  { value: "cGy", label: "cGy (dosis, relativa)", modo: "relativa" },
  { value: "MU", label: "UM (unidades monitor, relativa)", modo: "relativa" },
  { value: "nC", label: "nC (lectura de cámara, relativa)", modo: "relativa" },
  { value: "pp", label: "puntos % (planicidad / simetría, absoluta)", modo: "absoluta" },
  { value: "mm", label: "mm (geometría, absoluta)", modo: "absoluta" },
  { value: "°", label: "° (ángulo, absoluta)", modo: "absoluta" },
  { value: "funcional", label: "Funcional (pasa / no pasa)", modo: "funcional" },
];

export function modoDeUnidad(unidad: string | null | undefined): Modo {
  const u = String(unidad ?? "").trim().toLowerCase();
  if (!u) return "relativa";
  if (u.startsWith("func")) return "funcional";
  if (["mm", "cm", "°", "grados", "deg", "pp", "p.p.", "puntos"].includes(u)) return "absoluta";
  return "relativa";
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v).replace(",", ".").replace(/[^0-9.eE+\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export interface Evaluacion {
  modo: Modo;
  /** Desviación en la unidad de la tolerancia: % si relativa, unidad si absoluta. */
  desviacion: number | null;
  /** Solo para modo relativo (compatibilidad con la columna deviation_pct). */
  desviacionPct: number | null;
  tolerancia: number | null;
  semaforo: Semaforo;
  cumple: boolean | null;
  texto: string;
}

/**
 * Evalúa una medición contra su tolerancia. `estadoFuncional` solo se usa en
 * pruebas funcionales ("cumple" | "no_cumple").
 */
export function evaluarPrueba(p: {
  esperado: unknown; obtenido: unknown; tolerancia: unknown; unidad?: string | null; estadoFuncional?: string | null;
}): Evaluacion {
  const modo = modoDeUnidad(p.unidad);
  const tol = num(p.tolerancia);
  if (modo === "funcional") {
    const ok = p.estadoFuncional !== "no_cumple";
    return {
      modo, desviacion: null, desviacionPct: null, tolerancia: null,
      semaforo: ok ? "verde" : "rojo", cumple: ok,
      texto: ok ? "Funciona correctamente." : "Falla funcional: acción inmediata, no tratar hasta reparar y verificar.",
    };
  }
  const e = num(p.esperado);
  const o = num(p.obtenido);
  if (o === null || e === null) {
    return { modo, desviacion: null, desviacionPct: null, tolerancia: tol, semaforo: "sin_dato", cumple: null, texto: "Faltan el valor esperado o el obtenido." };
  }
  let desv: number | null;
  if (modo === "relativa") {
    if (e === 0) {
      return { modo, desviacion: null, desviacionPct: null, tolerancia: tol, semaforo: "sin_dato", cumple: null, texto: "Esperado = 0: use una unidad absoluta (mm, °, pp)." };
    }
    desv = Math.round(((o - e) / e) * 1000) / 10;
  } else {
    desv = Math.round((o - e) * 100) / 100;
  }
  const u = modo === "relativa" ? "%" : ` ${p.unidad ?? ""}`.trimEnd();
  if (tol === null || tol <= 0) {
    return { modo, desviacion: desv, desviacionPct: modo === "relativa" ? desv : null, tolerancia: null, semaforo: "sin_dato", cumple: null, texto: `Desviación ${fmt(desv)}${u}; falta la tolerancia.` };
  }
  const a = Math.abs(desv);
  const semaforo: Semaforo = a <= tol ? "verde" : a <= tol * 1.5 ? "amarillo" : "rojo";
  const base = `Desviación ${desv > 0 ? "+" : ""}${fmt(desv)}${u} (tolerancia ±${fmt(tol)}${u}).`;
  const texto = semaforo === "verde"
    ? `${base} Dentro de tolerancia.`
    : semaforo === "amarillo"
      ? `${base} Fuera de tolerancia: repetir la medición, inspeccionar y programar acción.`
      : `${base} Sobre 1,5 × tolerancia: acción inmediata, suspender tratamientos afectados y avisar al físico médico.`;
  return { modo, desviacion: desv, desviacionPct: modo === "relativa" ? desv : null, tolerancia: tol, semaforo, cumple: semaforo === "verde", texto };
}

function fmt(n: number): string {
  return n.toLocaleString("es-CL", { maximumFractionDigits: 2 });
}

/** Evalúa una fila guardada de linac_qc_tests (re‑evalúa filas antiguas). */
export function evaluarFila(r: Record<string, unknown>): Evaluacion {
  return evaluarPrueba({
    esperado: r.expected_value ?? r.baseline_value, obtenido: r.obtained_value,
    tolerancia: r.tolerance, unidad: (r.unit as string) ?? null, estadoFuncional: (r.status as string) ?? null,
  });
}

export interface PruebaTG142 {
  id: string;
  frecuencia: Frecuencia;
  grupo: "Dosimetría" | "Mecánica" | "Seguridad" | "MLC" | "Imagen";
  nombre: string;
  tolerancia: string;
  unidad: string;
  procedimiento: string;
  porQue: string;
}

/**
 * Catálogo mínimo recomendado (TG‑142 tablas II, V y VI, columna IMRT).
 * Es la referencia didáctica que el físico puede ajustar en "Criterios".
 */
export const PLAN_TG142: PruebaTG142[] = [
  // ── Diario ──
  { id: "d-out-x", frecuencia: "diario", grupo: "Dosimetría", nombre: "Constancia de salida de fotones", tolerancia: "3", unidad: "%", procedimiento: "Dispositivo de constancia diario (cámara o arreglo de diodos) en geometría fija; comparar con la lectura de referencia.", porQue: "Detecta cambios de calibración del monitor antes de tratar al primer paciente." },
  { id: "d-out-e", frecuencia: "diario", grupo: "Dosimetría", nombre: "Constancia de salida de electrones", tolerancia: "3", unidad: "%", procedimiento: "Igual que fotones, para cada energía de electrones en uso clínico.", porQue: "Los electrones se calibran por separado y pueden derivar de forma independiente." },
  { id: "d-laser", frecuencia: "diario", grupo: "Mecánica", nombre: "Localización con láseres", tolerancia: "1.5", unidad: "mm", procedimiento: "Cubo o fantoma alineado al isocentro; medir la desviación de cada láser.", porQue: "El paciente se posiciona con los láseres: un error aquí desplaza toda la dosis." },
  { id: "d-odi", frecuencia: "diario", grupo: "Mecánica", nombre: "Indicador óptico de distancia (ODI)", tolerancia: "2", unidad: "mm", procedimiento: "Leer el ODI a DFS 100 cm contra una referencia mecánica.", porQue: "La DFS errónea cambia la dosis según el inverso del cuadrado de la distancia." },
  { id: "d-jaw", frecuencia: "diario", grupo: "Mecánica", nombre: "Indicador de tamaño de campo", tolerancia: "2", unidad: "mm", procedimiento: "Campo 10×10 y 20×20 cm proyectado sobre papel milimetrado.", porQue: "Asegura que el campo programado sea el campo irradiado." },
  { id: "d-door", frecuencia: "diario", grupo: "Seguridad", nombre: "Interlock de puerta", tolerancia: "", unidad: "funcional", procedimiento: "Abrir la puerta con haz encendido: el haz debe cortarse.", porQue: "Barrera principal contra la exposición accidental del personal (DS 3/1985)." },
  { id: "d-av", frecuencia: "diario", grupo: "Seguridad", nombre: "Monitores audiovisuales y luz de haz", tolerancia: "", unidad: "funcional", procedimiento: "Verificar cámaras, intercomunicador y señal luminosa 'haz encendido'.", porQue: "Permite vigilar al paciente y advertir al personal." },
  { id: "d-area", frecuencia: "diario", grupo: "Seguridad", nombre: "Monitor de radiación de área", tolerancia: "", unidad: "funcional", procedimiento: "Comprobar que el monitor de la sala responde con haz encendido.", porQue: "Indica radiación presente al abrir la puerta." },
  { id: "d-igrt", frecuencia: "diario", grupo: "Imagen", nombre: "Coincidencia imagen–tratamiento (kV/CBCT)", tolerancia: "2", unidad: "mm", procedimiento: "Fantoma con marcador desplazado conocido; registrar y aplicar corrección de mesa.", porQue: "Las correcciones IGRT solo sirven si el isocentro de imagen coincide con el de tratamiento." },
  // ── Semanal ──
  { id: "s-picket", frecuencia: "semanal", grupo: "MLC", nombre: "Picket fence cualitativo", tolerancia: "", unidad: "funcional", procedimiento: "Patrón de franjas con EPID o película; inspección visual de las láminas.", porQue: "En IMRT/VMAT un error de lámina de 1 mm cambia la dosis varios %." },
  // ── Mensual ──
  { id: "m-out-x", frecuencia: "mensual", grupo: "Dosimetría", nombre: "Salida de fotones con cámara de referencia", tolerancia: "2", unidad: "%", procedimiento: "Cámara de ionización calibrada en fantoma (TRS‑398 abreviado); corregir por T y P.", porQue: "Verifica la calibración absoluta con instrumentación trazable." },
  { id: "m-out-e", frecuencia: "mensual", grupo: "Dosimetría", nombre: "Salida de electrones con cámara de referencia", tolerancia: "2", unidad: "%", procedimiento: "Cámara plano‑paralela en zmáx o zref según TRS‑398.", porQue: "Igual que fotones, para electrones." },
  { id: "m-prof", frecuencia: "mensual", grupo: "Dosimetría", nombre: "Constancia del perfil de fotones (planicidad/simetría)", tolerancia: "1", unidad: "pp", procedimiento: "Arreglo de detectores; comparar planicidad y simetría con la línea base.", porQue: "El perfil define la uniformidad de dosis en el volumen blanco." },
  { id: "m-energy-e", frecuencia: "mensual", grupo: "Dosimetría", nombre: "Constancia de energía de electrones", tolerancia: "2", unidad: "mm", procedimiento: "Cociente de lecturas a dos profundidades o R50 medido.", porQue: "La energía fija la profundidad terapéutica de los electrones." },
  { id: "m-light", frecuencia: "mensual", grupo: "Mecánica", nombre: "Coincidencia campo luminoso – radiación", tolerancia: "2", unidad: "mm", procedimiento: "Película o EPID con marcas del campo luminoso.", porQue: "El campo luminoso se usa para posicionar; debe representar el campo real." },
  { id: "m-angle", frecuencia: "mensual", grupo: "Mecánica", nombre: "Indicadores de ángulo de gantry y colimador", tolerancia: "1", unidad: "°", procedimiento: "Nivel digital en 0°, 90°, 180° y 270°.", porQue: "Errores angulares desplazan la dosis fuera del blanco en campos oblicuos." },
  { id: "m-couch", frecuencia: "mensual", grupo: "Mecánica", nombre: "Indicadores de posición de mesa", tolerancia: "2", unidad: "mm", procedimiento: "Desplazar la mesa una distancia conocida y comparar con la lectura.", porQue: "Las correcciones IGRT se aplican moviendo la mesa." },
  { id: "m-mlc", frecuencia: "mensual", grupo: "MLC", nombre: "Exactitud de posición de láminas", tolerancia: "1", unidad: "mm", procedimiento: "Picket fence cuantitativo o patrón de campos con EPID.", porQue: "Requisito para IMRT/VMAT." },
  { id: "m-laser", frecuencia: "mensual", grupo: "Mecánica", nombre: "Láseres de localización (mensual)", tolerancia: "1", unidad: "mm", procedimiento: "Verificación fina con fantoma de isocentro.", porQue: "Tolerancia más estricta que la diaria para IMRT." },
  { id: "m-img", frecuencia: "mensual", grupo: "Imagen", nombre: "Escala y calidad de imagen kV/CBCT", tolerancia: "2", unidad: "mm", procedimiento: "Fantoma de calidad de imagen: escala, resolución, contraste y uniformidad vs línea base.", porQue: "La imagen degradada impide un registro confiable." },
  // ── Anual ──
  { id: "a-cal", frecuencia: "anual", grupo: "Dosimetría", nombre: "Calibración absoluta (TRS‑398 / TG‑51)", tolerancia: "1", unidad: "%", procedimiento: "Dosimetría de referencia completa con electrómetro y cámara calibrados en laboratorio secundario.", porQue: "Ancla toda la dosimetría clínica al patrón nacional." },
  { id: "a-pdd", frecuencia: "anual", grupo: "Dosimetría", nombre: "Calidad del haz (PDD10 / TPR20,10)", tolerancia: "1", unidad: "%", procedimiento: "Medición en agua y comparación con el comisionamiento.", porQue: "Un cambio de energía altera la dosis en profundidad." },
  { id: "a-prof", frecuencia: "anual", grupo: "Dosimetría", nombre: "Planicidad y simetría vs línea base", tolerancia: "1", unidad: "pp", procedimiento: "Barridos en tanque de agua en profundidades de referencia.", porQue: "Comprueba que el haz no cambió respecto del modelado en el TPS." },
  { id: "a-of", frecuencia: "anual", grupo: "Dosimetría", nombre: "Factores de salida (muestreo)", tolerancia: "2", unidad: "%", procedimiento: "Campos pequeños y grandes representativos frente a datos de haz.", porQue: "Base del cálculo de UM en el TPS." },
  { id: "a-mu", frecuencia: "anual", grupo: "Dosimetría", nombre: "Linealidad de UM", tolerancia: "2", unidad: "%", procedimiento: "Lecturas con 2 a 1000 UM; graficar lectura/UM.", porQue: "Tratamientos con pocos UM por segmento (IMRT) exigen linealidad." },
  { id: "a-gantry", frecuencia: "anual", grupo: "Dosimetría", nombre: "Salida vs ángulo de gantry", tolerancia: "1", unidad: "%", procedimiento: "Cámara con capuchón de equilibrio en el isocentro a varios ángulos.", porQue: "Necesario para arcos (VMAT)." },
  { id: "a-iso", frecuencia: "anual", grupo: "Mecánica", nombre: "Isocentro de radiación (Winston‑Lutz / star shot)", tolerancia: "2", unidad: "mm", procedimiento: "Esfera o star shot en gantry, colimador y mesa.", porQue: "Garantiza que todos los campos convergen en el mismo punto." },
  { id: "a-mlc-t", frecuencia: "anual", grupo: "MLC", nombre: "Transmisión del MLC", tolerancia: "0.5", unidad: "pp", procedimiento: "Cámara bajo el MLC cerrado vs campo abierto.", porQue: "Parámetro del modelo del TPS para IMRT." },
  { id: "a-saf", frecuencia: "anual", grupo: "Seguridad", nombre: "Revisión completa de sistemas de seguridad", tolerancia: "", unidad: "funcional", procedimiento: "Pruebas del fabricante: paradas de emergencia, anticolisión, interlocks de accesorios.", porQue: "Requisito de la autorización de operación CCHEN." },
  { id: "a-audit", frecuencia: "anual", grupo: "Dosimetría", nombre: "Auditoría dosimétrica externa (TLD/OSL postal)", tolerancia: "5", unidad: "%", procedimiento: "Servicio OIEA/IROC o laboratorio secundario: irradiar dosímetros enviados.", porQue: "Verificación independiente de la calibración (OIEA SSG‑46)." },
];

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export interface EstadoPlan {
  prueba: PruebaTG142;
  ultima: string | null;
  semaforo: Semaforo;
  proxima: string | null;
  estado: "al_dia" | "vence_pronto" | "vencida" | "nunca";
  diasAtraso: number;
}

/** Fecha de hoy en Chile (el servidor corre en UTC: a las 21 h ya sería "mañana"). */
export function hoyChile(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function sumarDias(iso: string, dias: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

/**
 * Cruza el plan TG‑142 con las pruebas registradas (por nombre normalizado y
 * frecuencia) y calcula, para cada control, la última realización y si está
 * vencido. Los diarios se consideran "al día" si se hicieron hoy o el último
 * día hábil (lunes cubre viernes).
 */
export function estadoDelPlan(filas: Record<string, unknown>[], hoy = hoyChile()): EstadoPlan[] {
  const porClave = new Map<string, Record<string, unknown>>();
  for (const r of filas) {
    const k = `${r.periodicity}|${normalizar(String(r.test_name ?? ""))}`;
    const prev = porClave.get(k);
    if (!prev || String(r.test_date) > String(prev.test_date)) porClave.set(k, r);
  }
  return PLAN_TG142.map((p) => {
    const r = porClave.get(`${p.frecuencia}|${normalizar(p.nombre)}`);
    const dias = FRECUENCIAS.find((f) => f.value === p.frecuencia)?.dias ?? 30;
    if (!r) return { prueba: p, ultima: null, semaforo: "sin_dato" as Semaforo, proxima: null, estado: "nunca" as const, diasAtraso: 0 };
    const ultima = String(r.test_date).slice(0, 10);
    const margen = p.frecuencia === "diario" ? (new Date(hoy + "T00:00:00Z").getUTCDay() === 1 ? 3 : 1) : dias;
    const proxima = sumarDias(ultima, margen);
    const atraso = diasEntre(proxima, hoy);
    const estado = atraso > 0 ? "vencida" : atraso >= -Math.max(1, Math.round(dias * 0.15)) && p.frecuencia !== "diario" ? "vence_pronto" : "al_dia";
    return { prueba: p, ultima, semaforo: evaluarFila(r).semaforo, proxima, estado, diasAtraso: Math.max(0, atraso) };
  });
}

export const SEMAFORO_UI: Record<Semaforo, { label: string; dot: string; text: string; chip: string }> = {
  verde: { label: "Dentro de tolerancia", dot: "bg-success", text: "text-success", chip: "bg-success/10 text-success" },
  amarillo: { label: "Acción programada", dot: "bg-warning", text: "text-warning", chip: "bg-warning/15 text-warning" },
  rojo: { label: "Acción inmediata", dot: "bg-danger", text: "text-danger", chip: "bg-danger/10 text-danger" },
  sin_dato: { label: "Sin evaluar", dot: "bg-muted-foreground/40", text: "text-muted-foreground", chip: "bg-muted text-muted-foreground" },
};
