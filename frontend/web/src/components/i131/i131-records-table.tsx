"use client";

import { Fragment, useEffect, useState } from "react";
import { clsx } from "clsx";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText,
  Pencil, Trash2, Users, X,
} from "lucide-react";
import type { I131Filters } from "./i131-search-panel";
import type { I131Record } from "@/lib/i131";
import {
  CHECKLIST_SEGURIDAD, INDICACIONES, MCI_A_GBQ, TOLERANCIA_ACTIVIDAD_PCT, UMBRAL_ACUMULADA_MCI, UMBRAL_HOSPITALIZACION_MCI,
  aGBq, checklist, clasificarIndicacion, desviacionPct, tasaDosisNumero,
} from "@/lib/i131-analitica";

type Fila = I131Record & { n_terapia?: number; terapias_paciente?: number; acumulada_mci?: number | null };

const nf = (v: number, d = 0) => v.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

function fechaCorta(r: I131Record) {
  const d = new Date(r.admin_year, r.admin_month - 1, r.admin_day);
  return d.toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });
}

function filtersToQuery(filters: I131Filters, extra: Record<string, string>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...filters, ...extra })) if (v) params.set(k, v);
  return params.toString();
}

const ORDENABLES: Record<string, string> = {
  admin_date: "Fecha",
  paciente_nombre: "Paciente",
  cantidad_solicitada: "Prescrita",
  dosis_administrada: "Administrada",
};

function Dato({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="text-sm">{v === null || v === undefined || v === "" ? "—" : v}</dd>
    </div>
  );
}

export function I131RecordsTable({
  filters, version, onEdit, onChanged,
}: {
  filters: I131Filters;
  version: number;
  onEdit: (record: I131Record) => void;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<Fila[]>([]);
  const [total, setTotal] = useState(0);
  const [totalMci, setTotalMci] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState("admin_date");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);
  const [abierto, setAbierto] = useState<number | null>(null);

  useEffect(() => { setPage(1); }, [filters, pageSize]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/i131?${filtersToQuery(filters, { sort, dir, page: String(page), pageSize: String(pageSize) })}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRows(data.rows ?? []);
        setTotal(data.total ?? 0);
        setTotalMci(Number(data.totalMci ?? 0));
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [filters, sort, dir, page, pageSize, version]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function ordenar(key: string) {
    if (sort === key) setDir(dir === "asc" ? "desc" : "asc");
    else { setSort(key); setDir(key === "paciente_nombre" ? "asc" : "desc"); }
  }

  async function eliminar(r: Fila) {
    if (!confirm(`¿Eliminar la administración de ${r.paciente_nombre} del ${fechaCorta(r)}? Esta acción no se puede deshacer.`)) return;
    const res = await fetch(`/api/i131/${r.id}`, { method: "DELETE" });
    if (res.ok) onChanged();
  }

  const exportUrl = (format: string) => `/api/i131/export?${filtersToQuery(filters, { format })}`;

  function Th({ k, children, className }: { k?: string; children: React.ReactNode; className?: string }) {
    if (!k) return <th className={clsx("px-3 py-2.5 font-medium", className)}>{children}</th>;
    const activo = sort === k;
    return (
      <th className={clsx("px-3 py-2.5 font-medium", className)} aria-sort={activo ? (dir === "asc" ? "ascending" : "descending") : "none"}>
        <button onClick={() => ordenar(k)} className={clsx("inline-flex items-center gap-1 hover:text-foreground", activo && "text-foreground")}>
          {children}
          {activo ? (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : null}
        </button>
      </th>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="text-sm">
          <span className="font-semibold tabular-nums">{nf(total)}</span> administraciones ·{" "}
          <span className="font-semibold tabular-nums">{nf(totalMci * MCI_A_GBQ, 1)} GBq</span>
          <span className="text-muted-foreground"> ({nf(totalMci)} mCi)</span>
          {loading ? <span className="ml-2 text-xs text-muted-foreground">Actualizando…</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Exportar</span>
          <a href={exportUrl("xlsx")} className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-muted"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</a>
          <a href={exportUrl("pdf")} className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-muted"><FileText className="h-3.5 w-3.5" /> PDF</a>
          <a href={exportUrl("csv")} className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-muted"><Download className="h-3.5 w-3.5" /> CSV</a>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="w-8 px-2" />
              <Th k="admin_date">{ORDENABLES.admin_date}</Th>
              <Th k="paciente_nombre">{ORDENABLES.paciente_nombre}</Th>
              <Th>Indicación</Th>
              <Th k="cantidad_solicitada" className="text-right">Prescrita</Th>
              <Th k="dosis_administrada" className="text-right">Administrada</Th>
              <Th className="text-right">Desviación</Th>
              <Th className="text-right">Tasa 1 m</Th>
              <Th>Terapia</Th>
              <Th>Verificación</Th>
              <Th className="text-right">Acciones</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const ind = clasificarIndicacion(r.diagnostico);
              const adm = num(r.dosis_administrada);
              const sol = num(r.cantidad_solicitada);
              const dev = desviacionPct(sol, adm);
              const tasa = tasaDosisNumero(r.tasa_dosis);
              const ck = checklist(r as unknown as Record<string, unknown>);
              const acum = num(r.acumulada_mci);
              const nT = r.n_terapia ?? 1;
              const exp = abierto === r.id;
              return (
                <Fragment key={r.id}>
                  <tr className={clsx("align-top hover:bg-muted/30", exp && "bg-muted/30")}>
                    <td className="px-2 py-3">
                      <button onClick={() => setAbierto(exp ? null : r.id)} className="rounded p-0.5 text-muted-foreground hover:bg-muted" aria-label={exp ? "Ocultar detalle" : "Ver detalle"} aria-expanded={exp}>
                        <ChevronDown className={clsx("h-4 w-4 transition-transform", exp && "rotate-180")} />
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">{fechaCorta(r)}</td>
                    <td className="px-3 py-3">
                      <p className="font-medium">{r.paciente_nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.paciente_run ? `RUN ${r.paciente_run}` : <span className="text-warning">Sin RUN</span>}
                        {r.ficha_clinica ? ` · Ficha ${r.ficha_clinica}` : ""}
                      </p>
                    </td>
                    <td className="max-w-[220px] px-3 py-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `${INDICACIONES[ind].color}1a`, color: INDICACIONES[ind].color }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: INDICACIONES[ind].color }} />{INDICACIONES[ind].corto}
                      </span>
                      {r.diagnostico ? <p className="mt-1 truncate text-xs text-muted-foreground" title={r.diagnostico}>{r.diagnostico}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-muted-foreground">{sol == null ? "—" : `${nf(sol, sol % 1 ? 1 : 0)} mCi`}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <p className="font-semibold tabular-nums">{adm == null ? "—" : `${nf(adm, adm % 1 ? 1 : 0)} mCi`}</p>
                      {adm != null ? <p className="text-xs tabular-nums text-muted-foreground">{nf(aGBq(adm)!, 2)} GBq</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      {dev == null ? <span className="text-muted-foreground">—</span> : (
                        <span className={clsx("rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                          Math.abs(dev) > TOLERANCIA_ACTIVIDAD_PCT ? "bg-danger-subtle text-danger" : "bg-success-subtle text-success")}>
                          {dev > 0 ? "+" : ""}{nf(dev, 1)} %
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {tasa != null ? `${nf(tasa, tasa % 1 ? 1 : 0)} µSv/h`
                        : (adm ?? 0) > UMBRAL_HOSPITALIZACION_MCI ? <span className="text-xs text-warning">Falta</span> : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className={clsx("rounded px-1.5 py-0.5 text-xs font-medium", nT > 1 ? "bg-accent-subtle text-foreground" : "bg-muted text-muted-foreground")}>{nT}ª</span>
                      {(r.terapias_paciente ?? 1) > 1 && acum != null ? (
                        <p className={clsx("mt-1 text-xs tabular-nums", acum >= UMBRAL_ACUMULADA_MCI ? "font-semibold text-danger" : "text-muted-foreground")}>Acum. {nf(acum)} mCi</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2" title={ck.faltan.length ? `Falta: ${ck.faltan.join(", ")}` : "Lista completa"}>
                        <div className="flex gap-0.5">
                          {Array.from({ length: ck.total }, (_, i) => (
                            <span key={i} className={clsx("h-3 w-1.5 rounded-sm", i < ck.ok ? "bg-success" : "bg-border")} />
                          ))}
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">{ck.ok}/{ck.total}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        {r.paciente_run ? (
                          <a href={`/nuclear-medicine/patients?run=${encodeURIComponent(r.paciente_run)}`} className="rounded-md p-1.5 hover:bg-muted" title="Trazabilidad del paciente"><Users className="h-4 w-4" /></a>
                        ) : null}
                        <button onClick={() => onEdit(r)} className="rounded-md p-1.5 hover:bg-muted" title="Editar"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => eliminar(r)} className="rounded-md p-1.5 text-danger hover:bg-danger-subtle" title="Eliminar"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                  {exp ? (
                    <tr className="bg-muted/30">
                      <td />
                      <td colSpan={10} className="px-3 pb-4 pt-1">
                        <div className="grid gap-4 rounded-md border border-border bg-surface p-4 lg:grid-cols-[2fr_1fr]">
                          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Dato k="Diagnóstico" v={r.diagnostico} />
                            <Dato k="Médico nuclear" v={r.medico_solicitante} />
                            <Dato k="Procedencia" v={r.procedencia} />
                            <Dato k="Previsión" v={r.prevision} />
                            <Dato k="Radiofármaco" v={r.radiofarmaco} />
                            <Dato k="Partida / lote" v={r.partida} />
                            <Dato k="N° pedido" v={r.pedido_numero} />
                            <Dato k="Sala" v={r.sala} />
                            <Dato k="Protocolo" v={r.protocolo} />
                            <Dato k="Motivo" v={r.motivo} />
                            <Dato k="Tasa de dosis registrada" v={r.tasa_dosis} />
                            <Dato k="Responsable" v={r.responsable} />
                            <div className="col-span-2 sm:col-span-4"><Dato k="Notas" v={r.notas} /></div>
                          </dl>
                          <div>
                            <p className="mb-2 text-xs font-medium text-muted-foreground">Lista de verificación de seguridad</p>
                            <ul className="space-y-1 text-sm">
                              {CHECKLIST_SEGURIDAD.map((c) => {
                                const ok = !ck.faltan.includes(c.nombre);
                                return (
                                  <li key={c.campo} className="flex items-center gap-2">
                                    {ok ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4 text-muted-foreground" />}
                                    <span className={ok ? "" : "text-muted-foreground"}>{c.nombre}</span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {rows.length === 0 && !loading && (
              <tr><td colSpan={11} className="px-3 py-10 text-center text-muted-foreground">No hay administraciones que coincidan con los filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          Filas por página
          <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="rounded border border-border bg-surface px-1.5 py-0.5">
            {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <span>Página {page} de {totalPages}</span>
          <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-md border border-border p-1.5 disabled:opacity-40" aria-label="Página anterior"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded-md border border-border p-1.5 disabled:opacity-40" aria-label="Página siguiente"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
