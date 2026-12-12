"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, PackageCheck, PackageX } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { PdfConVistaPrevia } from "@/components/qc-tecdoc/pdf-vista-previa";
import { FROTIS_DEFECTO, FROTIS_MAX_BQCM2, frotisDesdeCps, promedioLecturas, T_MEDIO_DIAS, TOLERANCIA_RECEPCION_PCT, decaer, evaluarRecepcion, grupoRadiotoxicidad, normalizarNuclido, type EvaluacionRecepcion } from "@/lib/mn-ns06";
import type { ItemInventario } from "@/lib/mn-ns06-db";
import { actaRecepcionPdf, type DatosRecepcionPdf } from "@/lib/mn-ns06-pdf";
import { Aviso, BotonPdf, Campo, MODULO_PDF, ahoraLocal, api, btnPrim, btnSec, fhcl, inputCls, leer, localAIso, num, tarjeta } from "./comun";

const FORMAS = [
  { v: "generador", l: "Generador Mo‑99/Tc‑99m" }, { v: "vial", l: "Vial / dosis multidosis" }, { v: "capsula", l: "Cápsula (I‑131 oral)" },
  { v: "jeringa", l: "Jeringa unidosis" }, { v: "fuente", l: "Fuente sellada de referencia" }, { v: "otro", l: "Otro" },
];
const NUCLIDOS_COMUNES = ["Mo-99", "Tc-99m", "I-131", "F-18", "Ga-68", "Lu-177", "I-123", "Tl-201", "Ga-67", "Ra-223", "Y-90", "Sm-153"];

interface Sug { proveedores: string[]; limites: { nuclido: string; limite: number; unidad: string }[]; nuclidos: string[] }

const vacio = () => ({
  fechaRecepcion: ahoraLocal(), proveedor: "", guia: "", nuclido: "Mo-99", forma: "generador", radiofarmaco: "", unidad: "mCi" as "mCi" | "MBq",
  actividadDeclarada: "", fechaCalibracion: "", actividadMedida: "", fechaMedicion: ahoraLocal(), limiteAutorizado: "", recibidoPor: "", medidoPor: "",
  integridad: true, frotisCps: "", fondoCps: "", eficiencia: String(FROTIS_DEFECTO.eficienciaPct), area: String(FROTIS_DEFECTO.areaCm2), contacto: "", metro: "", porVentanilla: false, fueraZonaControlada: true, ruta: "", observaciones: "",
});

/** Etiqueta de bulto SSR‑6: rombo blanco o amarillo con franjas según categoría. */
function EtiquetaBulto({ categoria, it }: { categoria: EvaluacionRecepcion["categoria"]; it: number | null }) {
  if (!categoria || categoria === "Fuera de rango") return null;
  const amarilla = categoria !== "I-BLANCA";
  const franjas = categoria === "I-BLANCA" ? 1 : categoria === "II-AMARILLA" ? 2 : 3;
  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24 shrink-0" role="img" aria-label={`Etiqueta ${categoria}`}>
      <g transform="rotate(45 60 60)">
        <rect x="22" y="22" width="76" height="76" fill="#fff" stroke="#162228" strokeWidth="2" />
        {amarilla ? <path d="M22 22 H98 V60 H22 Z" fill="#f5d000" /> : null}
      </g>
      {[-90, 30, 150].map((a) => {
        const r1 = 3.5, r2 = 15, a1 = ((a - 30) * Math.PI) / 180, a2 = ((a + 30) * Math.PI) / 180, cx = 60, cy = 44;
        return <path key={a} d={`M ${cx + r1 * Math.cos(a1)} ${cy + r1 * Math.sin(a1)} L ${cx + r2 * Math.cos(a1)} ${cy + r2 * Math.sin(a1)} A ${r2} ${r2} 0 0 1 ${cx + r2 * Math.cos(a2)} ${cy + r2 * Math.sin(a2)} L ${cx + r1 * Math.cos(a2)} ${cy + r1 * Math.sin(a2)} Z`} fill="#162228" />;
      })}
      <text x="60" y="76" textAnchor="middle" fontSize="9" fontWeight="700" fill="#162228">RADIACTIVO</text>
      <g>{Array.from({ length: franjas }).map((_, i) => <rect key={i} x={60 - franjas * 3 + i * 6 + 1} y="80" width="3" height="12" fill="#c00" />)}</g>
      {amarilla && it != null ? <text x="60" y="104" textAnchor="middle" fontSize="8" fill="#162228">IT {it.toLocaleString("es-CL")}</text> : null}
    </svg>
  );
}

export function RecepcionNs06() {
  const { user } = useAuth();
  const [f, setF] = React.useState(vacio);
  const [sug, setSug] = React.useState<Sug | null>(null);
  const [rows, setRows] = React.useState<Record<string, unknown>[]>([]);
  const [inv, setInv] = React.useState<ItemInventario[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; t: string } | null>(null);
  const [guardada, setGuardada] = React.useState<(DatosRecepcionPdf & { id: number }) | null>(null);
  const [ahora, setAhora] = React.useState(() => Date.now());

  const cargar = React.useCallback(async () => {
    const j = await api<{ recepciones: Record<string, unknown>[]; inventario: ItemInventario[]; sugerencias: Sug }>("/api/nuclear-medicine/ns06/recepciones");
    if (j.ok) { setRows(j.recepciones); setInv(j.inventario); setSug(j.sugerencias); }
  }, []);
  React.useEffect(() => { void cargar(); const t = setInterval(() => setAhora(Date.now()), 60000); return () => clearInterval(t); }, [cargar]);
  React.useEffect(() => { if (user?.name) setF((x) => (x.recibidoPor ? x : { ...x, recibidoPor: user.name!, medidoPor: user.name! })); }, [user]);
  // Al cambiar de radionúclido, precarga el último máximo autorizado usado.
  React.useEffect(() => {
    const l = sug?.limites.find((x) => x.nuclido === normalizarNuclido(f.nuclido));
    if (l) setF((x) => ({ ...x, limiteAutorizado: String(l.limite), unidad: (l.unidad as "mCi" | "MBq") ?? x.unidad }));
  }, [f.nuclido, sug]);

  const set = (p: Partial<ReturnType<typeof vacio>>) => setF((x) => ({ ...x, ...p }));
  const nuc = normalizarNuclido(f.nuclido);
  const lect = promedioLecturas(f.frotisCps);
  const fondo = promedioLecturas(f.fondoCps);
  const frotis = frotisDesdeCps({ cps: lect?.media ?? null, fondoCps: fondo?.media ?? 0, eficienciaPct: leer(f.eficiencia), areaCm2: leer(f.area) });
  const datos = {
    nuclido: nuc, actividadDeclarada: leer(f.actividadDeclarada) ?? 0, fechaCalibracion: f.fechaCalibracion ? localAIso(f.fechaCalibracion) : null,
    actividadMedida: leer(f.actividadMedida), fechaMedicion: f.actividadMedida ? localAIso(f.fechaMedicion) : null, limiteAutorizado: leer(f.limiteAutorizado),
    integridad: f.integridad, frotisBqCm2: frotis ? frotis.bqCm2 : null, contactoUsvH: leer(f.contacto), unMetroUsvH: leer(f.metro),
  };
  const ev = evaluarRecepcion(datos);
  const listo = !!(f.proveedor.trim() && datos.actividadDeclarada > 0 && f.recibidoPor.trim());
  const grupo = grupoRadiotoxicidad(nuc);
  const pdfDatos = (id: number | null): DatosRecepcionPdf => ({
    id, fechaRecepcion: localAIso(f.fechaRecepcion), proveedor: f.proveedor, guia: f.guia, nuclido: nuc, forma: FORMAS.find((x) => x.v === f.forma)?.l ?? f.forma,
    radiofarmaco: f.radiofarmaco, unidad: f.unidad, actividadDeclarada: datos.actividadDeclarada, fechaCalibracion: datos.fechaCalibracion, actividadMedida: datos.actividadMedida,
    fechaMedicion: datos.fechaMedicion, limiteAutorizado: datos.limiteAutorizado, recibidoPor: f.recibidoPor, medidoPor: f.medidoPor, integridad: f.integridad,
    frotisBqCm2: datos.frotisBqCm2, contactoUsvH: datos.contactoUsvH, unMetroUsvH: datos.unMetroUsvH, porVentanilla: f.porVentanilla, fueraZonaControlada: f.fueraZonaControlada,
    frotisCps: lect?.media ?? null, frotisN: lect?.n ?? null, frotisFondoCps: frotis ? fondo?.media ?? 0 : null, frotisEficienciaPct: frotis?.eficienciaPct ?? null, frotisAreaCm2: frotis?.areaCm2 ?? null,
    ruta: f.ruta, observaciones: f.observaciones, evaluacion: ev,
  });

  const guardar = async () => {
    setBusy(true); setMsg(null);
    const j = await api<{ id: number; evaluacion: EvaluacionRecepcion }>("/api/nuclear-medicine/ns06/recepciones", { method: "POST", body: JSON.stringify({
      ...f, fechaRecepcion: localAIso(f.fechaRecepcion), fechaCalibracion: datos.fechaCalibracion, fechaMedicion: datos.fechaMedicion, nuclido: nuc,
      frotisBqCm2: datos.frotisBqCm2, frotisCps: lect?.media ?? null, frotisFondoCps: lect ? fondo?.media ?? 0 : null, frotisEficienciaPct: leer(f.eficiencia), frotisAreaCm2: leer(f.area),
      contactoUsvH: f.contacto, unMetroUsvH: f.metro, actorEmail: user?.email ?? null }) });
    setBusy(false);
    if (!j.ok) { setMsg({ ok: false, t: j.error ?? "No se pudo guardar." }); return; }
    setGuardada({ ...pdfDatos(j.id), id: j.id });
    setMsg({ ok: true, t: j.evaluacion.aceptable ? "Recepción registrada e ingresada al inventario." : "Recepción registrada como RECHAZADA: no ingresa al inventario." });
    setF((x) => ({ ...vacio(), recibidoPor: x.recibidoPor, medidoPor: x.medidoPor, proveedor: x.proveedor }));
    void cargar();
  };

  const baja = async (id: number, estado: string) => {
    const motivo = estado === "residuos" ? "Enviado a decaimiento" : estado === "devuelto" ? "Devuelto al proveedor" : "Actividad agotada";
    const j = await api("/api/nuclear-medicine/ns06/recepciones", { method: "PATCH", body: JSON.stringify({ id, estado, motivo }) });
    if (j.ok) void cargar(); else setMsg({ ok: false, t: j.error ?? "No se pudo dar de baja." });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <section className={tarjeta}>
          <div className="border-b border-border p-4">
            <h2 className="text-base font-semibold text-foreground">Registrar la llegada de un bulto</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Reciba fuera de la zona controlada. Mida antes de abrir y anote lo que dice la guía; el sistema compara y decide si se acepta.</p>
          </div>
          <div className="space-y-5 p-4">
            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-2 text-sm font-semibold text-foreground">1. Documento de transporte</legend>
              <Campo label="Fecha y hora de llegada"><input type="datetime-local" value={f.fechaRecepcion} onChange={(e) => set({ fechaRecepcion: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Proveedor">
                <input list="ns06-prov" value={f.proveedor} onChange={(e) => set({ proveedor: e.target.value })} className={inputCls} placeholder="Radiofarmacia o laboratorio" />
                <datalist id="ns06-prov">{sug?.proveedores.map((p) => <option key={p} value={p} />)}</datalist>
              </Campo>
              <Campo label="Guía / N° de remesa"><input value={f.guia} onChange={(e) => set({ guia: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Radionúclido" ayuda={grupo ? `Grupo ${grupo} de radiotoxicidad (Anexo A)` : T_MEDIO_DIAS[nuc] ? undefined : "Sin semiperíodo conocido: el inventario no decae"}>
                <input list="ns06-nuc" value={f.nuclido} onChange={(e) => set({ nuclido: e.target.value })} className={inputCls} data-rpms-linker="off" />
                <datalist id="ns06-nuc">{[...new Set([...NUCLIDOS_COMUNES, ...(sug?.nuclidos ?? [])])].map((n) => <option key={n} value={n} />)}</datalist>
              </Campo>
              <Campo label="Forma física"><select value={f.forma} onChange={(e) => set({ forma: e.target.value })} className={inputCls}>{FORMAS.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></Campo>
              <Campo label="Radiofármaco (opcional)"><input value={f.radiofarmaco} onChange={(e) => set({ radiofarmaco: e.target.value })} className={inputCls} placeholder="Ej.: Na¹³¹I, ¹⁸F‑FDG" /></Campo>
              <Campo label="Actividad declarada">
                <div className="flex gap-1">
                  <input value={f.actividadDeclarada} onChange={(e) => set({ actividadDeclarada: e.target.value })} inputMode="decimal" className={inputCls} />
                  <select value={f.unidad} onChange={(e) => set({ unidad: e.target.value as "mCi" | "MBq" })} className={inputCls + " w-20"} aria-label="Unidad"><option>mCi</option><option>MBq</option></select>
                </div>
              </Campo>
              <Campo label="Fecha y hora de calibración"><input type="datetime-local" value={f.fechaCalibracion} onChange={(e) => set({ fechaCalibracion: e.target.value })} className={inputCls} /></Campo>
              <Campo label={`Máximo autorizado (${f.unidad})`} ayuda="Según la autorización CCHEN de la instalación (§2.3.2 a‑i)"><input value={f.limiteAutorizado} onChange={(e) => set({ limiteAutorizado: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
            </fieldset>

            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-2 text-sm font-semibold text-foreground">2. Control del bulto antes de abrir</legend>
              <Campo label="Integridad">
                <div className="flex gap-1">
                  <button type="button" onClick={() => set({ integridad: true })} className={"flex-1 rounded-md border px-2 py-1.5 text-sm " + (f.integridad ? "border-success bg-success/10 text-success" : "border-border text-muted-foreground")}>Íntegro</button>
                  <button type="button" onClick={() => set({ integridad: false })} className={"flex-1 rounded-md border px-2 py-1.5 text-sm " + (!f.integridad ? "border-danger bg-danger/10 text-danger" : "border-border text-muted-foreground")}>Dañado</button>
                </div>
              </Campo>
              <Campo label="Tasa en contacto (µSv/h)"><input value={f.contacto} onChange={(e) => set({ contacto: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Tasa a 1 m (µSv/h)" ayuda="Da el índice de transporte"><input value={f.metro} onChange={(e) => set({ metro: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <label className="flex items-center gap-2 pt-5 text-sm"><input type="checkbox" checked={f.fueraZonaControlada} onChange={(e) => set({ fueraZonaControlada: e.target.checked })} className="accent-[hsl(var(--accent))]" />Recibido fuera de zona controlada</label>
              <label className="flex items-center gap-2 pt-5 text-sm"><input type="checkbox" checked={f.porVentanilla} onChange={(e) => set({ porVentanilla: e.target.checked })} className="accent-[hsl(var(--accent))]" />Ingresó por ventanilla bidireccional</label>
              <Campo label="Vía de traslado al laboratorio" className="sm:col-span-3"><input value={f.ruta} onChange={(e) => set({ ruta: e.target.value })} className={inputCls} placeholder="Ej.: acceso de servicio → pasillo Medicina Nuclear → almacén de material radiactivo" /></Campo>
              <div className="rounded-lg border border-border bg-surface p-3 sm:col-span-3">
                <p className="mb-2 text-sm font-medium text-foreground">Frotis de la superficie externa: ingrese CPS, el sistema calcula Bq/cm²</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Campo label="Frotis (CPS)" ayuda="Varias lecturas: 8 9 7,5"><input value={f.frotisCps} onChange={(e) => set({ frotisCps: e.target.value })} inputMode="decimal" className={inputCls} placeholder="CPS" /></Campo>
                  <Campo label="Fondo (CPS)" ayuda="Lejos del bulto"><input value={f.fondoCps} onChange={(e) => set({ fondoCps: e.target.value })} inputMode="decimal" className={inputCls} placeholder="0" /></Campo>
                  <Campo label="Eficiencia (%)" ayuda="Según calibración"><input value={f.eficiencia} onChange={(e) => set({ eficiencia: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
                  <Campo label="Área sonda (cm²)"><input value={f.area} onChange={(e) => set({ area: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
                  <div className="flex flex-col justify-end">
                    <span className="text-xs text-muted-foreground">Resultado</span>
                    <span className={"whitespace-nowrap text-lg font-semibold tabular-nums " + (frotis == null ? "text-muted-foreground" : frotis.bqCm2 > FROTIS_MAX_BQCM2 ? "text-danger" : "text-success")}>
                      {frotis == null ? "—" : `${num(frotis.bqCm2, 2)} Bq/cm²`}
                    </span>
                    <span className="text-xs text-muted-foreground">Máximo {FROTIS_MAX_BQCM2} Bq/cm² (SSR‑6 §508)</span>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Bq/cm² = (CPS − fondo) ÷ (eficiencia × área), ISO 7503‑1, el mismo criterio que vigilancia de contaminación y alta de habitación.
                  {frotis && <> Aquí: ({num(lect!.media, 2)}{lect!.n > 1 ? ` media de ${lect!.n}` : ""} − {num(fondo?.media ?? 0, 2)}) ÷ ({num(frotis.eficienciaPct / 100, 2)} × {num(frotis.areaCm2, 0)}) = <b className="text-foreground">{num(frotis.bqCm2, 2)} Bq/cm²</b>.
                    {" "}Límite equivalente: {num((FROTIS_MAX_BQCM2 * frotis.eficienciaPct / 100) * frotis.areaCm2 + (fondo?.media ?? 0), 1)} CPS brutos.</>}
                  {f.frotisCps.trim() && !lect && <span className="text-danger"> La lectura en CPS no es un número válido.</span>}
                </p>
              </div>
            </fieldset>

            <fieldset className="grid gap-3 sm:grid-cols-3">
              <legend className="mb-2 text-sm font-semibold text-foreground">3. Medición en el activímetro</legend>
              <Campo label={`Actividad medida (${f.unidad})`} ayuda="Opcional en generadores"><input value={f.actividadMedida} onChange={(e) => set({ actividadMedida: e.target.value })} inputMode="decimal" className={inputCls} /></Campo>
              <Campo label="Fecha y hora de medición"><input type="datetime-local" value={f.fechaMedicion} onChange={(e) => set({ fechaMedicion: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Recibido por"><input value={f.recibidoPor} onChange={(e) => set({ recibidoPor: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Medido por"><input value={f.medidoPor} onChange={(e) => set({ medidoPor: e.target.value })} className={inputCls} /></Campo>
              <Campo label="Observaciones" className="sm:col-span-2"><input value={f.observaciones} onChange={(e) => set({ observaciones: e.target.value })} className={inputCls} /></Campo>
            </fieldset>
          </div>
        </section>

        <aside className="space-y-4">
          <section className={tarjeta + " p-4"}>
            <div className="flex items-start gap-4">
              {ev.aceptable ? <PackageCheck className="h-8 w-8 shrink-0 text-success" /> : <PackageX className="h-8 w-8 shrink-0 text-danger" />}
              <div className="min-w-0 flex-1">
                <p className={"text-lg font-semibold " + (ev.aceptable ? "text-success" : "text-danger")}>{ev.aceptable ? "Bulto aceptable" : "No aceptar el bulto"}</p>
                <p className="text-xs text-muted-foreground">Se recalcula mientras escribe.</p>
              </div>
              <EtiquetaBulto categoria={ev.categoria} it={ev.it} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Esperada a la medición</dt><dd className="text-right tabular-nums">{ev.esperada != null ? `${num(ev.esperada, 3)} ${f.unidad}` : "—"}</dd>
              <dt className="text-muted-foreground">Desviación (±{TOLERANCIA_RECEPCION_PCT} %)</dt>
              <dd className={"text-right tabular-nums " + (ev.dentroTolerancia === false ? "font-semibold text-danger" : "")}>{ev.desviacionPct != null ? `${num(ev.desviacionPct, 1)} %` : "—"}</dd>
              <dt className="text-muted-foreground">Índice de transporte</dt><dd className="text-right tabular-nums">{ev.it != null ? num(ev.it, 1) : "—"}</dd>
              <dt className="text-muted-foreground">Categoría</dt><dd className="text-right">{ev.categoria ?? "—"}</dd>
              <dt className="text-muted-foreground">Contaminación externa</dt><dd className={"text-right " + (ev.frotisOk === false ? "font-semibold text-danger" : "")}>{ev.frotisOk == null ? "—" : `${num(frotis?.bqCm2 ?? 0, 2)} Bq/cm² · ${ev.frotisOk ? "dentro" : "sobre el límite"}`}</dd>
              <dt className="text-muted-foreground">Máximo autorizado</dt><dd className={"text-right " + (ev.superaLimite ? "font-semibold text-danger" : "")}>{datos.limiteAutorizado ? (ev.superaLimite ? "Superado" : "Dentro") : "Sin dato"}</dd>
            </dl>
            {ev.observaciones.length ? <ul className="mt-3 list-disc space-y-1 pl-4 text-sm text-danger">{ev.observaciones.map((o) => <li key={o}>{o}</li>)}</ul> : null}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button onClick={guardar} disabled={busy || !listo} className={btnPrim}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Registrar recepción</button>
              <BotonPdf nombre={`Acta-recepcion-${nuc}-${f.fechaRecepcion.slice(0, 10)}.pdf`} etiqueta="Vista previa del acta" disabled={!listo} generar={() => actaRecepcionPdf(pdfDatos(null))} />
            </div>
            {!listo ? <p className="mt-2 text-xs text-muted-foreground">Complete proveedor, actividad declarada y quién recibe.</p> : null}
            {msg ? <p className={"mt-2 text-sm " + (msg.ok ? "text-success" : "text-danger")}>{msg.t}</p> : null}
          </section>
          {guardada ? (
            <section className={tarjeta + " space-y-3 p-4"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">Recepción N° RB‑{guardada.fechaRecepcion.slice(0, 4)}‑{String(guardada.id).padStart(4, "0")}</p>
                <BotonPdf nombre={`Acta-recepcion-${guardada.id}.pdf`} etiqueta="Acta PDF" generar={() => actaRecepcionPdf(guardada)}
                  guardarEn={{ ownerType: "recepcion", ownerId: String(guardada.id), descripcion: "Acta de recepción generada por RPMS" }} actor={user?.email} />
              </div>
              <PdfConVistaPrevia module={MODULO_PDF} ownerType="recepcion" ownerId={String(guardada.id)} titulo="Guía de despacho y certificado del proveedor" alto="40vh"
                vacio="Adjunte la guía de despacho o el certificado de calibración. Lo verá antes de subirlo." />
            </section>
          ) : null}
        </aside>
      </div>

      <section className={tarjeta}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border p-4">
          <h2 className="text-base font-semibold text-foreground">Inventario en el servicio (§2.3.2 b)</h2>
          <span className="text-xs text-muted-foreground">Actividad actual corregida por decaimiento · se actualiza cada minuto · <Link href="/residuos" className="text-accent hover:underline">Residuos radiactivos</Link></span>
        </div>
        {inv.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Radionúclido</th><th className="px-2 font-medium">Forma</th><th className="px-2 font-medium">Proveedor</th><th className="px-2 font-medium">Recibido</th><th className="px-2 text-right font-medium">Referencia</th><th className="px-2 text-right font-medium">Actual</th><th className="px-2 font-medium">Remanente</th><th className="px-2 font-medium">Dar de baja</th></tr></thead>
              <tbody className="divide-y divide-border">
                {inv.map((i) => {
                  const actual = decaer(i.referencia, i.nuclido, (ahora - Date.parse(i.fechaReferencia)) / 3600000);
                  const frac = i.referencia > 0 ? actual / i.referencia : 0;
                  return (
                    <tr key={i.id}>
                      <td className="px-4 py-2 font-medium">{i.nuclido}{i.radiofarmaco ? <span className="block text-xs font-normal text-muted-foreground">{i.radiofarmaco}</span> : null}</td>
                      <td className="px-2 capitalize">{i.forma}</td>
                      <td className="px-2">{i.proveedor}</td>
                      <td className="px-2 tabular-nums">{fhcl(i.recibido)}</td>
                      <td className="px-2 text-right tabular-nums">{num(i.referencia, 2)} {i.unidad}</td>
                      <td className="px-2 text-right font-semibold tabular-nums">{num(actual, actual < 1 ? 3 : 2)} {i.unidad}</td>
                      <td className="w-32 px-2"><div className="h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${Math.min(100, Math.max(1, frac * 100))}%` }} /></div><span className="text-[11px] text-muted-foreground">{num(frac * 100, 1)} %</span></td>
                      <td className="px-2 py-1">
                        <div className="flex gap-1">
                          <button onClick={() => baja(i.id, "agotado")} className={btnSec + " !px-2 !py-1 text-xs"}>Agotado</button>
                          <button onClick={() => baja(i.id, "residuos")} className={btnSec + " !px-2 !py-1 text-xs"}>A residuos</button>
                          <button onClick={() => baja(i.id, "devuelto")} className={btnSec + " !px-2 !py-1 text-xs"}>Devuelto</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6 text-center text-sm text-muted-foreground">No hay material en uso. Cada bulto aceptado entra aquí y decae automáticamente.</p>}
      </section>

      <section className={tarjeta}>
        <h2 className="border-b border-border p-4 text-base font-semibold text-foreground">Recepciones registradas</h2>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Llegada</th><th className="px-2 font-medium">Radionúclido</th><th className="px-2 font-medium">Proveedor / guía</th><th className="px-2 text-right font-medium">Declarada</th><th className="px-2 text-right font-medium">Medida</th><th className="px-2 font-medium">Resultado</th><th className="px-2 font-medium">Estado</th><th className="px-2 font-medium">Acta</th></tr></thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => {
                  const d: DatosRecepcionPdf = {
                    id: Number(r.id), fechaRecepcion: String(r.fecha_recepcion), proveedor: String(r.proveedor), guia: r.guia as string, nuclido: String(r.nuclido), forma: String(r.forma),
                    radiofarmaco: r.radiofarmaco as string, unidad: String(r.unidad), actividadDeclarada: Number(r.actividad_declarada), fechaCalibracion: r.fecha_calibracion as string,
                    actividadMedida: r.actividad_medida != null ? Number(r.actividad_medida) : null, fechaMedicion: r.fecha_medicion as string, limiteAutorizado: r.limite_autorizado != null ? Number(r.limite_autorizado) : null,
                    recibidoPor: String(r.recibido_por), medidoPor: r.medido_por as string, integridad: !!r.integridad, frotisBqCm2: r.frotis_bq_cm2 != null ? Number(r.frotis_bq_cm2) : null,
                    frotisCps: r.frotis_cps != null ? Number(r.frotis_cps) : null, frotisFondoCps: r.frotis_fondo_cps != null ? Number(r.frotis_fondo_cps) : null,
                    frotisEficienciaPct: r.frotis_eficiencia_pct != null ? Number(r.frotis_eficiencia_pct) : null, frotisAreaCm2: r.frotis_area_cm2 != null ? Number(r.frotis_area_cm2) : null,
                    contactoUsvH: r.contacto_usv_h != null ? Number(r.contacto_usv_h) : null, unMetroUsvH: r.un_metro_usv_h != null ? Number(r.un_metro_usv_h) : null,
                    porVentanilla: !!r.por_ventanilla, fueraZonaControlada: !!r.fuera_zona_controlada, ruta: r.ruta as string, observaciones: r.observaciones as string,
                    evaluacion: null as unknown as EvaluacionRecepcion,
                  };
                  d.evaluacion = evaluarRecepcion({ nuclido: d.nuclido, actividadDeclarada: d.actividadDeclarada, fechaCalibracion: d.fechaCalibracion ?? null, actividadMedida: d.actividadMedida ?? null,
                    fechaMedicion: d.fechaMedicion ?? null, limiteAutorizado: d.limiteAutorizado, integridad: d.integridad, frotisBqCm2: d.frotisBqCm2, contactoUsvH: d.contactoUsvH, unMetroUsvH: d.unMetroUsvH });
                  return (
                    <tr key={String(r.id)}>
                      <td className="px-4 py-2 tabular-nums">{fhcl(String(r.fecha_recepcion))}</td>
                      <td className="px-2 font-medium">{String(r.nuclido)}</td>
                      <td className="px-2">{String(r.proveedor)}{r.guia ? <span className="block text-xs text-muted-foreground">{String(r.guia)}</span> : null}</td>
                      <td className="px-2 text-right tabular-nums">{num(d.actividadDeclarada, 2)} {d.unidad}</td>
                      <td className="px-2 text-right tabular-nums">{d.actividadMedida != null ? `${num(d.actividadMedida, 2)} ${d.unidad}` : "—"}</td>
                      <td className="px-2">{r.aceptable ? <span className="text-success">Aceptado</span> : <span className="font-medium text-danger">Rechazado</span>}</td>
                      <td className="px-2 text-xs capitalize text-muted-foreground">{String(r.estado).replace("_", " ")}</td>
                      <td className="px-2 py-1"><BotonPdf className={btnSec + " !px-2 !py-1 text-xs"} etiqueta="PDF" nombre={`Acta-recepcion-${r.id}.pdf`} generar={() => actaRecepcionPdf(d)}
                        guardarEn={{ ownerType: "recepcion", ownerId: String(r.id), descripcion: "Acta de recepción generada por RPMS" }} actor={user?.email} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6 text-center text-sm text-muted-foreground">Aún no hay recepciones registradas.</p>}
      </section>
      <Aviso tono="info">El transporte del bulto hasta el hospital (bulto, etiquetas, IT) se registra en <Link href="/transport" className="text-accent underline">Transporte</Link>, según DS 12/1985.</Aviso>
    </div>
  );
}
