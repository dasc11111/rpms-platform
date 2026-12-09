"use client";

import * as React from "react";
import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Pencil, QrCode, ScanLine, UserRound, Printer, XCircle, Info } from "lucide-react";
import { Dialogo, Campo, inputCls, BotonPrimario, BotonSecundario } from "@/components/residuos/residuos-formularios";
import { ClinicalServiceSelect } from "@/components/ui/clinical-service-select";
import { EscanerQr } from "./epp-qr";
import {
  TIPOS_EPP, tipoEpp, DISENOS, ESTADOS, CONDICIONES, METODOS, RESULTADOS, ZONAS_DEFECTO, ESTADO_CONTROL,
  veredictoDefecto, intervaloSugerido, esIntervencional, sumarMeses, hoyIso, fmtFecha, num, fmtNum,
  estadoControl, proximaInspeccion, cumplePlomo, edadAnios, vidaUtil, nombreEstado, nombreCondicion,
  nombreMetodo, nombreResultado, servicioDe,
  type ItemEpp, type InspeccionEpp, type AsignacionEpp,
} from "@/lib/epp-radiologico";

const selectCls = inputCls + " bg-surface";

async function enviar(metodo: "POST" | "PATCH", cuerpo: Record<string, unknown>) {
  const r = await fetch("/api/ppe-radiation", { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "No se pudo guardar.");
  return j;
}

function MensajeError({ msg }: { msg: string | null }) {
  return msg ? <p className="mb-3 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{msg}</p> : null;
}

/* ───────────── Alta / edición ───────────── */

export function FormularioEpp({ item, qrInicial, trabajadores, onClose, onGuardado }: {
  item?: ItemEpp | null; qrInicial?: string | null; trabajadores: string[];
  onClose: () => void; onGuardado: (msg: string) => void;
}) {
  const [f, setF] = React.useState(() => ({
    ppe_type: item?.ppe_type ?? "apron",
    design: item?.design ?? "frontal",
    description: item?.description ?? "",
    brand: item?.brand ?? "",
    model: item?.model ?? "",
    serial_number: item?.serial_number ?? "",
    qr_code: item?.qr_code ?? qrInicial ?? "",
    lead_equivalent: item?.lead_equivalent != null ? String(item.lead_equivalent) : "",
    size_category: item?.size_category ?? "",
    service: item?.service ?? (item ? servicioDe(item) : ""),
    location: item?.location ?? "",
    status: item?.status ?? "active",
    condition: item?.condition ?? "good",
    assigned_to_name: item?.assigned_to_name ?? "",
    purchase_date: item?.purchase_date ?? "",
    expected_life_years: item?.expected_life_years != null ? String(item.expected_life_years) : "",
    inspection_interval_months: item?.inspection_interval_months != null ? String(item.inspection_interval_months) : "",
    next_inspection_date: item?.next_inspection_date ?? "",
    notes: item?.notes ?? "",
  }));
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [escanear, setEscanear] = React.useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const t = tipoEpp(f.ppe_type);
  const minimo = esIntervencional(f.service) ? t.pbMinIntervencional : t.pbMin;
  const pb = num(f.lead_equivalent);
  const tieneDiseno = f.ppe_type === "apron" || f.ppe_type === "vest_skirt";

  async function guardar() {
    setGuardando(true); setError(null);
    try {
      const datos: Record<string, unknown> = { ...f, design: tieneDiseno ? f.design : null };
      if (!f.description.trim()) datos.description = `${t.nombre}${pb ? ` ${String(pb).replace(".", ",")} mm Pb` : ""}`;
      if (item) {
        delete datos.assigned_to_name;
        await enviar("PATCH", { id: item.id, ...datos });
        onGuardado(`${item.ppe_code} actualizado.`);
      } else {
        const j = await enviar("POST", { accion: "crear", ...datos, assigned_date: f.assigned_to_name ? hoyIso() : null });
        onGuardado(`${j.item.ppe_code} registrado en el inventario.`);
      }
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <Dialogo titulo={item ? `Editar ${item.ppe_code}` : "Nuevo EPP radiológico"} subtitulo="Los campos con * son obligatorios. El código se asigna solo." onClose={onClose} ancho="max-w-3xl"
      pie={<><BotonSecundario onClick={onClose}>Cancelar</BotonSecundario><BotonPrimario onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</BotonPrimario></>}>
      <MensajeError msg={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo label="Tipo de EPP *">
          <select className={selectCls} value={f.ppe_type} onChange={set("ppe_type")}>
            {TIPOS_EPP.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </Campo>
        {tieneDiseno ? (
          <Campo label="Diseño">
            <select className={selectCls} value={f.design} onChange={set("design")}>
              {DISENOS.filter((d) => d.id !== "ninguno").map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </Campo>
        ) : <div className="hidden sm:block" />}
        <Campo label="Servicio clínico *" ayuda={esIntervencional(f.service) ? "Servicio intervencional: se exige mayor protección y control semestral." : undefined}>
          <ClinicalServiceSelect value={f.service} onChange={(v) => setF((x) => ({ ...x, service: v }))} className={selectCls} />
        </Campo>
        <Campo label="Ubicación / sala" ayuda="Ej.: Sala 2, perchero pasillo">
          <input className={inputCls} value={f.location} onChange={set("location")} />
        </Campo>
        <Campo label="Equivalencia en plomo (mm Pb)" ayuda={minimo ? `Mínimo recomendado para este tipo y servicio: ${String(minimo).replace(".", ",")} mm Pb` : undefined}>
          <input className={clsx(inputCls, pb != null && minimo > 0 && pb < minimo && "border-warning")} inputMode="decimal" value={f.lead_equivalent} onChange={set("lead_equivalent")} placeholder="0,50" />
        </Campo>
        <Campo label="Talla">
          <input className={inputCls} value={f.size_category} onChange={set("size_category")} placeholder="S, M, L, XL…" />
        </Campo>
        <Campo label="Marca"><input className={inputCls} value={f.brand} onChange={set("brand")} /></Campo>
        <Campo label="Modelo"><input className={inputCls} value={f.model} onChange={set("model")} /></Campo>
        <Campo label="N° de serie"><input className={inputCls} value={f.serial_number} onChange={set("serial_number")} /></Campo>
        <Campo label="Código QR del EPP" ayuda="Si el delantal trae QR (fabricante o etiqueta propia), escanéelo para vincularlo.">
          <div className="flex gap-2">
            <input className={inputCls} value={f.qr_code} onChange={set("qr_code")} placeholder="Sin QR" />
            <BotonSecundario type="button" onClick={() => setEscanear(true)} title="Escanear con la cámara"><ScanLine className="h-4 w-4" /></BotonSecundario>
          </div>
        </Campo>
        <Campo label="Fecha de compra / recepción"><input type="date" className={inputCls} value={f.purchase_date} onChange={set("purchase_date")} /></Campo>
        <Campo label="Vida útil (años)" ayuda={`Referencia: ${t.vidaUtil} años o hasta que falle una inspección`}>
          <input className={inputCls} inputMode="decimal" value={f.expected_life_years} onChange={set("expected_life_years")} placeholder={String(t.vidaUtil)} />
        </Campo>
        <Campo label="Intervalo de inspección (meses)" ayuda={`Sugerido para este servicio: ${intervaloSugerido(f.service)} meses`}>
          <input className={inputCls} inputMode="numeric" value={f.inspection_interval_months} onChange={set("inspection_interval_months")} placeholder={String(intervaloSugerido(f.service))} />
        </Campo>
        {item ? (
          <Campo label="Próxima inspección" ayuda="Se recalcula sola al registrar una inspección.">
            <input type="date" className={inputCls} value={f.next_inspection_date} onChange={set("next_inspection_date")} />
          </Campo>
        ) : (
          <Campo label="Asignado a (opcional)" ayuda="Uso personal. Déjelo vacío si es de uso compartido.">
            <input className={inputCls} list="epp-trabajadores" value={f.assigned_to_name} onChange={set("assigned_to_name")} />
          </Campo>
        )}
        <Campo label="Estado">
          <select className={selectCls} value={f.status} onChange={set("status")}>
            {ESTADOS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Condición">
          <select className={selectCls} value={f.condition} onChange={set("condition")}>
            {CONDICIONES.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Descripción" className="sm:col-span-2" ayuda="Si la deja vacía se arma con el tipo y la equivalencia.">
          <input className={inputCls} value={f.description} onChange={set("description")} />
        </Campo>
        <Campo label="Observaciones" className="sm:col-span-2">
          <textarea className={inputCls} rows={2} value={f.notes} onChange={set("notes")} />
        </Campo>
      </div>
      <datalist id="epp-trabajadores">{trabajadores.map((w) => <option key={w} value={w} />)}</datalist>
      {escanear ? <EscanerQr titulo="Escanear QR para vincular" onClose={() => setEscanear(false)} onLeido={(txt) => { setF((x) => ({ ...x, qr_code: txt })); setEscanear(false); }} /> : null}
    </Dialogo>
  );
}

/* ───────────── Inspección ───────────── */

export function FormularioInspeccion({ item, items, inspectorSugerido, onClose, onGuardado }: {
  item?: ItemEpp | null; items: ItemEpp[]; inspectorSugerido: string; onClose: () => void; onGuardado: (msg: string) => void;
}) {
  const [itemId, setItemId] = React.useState<number | "">(item?.id ?? "");
  const actual = items.find((i) => i.id === itemId) ?? item ?? null;
  const tipo = actual ? tipoEpp(actual.ppe_type) : null;
  const [f, setF] = React.useState({
    inspection_date: hoyIso(),
    inspector: inspectorSugerido,
    method: "both",
    result: "pass",
    defect_area_mm2: "",
    defect_zone: actual?.ppe_type === "thyroid_collar" ? "tiroides" : "critica",
    findings: "",
    action_taken: "",
    next_due: "",
  });
  const [resultadoManual, setResultadoManual] = React.useState(false);
  const [retirar, setRetirar] = React.useState(true);
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const area = num(f.defect_area_mm2.replace(",", "."));
  const veredicto = veredictoDefecto(area, f.defect_zone);
  React.useEffect(() => {
    if (veredicto && !resultadoManual) setF((x) => (x.result === veredicto.resultado || (x.result === "conditional" && veredicto.resultado === "pass") ? x : { ...x, result: veredicto.resultado }));
  }, [veredicto?.resultado, resultadoManual]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (actual?.ppe_type === "thyroid_collar") setF((x) => ({ ...x, defect_zone: "tiroides" }));
  }, [actual?.ppe_type]);

  const intervalo = actual ? actual.inspection_interval_months || intervaloSugerido(actual.service) : 12;
  const proxSugerida = f.result === "fail" ? null : sumarMeses(f.inspection_date || hoyIso(), f.result === "conditional" ? Math.min(6, intervalo) : intervalo);
  const usaImagen = f.method !== "visual";

  async function guardar() {
    if (!actual) { setError("Seleccione el EPP inspeccionado."); return; }
    setGuardando(true); setError(null);
    try {
      await enviar("POST", {
        accion: "inspeccion", item_id: actual.id, ...f,
        defect_area_mm2: usaImagen ? area : null, defect_zone: usaImagen && area != null ? f.defect_zone : null,
        next_due: f.next_due || null, retirar: f.result === "fail" && retirar,
      });
      onGuardado(f.result === "fail"
        ? `${actual.ppe_code}: inspección registrada como RECHAZADO${retirar ? " y retirado de uso" : ""}.`
        : `${actual.ppe_code}: inspección registrada. Próxima: ${fmtFecha(f.next_due || proxSugerida)}.`);
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <Dialogo titulo="Registrar inspección de integridad" subtitulo={actual ? `${actual.ppe_code} · ${tipoEpp(actual.ppe_type).nombre} · ${servicioDe(actual)}` : "Control visual-táctil y por imagen"} onClose={onClose} ancho="max-w-2xl"
      pie={<><BotonSecundario onClick={onClose}>Cancelar</BotonSecundario><BotonPrimario onClick={guardar} disabled={guardando || !actual}>{guardando ? "Guardando…" : "Guardar inspección"}</BotonPrimario></>}>
      <MensajeError msg={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        {!item ? (
          <Campo label="EPP inspeccionado *" className="sm:col-span-2">
            <select className={selectCls} value={itemId} onChange={(e) => setItemId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Seleccione…</option>
              {items.filter((i) => i.status !== "decommissioned" && i.status !== "lost").map((i) => (
                <option key={i.id} value={i.id}>{i.ppe_code} · {tipoEpp(i.ppe_type).nombre} · {servicioDe(i)}</option>
              ))}
            </select>
          </Campo>
        ) : null}
        <Campo label="Fecha *"><input type="date" className={inputCls} value={f.inspection_date} onChange={set("inspection_date")} /></Campo>
        <Campo label="Inspector *"><input className={inputCls} value={f.inspector} onChange={set("inspector")} /></Campo>
        <Campo label="Método" ayuda={tipo && !tipo.imagen ? "Para este tipo basta la inspección visual." : "Recomendado: visual-táctil + fluoroscopía (≈ 80 kV, modo manual)."} className="sm:col-span-2">
          <select className={selectCls} value={f.method} onChange={set("method")}>
            {METODOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </Campo>
        {usaImagen ? (
          <>
            <Campo label="Área del mayor defecto en la imagen (mm²)" ayuda="0 si no se ven fisuras ni zonas sin plomo. Área ≈ largo × ancho.">
              <input className={inputCls} inputMode="decimal" value={f.defect_area_mm2} onChange={set("defect_area_mm2")} placeholder="0" />
            </Campo>
            <Campo label="Zona del defecto">
              <select className={selectCls} value={f.defect_zone} onChange={set("defect_zone")}>
                {ZONAS_DEFECTO.map((z) => <option key={z.id} value={z.id}>{z.nombre} (≤ {z.limite} mm²)</option>)}
              </select>
            </Campo>
            {veredicto ? (
              <div className={clsx("flex items-start gap-2 rounded-md px-3 py-2.5 text-sm sm:col-span-2", veredicto.resultado === "fail" ? "bg-danger-subtle text-danger" : "bg-success-subtle text-success")}>
                {veredicto.resultado === "fail" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                <span><strong>Criterio Lambert & McKeon:</strong> {veredicto.texto}</span>
              </div>
            ) : null}
          </>
        ) : null}
        <Campo label="Resultado *">
          <select className={selectCls} value={f.result} onChange={(e) => { setResultadoManual(true); set("result")(e); }}>
            {RESULTADOS.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </Campo>
        <Campo label="Próxima inspección" ayuda={proxSugerida ? `Si la deja vacía: ${fmtFecha(proxSugerida)} (${f.result === "conditional" ? "seguimiento" : `cada ${intervalo} meses`})` : "Rechazado: no se programa."}>
          <input type="date" className={inputCls} value={f.next_due} onChange={set("next_due")} disabled={f.result === "fail"} />
        </Campo>
        <Campo label="Hallazgos" className="sm:col-span-2">
          <textarea className={inputCls} rows={2} value={f.findings} onChange={set("findings")} placeholder="Ej.: sin fisuras; costura lateral desgastada; velcro gastado…" />
        </Campo>
        <Campo label="Acción tomada" className="sm:col-span-2">
          <input className={inputCls} value={f.action_taken} onChange={set("action_taken")} placeholder="Ej.: continúa en uso; enviado a reparación; dado de baja" />
        </Campo>
        {f.result === "fail" ? (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={retirar} onChange={(e) => setRetirar(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--accent))]" />
            Retirar de uso ahora (queda “En reparación” hasta decidir reparación o baja)
          </label>
        ) : null}
      </div>
    </Dialogo>
  );
}

/* ───────────── Asignación ───────────── */

export function FormularioAsignacion({ item, trabajadores, onClose, onGuardado }: {
  item: ItemEpp; trabajadores: string[]; onClose: () => void; onGuardado: (msg: string) => void;
}) {
  const [nombre, setNombre] = React.useState(item.assigned_to_name ?? "");
  const [fecha, setFecha] = React.useState(hoyIso());
  const [motivo, setMotivo] = React.useState("");
  const [guardando, setGuardando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function guardar(liberar = false) {
    setGuardando(true); setError(null);
    try {
      await enviar("POST", { accion: "asignar", item_id: item.id, worker_name: liberar ? null : nombre, assigned_date: fecha, reason: motivo });
      onGuardado(liberar || !nombre.trim() ? `${item.ppe_code} queda de uso compartido.` : `${item.ppe_code} asignado a ${nombre}.`);
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }
  return (
    <Dialogo titulo={`Asignar ${item.ppe_code}`} subtitulo="Queda registro de entregas y devoluciones." onClose={onClose} ancho="max-w-md"
      pie={<>
        {item.assigned_to_name ? <BotonSecundario onClick={() => guardar(true)} disabled={guardando}>Registrar devolución</BotonSecundario> : null}
        <BotonPrimario onClick={() => guardar(false)} disabled={guardando || !nombre.trim()}>Asignar</BotonPrimario>
      </>}>
      <MensajeError msg={error} />
      <div className="space-y-4">
        <Campo label="Trabajador"><input className={inputCls} list="epp-trab-asig" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus /></Campo>
        <Campo label="Fecha"><input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
        <Campo label="Motivo (opcional)"><input className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: talla personal, reemplazo" /></Campo>
      </div>
      <datalist id="epp-trab-asig">{trabajadores.map((w) => <option key={w} value={w} />)}</datalist>
    </Dialogo>
  );
}

/* ───────────── Ficha del EPP ───────────── */

function Dato({ k, v, alerta }: { k: string; v: React.ReactNode; alerta?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className={clsx("text-sm font-medium", alerta && "text-warning")}>{v || "—"}</dd>
    </div>
  );
}

export function ChipControl({ it, hoy }: { it: ItemEpp; hoy: string }) {
  const e = ESTADO_CONTROL[estadoControl(it, hoy)];
  return <span className={clsx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", e.cls)}>{e.nombre}</span>;
}

export function ChipResultado({ r }: { r: string }) {
  const cls = r === "pass" ? "bg-success-subtle text-success" : r === "conditional" ? "bg-warning-subtle text-warning" : "bg-danger-subtle text-danger";
  return <span className={clsx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", cls)}>{r === "conditional" ? "Condicional" : nombreResultado(r)}</span>;
}

export function DetalleEpp({ it, inspecciones, asignaciones, hoy, onClose, acciones }: {
  it: ItemEpp; inspecciones: InspeccionEpp[]; asignaciones: AsignacionEpp[]; hoy: string; onClose: () => void;
  acciones: { inspeccionar: () => void; editar: () => void; asignar: () => void; etiqueta: () => void; vincularQr: () => void };
}) {
  const t = tipoEpp(it.ppe_type);
  const pb = cumplePlomo(it);
  const edad = edadAnios(it, hoy);
  const vu = vidaUtil(it);
  const prox = proximaInspeccion(it);
  const ins = inspecciones.filter((i) => i.item_id === it.id);
  const asg = asignaciones.filter((a) => a.item_id === it.id);
  const alertas: string[] = [];
  if (pb.ok === false) alertas.push(`Equivalencia ${fmtNum(num(it.lead_equivalent) ?? 0, 2)} mm Pb bajo el mínimo recomendado (${fmtNum(pb.minimo, 2)} mm Pb) para ${servicioDe(it)}.`);
  if (edad != null && edad > vu) alertas.push(`Supera su vida útil de referencia (${fmtNum(edad, 1)} de ${vu} años): evaluar reemplazo.`);
  if (!ins.length && it.status === "active") alertas.push("No tiene inspección de recepción (línea base). Inspeccionar antes de usar.");

  return (
    <Dialogo titulo={`${it.ppe_code} · ${t.nombre}`} subtitulo={it.description} onClose={onClose} ancho="max-w-3xl"
      pie={<>
        <BotonSecundario onClick={acciones.etiqueta}><Printer className="h-4 w-4" />Etiqueta QR</BotonSecundario>
        <BotonSecundario onClick={acciones.vincularQr}><QrCode className="h-4 w-4" />{it.qr_code ? "Cambiar QR" : "Vincular QR"}</BotonSecundario>
        <BotonSecundario onClick={acciones.asignar}><UserRound className="h-4 w-4" />Asignar</BotonSecundario>
        <BotonSecundario onClick={acciones.editar}><Pencil className="h-4 w-4" />Editar</BotonSecundario>
        <BotonPrimario onClick={acciones.inspeccionar}><ClipboardCheck className="h-4 w-4" />Registrar inspección</BotonPrimario>
      </>}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <ChipControl it={it} hoy={hoy} />
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{nombreEstado(it.status)}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Condición: {nombreCondicion(it.condition)}</span>
          {it.qr_code ? <span className="inline-flex items-center gap-1 rounded-full bg-info-subtle px-2 py-0.5 text-xs text-info"><QrCode className="h-3 w-3" />QR vinculado</span> : null}
        </div>
        {alertas.length ? (
          <ul className="space-y-1.5">
            {alertas.map((a) => <li key={a} className="flex items-start gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{a}</li>)}
          </ul>
        ) : null}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <Dato k="Servicio clínico" v={servicioDe(it)} />
          <Dato k="Ubicación" v={it.location} />
          <Dato k="Equivalencia" v={num(it.lead_equivalent) != null ? `${fmtNum(num(it.lead_equivalent)!, 2)} mm Pb` : "Sin dato"} alerta={pb.ok !== true} />
          <Dato k="Diseño / talla" v={[DISENOS.find((d) => d.id === it.design)?.nombre, it.size_category].filter(Boolean).join(" · ")} />
          <Dato k="Marca / modelo" v={[it.brand, it.model].filter(Boolean).join(" ")} />
          <Dato k="N° de serie" v={it.serial_number} />
          <Dato k="Código QR" v={it.qr_code ? <span className="break-all font-mono text-xs">{it.qr_code}</span> : null} />
          <Dato k="Asignado a" v={it.assigned_to_name ?? "Uso compartido"} />
          <Dato k="Compra" v={fmtFecha(it.purchase_date)} />
          <Dato k="Antigüedad" v={edad != null ? `${fmtNum(edad, 1)} años (vida útil ${vu})` : null} alerta={edad != null && edad > vu} />
          <Dato k="Última inspección" v={fmtFecha(it.last_inspection_date)} />
          <Dato k="Próxima inspección" v={prox ? `${fmtFecha(prox)} · cada ${it.inspection_interval_months || intervaloSugerido(it.service)} meses` : "—"} />
        </dl>
        {it.notes ? <p className="flex gap-2 rounded-md bg-muted px-3 py-2 text-sm"><Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />{it.notes}</p> : null}

        <section>
          <h4 className="mb-2 text-sm font-semibold">Historial de inspecciones ({ins.length})</h4>
          {ins.length === 0 ? <p className="text-sm text-muted-foreground">Sin inspecciones registradas.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-1.5 font-medium">Fecha</th><th className="pb-1.5 font-medium">Método</th><th className="pb-1.5 font-medium">Defecto</th><th className="pb-1.5 font-medium">Resultado</th><th className="pb-1.5 font-medium">Hallazgos / acción</th><th className="pb-1.5 font-medium">Inspector</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {ins.map((i) => (
                    <tr key={i.id} className="align-top">
                      <td className="py-1.5 pr-3 tabular-nums">{fmtFecha(i.inspection_date)}</td>
                      <td className="py-1.5 pr-3">{nombreMetodo(i.method)}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{num(i.defect_area_mm2) != null ? `${fmtNum(num(i.defect_area_mm2)!, 1)} mm²` : "—"}</td>
                      <td className="py-1.5 pr-3"><ChipResultado r={i.result} /></td>
                      <td className="py-1.5 pr-3 text-xs">{i.findings}{i.action_taken ? <span className="block text-muted-foreground">↳ {i.action_taken}</span> : null}</td>
                      <td className="py-1.5 text-xs">{i.inspector}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section>
          <h4 className="mb-2 text-sm font-semibold">Entregas y devoluciones ({asg.length})</h4>
          {asg.length === 0 ? <p className="text-sm text-muted-foreground">Sin asignaciones registradas.</p> : (
            <ul className="divide-y divide-border text-sm">
              {asg.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <span className="font-medium">{a.worker_name}{a.reason ? <span className="font-normal text-muted-foreground"> · {a.reason}</span> : null}</span>
                  <span className="tabular-nums text-muted-foreground">{fmtFecha(a.assigned_date)} → {a.returned_date ? fmtFecha(a.returned_date) : <strong className="text-foreground">en uso</strong>}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Dialogo>
  );
}

/** Resultado de un QR que no está vinculado: vincular a un EPP o crear uno nuevo. */
export function QrNoEncontrado({ codigo, items, onClose, onVinculado, onNuevo }: {
  codigo: string; items: ItemEpp[]; onClose: () => void; onVinculado: (msg: string, it: ItemEpp) => void; onNuevo: () => void;
}) {
  const sinQr = items.filter((i) => !i.qr_code && i.status !== "decommissioned");
  const [id, setId] = React.useState<number | "">("");
  const [error, setError] = React.useState<string | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  async function vincular() {
    const it = sinQr.find((i) => i.id === id);
    if (!it) return;
    setGuardando(true); setError(null);
    try {
      await enviar("POST", { accion: "vincular_qr", id: it.id, qr_code: codigo });
      onVinculado(`QR vinculado a ${it.ppe_code}.`, { ...it, qr_code: codigo });
    } catch (e) { setError((e as Error).message); } finally { setGuardando(false); }
  }
  return (
    <Dialogo titulo="QR sin vincular" subtitulo="Este código no corresponde a ningún EPP del inventario." onClose={onClose} ancho="max-w-lg"
      pie={<><BotonSecundario onClick={onNuevo}>Registrar EPP nuevo con este QR</BotonSecundario><BotonPrimario onClick={vincular} disabled={!id || guardando}>Vincular</BotonPrimario></>}>
      <MensajeError msg={error} />
      <p className="mb-4 break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">{codigo}</p>
      <Campo label="Vincular a un EPP existente sin QR" ayuda={`${sinQr.length} EPP del inventario no tienen QR.`}>
        <select className={selectCls} value={id} onChange={(e) => setId(e.target.value ? Number(e.target.value) : "")}>
          <option value="">Seleccione…</option>
          {sinQr.map((i) => <option key={i.id} value={i.id}>{i.ppe_code} · {tipoEpp(i.ppe_type).nombre} · {servicioDe(i)}{i.serial_number ? ` · S/N ${i.serial_number}` : ""}</option>)}
        </select>
      </Campo>
    </Dialogo>
  );
}
