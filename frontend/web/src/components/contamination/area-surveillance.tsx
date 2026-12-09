"use client";

// Vigilancia radiológica de área (contaminación superficial) con el formato
// de la planilla "REGISTRO DE CONTAMINACION" (hojas FORMULARIO, PLANILLA y BD):
//   - Un desplegable elige el área: Laboratorio o Sala de pacientes.
//   - Una fila por punto de medición: CPS medida, CPS fondo, µSv/h.
//   - Cálculo en vivo: Bq/cm² = (CPS − fondo) / (eficiencia × área), % del
//     nivel derivado (Registro 5 % / Investigación 30 % / Intervención 50 %),
//     indicación LIMPIAR y, tras limpiar, FD y % de actividad residual.
//   - Historial por punto y fecha (hoja BD) para retomar o corregir un día.
// Guarda en contamination_records con las mismas rutas API del registro
// clásico (POST nuevo / PUT existente), sin tocar los datos ya guardados.

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, History, Loader2, Printer, RotateCcw, Save, Wand2 } from "lucide-react";
import {
  bqCm2ToBqM2,
  calcActividadBqCm2,
  calcConteoNeto,
  clasificarPorcentaje,
  RADIONUCLIDOS,
  type Clasificacion,
  type ContaminationRecord,
} from "@/lib/contamination";
import type { ContaminationMeasurementPoint } from "@/lib/contamination-points-db";

type AreaKey = "LABORATORIO" | "SALA_PACIENTES";

const AREAS: Record<AreaKey, { label: string; recordArea: string }> = {
  LABORATORIO: { label: "Laboratorio", recordArea: "LABORATORIO" },
  SALA_PACIENTES: { label: "Sala de pacientes", recordArea: "SALA DE PACIENTES" },
};

type Limit = {
  radionuclido: string;
  limite_bq_m2: number;
  pct_registro: number;
  pct_investigacion: number;
  pct_intervencion: number;
};

type Row = {
  punto: string;
  recordId: number | null;
  cps: string;
  fondo: string;
  usvh: string;
  post: string;
};

const NIVEL: Record<Clasificacion, { label: string; cls: string }> = {
  sin_contaminacion: { label: "Normal", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  bajo_referencia: { label: "Registro", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  cercano_limite: { label: "Investigación", cls: "bg-amber-50 text-amber-900 border-amber-300" },
  sobre_limite: { label: "Intervención", cls: "bg-red-50 text-red-800 border-red-300" },
};

const PREFS_KEY = "rpms.vigilancia-area.prefs";

type Prefs = {
  responsable: string;
  instrumento: string;
  serie: string;
  certificado: string;
  eficiencia: string;
  areaCm2: string;
};

const DEFAULT_PREFS: Prefs = {
  responsable: "",
  instrumento: "GEIGER MULLER",
  serie: "",
  certificado: "",
  eficiencia: "0.15",
  areaCm2: "15",
};

function todayIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function num(s: string): number | null {
  if (s === undefined || s === null) return null;
  const t = String(s).trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function fmt(n: number | null | undefined, d = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y?.slice(2)}`;
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

export function AreaSurveillance({ onSaved }: { onSaved?: () => void }) {
  const [area, setArea] = useState<AreaKey>("LABORATORIO");
  const [fecha, setFecha] = useState<string>(todayIso());
  const [radionuclido, setRadionuclido] = useState<string>("TC-99M");
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [estadoEquipo, setEstadoEquipo] = useState<"OK" | "OBSERVADO">("OK");

  const [points, setPoints] = useState<ContaminationMeasurementPoint[]>([]);
  const [limits, setLimits] = useState<Limit[]>([]);
  const [history, setHistory] = useState<ContaminationRecord[]>([]);
  const [rows, setRows] = useState<Row[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [histMetric, setHistMetric] = useState<"bq" | "cps" | "usv">("bq");

  // Preferencias recordadas en este navegador (responsable, equipo, eficiencia).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
    } catch {
      /* ignore */
    }
  }, []);

  function updatePrefs(patch: Partial<Prefs>) {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/contamination/measurement-points").then((r) => r.json()).catch(() => ({ rows: [] })),
      fetch("/api/contamination/limits").then((r) => r.json()).catch(() => ({ rows: [] })),
    ]).then(([p, l]) => {
      setPoints((p?.rows ?? []) as ContaminationMeasurementPoint[]);
      setLimits(((l?.rows ?? []) as Limit[]).map((x) => ({ ...x, limite_bq_m2: Number(x.limite_bq_m2) })));
    });
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        area: AREAS[area].recordArea,
        radionuclido,
        pageSize: "500",
        sort: "monitor_date",
        dir: "desc",
      });
      const r = await fetch(`/api/contamination?${qs}`);
      const j = await r.json();
      // El filtro "area" es ILIKE: se descarta cualquier coincidencia parcial.
      const list = ((j?.rows ?? []) as ContaminationRecord[]).filter(
        (x) => norm(x.area ?? "") === norm(AREAS[area].recordArea)
      );
      setHistory(list);
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [area, radionuclido]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const areaPoints = useMemo(() => {
    const fromCatalog = points.filter((p) => p.categoria === area && p.activo).map((p) => p.nombre);
    // Puntos con historial que ya no estén en el catálogo se muestran igual.
    const extra: string[] = [];
    for (const h of history) {
      if (!fromCatalog.some((n) => norm(n) === norm(h.punto_medicion)) && !extra.some((n) => norm(n) === norm(h.punto_medicion))) {
        extra.push(h.punto_medicion);
      }
    }
    return [...fromCatalog, ...extra];
  }, [points, history, area]);

  // Arma la planilla del día: si ya hay mediciones guardadas para esa fecha,
  // se cargan para corregirlas; si no, se deja vacía con el último fondo.
  useEffect(() => {
    const ofDay = history.filter((h) => h.monitor_date?.slice(0, 10) === fecha);
    const lastFondo = history.find((h) => h.monitor_date?.slice(0, 10) !== fecha)?.fondo_cps;
    setRows(
      areaPoints.map((punto) => {
        const rec = ofDay.find((h) => norm(h.punto_medicion) === norm(punto));
        if (rec) {
          return {
            punto,
            recordId: rec.id,
            cps: String(Number(rec.conteo_bruto_cps)),
            fondo: String(Number(rec.fondo_cps)),
            usvh: rec.tasa_dosis_usv_h !== null && rec.tasa_dosis_usv_h !== undefined ? String(Number(rec.tasa_dosis_usv_h)) : "",
            post:
              rec.conteo_post_limpieza_cps !== null && rec.conteo_post_limpieza_cps !== undefined
                ? String(Number(rec.conteo_post_limpieza_cps))
                : "",
          };
        }
        return {
          punto,
          recordId: null,
          cps: "",
          fondo: lastFondo !== undefined && lastFondo !== null ? String(Number(lastFondo)) : "",
          usvh: "",
          post: "",
        };
      })
    );
    const first = ofDay[0];
    if (first) {
      if (first.responsable) updatePrefs({ responsable: first.responsable });
      if (first.instrumento) updatePrefs({ instrumento: first.instrumento });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, fecha, areaPoints]);

  const limit = useMemo(
    () =>
      limits.find((l) => l.radionuclido === radionuclido) ??
      limits.find((l) => l.radionuclido === "GENERICO") ?? {
        radionuclido: "GENERICO",
        limite_bq_m2: 370000,
        pct_registro: 5,
        pct_investigacion: 30,
        pct_intervencion: 50,
      },
    [limits, radionuclido]
  );

  const eff = num(prefs.eficiencia) ?? 0.15;
  const areaCm2 = num(prefs.areaCm2) ?? 15;
  const dscBqCm2 = limit.limite_bq_m2 / 10000;

  function calc(r: Row) {
    const cps = num(r.cps);
    const fondo = num(r.fondo) ?? 0;
    if (cps === null) return null;
    const bq = calcActividadBqCm2(calcConteoNeto(cps, fondo), eff, areaCm2);
    const pct = limit.limite_bq_m2 ? (bqCm2ToBqM2(bq) / limit.limite_bq_m2) * 100 : 0;
    const clas = clasificarPorcentaje(pct, limit);
    const limpiar = clas === "cercano_limite" || clas === "sobre_limite";
    const post = num(r.post);
    let fd: number | null = null;
    let residual: number | null = null;
    if (post !== null && bq > 0) {
      const bqPost = calcActividadBqCm2(calcConteoNeto(post, fondo), eff, areaCm2);
      fd = bqPost > 0 ? bq / bqPost : null;
      residual = (bqPost / bq) * 100;
    }
    return { bq, pct, clas, limpiar, fd, residual };
  }

  const computed = rows.map(calc);
  const filled = computed.filter(Boolean).length;
  const toClean = computed.filter((c) => c?.limpiar).length;
  const maxPct = computed.reduce((m, c) => (c && c.pct > m ? c.pct : m), 0);

  function setRow(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  }

  function fondoATodos() {
    const f = rows.find((r) => r.fondo.trim() !== "")?.fondo ?? "";
    setRows((rs) => rs.map((r) => ({ ...r, fondo: f })));
  }

  async function guardar() {
    setMsg(null);
    if (!prefs.responsable.trim()) {
      setMsg({ kind: "error", text: "Indica el responsable de la medición." });
      return;
    }
    const toSave = rows.filter((r) => num(r.cps) !== null);
    if (!toSave.length) {
      setMsg({ kind: "error", text: "Ingresa al menos una CPS medida." });
      return;
    }
    const [y, m, d] = fecha.split("-").map(Number);
    setSaving(true);
    let ok = 0;
    const errors: string[] = [];
    for (const r of toSave) {
      const c = calc(r);
      const body = {
        monitor_year: y,
        monitor_month: m,
        monitor_day: d,
        area: AREAS[area].recordArea,
        dependencia: "MEDICINA NUCLEAR",
        punto_medicion: r.punto,
        radionuclido,
        instrumento: prefs.instrumento || null,
        numero_serie_detector: prefs.serie || null,
        factor_eficiencia: eff,
        area_monitoreada_cm2: areaCm2,
        fondo_cps: num(r.fondo) ?? 0,
        conteo_bruto_cps: num(r.cps),
        tasa_dosis_usv_h: num(r.usvh),
        conteo_post_limpieza_cps: num(r.post),
        limpieza_realizada: num(r.post) !== null,
        estado: c?.limpiar && num(r.post) === null ? "ABIERTO" : "CERRADO",
        motivo: "Vigilancia radiológica de área",
        responsable: prefs.responsable.trim(),
        opr: prefs.responsable.trim(),
        observaciones: [
          prefs.certificado ? `Cert. calibración: ${prefs.certificado}` : "",
          `Estado equipo: ${estadoEquipo}`,
        ]
          .filter(Boolean)
          .join(" · "),
      };
      try {
        const res = await fetch(r.recordId ? `/api/contamination/${r.recordId}` : "/api/contamination", {
          method: r.recordId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) ok++;
        else {
          const j = await res.json().catch(() => ({}));
          errors.push(`${r.punto}: ${j?.duplicate ? "ya existe un registro ese día" : j?.error ?? res.status}`);
        }
      } catch {
        errors.push(`${r.punto}: error de red`);
      }
    }
    setSaving(false);
    setMsg(
      errors.length
        ? { kind: "error", text: `Guardados ${ok}. No guardados: ${errors.join("; ")}` }
        : { kind: "ok", text: `Vigilancia guardada: ${ok} punto(s) de ${AREAS[area].label.toLowerCase()} el ${fmtDate(fecha)}.` }
    );
    await loadHistory();
    onSaved?.();
  }

  // Matriz del historial (hoja BD): puntos × últimas fechas.
  const histDates = useMemo(() => {
    const s = Array.from(new Set(history.map((h) => h.monitor_date.slice(0, 10))));
    return s.sort((a, b) => (a < b ? 1 : -1)).slice(0, 14);
  }, [history]);

  function histCell(punto: string, date: string) {
    const rec = history.find((h) => h.monitor_date.slice(0, 10) === date && norm(h.punto_medicion) === norm(punto));
    if (!rec) return null;
    const val =
      histMetric === "bq"
        ? Number(rec.actividad_bq_cm2)
        : histMetric === "cps"
          ? Number(rec.conteo_bruto_cps)
          : rec.tasa_dosis_usv_h === null
            ? null
            : Number(rec.tasa_dosis_usv_h);
    return { val, clas: rec.clasificacion };
  }

  const savedToday = rows.some((r) => r.recordId);

  return (
    <div className="space-y-4">
      {/* Encabezado de la planilla */}
      <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1.2fr)_repeat(3,minmax(140px,1fr))]">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Área a vigilar</span>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value as AreaKey)}
              className="w-full rounded-md border border-accent bg-accent-subtle px-3 py-2 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="LABORATORIO">Laboratorio</option>
              <option value="SALA_PACIENTES">Sala de pacientes</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Fecha</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Radionúclido</span>
            <select
              value={radionuclido}
              onChange={(e) => setRadionuclido(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              {RADIONUCLIDOS.filter((r) => r !== "OTRO").map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Responsable medición</span>
            <input
              value={prefs.responsable}
              onChange={(e) => updatePrefs({ responsable: e.target.value })}
              placeholder="Nombre o iniciales"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
        </div>

        <details className="mt-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground">
            Equipo GM: {prefs.instrumento || "—"} · eficiencia {fmt(eff, 3)} · área {fmt(areaCm2, 0)} cm² · estado{" "}
            {estadoEquipo === "OK" ? "ok" : "observado"}
          </summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Equipo GM" value={prefs.instrumento} onChange={(v) => updatePrefs({ instrumento: v })} />
            <Field label="N° serie" value={prefs.serie} onChange={(v) => updatePrefs({ serie: v })} />
            <Field label="Certificado calibración" value={prefs.certificado} onChange={(v) => updatePrefs({ certificado: v })} />
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">Estado</span>
              <select
                value={estadoEquipo}
                onChange={(e) => setEstadoEquipo(e.target.value as "OK" | "OBSERVADO")}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              >
                <option value="OK">OK</option>
                <option value="OBSERVADO">Observado</option>
              </select>
            </label>
            <Field label="Eficiencia (0–1)" value={prefs.eficiencia} onChange={(v) => updatePrefs({ eficiencia: v })} />
            <Field label="Área sonda (cm²)" value={prefs.areaCm2} onChange={(v) => updatePrefs({ areaCm2: v })} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Bq/cm² = (CPS medida − CPS fondo) / (eficiencia × área). Nivel derivado {radionuclido}:{" "}
            {fmt(dscBqCm2, 1)} Bq/cm² ({limit.limite_bq_m2.toLocaleString("es-CL")} Bq/m²). Niveles: registro{" "}
            {limit.pct_registro} %, investigación {limit.pct_investigacion} %, intervención {limit.pct_intervencion} %.
          </p>
        </details>
      </div>

      {/* Resumen */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Puntos medidos" value={`${filled} / ${rows.length}`} />
        <Kpi label="Máximo del nivel derivado" value={`${fmt(maxPct, 1)} %`} tone={maxPct >= limit.pct_investigacion ? "warn" : "ok"} />
        <Kpi label="Puntos a limpiar" value={String(toClean)} tone={toClean ? "bad" : "ok"} />
      </div>

      {/* Planilla de valores medidos */}
      <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
          <div>
            <h2 className="text-sm font-semibold">Valores medidos · {AREAS[area].label}</h2>
            <p className="text-xs text-muted-foreground">
              {savedToday ? "Ya hay mediciones guardadas este día: puedes corregirlas." : "Ingresa las CPS de cada punto."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              onClick={fondoATodos}
              className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
              title="Copia el primer fondo ingresado a todos los puntos"
            >
              <Wand2 className="h-3.5 w-3.5" /> Mismo fondo para todos
            </button>
            <button
              onClick={() => loadHistory()}
              className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Recargar
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
            >
              <Printer className="h-3.5 w-3.5" /> Imprimir
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Punto de medición</th>
                <th className="px-2 py-2 text-right font-medium">CPS medida</th>
                <th className="px-2 py-2 text-right font-medium">CPS fondo</th>
                <th className="px-2 py-2 text-right font-medium">µSv/h</th>
                <th className="px-2 py-2 text-right font-medium">Bq/cm²</th>
                <th className="px-2 py-2 text-right font-medium">% nivel derivado</th>
                <th className="px-2 py-2 text-center font-medium">Nivel</th>
                <th className="px-2 py-2 text-right font-medium">CPS post-limpieza</th>
                <th className="px-2 py-2 text-right font-medium">FD</th>
                <th className="px-3 py-2 text-right font-medium">% residual</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Cargando…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">
                    No hay puntos de medición activos para esta área. Agrégalos en “Puntos de medición”.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const c = computed[i];
                  const nivel = c ? NIVEL[c.clas] : null;
                  return (
                    <tr key={r.punto} className={`border-t border-border ${c?.limpiar ? "bg-red-50/50" : ""}`}>
                      <td className="px-3 py-1.5 font-medium">
                        {r.punto}
                        {r.recordId ? <span className="ml-2 text-[10px] font-normal text-muted-foreground">guardado</span> : null}
                      </td>
                      <td className="px-2 py-1.5">
                        <NumInput value={r.cps} onChange={(v) => setRow(i, { cps: v })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <NumInput value={r.fondo} onChange={(v) => setRow(i, { fondo: v })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <NumInput value={r.usvh} onChange={(v) => setRow(i, { usvh: v })} />
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{c ? fmt(c.bq, 2) : "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{c ? fmt(c.pct, 1) : "—"}</td>
                      <td className="px-2 py-1.5 text-center">
                        {nivel ? (
                          <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${nivel.cls}`}>
                            {c?.limpiar ? "LIMPIAR · " : ""}
                            {nivel.label}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {c?.limpiar || r.post ? (
                          <NumInput value={r.post} onChange={(v) => setRow(i, { post: v })} />
                        ) : (
                          <span className="block text-right text-xs text-muted-foreground">no aplica</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{c?.fd ? fmt(c.fd, 2) : "—"}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{c?.residual !== null && c?.residual !== undefined ? fmt(c.residual, 1) : "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 print:hidden">
          <div className="text-sm">
            {msg ? (
              <span className={`flex items-center gap-1.5 ${msg.kind === "ok" ? "text-emerald-700" : "text-red-700"}`}>
                {msg.kind === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                {msg.text}
              </span>
            ) : toClean ? (
              <span className="flex items-center gap-1.5 text-red-700">
                <AlertTriangle className="h-4 w-4" /> {toClean} punto(s) sobre el nivel de investigación: limpiar y volver a medir.
              </span>
            ) : (
              <span className="text-muted-foreground">Los puntos sin CPS medida no se guardan.</span>
            )}
          </div>
          <button
            onClick={guardar}
            disabled={saving}
            className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar vigilancia
          </button>
        </div>
      </div>

      {/* Historial tipo hoja BD */}
      <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <History className="h-4 w-4" /> Historial · {AREAS[area].label} · {radionuclido}
          </h2>
          <div className="flex gap-1 rounded-md border border-border p-0.5 text-xs">
            {(
              [
                ["bq", "Bq/cm²"],
                ["cps", "CPS"],
                ["usv", "µSv/h"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setHistMetric(k)}
                className={`rounded px-2 py-1 ${histMetric === k ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {histDates.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Sin mediciones guardadas para esta área.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="sticky left-0 bg-muted px-3 py-2 text-left font-medium">Punto</th>
                  {histDates.map((d) => (
                    <th key={d} className="px-2 py-2 text-center font-medium">
                      <button
                        onClick={() => setFecha(d)}
                        className={`rounded px-1.5 py-0.5 hover:bg-accent-subtle ${d === fecha ? "bg-accent text-accent-foreground" : ""}`}
                        title="Abrir este día en la planilla"
                      >
                        {fmtDate(d)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {areaPoints.map((p) => (
                  <tr key={p} className="border-t border-border">
                    <td className="sticky left-0 whitespace-nowrap bg-surface px-3 py-1.5 font-medium">{p}</td>
                    {histDates.map((d) => {
                      const cell = histCell(p, d);
                      const tone =
                        cell?.clas === "sobre_limite"
                          ? "bg-red-100 text-red-900"
                          : cell?.clas === "cercano_limite"
                            ? "bg-amber-100 text-amber-900"
                            : cell?.clas === "bajo_referencia"
                              ? "bg-sky-50 text-sky-900"
                              : "";
                      return (
                        <td key={d} className={`px-2 py-1.5 text-center tabular-nums ${tone}`}>
                          {cell ? fmt(cell.val, histMetric === "cps" ? 1 : 2) : <span className="text-muted-foreground">·</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
      />
    </label>
  );
}

function NumInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full min-w-[72px] rounded-md border border-border bg-background px-2 py-1 text-right text-sm tabular-nums focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
    />
  );
}

function Kpi({ label, value, tone = "ok" }: { label: string; value: string; tone?: "ok" | "warn" | "bad" }) {
  const cls =
    tone === "bad" ? "border-red-300 bg-red-50" : tone === "warn" ? "border-amber-300 bg-amber-50" : "border-border bg-surface";
  return (
    <div className={`rounded-lg border px-4 py-3 shadow-sm ${cls}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
