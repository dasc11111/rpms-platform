"use client";

import * as React from "react";
import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, Gauge, ShieldAlert } from "lucide-react";
import { PlanoHabitacion } from "./plano-habitacion";
import { diasAislamiento, estadoPunto } from "@/lib/alta-habitacion-plano";
import {
  RESPONSABLE_OPR_FIJO,
  ACTA_PUNTOS_INTERES,
  type ActaPuntoMedicion,
  type RoomReleaseRecord,
} from "@/lib/waste";
import {
  DETECTOR_ACTA_DEFAULT, LIMITE_CONTROLADA_BQ_CM2, LIMITE_PUBLICA_BQ_CM2, SONDAS, VIGENCIA_CALIBRACION_MESES,
  calcularPunto, calibracionVigente, detectorDe, eficienciaTotal, fmtBq, leerLecturas, remanenteMci,
  type DetectorActa,
} from "@/lib/alta-habitacion";
import { BotonPrimario, BotonSecundario, Campo, Dialogo, inputCls } from "@/components/residuos/residuos-formularios";

type Radionuclide = { code: string; name: string };
type Terapia = { id: number; admin_date: string; paciente_nombre: string; paciente_run: string | null; ficha_clinica: string | null; dosis_administrada: number | null };

type FormState = {
  release_date: string;
  admission_date: string;
  service: string;
  sala: string;
  room_number: string;
  ubicacion: string;
  paciente_nombre: string;
  paciente_run: string;
  ficha_clinica: string;
  radionuclide_code: string;
  actividad_administrada: string;
  actividad_medida_liberacion: string;
  tasa_dosis_medida: string;
  criterio_liberacion: string;
  observaciones: string;
};

type PuntoInput = { lectura: string; fondo: string; usv: string };

const inCelda = `${inputCls.replace("w-full", "")} w-[5rem] px-2 py-1.5`;
const hoy = () => new Date().toLocaleDateString("en-CA");
const CLAVE_DETECTOR = "rpms.alta-habitacion.detector";
const CLAVE_UBICACION = "rpms.alta-habitacion.ultima";

const EMPTY: FormState = {
  release_date: "", admission_date: "", service: "MEDICINA INTERNA", sala: "", room_number: "", ubicacion: "",
  paciente_nombre: "", paciente_run: "", ficha_clinica: "", radionuclide_code: "I-131", actividad_administrada: "",
  actividad_medida_liberacion: "", tasa_dosis_medida: "", criterio_liberacion: "", observaciones: "",
};

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const n = (v: string): number | null => {
  if (v.trim() === "") return null;
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) ? x : null;
};

function recordToForm(r: RoomReleaseRecord): FormState {
  return {
    release_date: s(r.release_date).slice(0, 10) || hoy(),
    admission_date: s(r.admission_date).slice(0, 10),
    service: r.service ?? "", sala: r.sala ?? "", room_number: s(r.room_number), ubicacion: s(r.ubicacion),
    paciente_nombre: r.paciente_nombre ?? "", paciente_run: s(r.paciente_run), ficha_clinica: s(r.ficha_clinica),
    radionuclide_code: r.radionuclide_code ?? "I-131",
    actividad_administrada: s(r.actividad_administrada), actividad_medida_liberacion: s(r.actividad_medida_liberacion),
    tasa_dosis_medida: s(r.tasa_dosis_medida), criterio_liberacion: s(r.criterio_liberacion), observaciones: s(r.observaciones),
  };
}

function puntosVacios(): Record<string, PuntoInput> {
  return Object.fromEntries(ACTA_PUNTOS_INTERES.map((p) => [p.key, { lectura: "", fondo: "", usv: "" }]));
}

function limiteDe(categoria: string) {
  return categoria === "publica_ropa_basura" ? LIMITE_PUBLICA_BQ_CM2 : LIMITE_CONTROLADA_BQ_CM2;
}

export function RoomReleaseFormModal({
  open, record, onClose, onSaved,
}: {
  open: boolean;
  record?: RoomReleaseRecord | null;
  onClose: () => void;
  onSaved: (record: RoomReleaseRecord) => void;
}) {
  const [form, setForm] = React.useState<FormState>(EMPTY);
  const [puntos, setPuntos] = React.useState<Record<string, PuntoInput>>(puntosVacios());
  const [fondoComun, setFondoComun] = React.useState("");
  const [det, setDet] = React.useState<DetectorActa>(DETECTOR_ACTA_DEFAULT);
  const [radionuclides, setRadionuclides] = React.useState<Radionuclide[]>([]);
  const [terapias, setTerapias] = React.useState<Terapia[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [activo, setActivo] = React.useState<string | null>(null);
  const isEdit = Boolean(record);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (record) {
      setForm(recordToForm(record));
      const ps = puntosVacios();
      const lista = Array.isArray(record.puntos_medicion) ? record.puntos_medicion : [];
      const fondos = new Set<string>();
      for (const p of lista) {
        if (ps[p.key]) ps[p.key] = { lectura: s(p.cps), fondo: s(p.cps_fondo), usv: s(p.tasa_dosis_usv_h) };
        fondos.add(s(p.cps_fondo));
      }
      // Si todos los puntos comparten el mismo fondo, se muestra como fondo común.
      if (fondos.size === 1) {
        const f = [...fondos][0]!;
        setFondoComun(f);
        for (const k of Object.keys(ps)) ps[k] = { ...ps[k]!, fondo: "" };
      } else setFondoComun("");
      setPuntos(ps);
      setDet(detectorDe(record.detector));
    } else {
      let guardado: Partial<FormState> = {};
      try {
        setDet(detectorDe(JSON.parse(localStorage.getItem(CLAVE_DETECTOR) ?? "null")));
        guardado = JSON.parse(localStorage.getItem(CLAVE_UBICACION) ?? "{}");
      } catch { setDet(DETECTOR_ACTA_DEFAULT); }
      setForm({ ...EMPTY, ...guardado, release_date: hoy() });
      setPuntos(puntosVacios());
      setFondoComun("");
    }
    fetch("/api/radionuclides?active=true").then((r) => (r.ok ? r.json() : { rows: [] })).then((d) => setRadionuclides(d.rows ?? [])).catch(() => {});
    fetch("/api/i131?pageSize=15&sort=admin_date&dir=desc").then((r) => (r.ok ? r.json() : { rows: [] })).then((d) => setTerapias(d.rows ?? [])).catch(() => {});
  }, [open, record]);

  const set = <K extends keyof FormState>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setD = <K extends keyof DetectorActa>(k: K, v: DetectorActa[K]) => setDet((d) => ({ ...d, [k]: v }));
  const setP = (key: string, campo: keyof PuntoInput, v: string) => setPuntos((p) => ({ ...p, [key]: { ...(p[key] ?? { lectura: "", fondo: "", usv: "" }), [campo]: v } }));

  const fondoGeneral = leerLecturas(fondoComun);
  const resultados = ACTA_PUNTOS_INTERES.map((p, i) => {
    const v = puntos[p.key] ?? { lectura: "", fondo: "", usv: "" };
    const lec = leerLecturas(v.lectura);
    const fPropio = leerLecturas(v.fondo);
    const fondoL = fPropio.n ? fPropio : fondoGeneral;
    const fondo = fondoL.media;
    const usvL = leerLecturas(v.usv);
    const r = calcularPunto(lec.media, fondo, limiteDe(p.categoria), det, { nLecturas: lec.n || 1, nFondo: fondoL.n || 1 });
    // Avisos de plausibilidad para detectar errores de digitación.
    const avisos: string[] = [];
    if (lec.invalido || fPropio.invalido || usvL.invalido) avisos.push("Valor no numérico");
    if (lec.n > 1) avisos.push(`Promedio de ${lec.n} lecturas`);
    if (lec.media != null && fondo != null && lec.media < fondo) avisos.push("Lectura bajo el fondo");
    if (lec.media != null && det.unidad === "cps" && lec.media > 2000) avisos.push("¿La lectura está en CPM?");
    if (usvL.media != null && usvL.media > (p.categoria === "publica_ropa_basura" ? 15 : 45)) avisos.push("Tasa de dosis sobre referencia");
    return {
      def: p, n: i + 1, v, fondo, r, usv: usvL.media, nLecturas: lec.n, nFondo: fondoL.n, avisos,
      invalido: lec.invalido || fPropio.invalido || usvL.invalido,
    };
  });
  const medidos = resultados.filter((x) => x.r.bqCm2 != null);
  const contaminados = medidos.filter((x) => x.r.contaminado);
  const maxBq = medidos.reduce<number | null>((m, x) => (m == null || x.r.bqCm2! > m ? x.r.bqCm2! : m), null);
  const maxUsv = resultados.reduce<number | null>((m, x) => (x.usv != null && (m == null || x.usv > m) ? x.usv : m), null);
  const mda = medidos[0]?.r.mda ?? calcularPunto(0, fondoGeneral.media ?? 0, 0, det, { nFondo: fondoGeneral.n || 1 }).mda;
  const dias = diasAislamiento(form.admission_date, form.release_date);
  const conErrores = resultados.filter((x) => x.invalido);
  const cal = calibracionVigente(det.fechaCalibracion);
  const eps = eficienciaTotal(det);
  const rem = remanenteMci(n(form.actividad_administrada), form.admission_date, form.release_date);

  function cargarTerapia(id: string) {
    const t = terapias.find((x) => String(x.id) === id);
    if (!t) return;
    setForm((f) => ({
      ...f,
      paciente_nombre: t.paciente_nombre, paciente_run: s(t.paciente_run), ficha_clinica: s(t.ficha_clinica),
      actividad_administrada: s(t.dosis_administrada), admission_date: s(t.admin_date).slice(0, 10), radionuclide_code: "I-131",
    }));
  }

  async function guardar(verActa: boolean) {
    setError(null);
    if (!form.release_date || !form.service.trim() || !form.sala.trim() || !form.paciente_nombre.trim()) {
      setError("Fecha de liberación, servicio, sala y paciente son obligatorios.");
      return;
    }
    if (conErrores.length || fondoGeneral.invalido) {
      setError(`Revise los valores no numéricos en: ${[...conErrores.map((x) => x.def.label), ...(fondoGeneral.invalido ? ["fondo común"] : [])].join(", ")}.`);
      return;
    }
    if (!(eps > 0) || !(det.areaCm2 > 0)) {
      setError("Ingrese la eficiencia y el área de la sonda del detector.");
      return;
    }
    setSaving(true);
    const puntos_medicion: ActaPuntoMedicion[] = resultados.map(({ def, v, fondo, r, usv, nLecturas, nFondo }) => ({
      key: def.key, label: def.label, categoria: def.categoria,
      cps: leerLecturas(v.lectura).media, cps_fondo: fondo, tasa_dosis_usv_h: usv,
      n_lecturas: nLecturas || undefined, n_fondo: nFondo || undefined,
      actividad_bq_cm2: r.bqCm2 ?? 0,
      observacion: r.contaminado ? "Contaminado" : "No Contaminado",
      incertidumbre_bq_cm2: r.incertidumbre, mda_bq_cm2: r.mda, bajo_ld: r.bajoLd, limite_bq_cm2: r.limite,
    }));
    const payload = {
      release_date: form.release_date,
      admission_date: form.admission_date || null,
      service: form.service.trim(), sala: form.sala.trim(),
      room_number: form.room_number || null, ubicacion: form.ubicacion || null,
      paciente_nombre: form.paciente_nombre.trim(), paciente_run: form.paciente_run || null, ficha_clinica: form.ficha_clinica || null,
      radionuclide_code: form.radionuclide_code,
      actividad_administrada: n(form.actividad_administrada), actividad_medida_liberacion: n(form.actividad_medida_liberacion),
      unidad_actividad: "mCi",
      tasa_dosis_medida: form.tasa_dosis_medida || null,
      criterio_liberacion: form.criterio_liberacion || null,
      responsable_opr: RESPONSABLE_OPR_FIJO,
      observaciones: form.observaciones || null,
      status: "liberado",
      puntos_medicion,
      detector: det,
    };
    try {
      const res = await fetch(isEdit ? `/api/room-release/${record!.id}` : "/api/room-release", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar el acta.");
      try {
        localStorage.setItem(CLAVE_DETECTOR, JSON.stringify(det));
        localStorage.setItem(CLAVE_UBICACION, JSON.stringify({ service: form.service, sala: form.sala, room_number: form.room_number, ubicacion: form.ubicacion }));
      } catch { /* almacenamiento local no disponible */ }
      const row = data.row as RoomReleaseRecord;
      if (verActa && row?.id) window.open(`/api/room-release/${row.id}/acta?preview=1`, "_blank", "noopener");
      onSaved(row);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <Dialogo
      titulo={isEdit ? "Editar acta de alta de habitación" : "Nueva acta de alta de habitación"}
      subtitulo="Acta entrega de sala · aislamiento de paciente con I‑131"
      onClose={onClose}
      ancho="max-w-6xl"
      pie={<>
        <BotonSecundario onClick={onClose}>Cancelar</BotonSecundario>
        <BotonSecundario onClick={() => guardar(false)} disabled={saving}>Guardar</BotonSecundario>
        <BotonPrimario onClick={() => guardar(true)} disabled={saving}>{saving ? "Guardando…" : "Guardar y ver acta PDF"}</BotonPrimario>
      </>}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {/* 1. Paciente y habitación */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold">1. Paciente y habitación</h4>
            {!isEdit && terapias.length ? (
              <Campo label="Cargar desde una terapia I‑131 registrada" ayuda="Completa paciente, RUN, ficha, actividad y fecha de administración.">
                <select className={inputCls} defaultValue="" onChange={(e) => cargarTerapia(e.target.value)}>
                  <option value="">Seleccionar administración reciente…</option>
                  {terapias.map((t) => (
                    <option key={t.id} value={t.id}>
                      {s(t.admin_date).slice(0, 10).split("-").reverse().join("-")} · {t.paciente_nombre} · {t.dosis_administrada ?? "—"} mCi
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo label="Paciente *" className="sm:col-span-3"><input className={inputCls} value={form.paciente_nombre} onChange={(e) => set("paciente_nombre", e.target.value)} /></Campo>
              <Campo label="RUN"><input className={inputCls} value={form.paciente_run} onChange={(e) => set("paciente_run", e.target.value)} /></Campo>
              <Campo label="Ficha clínica"><input className={inputCls} value={form.ficha_clinica} onChange={(e) => set("ficha_clinica", e.target.value)} /></Campo>
              <Campo label="Radionúclido">
                <select className={inputCls} value={form.radionuclide_code} onChange={(e) => set("radionuclide_code", e.target.value)}>
                  {radionuclides.length === 0 ? <option value="I-131">I-131</option> : null}
                  {radionuclides.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.name}</option>)}
                </select>
              </Campo>
              <Campo label="Actividad administrada (mCi)"><input className={inputCls} inputMode="decimal" value={form.actividad_administrada} onChange={(e) => set("actividad_administrada", e.target.value)} /></Campo>
              <Campo label="Fecha de administración / ingreso"><input type="date" className={inputCls} value={form.admission_date} onChange={(e) => set("admission_date", e.target.value)} /></Campo>
              <Campo label="Fecha de liberación *"><input type="date" className={inputCls} value={form.release_date} onChange={(e) => set("release_date", e.target.value)} /></Campo>
              <Campo label="Servicio *"><input className={inputCls} value={form.service} onChange={(e) => set("service", e.target.value)} /></Campo>
              <Campo label="Sala *"><input className={inputCls} value={form.sala} onChange={(e) => set("sala", e.target.value)} placeholder="ej. EP" /></Campo>
              <Campo label="N° habitación"><input className={inputCls} value={form.room_number} onChange={(e) => set("room_number", e.target.value)} placeholder="ej. 589" /></Campo>
              <Campo label="Ubicación" className="sm:col-span-3"><input className={inputCls} value={form.ubicacion} onChange={(e) => set("ubicacion", e.target.value)} placeholder="ej. 5° piso, edificio principal" /></Campo>
            </div>
          </section>

          {/* 2. Detector */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">2. Detector utilizado</h4>
              <span className="text-xs text-muted-foreground">Se recuerda para la próxima acta</span>
            </div>
            <div className="grid gap-3 rounded-md border border-border bg-surface-elevated p-4 sm:grid-cols-4">
              <Campo label="Equipo (marca y modelo)" className="sm:col-span-2"><input className={inputCls} value={det.modelo} onChange={(e) => setD("modelo", e.target.value)} placeholder="ej. Ludlum 3 + 44-9" /></Campo>
              <Campo label="N° de serie"><input className={inputCls} value={det.serie} onChange={(e) => setD("serie", e.target.value)} /></Campo>
              <Campo label="Última calibración" ayuda={cal.estado === "vencida" ? `Vencida (${cal.meses} meses)` : cal.estado === "vigente" ? `Vigente (${cal.meses} meses)` : `Vigencia ${VIGENCIA_CALIBRACION_MESES} meses`}>
                <input type="date" className={clsx(inputCls, cal.estado === "vencida" && "border-danger")} value={det.fechaCalibracion} onChange={(e) => setD("fechaCalibracion", e.target.value)} />
              </Campo>
              <Campo label="Tipo de sonda" className="sm:col-span-2">
                <select className={inputCls} value={det.sonda} onChange={(e) => setD("sonda", e.target.value)}>
                  {SONDAS.map((x) => <option key={x}>{x}</option>)}
                </select>
              </Campo>
              <Campo label="Unidad de lectura">
                <select className={inputCls} value={det.unidad} onChange={(e) => setD("unidad", e.target.value as DetectorActa["unidad"])}>
                  <option value="cps">CPS (cuentas/s)</option>
                  <option value="cpm">CPM (cuentas/min)</option>
                </select>
              </Campo>
              <Campo label="Tiempo de conteo (s)" ayuda="Para incertidumbre y límite de detección">
                <input className={inputCls} inputMode="decimal" value={s(det.tiempoConteoS)} onChange={(e) => setD("tiempoConteoS", n(e.target.value) ?? 0)} />
              </Campo>
              <Campo label="Método de eficiencia" className="sm:col-span-2">
                <select className={inputCls} value={det.metodo} onChange={(e) => setD("metodo", e.target.value as DetectorActa["metodo"])}>
                  <option value="certificado">Eficiencia del certificado para I‑131 (4π)</option>
                  <option value="iso7503">ISO 7503‑1: εi (2π) × εs</option>
                </select>
              </Campo>
              <Campo label={det.metodo === "iso7503" ? "εi instrumental (%)" : "Eficiencia I‑131 (%)"}>
                <input className={inputCls} inputMode="decimal" value={s(det.eficienciaPct)} onChange={(e) => setD("eficienciaPct", n(e.target.value) ?? 0)} />
              </Campo>
              {det.metodo === "iso7503" ? (
                <Campo label="εs de la fuente (%)" ayuda="0,5 para β > 0,4 MeV (I‑131)">
                  <input className={inputCls} inputMode="decimal" value={s(det.eficienciaFuentePct)} onChange={(e) => setD("eficienciaFuentePct", n(e.target.value) ?? 0)} />
                </Campo>
              ) : (
                <Campo label="Área de la sonda (cm²)">
                  <input className={inputCls} inputMode="decimal" value={s(det.areaCm2)} onChange={(e) => setD("areaCm2", n(e.target.value) ?? 0)} />
                </Campo>
              )}
              {det.metodo === "iso7503" ? (
                <Campo label="Área de la sonda (cm²)">
                  <input className={inputCls} inputMode="decimal" value={s(det.areaCm2)} onChange={(e) => setD("areaCm2", n(e.target.value) ?? 0)} />
                </Campo>
              ) : null}
              <p className="text-xs text-muted-foreground sm:col-span-4">
                A<sub>s</sub> = (R − R<sub>B</sub>) / (ε · W) con ε = {fmtBq(eps * 100, 1)} % y W = {fmtBq(det.areaCm2, 1)} cm²
                {det.unidad === "cpm" ? " (CPM ÷ 60)" : ""} · factor de calibración {eps > 0 && det.areaCm2 > 0 ? fmtBq(1 / (eps * det.areaCm2), 3) : "—"} Bq/cm² por cuenta neta por segundo.
              </p>
            </div>
          </section>

          {/* 3. Puntos de medición */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold">3. Puntos de medición</h4>
                <p className="text-xs text-muted-foreground">
                  Puede anotar varias lecturas por punto separadas por espacio (ej. <span className="tabular-nums">8 9 7,5</span>): se promedian y el tiempo de conteo efectivo baja la incertidumbre. Enter pasa al punto siguiente.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <span className="whitespace-nowrap font-medium">Fondo común ({det.unidad.toUpperCase()})</span>
                <input
                  className={clsx(inCelda, "w-[8rem]", fondoGeneral.invalido && "border-danger")}
                  inputMode="decimal" value={fondoComun} onChange={(e) => setFondoComun(e.target.value)} placeholder="ej. 3 3,2 2,8"
                />
                {fondoGeneral.n > 1 ? <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">x̄ {fmtBq(fondoGeneral.media, 2)} (n={fondoGeneral.n})</span> : null}
              </label>
            </div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 px-2 py-2 text-center font-medium">N°</th>
                    <th className="px-2 py-2 text-left font-medium">Punto</th>
                    <th className="px-2 py-2 text-left font-medium">Lectura ({det.unidad.toUpperCase()})</th>
                    <th className="px-2 py-2 text-left font-medium">Fondo</th>
                    <th className="px-2 py-2 text-left font-medium">µSv/h</th>
                    <th className="px-2 py-2 text-right font-medium">Bq/cm² (k=2)</th>
                    <th className="px-2 py-2 text-right font-medium">Nivel ref.</th>
                    <th className="px-3 py-2 text-left font-medium">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {resultados.map(({ def, n: num, v, r, avisos }, fila) => {
                    const est = estadoPunto({ bqCm2: r.bqCm2, contaminado: r.contaminado, bajoLd: r.bajoLd });
                    const celda = (campo: keyof PuntoInput, extra?: string) => (
                      <input
                        className={clsx(inCelda, extra, leerLecturas(v[campo]).invalido && "border-danger")}
                        inputMode="decimal"
                        value={v[campo]}
                        data-celda={`${campo}-${fila}`}
                        placeholder={campo === "fondo" ? (fondoGeneral.media != null ? fmtBq(fondoGeneral.media, 2) : "0") : undefined}
                        onFocus={() => setActivo(def.key)}
                        onChange={(e) => setP(def.key, campo, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          const sig = document.querySelector<HTMLInputElement>(`[data-celda="${campo}-${fila + (e.shiftKey ? -1 : 1)}"]`);
                          sig?.focus();
                          sig?.select();
                        }}
                        aria-label={`${campo === "lectura" ? "Lectura" : campo === "fondo" ? "Fondo" : "Tasa de dosis"} ${def.label}`}
                      />
                    );
                    return (
                      <tr key={def.key} className={clsx("border-t border-border", activo === def.key && "bg-accent-subtle/50")}>
                        <td className="px-2 py-1.5 text-center">
                          <span
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ background: `rgb(${(est === "sin_medir" ? [120, 138, 146] : est === "contaminado" ? [180, 35, 24] : est === "bajo_ld" ? [96, 125, 139] : [0, 116, 129]).join(" ")})` }}
                          >{num}</span>
                        </td>
                        <td className="min-w-[10rem] px-2 py-1.5">
                          <p className="leading-tight">{def.label}</p>
                          <p className="text-xs text-muted-foreground">{def.categoria === "publica_ropa_basura" ? "Sale del área controlada" : "Área controlada"}</p>
                          {avisos.length ? (
                            <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-medium text-warning">
                              {avisos.map((a) => <span key={a} className={a.startsWith("Promedio") ? "text-muted-foreground" : undefined}>{a}</span>)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-1.5 py-1.5">{celda("lectura")}</td>
                        <td className="px-1.5 py-1.5">{celda("fondo", "w-[4.25rem]")}</td>
                        <td className="px-1.5 py-1.5">{celda("usv", "w-[4.25rem]")}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                          {r.bqCm2 == null ? <span className="text-muted-foreground">—</span> : r.bajoLd ? <span className="text-muted-foreground">&lt; LD</span> : (
                            <>
                              <b className={r.contaminado ? "text-danger" : undefined}>{fmtBq(r.bqCm2, 2)}</b>
                              {r.incertidumbre != null ? <span className="text-xs text-muted-foreground"> ±{fmtBq(r.incertidumbre, 2)}</span> : null}
                            </>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{r.limite}</td>
                        <td className="px-2 py-1.5">
                          {r.contaminado == null ? <span className="text-muted-foreground">—</span> : r.contaminado ? (
                            <span className="whitespace-nowrap rounded bg-danger-subtle px-2 py-0.5 text-xs font-semibold text-danger">Contaminado</span>
                          ) : (
                            <span className="whitespace-nowrap rounded bg-success-subtle px-2 py-0.5 text-xs font-semibold text-success">No contaminado</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Niveles de referencia (OIEA / ICRP 57): {LIMITE_CONTROLADA_BQ_CM2} Bq/cm² superficies y equipamiento del área controlada; {LIMITE_PUBLICA_BQ_CM2} Bq/cm² ropa de cama, basura y elementos que salen a áreas públicas.
              Un punto bajo el límite de detección se informa como &lt; LD.
            </p>
          </section>

          {/* 4. Cierre */}
          <section className="grid gap-3 sm:grid-cols-3">
            <Campo label="Tasa de dosis del paciente al alta (µSv/h a 1 m)"><input className={inputCls} value={form.tasa_dosis_medida} onChange={(e) => set("tasa_dosis_medida", e.target.value)} /></Campo>
            <Campo label="Actividad medida al alta (mCi)"><input className={inputCls} inputMode="decimal" value={form.actividad_medida_liberacion} onChange={(e) => set("actividad_medida_liberacion", e.target.value)} /></Campo>
            <Campo label="Criterio de liberación"><input className={inputCls} value={form.criterio_liberacion} onChange={(e) => set("criterio_liberacion", e.target.value)} placeholder="ej. ICRP 57" /></Campo>
            <Campo label="Observaciones" className="sm:col-span-3"><textarea className={inputCls} rows={2} value={form.observaciones} onChange={(e) => set("observaciones", e.target.value)} /></Campo>
          </section>
          {error ? <p className="flex items-center gap-2 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger"><AlertTriangle className="h-4 w-4" />{error}</p> : null}
        </div>

        {/* Resultado en vivo */}
        <aside className="h-fit space-y-3 lg:sticky lg:top-0">
          <div className="rounded-lg border border-border bg-surface-elevated p-3">
            <div className="mb-1 flex items-baseline justify-between">
              <p className="text-sm font-semibold">Croquis de la sala</p>
              <p className="text-xs tabular-nums text-muted-foreground">{medidos.length} de {resultados.length} medidos</p>
            </div>
            <PlanoHabitacion
              className="w-full"
              activo={activo}
              onSelect={(key) => {
                const i = resultados.findIndex((x) => x.def.key === key);
                document.querySelector<HTMLInputElement>(`[data-celda="lectura-${i}"]`)?.focus();
              }}
              puntos={resultados.map((x) => ({
                key: x.def.key, n: x.n, label: x.def.label,
                estado: estadoPunto({ bqCm2: x.r.bqCm2, contaminado: x.r.contaminado, bajoLd: x.r.bajoLd }),
                detalle: x.r.bqCm2 == null ? "sin medición" : x.r.bajoLd ? "< LD" : `${fmtBq(x.r.bqCm2, 2)} Bq/cm²`,
              }))}
            />
            <p className="mt-1 text-xs text-muted-foreground">Toque un punto para ir a su lectura. El mismo croquis se imprime en el acta.</p>
          </div>
          <div className={clsx("rounded-lg border p-4",
            !medidos.length ? "border-border bg-surface-elevated" : contaminados.length ? "border-danger/40 bg-danger-subtle" : "border-success/40 bg-success-subtle")}>
            {!medidos.length ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Gauge className="h-4 w-4" /> Ingrese las lecturas para evaluar la habitación.</p>
            ) : contaminados.length ? (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold text-danger"><ShieldAlert className="h-4 w-4" /> Requiere descontaminación</p>
                <p className="mt-1 text-xs">{contaminados.map((x) => `${x.n}. ${x.def.label}`).join(", ")} sobre el nivel de referencia. Los residuos van a la bodega de decaimiento.</p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold text-success"><CheckCircle2 className="h-4 w-4" /> Sala apta para liberación</p>
                <p className="mt-1 text-xs">{medidos.length < resultados.length ? `Faltan ${resultados.length - medidos.length} puntos por medir.` : "Todos los puntos bajo el nivel de referencia."}</p>
              </>
            )}
          </div>
          <dl className="space-y-2 rounded-lg border border-border bg-surface-elevated p-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Máximo</dt><dd className="font-semibold tabular-nums">{maxBq == null ? "—" : `${fmtBq(maxBq, 2)} Bq/cm²`}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Límite de detección</dt><dd className="tabular-nums">{mda == null ? "—" : `${fmtBq(mda, 2)} Bq/cm²`}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Tasa de dosis máx.</dt><dd className="tabular-nums">{maxUsv == null ? "—" : `${fmtBq(maxUsv, 1)} µSv/h`}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Calibración detector</dt>
              <dd className={clsx(cal.estado === "vencida" ? "font-semibold text-danger" : cal.estado === "vigente" ? "text-success" : "text-muted-foreground")}>
                {cal.estado === "vencida" ? "Vencida" : cal.estado === "vigente" ? "Vigente" : "Sin fecha"}
              </dd>
            </div>
            {dias != null ? <div className="flex justify-between"><dt className="text-muted-foreground">Días de aislamiento</dt><dd className="tabular-nums">{dias}</dd></div> : null}
            {rem != null ? (
              <div className="flex justify-between"><dt className="text-muted-foreground">Remanente físico estimado</dt><dd className="font-semibold tabular-nums">{fmtBq(rem, 1)} mCi</dd></div>
            ) : null}
          </dl>
        </aside>
      </div>
    </Dialogo>
  );
}
