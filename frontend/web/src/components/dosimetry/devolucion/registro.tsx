"use client";

/**
 * Lista de devolución y registro de dosímetros no usados.
 * Se escanea o escribe el código XA; el sistema completa persona, RUT,
 * servicio clínico, año y trimestre desde la asignación o el informe del
 * laboratorio. Un lector de código de barras funciona como teclado + Enter.
 */
import * as React from "react";
import { Dosimetro, TrimestreBadge, TrimestreSelector } from "@/components/dosimetry/trimestre";
import { clsx } from "clsx";
import { CheckCircle2, AlertTriangle, ScanLine, Trash2, Search, Loader2 } from "lucide-react";
import { BotonPrimario, BotonSecundario, inputCls } from "@/components/residuos/residuos-formularios";
import { CLINICAL_SERVICES } from "@/lib/clinical-services";
import {
  ESTADOS_DEVOLUCION, ETIQUETA_ESTADO, normalizarCodigo, trimestreActual,
  type CandidatoCodigo, type RegistroDevolucion,
} from "@/lib/dosimeter-returns-shared";
import { BotonesDescarga, ChipEstado, Seccion, filtroCls } from "./devolucion-app";
import type { Fila } from "./exportar";

type Modo = "devolucion" | "no-usado";

const CODIGO_COMPLETO = /^XA[0-9A-Z]{9}$/;
const fmtFechaHora = (d: string) =>
  new Date(d).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function RegistroDevoluciones({ modo }: { modo: Modo }) {
  const esNoUsado = modo === "no-usado";
  const actual = trimestreActual();
  const codigoRef = React.useRef<HTMLInputElement>(null);

  const [codigo, setCodigo] = React.useState("");
  const [buscando, setBuscando] = React.useState(false);
  const [buscado, setBuscado] = React.useState<string | null>(null);
  const [candidatos, setCandidatos] = React.useState<CandidatoCodigo[]>([]);
  const [elegido, setElegido] = React.useState(0);
  const [year, setYear] = React.useState<number>(actual.year);
  const [quarter, setQuarter] = React.useState<number>(actual.quarter);
  const [servicio, setServicio] = React.useState("");
  const [estado, setEstado] = React.useState<string>(esNoUsado ? "No usado" : "Usado");
  const [obs, setObs] = React.useState("");
  const [responsable, setResponsable] = React.useState("");
  const [auto, setAuto] = React.useState(false);
  const [guardando, setGuardando] = React.useState(false);
  const [aviso, setAviso] = React.useState<{ tipo: "ok" | "error" | "dup"; texto: string; registro?: RegistroDevolucion } | null>(null);

  const [registros, setRegistros] = React.useState<RegistroDevolucion[] | null>(null);
  const [fAnio, setFAnio] = React.useState("todos");
  const [fTrim, setFTrim] = React.useState("todos");
  const [fServ, setFServ] = React.useState("todos");
  const [fEstado, setFEstado] = React.useState("todos");
  const [fQ, setFQ] = React.useState("");
  const [borrar, setBorrar] = React.useState<number | null>(null);

  React.useEffect(() => {
    setResponsable(localStorage.getItem("rpms-devolucion-responsable") ?? "");
    setAuto(localStorage.getItem(`rpms-devolucion-auto-${modo}`) === "1");
  }, [modo]);

  const cargarRegistros = React.useCallback(() => {
    fetch(`/api/dosimetry/returns${esNoUsado ? "?estado=No%20usado" : ""}`)
      .then((r) => r.json())
      .then((d) => setRegistros(d.ok ? d.returns : []))
      .catch(() => setRegistros([]));
  }, [esNoUsado]);
  React.useEffect(cargarRegistros, [cargarRegistros]);

  const aplicarCandidato = (c: CandidatoCodigo | undefined) => {
    if (!c) return;
    if (c.year) setYear(c.year);
    if (c.quarter) setQuarter(c.quarter);
    setServicio(c.servicio ?? "");
  };

  const guardar = React.useCallback(
    async (cod: string, cand: CandidatoCodigo | undefined, y: number, q: number, serv: string) => {
      if (!cod) return;
      setGuardando(true);
      setAviso(null);
      try {
        const res = await fetch("/api/dosimetry/returns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dosimeter_code: cod, estado, year: y, quarter: q, servicio: serv || null,
            worker_rut: cand?.worker_rut ?? null, observaciones: obs || null, registered_by: responsable || null,
          }),
        });
        const d = await res.json();
        if (d.ok) {
          setRegistros((prev) => [d.record, ...(prev ?? [])]);
          setAviso({ tipo: "ok", texto: `${d.record.dosimeter_code} registrado como «${ETIQUETA_ESTADO[d.record.estado] ?? d.record.estado}»${d.record.worker_name ? ` · ${d.record.worker_name}` : ""} · T${d.record.quarter}-${d.record.year}` });
          setCodigo("");
          setBuscado(null);
          setCandidatos([]);
          setObs("");
          codigoRef.current?.focus();
        } else if (d.duplicado) {
          setAviso({ tipo: "dup", texto: d.error, registro: d.record });
        } else {
          setAviso({ tipo: "error", texto: d.error ?? "No se pudo registrar." });
        }
      } catch (e) {
        setAviso({ tipo: "error", texto: String((e as Error).message ?? e) });
      } finally {
        setGuardando(false);
      }
    },
    [estado, obs, responsable],
  );

  const buscar = async (valor?: string) => {
    const cod = normalizarCodigo(valor ?? codigo);
    if (!cod || buscando) return;
    setCodigo(cod);
    setBuscando(true);
    setAviso(null);
    try {
      const d = await fetch(`/api/dosimetry/returns?code=${encodeURIComponent(cod)}`).then((r) => r.json());
      const lista: CandidatoCodigo[] = d.ok ? d.candidatos ?? [] : [];
      setCandidatos(lista);
      setElegido(0);
      setBuscado(cod);
      aplicarCandidato(lista[0]);
      if (auto && lista[0]) {
        const c = lista[0];
        await guardar(cod, c, c.year ?? year, c.quarter ?? quarter, c.servicio ?? "");
      }
    } finally {
      setBuscando(false);
    }
  };

  const actualizarExistente = async (r: RegistroDevolucion) => {
    const d = await fetch("/api/dosimetry/returns", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: r.id, estado, observaciones: obs || r.observaciones }),
    }).then((x) => x.json());
    if (d.ok) {
      setAviso({ tipo: "ok", texto: `${r.dosimeter_code} actualizado a «${ETIQUETA_ESTADO[estado] ?? estado}».` });
      setRegistros((prev) => (prev ?? []).map((x) => (x.id === r.id ? d.record : x)));
      setCodigo(""); setBuscado(null); setCandidatos([]);
      codigoRef.current?.focus();
    } else setAviso({ tipo: "error", texto: d.error ?? "No se pudo actualizar." });
  };

  const eliminar = async (id: number) => {
    const d = await fetch(`/api/dosimetry/returns?id=${id}`, { method: "DELETE" }).then((x) => x.json());
    if (d.ok) setRegistros((prev) => (prev ?? []).filter((x) => x.id !== id));
    setBorrar(null);
  };

  const cand = candidatos[elegido];
  const lista = (registros ?? []).filter((r) => {
    if (esNoUsado && r.estado !== "No usado") return false;
    if (fAnio !== "todos" && String(r.year) !== fAnio) return false;
    if (fTrim !== "todos" && String(r.quarter) !== fTrim) return false;
    if (fServ !== "todos" && (r.servicio ?? "Sin servicio") !== fServ) return false;
    if (fEstado !== "todos" && r.estado !== fEstado) return false;
    if (fQ.trim()) {
      const s = fQ.trim().toLowerCase();
      if (![r.dosimeter_code, r.worker_name, r.worker_rut].some((v) => (v ?? "").toLowerCase().includes(s))) return false;
    }
    return true;
  });
  const anios = [...new Set((registros ?? []).map((r) => r.year).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
  const servicios = [...new Set((registros ?? []).map((r) => r.servicio ?? "Sin servicio"))].sort();

  const filas = (): Fila[] =>
    lista.map((r) => ({
      "Código dosímetro": r.dosimeter_code,
      "Nombre": r.worker_name ?? "",
      "RUT": r.worker_rut ?? "",
      "Servicio clínico": r.servicio ?? "",
      "Unidad (origen)": r.unidad ?? "",
      "Tipo": r.tipo ?? "",
      "Año": r.year ?? "",
      "Trimestre": r.quarter ? `T${r.quarter}` : "",
      "Estado": ETIQUETA_ESTADO[r.estado] ?? r.estado,
      "Observaciones": r.observaciones ?? "",
      "Registrado por": r.registered_by ?? "",
      "Fecha de registro": fmtFechaHora(r.registered_at),
    }));

  const th = "whitespace-nowrap px-2.5 py-2 text-left text-xs font-semibold text-muted-foreground";
  const td = "whitespace-nowrap px-2.5 py-1.5";
  const anioOpciones = Array.from({ length: 6 }, (_, i) => actual.year + 1 - i);

  return (
    <div className="space-y-5">
      <Seccion
        titulo={esNoUsado ? "Registrar dosímetro no usado" : "Registrar devolución"}
        descripcion={esNoUsado ? "El dosímetro vuelve sin haber sido usado. Queda en la lista de devolución con estado «No usado»." : "Escanee el código con el lector o escríbalo y presione Enter."}
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Código del dosímetro *</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={codigoRef}
                    autoFocus
                    data-rpms-linker="off"
                    className={inputCls + " pl-9 font-mono text-base uppercase tracking-wide"}
                    placeholder="XA02127282N"
                    value={codigo}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCodigo(v);
                      setBuscado(null);
                      setCandidatos([]);
                      if (CODIGO_COMPLETO.test(normalizarCodigo(v)) && !auto) void buscar(v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (buscado === normalizarCodigo(codigo) && !auto) void guardar(buscado, cand, year, quarter, servicio);
                        else void buscar();
                      }
                    }}
                  />
                </div>
                <BotonSecundario onClick={() => buscar()} disabled={!codigo.trim() || buscando}>
                  {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Buscar
                </BotonSecundario>
              </div>
              <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); localStorage.setItem(`rpms-devolucion-auto-${modo}`, e.target.checked ? "1" : "0"); }} />
                Guardar automáticamente al escanear (para devolver muchos seguidos con el mismo estado)
              </label>
            </div>

            {!esNoUsado ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Estado *</label>
                <div className="flex flex-wrap gap-2">
                  {ESTADOS_DEVOLUCION.map((e) => (
                    <button key={e} type="button" onClick={() => setEstado(e)}
                      className={clsx("rounded-md border px-3 py-1.5 text-sm", estado === e ? "border-accent bg-accent/10 font-semibold text-accent" : "border-border hover:bg-muted")}>
                      {ETIQUETA_ESTADO[e]}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Observaciones</label>
                <input className={inputCls} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" data-rpms-linker="off" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Registrado por</label>
                <input className={inputCls} value={responsable} data-rpms-linker="off"
                  onChange={(e) => { setResponsable(e.target.value); localStorage.setItem("rpms-devolucion-responsable", e.target.value); }} />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-4">
            {!buscado ? (
              <p className="text-sm text-muted-foreground">Al ingresar el código aparecerán aquí el nombre, RUT, servicio clínico, año y trimestre.</p>
            ) : (
              <div className="space-y-3">
                {cand ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <Dosimetro q={quarter} year={year} size={64} />
                        <div>
                          <p className="text-lg font-semibold leading-tight">{cand.worker_name ?? "Sin nombre"}</p>
                          <p className="text-sm text-muted-foreground">RUT {cand.worker_rut ?? "—"} · {cand.tipo ?? ""}</p>
                          <TrimestreBadge q={quarter} year={year} meses className="mt-1" />
                        </div>
                      </div>
                      <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                        {cand.fuente === "asignacion" ? "Desde la asignación" : "Desde el informe del laboratorio"}
                      </span>
                    </div>
                    {candidatos.length > 1 ? (
                      <div>
                        <p className="mb-1 text-xs text-muted-foreground">Este código figura en {candidatos.length} trimestres o personas. Elija el que corresponde:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {candidatos.map((c, i) => (
                            <button key={i} type="button" onClick={() => { setElegido(i); aplicarCandidato(c); }}
                              className={clsx("rounded-md border px-2 py-1 text-xs", i === elegido ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface hover:bg-muted")}>
                              {c.quarter && c.year ? <TrimestreBadge q={c.quarter} year={c.year} className="mr-1" /> : "Sin período · "}{(c.worker_name ?? "").split(" ").slice(0, 2).join(" ")}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-warning">
                    <AlertTriangle className="h-4 w-4" />
                    {buscado} no figura en la asignación ni en los informes. Puede registrarlo igual indicando año, trimestre y servicio.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Servicio clínico {cand?.servicio_origen ? <span className="font-normal">(desde {cand.servicio_origen})</span> : null}
                    </label>
                    <select className={inputCls} value={servicio} onChange={(e) => setServicio(e.target.value)}>
                      <option value="">Sin servicio</option>
                      {[...new Set([...(servicio ? [servicio] : []), ...CLINICAL_SERVICES])].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Año</label>
                    <select className={inputCls} value={year} onChange={(e) => setYear(Number(e.target.value))}>
                      {[...new Set([year, ...anioOpciones])].sort((a, b) => b - a).map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Trimestre</label>
                    <TrimestreSelector compact todos={false} value={quarter} onChange={(n) => n && setQuarter(n)} />
                  </div>
                  <div className="flex items-end sm:col-span-3">
                    <BotonPrimario className="w-full justify-center" disabled={guardando} onClick={() => guardar(buscado, cand, year, quarter, servicio)}>
                      {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Registrar
                    </BotonPrimario>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {aviso ? (
          <div className={clsx("mt-4 flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm",
            aviso.tipo === "ok" ? "border-success/40 bg-success/5 text-success" : aviso.tipo === "dup" ? "border-warning/40 bg-warning/5" : "border-danger/40 bg-danger/5 text-danger")}>
            {aviso.tipo === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            <span>{aviso.texto}{aviso.registro ? ` Estado actual: «${ETIQUETA_ESTADO[aviso.registro.estado] ?? aviso.registro.estado}», registrado el ${fmtFechaHora(aviso.registro.registered_at)}.` : ""}</span>
            {aviso.registro && aviso.registro.estado !== estado ? (
              <BotonSecundario onClick={() => actualizarExistente(aviso.registro!)}>Cambiar a «{ETIQUETA_ESTADO[estado] ?? estado}»</BotonSecundario>
            ) : null}
          </div>
        ) : null}
      </Seccion>

      <Seccion
        titulo={esNoUsado ? "Dosímetros no usados registrados" : "Registros de la lista de devolución"}
        descripcion={registros ? `${lista.length} de ${esNoUsado ? registros.filter((r) => r.estado === "No usado").length : registros.length} registros` : "Cargando…"}
        accion={<BotonesDescarga filas={filas} archivo={esNoUsado ? "dosimetros-no-usados" : "lista-devolucion-dosimetros"} hoja={esNoUsado ? "No usados" : "Lista de devolucion"} />}
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <input className={filtroCls + " w-64"} placeholder="Filtrar por código, nombre o RUT" value={fQ} onChange={(e) => setFQ(e.target.value)} data-rpms-linker="off" />
          <select className={filtroCls} value={fAnio} onChange={(e) => setFAnio(e.target.value)}>
            <option value="todos">Todos los años</option>
            {anios.map((a) => <option key={String(a)} value={String(a)}>{a}</option>)}
          </select>
          <TrimestreSelector compact value={fTrim === "todos" ? null : fTrim} onChange={(n) => setFTrim(n ? String(n) : "todos")} />
          <select className={filtroCls} value={fServ} onChange={(e) => setFServ(e.target.value)}>
            <option value="todos">Todos los servicios</option>
            {servicios.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {!esNoUsado ? (
            <select className={filtroCls} value={fEstado} onChange={(e) => setFEstado(e.target.value)}>
              <option value="todos">Todos los estados</option>
              {ESTADOS_DEVOLUCION.map((e) => <option key={e} value={e}>{ETIQUETA_ESTADO[e]}</option>)}
            </select>
          ) : null}
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-b border-border bg-surface"><tr>
              {["Código", "Nombre", "RUT", "Servicio clínico", "Período", "Estado", "Observaciones", "Registro", ""].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr></thead>
            <tbody>
              {lista.slice(0, 600).map((r) => (
                <tr key={r.id} className="border-b border-border/60">
                  <td className={clsx(td, "font-mono text-xs")}>{r.dosimeter_code}</td>
                  <td className={td}>{r.worker_name ?? <span className="text-muted-foreground">Sin datos</span>}</td>
                  <td className={td}>{r.worker_rut ?? "—"}</td>
                  <td className={td}>{r.servicio ?? "—"}</td>
                  <td className={td}>{r.quarter && r.year ? <TrimestreBadge q={r.quarter} year={r.year} /> : "—"}</td>
                  <td className={td}><ChipEstado estado={ETIQUETA_ESTADO[r.estado] ?? r.estado} /></td>
                  <td className={clsx(td, "max-w-[220px] truncate")} title={r.observaciones ?? ""}>{r.observaciones ?? ""}</td>
                  <td className={clsx(td, "text-xs text-muted-foreground")}>{fmtFechaHora(r.registered_at)}{r.registered_by ? ` · ${r.registered_by}` : ""}</td>
                  <td className={td}>
                    {borrar === r.id ? (
                      <span className="flex gap-1">
                        <button className="rounded border border-danger px-2 py-0.5 text-xs text-danger" onClick={() => eliminar(r.id)}>Eliminar</button>
                        <button className="rounded border border-border px-2 py-0.5 text-xs" onClick={() => setBorrar(null)}>No</button>
                      </span>
                    ) : (
                      <button title="Eliminar registro" className="text-muted-foreground hover:text-danger" onClick={() => setBorrar(r.id)}><Trash2 className="h-4 w-4" /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {registros && !lista.length ? <p className="p-4 text-sm text-muted-foreground">Sin registros para el filtro.</p> : null}
        </div>
      </Seccion>
    </div>
  );
}
