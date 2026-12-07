"use client";

import * as React from "react";
import { Button } from "@/components/ui";
import { fmt, nuevoId, OPCIONES_FACTOR_T, type UbicacionBarrera, type ZonaProtegida } from "@/lib/blindaje-linac-wizard";
import {
  barreraSalaVacia,
  DLP_TIPICO_TC,
  etiquetaMaterial,
  FACTOR_CUERPO_TC,
  IDR_BRAQUI_USV_H,
  KAPPA_TC,
  KVP_TABLA_TC,
  MATERIALES_BRAQUI,
  METODOS_TC,
  NUCLIDOS_BRAQUI,
  protocoloTcVacio,
  rakrBraqui,
  TIPOS_BRAQUI,
  tvlBraquiMm,
  type MetodoTc,
  type NuclidoBraqui,
  type ProtocoloTc,
  type RegionTc,
  type TipoBraqui,
  etiquetaUbicacionSala,
  MATERIALES_MN,
  MATERIALES_RX,
  P_MN_USV_SEMANA,
  P_RX_MGY_SEMANA,
  TIPOS_SALA_MN,
  TIPOS_SALA_RX,
  type BarreraSala,
  type DisenoSala,
  type ResultadoSala,
  type TipoSalaMn,
  type TipoSalaRx,
  esI131,
  I131,
} from "@/lib/blindaje-sala-wizard";
import { RADIONUCLIDOS_PET } from "@/lib/blindaje-calc-engine";
import { TABLA_4_5_KERMA_PRIMARIO_NO_BLINDADO, TABLA_4_7_KERMA_SECUNDARIO_NO_BLINDADO } from "@/lib/ncrp147-diagnostic-calc-engine";
import { CampoNumero, CampoSelect, CampoTexto, Casilla, Formula, Nota, QueHacer, Resultado } from "../blindaje-linac/campos";
import { LectorIsodosisPdf } from "./lector-isodosis-pdf";

export type ActualizarSala = (fn: (d: DisenoSala) => DisenoSala) => void;

export interface PasoSalaProps {
  diseno: DisenoSala;
  actualizar: ActualizarSala;
  resultado: ResultadoSala;
}

const UBICACIONES: { valor: UbicacionBarrera; etiqueta: string }[] = (["norte", "sur", "este", "oeste", "techo", "piso"] as UbicacionBarrera[]).map((u) => ({
  valor: u,
  etiqueta: etiquetaUbicacionSala(u),
}));

function zonasDe(d: DisenoSala): { valor: ZonaProtegida; etiqueta: string }[] {
  if (d.modalidad === "braqui") {
    return [
      { valor: "controlada", etiqueta: `Controlada · P = ${P_MN_USV_SEMANA.controlada} µSv/sem · ${fmt(IDR_BRAQUI_USV_H.controlada)} µSv/h` },
      { valor: "no_controlada", etiqueta: `No controlada · P = ${P_MN_USV_SEMANA.no_controlada} µSv/sem · ${fmt(IDR_BRAQUI_USV_H.no_controlada)} µSv/h` },
    ];
  }
  return zonas(d.modalidad === "rx");
}

function zonas(rx: boolean): { valor: ZonaProtegida; etiqueta: string }[] {
  return rx
    ? [
        { valor: "controlada", etiqueta: `Controlada (personal) · P = ${fmt(P_RX_MGY_SEMANA.controlada)} mGy/sem` },
        { valor: "no_controlada", etiqueta: `No controlada (público) · P = ${fmt(P_RX_MGY_SEMANA.no_controlada)} mGy/sem` },
      ]
    : [
        { valor: "controlada", etiqueta: `Controlada (personal) · P = ${P_MN_USV_SEMANA.controlada} µSv/sem` },
        { valor: "no_controlada", etiqueta: `No controlada (público) · P = ${P_MN_USV_SEMANA.no_controlada} µSv/sem` },
      ];
}

function actualizarBarrera(actualizar: ActualizarSala, id: string, cambios: Partial<BarreraSala>) {
  actualizar((d) => ({ ...d, barreras: d.barreras.map((b) => (b.id === id ? { ...b, ...cambios } : b)) }));
}

const NORMA: Record<DisenoSala["modalidad"], string> = { rx: "NCRP 147 (2004)", mn: "AAPM TG-108 (2006)", braqui: "IAEA SRS 47 (2006) y NCRP 151 (2005)" };

// ============================================================================
// PASO 1 - SALA Y CARGA DE TRABAJO
// ============================================================================

export function PasoSalaCarga({ diseno, actualizar, resultado }: PasoSalaProps) {
  const g = diseno.general;
  const setG = (k: keyof typeof g, v: string) => actualizar((d) => ({ ...d, general: { ...d.general, [k]: v } }));
  const rx = diseno.modalidad === "rx";
  return (
    <div className="space-y-4">
      <QueHacer>
        {rx
          ? diseno.rx.tipoSala === "tc"
            ? "Identifique la sala, elija el método para estimar la radiación dispersa (CTDI₁₀₀, DLP o mapa de isodosis) e ingrese los protocolos y exámenes por semana."
            : "Identifique la sala, elija el tipo de sala y estime cuántos pacientes se atenderán por semana. Con eso el sistema toma la carga de trabajo típica de NCRP 147."
          : diseno.modalidad === "mn"
            ? "Identifique la sala, elija si es la sala de captación o la del tomógrafo, el radionúclido, la actividad administrada y el número de pacientes por semana."
            : "Identifique la sala, elija baja o alta tasa y la fuente (cobalto-60 o iridio-192), su actividad y cuántos tratamientos se harán por semana."}
      </QueHacer>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto etiqueta="Nombre del diseño *" valor={g.nombre} onCambio={(v) => setG("nombre", v)} placeholder={rx ? "Sala de rayos 2" : "Captación PET 1"} />
        <CampoTexto etiqueta="Institución" valor={g.institucion} onCambio={(v) => setG("institucion", v)} />
        <CampoTexto etiqueta="Sala / ubicación" valor={g.sala} onCambio={(v) => setG("sala", v)} />
        <CampoTexto etiqueta={rx ? "Equipo (fabricante y modelo)" : diseno.modalidad === "mn" ? "Tomógrafo / equipamiento" : "Equipo de carga diferida / aplicadores"} valor={g.equipo} onCambio={(v) => setG("equipo", v)} />
        <CampoTexto etiqueta="Físico médico responsable" valor={g.fisicoMedico} onCambio={(v) => setG("fisicoMedico", v)} />
      </div>
      {rx ? (
        <CargaRx diseno={diseno} actualizar={actualizar} resultado={resultado} />
      ) : diseno.modalidad === "mn" ? (
        <CargaMn diseno={diseno} actualizar={actualizar} resultado={resultado} />
      ) : (
        <CargaBraqui diseno={diseno} actualizar={actualizar} resultado={resultado} />
      )}
    </div>
  );
}

function SelectorTipoRx({ diseno, actualizar }: { diseno: DisenoSala; actualizar: ActualizarSala }) {
  return (
    <CampoSelect<TipoSalaRx>
      etiqueta="Tipo de sala"
      valor={diseno.rx.tipoSala}
      opciones={(Object.keys(TIPOS_SALA_RX) as TipoSalaRx[]).map((k) => ({ valor: k, etiqueta: TIPOS_SALA_RX[k].etiqueta }))}
      onCambio={(v) => actualizar((d) => ({ ...d, rx: { ...d.rx, tipoSala: v } }))}
    />
  );
}

function CargaRx({ diseno, actualizar, resultado }: PasoSalaProps) {
  const tipo = TIPOS_SALA_RX[diseno.rx.tipoSala];
  if (!tipo.secundaria) return <CargaTc diseno={diseno} actualizar={actualizar} resultado={resultado} />;
  const t47 = TABLA_4_7_KERMA_SECUNDARIO_NO_BLINDADO[tipo.secundaria];
  const setRx = (c: Partial<DisenoSala["rx"]>) => actualizar((d) => ({ ...d, rx: { ...d.rx, ...c } }));
  return (
    <>
      <p className="text-sm">
        En radiodiagnóstico la carga de trabajo se expresa como <b>N pacientes por semana</b>. NCRP 147 entrega, para cada tipo de sala, el kerma en aire
        sin blindaje por paciente a 1 m (K¹), ya calculado con la distribución real de kVp y mA·min medida en hospitales. Así no hace falta estimar
        mA·min ni kVp a mano.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectorTipoRx diseno={diseno} actualizar={actualizar} />
        <CampoNumero etiqueta="Pacientes por semana (N)" valor={diseno.rx.pacientesSemana} onCambio={(v) => setRx({ pacientesSemana: v })} ayuda="Use la proyección a futuro de la sala, no solo la actual." />
      </div>
      <Formula>K_sec = K¹_sec × N / d² · K_P = K¹_P × N × U / d²</Formula>
      <Resultado estado={diseno.rx.pacientesSemana ? "ok" : "info"}>
        Valores de NCRP 147 para esta sala (por paciente, a 1 m): carga {fmt(t47.wNormMAminPorPaciente)} mA·min; K¹ secundario {fmt(t47.fugaMasLateralMGyPorPaciente, 2)} mGy
        (fuga + dispersión lateral) o {fmt(t47.fugaMasFrontalTraseraMGyPorPaciente, 2)} mGy (fuga + dispersión frontal/trasera).
        {tipo.primarias.map((p) => {
          const k = TABLA_4_5_KERMA_PRIMARIO_NO_BLINDADO[p.valor];
          return k ? <span key={p.valor}> K¹ primario «{p.etiqueta}»: {fmt(k.k1PmGyPorPacienteA1m)} mGy.</span> : null;
        })}
        {tipo.primarias.length === 0 && " En esta sala el haz primario queda detenido por el receptor de imagen: solo se calcula radiación secundaria."}
      </Resultado>
      {diseno.rx.tipoSala === "rf" && (
        <Nota>Sala R&F: la radiación secundaria se calcula con el tubo de fluoroscopía, que es el dominante. Si el tubo de rayos convencional tiene mucha carga, evalúelo también como barrera primaria en el paso 3.</Nota>
      )}
    </>
  );
}

function CargaTc({ diseno, actualizar, resultado }: PasoSalaProps) {
  const tc = diseno.rx.tc;
  const setTc = (c: Partial<DisenoSala["rx"]["tc"]>) => actualizar((d) => ({ ...d, rx: { ...d.rx, tc: { ...d.rx.tc, ...c } } }));
  const setP = (id: string, c: Partial<ProtocoloTc>) => setTc({ protocolos: tc.protocolos.map((p) => (p.id === id ? { ...p, ...c } : p)) });
  const setIso = (c: Partial<DisenoSala["rx"]["tc"]["isodosis"]>) => setTc({ isodosis: { ...tc.isodosis, ...c } });
  const carga = resultado.cargaTc;
  const [pegado, setPegado] = React.useState("");
  const importar = () => {
    const puntos = pegado
      .split(/\r?\n/)
      .map((l) => l.trim().split(/[;\t\s]+/).filter(Boolean).map((x) => Number(x.replace(",", "."))))
      .filter((v) => v.length >= 2 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && (v[0] as number) > 0)
      .map((v) => ({ id: nuevoId("i"), distanciaM: v[0] as number, kermaUGy: v[1] as number }));
    if (puntos.length) {
      setIso({ puntos: [...tc.isodosis.puntos, ...puntos] });
      setPegado("");
    }
  };
  return (
    <>
      <p className="text-sm">
        En tomografía el haz primario queda detenido por el gantry y los detectores, así que todas las barreras se calculan para la <b>radiación dispersa</b>
        del paciente (incluida la fuga). Elija cómo estimar esa radiación: con el CTDI₁₀₀ medido, con el DLP de cada examen o con el mapa de isodosis que entrega el fabricante.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectorTipoRx diseno={diseno} actualizar={actualizar} />
        <CampoSelect<MetodoTc> etiqueta="Método de cálculo" valor={tc.metodo} opciones={METODOS_TC} onCambio={(v) => setTc({ metodo: v })} />
        <CampoSelect<number>
          etiqueta="Tensión del tubo"
          valor={tc.kvp}
          opciones={[{ valor: 120, etiqueta: "120 kVp" }, { valor: 140, etiqueta: "140 kVp" }]}
          onCambio={(v) => setTc({ kvp: v === 140 ? 140 : 120 })}
        />
      </div>

      {tc.metodo !== "isodosis" ? (
        <>
          {tc.metodo === "ctdi" ? (
            <>
              <Formula>CTDI_w = ⅓ × CTDI₁₀₀,centro + ⅔ × CTDI₁₀₀,periferia · CTDI_vol = CTDI_w / pitch · DLP = CTDI_vol × L</Formula>
              <Formula>K¹_sec = κ × DLP × (1 + f_contraste) · cuerpo × 1,2 · K_sec(d) = Σ N × K¹_sec / d²</Formula>
            </>
          ) : (
            <Formula>K¹_sec = κ × DLP × (1 + f_contraste) · cuerpo × 1,2 · K_sec(d) = Σ N × K¹_sec / d²</Formula>
          )}
          <p className="text-sm">
            κ = {fmt(KAPPA_TC.cabeza, 5)} cm⁻¹ para cabeza (fantoma de 16 cm) y {fmt(KAPPA_TC.cuerpo, 4)} cm⁻¹ para cuerpo (fantoma de 32 cm, con factor {fmt(FACTOR_CUERPO_TC)}).
            Si una fracción de los exámenes se repite con contraste, su DLP se duplica.
            {tc.metodo === "ctdi" && " Ingrese el CTDI₁₀₀ medido con la técnica del protocolo (mA·s por rotación) y la longitud explorada L."}
          </p>
          <div className="space-y-3">
            {tc.protocolos.map((p) => {
              const r = carga?.protocolos.find((x) => x.protocolo.id === p.id);
              return (
                <div key={p.id} className="rounded-lg border border-border p-3">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <CampoTexto etiqueta="Protocolo" valor={p.nombre} onCambio={(v) => setP(p.id, { nombre: v })} />
                    <CampoSelect<RegionTc> etiqueta="Región" valor={p.region} opciones={[{ valor: "cabeza", etiqueta: "Cabeza" }, { valor: "cuerpo", etiqueta: "Cuerpo" }]} onCambio={(v) => setP(p.id, { region: v })} />
                    <CampoNumero etiqueta="Exámenes por semana" valor={p.examenesSemana} onCambio={(v) => setP(p.id, { examenesSemana: v })} />
                    <CampoNumero etiqueta="Fracción con contraste" unidad="0 a 1" valor={p.fraccionContraste} onCambio={(v) => setP(p.id, { fraccionContraste: v })} />
                    {tc.metodo === "dlp" ? (
                      <CampoNumero etiqueta="DLP por examen" unidad="mGy·cm" valor={p.dlpMGyCm} onCambio={(v) => setP(p.id, { dlpMGyCm: v })} />
                    ) : (
                      <>
                        <CampoNumero etiqueta="CTDI₁₀₀ centro" unidad="mGy" valor={p.ctdiCentroMGy} onCambio={(v) => setP(p.id, { ctdiCentroMGy: v })} />
                        <CampoNumero etiqueta="CTDI₁₀₀ periferia" unidad="mGy" valor={p.ctdiPerifMGy} onCambio={(v) => setP(p.id, { ctdiPerifMGy: v })} />
                        <CampoNumero etiqueta="Pitch" valor={p.pitch} onCambio={(v) => setP(p.id, { pitch: v })} />
                        <CampoNumero etiqueta="Longitud explorada L" unidad="cm" valor={p.longitudCm} onCambio={(v) => setP(p.id, { longitudCm: v })} />
                      </>
                    )}
                    <div className="flex items-end justify-end">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setTc({ protocolos: tc.protocolos.filter((x) => x.id !== p.id) })}>Quitar</Button>
                    </div>
                  </div>
                  {r && r.k1PorExamen !== null && (
                    <div className="mt-2 font-mono text-xs text-muted-foreground">
                      {tc.metodo === "ctdi" && `CTDI_w = ${fmt(r.ctdiW)} mGy · CTDI_vol = ${fmt(r.ctdiVol)} mGy · `}DLP = {fmt(r.dlp, 0)} mGy·cm · K¹_sec = {fmt(r.k1PorExamen, 4)} mGy/examen a 1 m
                      {r.k1Semana !== null && ` · ${fmt(r.k1Semana, 3)} mGy·m²/semana`}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setTc({ protocolos: [...tc.protocolos, protocoloTcVacio("Nuevo protocolo", "cuerpo", tc.metodo === "dlp" ? 550 : null)] })}>+ Agregar protocolo</Button>
              {tc.metodo === "dlp" && (
                <span className="self-center text-xs text-muted-foreground">
                  DLP típicos de NCRP 147: {DLP_TIPICO_TC.map((x) => `${x.nombre.toLowerCase()} ${x.dlp}`).join(", ")} mGy·cm. Use los de su equipo si los tiene.
                </span>
              )}
            </div>
          </div>
          {carga?.k1SemanaMGy != null ? (
            <Resultado estado="ok">
              <b>Kerma disperso semanal a 1 m = {fmt(carga.k1SemanaMGy, 2)} mGy·m²/semana</b> ({fmt(carga.examenesSemana)} exámenes/semana)
            </Resultado>
          ) : (
            <Resultado estado="info">Complete al menos un protocolo con exámenes por semana y {tc.metodo === "dlp" ? "DLP" : "CTDI₁₀₀, pitch y longitud"}.</Resultado>
          )}
        </>
      ) : (
        <>
          <Formula>K_sec(barrera) = valor del mapa × (mAs sitio / mAs referencia) × rotaciones por examen × N × (1 + f_contraste)</Formula>
          <p className="text-sm">
            Copie del mapa de isodosis del fabricante el kerma disperso por rotación a distintas distancias del isocentro, con la técnica de referencia del mapa.
            Puede subir el PDF para que el sistema lea los valores, o ingresarlos a mano. En el paso 4 puede ingresar el valor leído en la posición exacta de cada barrera; si no lo hace, cada punto del mapa se lleva a la distancia de la barrera con el inverso del cuadrado y se usa el valor más alto.
          </p>
          <LectorIsodosisPdf tc={tc} onAplicar={(c) => setIso(c)} />
          {tc.isodosis.fuente && (
            <Resultado estado="info">
              Puntos leídos de «{tc.isodosis.fuente.archivo}» el {tc.isodosis.fuente.fecha}
              {tc.isodosis.fuente.equipo ? ` (${tc.isodosis.fuente.equipo})` : ""}
              {tc.isodosis.fuente.unidadOriginal ? ` · unidad original: ${tc.isodosis.fuente.unidadOriginal}` : ""}
              {tc.isodosis.fuente.baseValor ? `, ${tc.isodosis.fuente.baseValor}` : ""}
              {tc.isodosis.fuente.kvpReferencia ? ` · ${tc.isodosis.fuente.kvpReferencia} kV` : ""}.
              {" "}Si los edita, la tabla de abajo es la que manda.
            </Resultado>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoNumero etiqueta="mA·s por rotación del mapa (referencia)" valor={tc.isodosis.mAsReferencia} onCambio={(v) => setIso({ mAsReferencia: v })} />
            <CampoNumero etiqueta="mA·s por rotación de su protocolo" valor={tc.isodosis.mAsSitio} onCambio={(v) => setIso({ mAsSitio: v })} />
            <CampoNumero etiqueta="Rotaciones por examen" valor={tc.isodosis.rotacionesPorExamen} onCambio={(v) => setIso({ rotacionesPorExamen: v })} ayuda="Ej. longitud / (colimación × pitch)." />
            <CampoNumero etiqueta="Exámenes por semana (N)" valor={tc.isodosis.examenesSemana} onCambio={(v) => setIso({ examenesSemana: v })} />
            <CampoNumero etiqueta="Fracción con contraste" unidad="0 a 1" valor={tc.isodosis.fraccionContraste} onCambio={(v) => setIso({ fraccionContraste: v })} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full max-w-lg text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2">Distancia al isocentro (m)</th>
                  <th className="py-2 pr-2">Kerma del mapa (µGy/rotación)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tc.isodosis.puntos.map((pt) => (
                  <tr key={pt.id} className="border-b border-border">
                    <td className="py-1 pr-2"><CampoNumero etiqueta="" valor={pt.distanciaM} onCambio={(v) => setIso({ puntos: tc.isodosis.puntos.map((x) => (x.id === pt.id ? { ...x, distanciaM: v } : x)) })} /></td>
                    <td className="py-1 pr-2"><CampoNumero etiqueta="" valor={pt.kermaUGy} onCambio={(v) => setIso({ puntos: tc.isodosis.puntos.map((x) => (x.id === pt.id ? { ...x, kermaUGy: v } : x)) })} /></td>
                    <td className="py-1 text-right"><Button type="button" variant="ghost" size="sm" onClick={() => setIso({ puntos: tc.isodosis.puntos.filter((x) => x.id !== pt.id) })}>Quitar</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <Button type="button" variant="outline" onClick={() => setIso({ puntos: [...tc.isodosis.puntos, { id: nuevoId("i"), distanciaM: null, kermaUGy: null }] })}>+ Agregar punto</Button>
            <label className="block min-w-[260px] flex-1 text-sm">
              <span className="mb-1 block text-xs text-muted-foreground">O pegue varias filas «distancia; kerma» (desde Excel o el PDF del fabricante)</span>
              <textarea className="min-h-[60px] w-full rounded-md border border-input bg-background p-2 font-mono text-xs" value={pegado} onChange={(e) => setPegado(e.target.value)} placeholder={"1; 12\n2; 3,1\n3; 1,4"} />
            </label>
            <Button type="button" variant="ghost" onClick={importar} disabled={!pegado.trim()}>Agregar filas pegadas</Button>
          </div>
          {carga?.factorIsodosisSemana ? (
            <Resultado estado="ok">Factor de escala semanal = <b>{fmt(carga.factorIsodosisSemana, 1)}</b> (µGy/semana por cada µGy/rotación del mapa).</Resultado>
          ) : (
            <Resultado estado="info">Complete los mA·s, las rotaciones por examen y los exámenes por semana.</Resultado>
          )}
        </>
      )}
      <Nota>
        La transmisión se calcula con los ajustes de radiación secundaria de NCRP 147 (Tabla C.1) a {KVP_TABLA_TC[tc.kvp]} kVp, el valor tabulado inmediatamente
        superior a {tc.kvp} kVp, lo que es conservador.
      </Nota>
    </>
  );
}

function CargaBraqui({ diseno, actualizar, resultado }: PasoSalaProps) {
  const q = diseno.braqui;
  const set = (c: Partial<DisenoSala["braqui"]>) => actualizar((d) => ({ ...d, braqui: { ...d.braqui, ...c } }));
  const c = resultado.cargaBraqui;
  const hdr = q.tipo === "hdr";
  return (
    <>
      <p className="text-sm">
        En braquiterapia la fuente emite en todas direcciones, así que <b>todas las barreras son primarias</b> (U = 1). La carga semanal se calcula con la tasa
        de kerma en aire de referencia (RAKR) de la fuente, su actividad y el tiempo total que está expuesta en la semana.
        {hdr
          ? " En alta tasa la fuente sale del equipo solo durante el tratamiento, por unos minutos."
          : " En baja tasa las fuentes permanecen en el paciente horas o días: el tiempo semanal puede acercarse a 168 h."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelect<TipoBraqui> etiqueta="Tipo de tratamiento" valor={q.tipo} opciones={(Object.keys(TIPOS_BRAQUI) as TipoBraqui[]).map((k) => ({ valor: k, etiqueta: TIPOS_BRAQUI[k] }))} onCambio={(v) => set({ tipo: v })} />
        <CampoSelect<NuclidoBraqui>
          etiqueta="Fuente"
          valor={q.nuclido}
          opciones={NUCLIDOS_BRAQUI.map((n) => ({ valor: n, etiqueta: `${n === "Co-60" ? "Cobalto-60" : "Iridio-192"} · RAKR ${fmt(rakrBraqui(n), 3)} µGy·m²/(MBq·h)` }))}
          onCambio={(v) => set({ nuclido: v })}
        />
        <CampoNumero etiqueta="Actividad de las fuentes por tratamiento (A)" unidad="GBq" valor={q.actividadGBq} onCambio={(v) => set({ actividadGBq: v })} ayuda={hdr ? "Ej. Ir-192 HDR: 370 GBq (10 Ci) al cambio de fuente." : "Suma de las fuentes implantadas en un paciente."} />
        <CampoNumero etiqueta="Actividad máxima expuesta a la vez" unidad="GBq" valor={q.actividadMaxGBq} onCambio={(v) => set({ actividadMaxGBq: v })} ayuda="Para el criterio de tasa instantánea. Vacío = la misma actividad A." />
        <CampoNumero etiqueta="Tiempo con la fuente expuesta por tratamiento (t)" unidad="h" valor={q.tiempoTratamientoH} onCambio={(v) => set({ tiempoTratamientoH: v })} ayuda={hdr ? "Ej. 10 min = 0,167 h." : "Ej. 48 h por implante."} />
        <CampoNumero etiqueta="Tratamientos por semana (n)" valor={q.tratamientosSemana} onCambio={(v) => set({ tratamientosSemana: v })} />
      </div>
      <Formula>W = RAKR × A × t × n · D₀ = RAKR × A_máx</Formula>
      {c ? (
        <>
          <Resultado estado="ok">
            <b>W = {fmt(c.wUGyM2Semana, 0)} µGy·m²/semana</b> · <b>D₀ = {fmt(c.d0UGyM2H, 0)} µGy·m²/h</b> · fuente expuesta {fmt(c.horasSemana, 1)} h/semana
          </Resultado>
          {c.horasSemana > 168 && <Resultado estado="alerta">El tiempo expuesto supera las 168 horas de una semana: revise t y n.</Resultado>}
        </>
      ) : (
        <Resultado estado="info">Complete actividad, tiempo por tratamiento y tratamientos por semana.</Resultado>
      )}
      <Nota>
        RAKR de IAEA SRS 47 Tabla 20 (Co-60 {fmt(rakrBraqui("Co-60"), 3)}; Ir-192 {fmt(rakrBraqui("Ir-192"), 3)} µGy·m²/(MBq·h)). La sala de alta tasa también debe
        tener enclavamiento de puerta, monitor de radiación con alarma, contenedor de emergencia y botón de retracción de la fuente.
      </Nota>
    </>
  );
}

function CargaMn(props: PasoSalaProps) {
  return esI131(props.diseno.mn.tipoSala) ? <CargaI131 {...props} /> : <CargaPet {...props} />;
}

function SelectorTipoMn({ diseno, actualizar }: PasoSalaProps) {
  return (
    <CampoSelect<TipoSalaMn>
      etiqueta="Tipo de sala"
      valor={diseno.mn.tipoSala}
      opciones={(Object.keys(TIPOS_SALA_MN) as TipoSalaMn[]).map((k) => ({ valor: k, etiqueta: TIPOS_SALA_MN[k] }))}
      onCambio={(v) =>
        actualizar((d) => ({
          ...d,
          mn: { ...d.mn, tipoSala: v },
          // El material por defecto de I-131 y PET es plomo; no se cambia lo ya elegido.
        }))
      }
    />
  );
}

function CargaI131(props: PasoSalaProps) {
  const { diseno, actualizar, resultado } = props;
  const m = diseno.mn;
  const setMn = (c: Partial<DisenoSala["mn"]>) => actualizar((d) => ({ ...d, mn: { ...d.mn, ...c } }));
  const c = resultado.cargaMn;
  const lab = m.tipoSala === "lab_i131";
  const mbq = m.actividadMCi && m.actividadMCi > 0 ? m.actividadMCi * I131.mBqPorMCi : null;
  return (
    <>
      <p className="text-sm">
        {lab
          ? "En el laboratorio de I-131 la fuente es el vial o la jeringa que se manipula al fraccionar y preparar las dosis. Se trata como una fuente puntual: la dosis semanal depende de la actividad manipulada, de cuántas veces por semana se hace y de cuánto dura cada operación."
          : "En la sala de desechos la fuente es el contenedor con los residuos de I-131 (material contaminado, viales, ropa). Se trata como una fuente puntual que permanece almacenada durante la semana; su semivida de 8 días hace que el inventario decaiga poco en una semana."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectorTipoMn {...props} />
        <CampoNumero
          etiqueta={lab ? "Actividad manipulada por operación (A)" : "Actividad almacenada (A)"}
          unidad="mCi"
          valor={m.actividadMCi}
          onCambio={(v) => setMn({ actividadMCi: v })}
          ayuda={mbq !== null ? `= ${fmt(mbq, 0)} MBq (1 mCi = 37 MBq)` : lab ? "Ej. 150 mCi para una dosis de terapia." : "Actividad máxima esperada en el contenedor."}
        />
        {lab ? (
          <>
            <CampoNumero etiqueta="Operaciones por semana (N)" valor={m.operacionesSemana} onCambio={(v) => setMn({ operacionesSemana: v })} ayuda="Fraccionamientos, preparaciones o controles de actividad." />
            <CampoNumero etiqueta="Duración de cada operación (t)" unidad="min" valor={m.tiempoOperacionMin} onCambio={(v) => setMn({ tiempoOperacionMin: v })} ayuda="Tiempo con la fuente fuera de su contenedor blindado." />
          </>
        ) : (
          <>
            <CampoNumero etiqueta="Horas almacenada por semana (t)" unidad="h" valor={m.horasSemana} onCambio={(v) => setMn({ horasSemana: v })} ayuda="168 h = la actividad está toda la semana." />
            <div className="self-end pb-2">
              <Casilla etiqueta="Considerar el decaimiento durante la semana (no se agregan desechos nuevos)" valor={m.decaimientoDesechos} onCambio={(v) => setMn({ decaimientoDesechos: v })} />
            </div>
          </>
        )}
      </div>
      <Formula>Ḋ(1 m) = Γ × A = 0,071 µSv·m²/(MBq·h) × A[mCi] × 37</Formula>
      {lab ? (
        <Formula>D(d) = Ḋ(1 m) × N × t / d²</Formula>
      ) : (
        <>
          <Formula>D(d) = Ḋ(1 m) × t × R_t / d²</Formula>
          {m.decaimientoDesechos && <Formula>R_t = 1,443 × (T½ / t) × (1 − e^(−0,693 × t / T½)), T½ = 8,02 d</Formula>}
        </>
      )}
      {c ? (
        <Resultado estado="ok">
          Tasa a 1 m sin blindaje {fmt(c.tasaUSvM2H ?? 0, 1)} µSv/h · tiempo semanal {fmt(c.tiempoH, 2)} h{!lab && m.decaimientoDesechos ? ` · R_t = ${fmt(c.rt, 3)}` : ""} ·{" "}
          <b>D × d² = {fmt(c.fuenteSemanal, 0)} µSv·m²/semana</b>
          <div className="mt-1 font-mono text-xs">{c.detalle}</div>
        </Resultado>
      ) : (
        <Resultado estado="info">{lab ? "Complete actividad, operaciones por semana y duración." : "Complete la actividad almacenada."}</Resultado>
      )}
      <Nota>
        Γ = 0,071 µSv·m²/(MBq·h) es la constante de tasa de dosis H*(10) del I-131 como fuente puntual sin autoabsorción (INRS, ficha ED 4300), un valor
        conservador para viales, jeringas y contenedores. Las distancias del paso 2 se miden desde la fuente ({lab ? "punto de trabajo en la campana o mesa" : "contenedor de desechos"}) hasta 0,3 m más allá de cada barrera.
      </Nota>
    </>
  );
}

function CargaPet({ diseno, actualizar, resultado }: PasoSalaProps) {
  const m = diseno.mn;
  const setMn = (c: Partial<DisenoSala["mn"]>) => actualizar((d) => ({ ...d, mn: { ...d.mn, ...c } }));
  const c = resultado.cargaMn;
  const imagen = m.tipoSala === "imagen";
  return (
    <>
      <p className="text-sm">
        En PET la fuente de radiación es el <b>paciente inyectado</b>: emite fotones de 511 keV, mucho más penetrantes que los rayos X. AAPM TG-108 calcula
        la dosis semanal a partir de la actividad administrada, el tiempo que el paciente permanece en la sala y el decaimiento del radionúclido durante ese tiempo.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectorTipoMn diseno={diseno} actualizar={actualizar} resultado={resultado} />
        <CampoSelect etiqueta="Radionúclido" valor={m.nuclido} opciones={RADIONUCLIDOS_PET.map((x) => ({ valor: x.nuclido, etiqueta: `${x.nuclido} (T½ ${fmt(x.semividaMin, 1)} min)` }))} onCambio={(v) => setMn({ nuclido: v })} />
        <CampoNumero etiqueta="Actividad administrada por paciente (A₀)" unidad="MBq" valor={m.actividadMBq} onCambio={(v) => setMn({ actividadMBq: v })} ayuda="Ej. 370 a 555 MBq de FDG." />
        <CampoNumero etiqueta="Pacientes por semana (N)" valor={m.pacientesSemana} onCambio={(v) => setMn({ pacientesSemana: v })} />
        <CampoNumero etiqueta="Tiempo de captación (t_U)" unidad="min" valor={m.tiempoCaptacionMin} onCambio={(v) => setMn({ tiempoCaptacionMin: v })} ayuda="Tiempo entre la inyección y el inicio del estudio." />
        {imagen && <CampoNumero etiqueta="Duración del estudio (t_I)" unidad="min" valor={m.tiempoImagenMin} onCambio={(v) => setMn({ tiempoImagenMin: v })} />}
      </div>
      {imagen ? (
        <>
          <Formula>D(d) = 0,092 × N × A₀ × 0,85 × F_U × t_I × R_t / d²</Formula>
          <Formula>F_U = e^(−0,693 × t_U / T½) · R_t = 1,443 × (T½ / t_I) × (1 − e^(−0,693 × t_I / T½))</Formula>
        </>
      ) : (
        <>
          <Formula>D(d) = 0,092 × N × A₀ × t_U × R_t / d²</Formula>
          <Formula>R_t = 1,443 × (T½ / t_U) × (1 − e^(−0,693 × t_U / T½))</Formula>
        </>
      )}
      {c ? (
        <Resultado estado="ok">
          Constante del paciente {fmt(c.constantePaciente, 3)} µSv·m²/(MBq·h) · R_t = {fmt(c.rt, 3)}{imagen ? ` · F_U = ${fmt(c.fu, 3)}` : ""} ·{" "}
          <b>D × d² = {fmt(c.fuenteSemanal, 0)} µSv·m²/semana</b>
          <div className="mt-1 font-mono text-xs">{c.detalle}</div>
        </Resultado>
      ) : (
        <Resultado estado="info">Complete actividad, pacientes y tiempos para calcular la dosis semanal.</Resultado>
      )}
      <Nota>
        0,092 µSv·m²/(MBq·h) es la tasa de dosis a 1 m de un paciente con F-18, ya corregida por la autoabsorción del cuerpo (TG-108). En la sala del
        tomógrafo, 0,85 corresponde al vaciado vesical previo al estudio y F_U al decaimiento durante la captación.
      </Nota>
    </>
  );
}

// ============================================================================
// PASO 2 - COLINDANCIAS
// ============================================================================

export function PasoSalaColindancias({ diseno, actualizar }: PasoSalaProps) {
  const rx = diseno.modalidad === "rx";
  const crearTodas = () =>
    actualizar((d) => {
      const existentes = new Set(d.barreras.map((b) => b.ubicacion));
      const nuevas = UBICACIONES.filter((u) => !existentes.has(u.valor)).map((u) => barreraSalaVacia(d.modalidad, u.valor));
      return { ...d, barreras: [...d.barreras, ...nuevas] };
    });
  const agregar = () => actualizar((d) => ({ ...d, barreras: [...d.barreras, { ...barreraSalaVacia(d.modalidad, "norte"), nombre: "Nueva barrera" }] }));
  const quitar = (id: string) => actualizar((d) => ({ ...d, barreras: d.barreras.filter((b) => b.id !== id) }));
  const incompletas = diseno.barreras.filter((b) => !b.factorT || !b.recinto.trim() || !b.distanciaM).length;

  return (
    <div className="space-y-4">
      <QueHacer>Cree las barreras de la sala y, para cada una, indique qué hay al otro lado, el tipo de zona, el factor de ocupación T y la distancia desde la fuente.</QueHacer>
      <p className="text-sm">
        La distancia d se mide desde {rx ? (diseno.rx.tipoSala === "tc" ? "el isocentro del tomógrafo" : "el tubo de rayos X (o el paciente, para la radiación dispersa)") : diseno.modalidad === "mn" ? (esI131(diseno.mn.tipoSala) ? (diseno.mn.tipoSala === "lab_i131" ? "el punto de trabajo con I-131 (campana o mesa)" : "el contenedor de desechos de I-131") : "el paciente inyectado") : "la posición de tratamiento de la fuente"} hasta el punto protegido,
        a <b>0,3 m más allá de la barrera</b>. Para el piso use un punto a 0,5 m sobre el piso inferior; para el techo, a 1,7 m sobre el piso superior.
        {rx
          ? ` Objetivos P de NCRP 147: ${fmt(P_RX_MGY_SEMANA.controlada)} mGy/semana (controlada) y ${fmt(P_RX_MGY_SEMANA.no_controlada)} mGy/semana (no controlada), en kerma en aire.`
          : ` Objetivos P: ${P_MN_USV_SEMANA.controlada} µSv/semana (controlada) y ${P_MN_USV_SEMANA.no_controlada} µSv/semana (no controlada).`}
        {diseno.modalidad === "braqui" &&
          ` Además, SRS 47 limita la tasa de dosis instantánea a ${fmt(IDR_BRAQUI_USV_H.controlada)} µSv/h (controlada) y ${fmt(IDR_BRAQUI_USV_H.no_controlada)} µSv/h (no controlada). La puerta se evalúa como una barrera más, con la distancia desde la fuente.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={crearTodas}>Crear las 6 barreras</Button>
        <Button type="button" variant="ghost" onClick={agregar}>+ Agregar barrera</Button>
      </div>
      {diseno.barreras.length === 0 ? (
        <Resultado estado="alerta">Aún no hay barreras. Use «Crear las 6 barreras» para partir.</Resultado>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2">Barrera</th>
                <th className="py-2 pr-2">Recinto al otro lado</th>
                <th className="py-2 pr-2">Zona / P</th>
                <th className="py-2 pr-2">Factor T</th>
                <th className="py-2 pr-2">Distancia d (m)</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {diseno.barreras.map((b) => (
                <tr key={b.id} className="border-b border-border align-top">
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.ubicacion} opciones={UBICACIONES} onCambio={(v) => actualizarBarrera(actualizar, b.id, { ubicacion: v, nombre: etiquetaUbicacionSala(v) })} />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                      value={b.recinto}
                      placeholder="Ej. pasillo, sala de espera"
                      onChange={(e) => actualizarBarrera(actualizar, b.id, { recinto: e.target.value })}
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.zona} opciones={zonasDe(diseno)} onCambio={(v) => actualizarBarrera(actualizar, b.id, { zona: v })} />
                  </td>
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.factorT} opciones={OPCIONES_FACTOR_T} onCambio={(v) => actualizarBarrera(actualizar, b.id, { factorT: v })} />
                  </td>
                  <td className="w-28 py-2 pr-2">
                    <CampoNumero etiqueta="" valor={b.distanciaM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaM: v })} />
                  </td>
                  <td className="py-2 text-right">
                    <Button type="button" variant="ghost" size="sm" onClick={() => quitar(b.id)} aria-label={`Quitar ${b.nombre}`}>Quitar</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {diseno.barreras.length > 0 &&
        (incompletas > 0 ? (
          <Resultado estado="alerta">{incompletas} barrera(s) sin recinto, factor T o distancia.</Resultado>
        ) : (
          <Resultado estado="ok">Todas las barreras tienen recinto, zona, factor T y distancia.</Resultado>
        ))}
      <Nota>Si la sala está sobre el terreno, elimine el piso de la lista. Puertas y ventanas de observación se evalúan como barreras propias (agregue una barrera y nómbrela).</Nota>
    </div>
  );
}

// ============================================================================
// PASO 3 - RX: HAZ PRIMARIO · MN: DOSIS SIN BLINDAJE
// ============================================================================

export function PasoSalaPrimaria(props: PasoSalaProps) {
  if (props.diseno.modalidad === "braqui") return <TransmisionBraqui {...props} />;
  return props.diseno.modalidad === "rx" ? <PrimariaRx {...props} /> : <DosisMn {...props} />;
}

function PrimariaRx({ diseno, actualizar, resultado }: PasoSalaProps) {
  const tipo = TIPOS_SALA_RX[diseno.rx.tipoSala];
  if (tipo.primarias.length === 0) {
    return (
      <div className="space-y-4">
        <QueHacer>No hay nada que ingresar en este paso: continúe con las barreras secundarias.</QueHacer>
        <Resultado estado="info">
          En {tipo.etiqueta.toLowerCase()} el haz primario queda completamente interceptado por {diseno.rx.tipoSala === "tc" ? "el gantry y los detectores" : "el receptor de imagen"}, por lo que ninguna barrera de la
          sala recibe haz directo. Todas las barreras se calculan para radiación secundaria ({diseno.rx.tipoSala === "tc" ? "dispersión del paciente, que ya incluye la fuga" : "fuga del tubo y dispersión del paciente"}).
        </Resultado>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <QueHacer>Marque las barreras hacia las que se dirige el haz (por ejemplo, el muro del bucky de tórax o el piso bajo la mesa) e ingrese el factor de uso U.</QueHacer>
      <Formula>K_P = K¹_P × N × U / d_P² · B_P = (P / T) / K_P</Formula>
      <Formula>x = [1 / (α γ)] × ln[(B^(−γ) + β/α) / (1 + β/α)] − x_pre</Formula>
      <p className="text-sm">
        Valores típicos de U (NCRP 147): piso de la sala {fmt(0.89)}, muro del bucky de tórax 1 (con N = pacientes de tórax), muro para proyecciones
        laterales en mesa {fmt(0.09)}. El <b>preblindaje</b> descuenta la atenuación que ya ofrecen la mesa, la grilla, el chasis y el soporte del receptor:
        {" "}{fmt(0.85)} mm de plomo o 72 mm de hormigón si el haz atraviesa el bucky, {fmt(0.3)} mm de plomo o 30 mm de hormigón para proyecciones laterales sin bucky.
      </p>
      {diseno.barreras.length === 0 && <Resultado estado="alerta">Primero cree las barreras en el paso 2.</Resultado>}
      <div className="space-y-3">
        {diseno.barreras.map((b) => {
          const r = resultado.barreras.find((x) => x.barrera.id === b.id)?.rx;
          return (
            <div key={b.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{b.nombre} <span className="text-xs font-normal text-muted-foreground">· {b.recinto || "sin recinto"}</span></div>
                <Casilla
                  etiqueta="Recibe haz primario"
                  valor={b.primaria}
                  onCambio={(v) => {
                    const haz = b.haz ?? tipo.primarias[0]?.valor ?? null;
                    actualizarBarrera(actualizar, b.id, {
                      primaria: v,
                      haz,
                      factorU: b.factorU ?? (b.ubicacion === "piso" ? 0.89 : 1),
                      preblindaje: v && b.preblindaje === "ninguno" && haz && haz !== "Tubo de Rx (sala R&F)" ? "bucky" : b.preblindaje,
                    });
                  }}
                />
              </div>
              {b.primaria && (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <CampoSelect etiqueta="Haz que la alcanza" valor={b.haz} opciones={tipo.primarias} onCambio={(v) => actualizarBarrera(actualizar, b.id, { haz: v })} />
                    <CampoNumero etiqueta="Factor de uso U" unidad="0 a 1" valor={b.factorU} onCambio={(v) => actualizarBarrera(actualizar, b.id, { factorU: v })} />
                    <CampoNumero etiqueta="Pacientes/semana con este haz" valor={b.pacientesHaz} onCambio={(v) => actualizarBarrera(actualizar, b.id, { pacientesHaz: v })} ayuda="Vacío = todos los pacientes (N)." />
                    <CampoNumero etiqueta="Distancia del foco d_P" unidad="m" valor={b.distanciaPrimariaM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaPrimariaM: v })} ayuda="Vacío = misma distancia del paso 2." />
                    <CampoSelect
                      etiqueta="Preblindaje del receptor"
                      valor={b.preblindaje}
                      opciones={[
                        { valor: "ninguno", etiqueta: "Ninguno" },
                        { valor: "bucky", etiqueta: "Bucky (mesa o mural)" },
                        { valor: "lateral", etiqueta: "Proyección lateral sin bucky" },
                      ]}
                      onCambio={(v) => actualizarBarrera(actualizar, b.id, { preblindaje: v })}
                    />
                    <CampoSelect etiqueta="Material" valor={b.material} opciones={MATERIALES_RX} onCambio={(v) => actualizarBarrera(actualizar, b.id, { material: v })} />
                  </div>
                  {r?.primaria ? (
                    <Resultado estado="ok">
                      K_P = {fmt(r.primaria.k1)} × {fmt(r.primaria.n)} × {fmt(b.factorU, 3)} / {fmt(r.primaria.d)}² = <b>{fmt(r.primaria.kermaSinBlindajeMGy, 3)} mGy/sem</b> ·
                      B_P = ({fmt(r.pMGy)} / {fmt(b.factorT, 3)}) / {fmt(r.primaria.kermaSinBlindajeMGy, 3)} = <b>{fmt(r.primaria.b, 3)}</b> ·
                      espesor = <b>{fmt(r.primaria.espesorMm, 2)} mm de {etiquetaMaterial(b.material).toLowerCase()}</b>
                      {r.primaria.preblindajeMm > 0 && ` (ya descontado el preblindaje de ${fmt(r.primaria.preblindajeMm)} mm)`}
                    </Resultado>
                  ) : (
                    <Resultado estado={r?.aviso ? "alerta" : "info"}>{r?.aviso || "Complete N (paso 1), T y distancia (paso 2) y el factor U."}</Resultado>
                  )}
                  {r?.aviso && r.primaria && <Resultado estado="alerta">{r.aviso}</Resultado>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TransmisionBraqui({ diseno, actualizar, resultado }: PasoSalaProps) {
  return (
    <div className="space-y-4">
      <QueHacer>Revise para cada barrera la transmisión que exige el límite semanal y la que exige la tasa instantánea. Manda la más exigente (la menor).</QueHacer>
      <Formula>B_sem = P × d² / (W × T) · B_IDR = IDR × d² / D₀ · B = mín(B_sem, B_IDR)</Formula>
      <p className="text-sm">
        El criterio semanal considera cuánto tiempo está expuesta la fuente y la ocupación del recinto. El criterio instantáneo protege a quien pasa justo
        mientras la fuente está afuera, por eso no usa T. Si su normativa fija una restricción de dosis menor (por ejemplo 0,3 mSv/año para público ≈ 6 µSv/semana),
        ingrésela como P propio.
      </p>
      {!resultado.cargaBraqui && <Resultado estado="info">Complete el paso 1 para calcular.</Resultado>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pr-2">Barrera</th>
              <th className="py-2 pr-2">P propio (µSv/sem)</th>
              <th className="py-2 pr-2">Dosis semanal sin blindaje × T (µSv)</th>
              <th className="py-2 pr-2">B semanal</th>
              <th className="py-2 pr-2">IDR sin blindaje (µSv/h)</th>
              <th className="py-2 pr-2">B instantánea</th>
              <th className="py-2">B que manda</th>
            </tr>
          </thead>
          <tbody>
            {resultado.barreras.map(({ barrera: b, braqui: r }) => (
              <tr key={b.id} className="border-b border-border">
                <td className="py-2 pr-2">{b.nombre} <span className="text-xs text-muted-foreground">· {b.recinto || "—"}</span></td>
                <td className="w-28 py-2 pr-2"><CampoNumero etiqueta="" valor={b.pPersonalizado} onCambio={(v) => actualizarBarrera(actualizar, b.id, { pPersonalizado: v })} /></td>
                <td className="py-2 pr-2">{r ? fmt(r.dosisSemanaSinBlindaje, 1) : "—"}</td>
                <td className="py-2 pr-2">{r ? fmt(r.bSemanal, 3) : "—"}</td>
                <td className="py-2 pr-2">{r ? fmt(r.idrSinBlindaje, 1) : "—"}</td>
                <td className="py-2 pr-2">{r ? fmt(r.bIdr, 3) : "—"}</td>
                <td className="py-2 font-medium">{r ? `${fmt(r.b, 3)} (${r.criterio === "semanal" ? "semanal" : "instantánea"})` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Nota>P propio vacío = {P_MN_USV_SEMANA.controlada} µSv/semana en zona controlada y {P_MN_USV_SEMANA.no_controlada} µSv/semana en zona no controlada.</Nota>
    </div>
  );
}

function DosisMn({ diseno, resultado }: PasoSalaProps) {
  const c = resultado.cargaMn;
  return (
    <div className="space-y-4">
      <QueHacer>Revise la dosis semanal que llegaría a cada recinto si no hubiera blindaje y la transmisión B que debe lograr cada barrera.</QueHacer>
      <Formula>D(d) = (D × d²) / d² · B = P / (T × D(d))</Formula>
      <p className="text-sm">
        Si B es mayor o igual a 1, la distancia y la ocupación bastan y esa barrera no necesita blindaje adicional. La dosis cae con el cuadrado de la
        distancia, por lo que ubicar la fuente lejos de los muros críticos reduce mucho el blindaje.
      </p>
      {!c && <Resultado estado="info">Complete el paso 1 para calcular la dosis.</Resultado>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pr-2">Barrera</th>
              <th className="py-2 pr-2">d (m)</th>
              <th className="py-2 pr-2">T</th>
              <th className="py-2 pr-2">Dosis sin blindaje (µSv/sem)</th>
              <th className="py-2 pr-2">P (µSv/sem)</th>
              <th className="py-2 pr-2">B requerida</th>
              <th className="py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {resultado.barreras.map(({ barrera: b, mn }) => (
              <tr key={b.id} className="border-b border-border">
                <td className="py-2 pr-2">{b.nombre} <span className="text-xs text-muted-foreground">· {b.recinto || "—"}</span></td>
                <td className="py-2 pr-2">{fmt(b.distanciaM)}</td>
                <td className="py-2 pr-2">{fmt(b.factorT, 3)}</td>
                <td className="py-2 pr-2">{mn ? fmt(mn.dosisSinBlindajeUSv, 1) : "—"}</td>
                <td className="py-2 pr-2">{mn ? mn.pUSv : "—"}</td>
                <td className="py-2 pr-2 font-medium">{mn ? fmt(mn.b, 3) : "—"}</td>
                <td className="py-2">{!mn ? "Pendiente" : mn.b >= 1 ? "✓ No requiere blindaje" : "Requiere blindaje"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// PASO 4 - ESPESORES (SECUNDARIA RX / 511 keV MN)
// ============================================================================

export function PasoSalaEspesores(props: PasoSalaProps) {
  if (props.diseno.modalidad === "braqui") return <EspesoresBraqui {...props} />;
  return props.diseno.modalidad === "rx" ? <SecundariaRx {...props} /> : <EspesoresMn {...props} />;
}

function SecundariaRx({ diseno, actualizar, resultado }: PasoSalaProps) {
  const esTc = diseno.rx.tipoSala === "tc";
  const iso = esTc && diseno.rx.tc.metodo === "isodosis";
  return (
    <div className="space-y-4">
      <QueHacer>
        {esTc
          ? `Para cada barrera elija el material${iso ? " y, si lo tiene, ingrese el valor del mapa de isodosis en esa posición" : ""}. El sistema calcula el kerma disperso semanal y el espesor necesario.`
          : "Para cada barrera elija el material y la geometría de dispersión. El sistema calcula el espesor para la radiación secundaria y toma el mayor entre primario y secundario."}
      </QueHacer>
      <Formula>{iso ? "K_sec = valor del mapa en la barrera × factor semanal · B_sec = (P / T) / K_sec" : esTc ? "K_sec = K¹_sec semanal / d² · B_sec = (P / T) / K_sec" : "K_sec = K¹_sec × N / d² · B_sec = (P / T) / K_sec · espesor final = máx(primario, secundario)"}</Formula>
      {esTc ? (
        <p className="text-sm">En tomografía la geometría de dispersión ya está incluida en κ (o en el mapa de isodosis), por lo que solo se elige el material.</p>
      ) : (
      <p className="text-sm">
        La radiación secundaria es la <b>fuga del tubo</b> más la <b>dispersión del paciente</b>, y llega a todas las barreras. Use «lateral» para muros a
        los costados del paciente (dispersión a 90°) y «frontal/trasera» cuando el muro queda en la dirección del haz o detrás del tubo (dispersión a 135°, más conservador).
      </p>
      )}
      {diseno.barreras.length === 0 && <Resultado estado="alerta">Primero cree las barreras en el paso 2.</Resultado>}
      <div className="space-y-3">
        {diseno.barreras.map((b) => {
          const r = resultado.barreras.find((x) => x.barrera.id === b.id)?.rx;
          return (
            <div key={b.id} className="rounded-lg border border-border p-4">
              <div className="font-medium">{b.nombre} <span className="text-xs font-normal text-muted-foreground">· {b.recinto || "sin recinto"}{b.primaria ? " · también primaria" : ""}</span></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {iso && (
                  <CampoNumero
                    etiqueta="Valor del mapa en esta barrera"
                    unidad="µGy/rot"
                    valor={b.isodosisUGy}
                    onCambio={(v) => actualizarBarrera(actualizar, b.id, { isodosisUGy: v })}
                    ayuda="Vacío = punto del mapa más cercano, corregido por distancia."
                  />
                )}
                {!esTc && <CampoSelect
                  etiqueta="Geometría de dispersión"
                  valor={b.geometria}
                  opciones={[
                    { valor: "lateral", etiqueta: "Lateral (90°)" },
                    { valor: "frontal", etiqueta: "Frontal / trasera (135°)" },
                  ]}
                  onCambio={(v) => actualizarBarrera(actualizar, b.id, { geometria: v })}
                />}
                <CampoSelect etiqueta="Material" valor={b.material} opciones={MATERIALES_RX} onCambio={(v) => actualizarBarrera(actualizar, b.id, { material: v })} />
                <CampoNumero etiqueta="Espesor proyectado (opcional)" unidad="mm" valor={b.espesorProyectadoMm} onCambio={(v) => actualizarBarrera(actualizar, b.id, { espesorProyectadoMm: v })} />
              </div>
              <div className="mt-3 space-y-2">
                {r ? (
                  <>
                    <Resultado estado="info">
                      {esTc
                        ? `K_sec = ${fmt(r.secundaria.k1, 3)} mGy·m² / ${fmt(r.secundaria.d)}² = ${fmt(r.secundaria.kermaSinBlindajeMGy, 3)} mGy/sem · `
                        : `K_sec = ${fmt(r.secundaria.k1, 3)} × ${fmt(r.secundaria.n)} / ${fmt(r.secundaria.d)}² = ${fmt(r.secundaria.kermaSinBlindajeMGy, 3)} mGy/sem · `}
                      B_sec = {fmt(r.secundaria.b, 3)} · secundario: {fmt(r.secundaria.espesorMm, 2)} mm
                      {r.primaria && ` · primario: ${fmt(r.primaria.espesorMm, 2)} mm`}
                      {r.aviso && <div className="mt-1 text-xs">{r.aviso}</div>}
                    </Resultado>
                    <Resultado estado={r.cumpleProyectado === false ? "error" : "ok"}>
                      <b>Espesor requerido: {fmt(r.espesorMm, 2)} mm de {etiquetaMaterial(b.material).toLowerCase()}</b>
                      {r.espesorMm === 0 && " (la distancia y la ocupación bastan)"}
                      {r.cumpleProyectado === true && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm cumple.`}
                      {r.cumpleProyectado === false && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm NO alcanza.`}
                    </Resultado>
                  </>
                ) : (
                  <Resultado estado="info">{esTc ? "Complete la carga de tomografía (paso 1), T y distancia (paso 2)" + (iso ? " y los puntos del mapa." : ".") : "Complete N (paso 1), T y distancia (paso 2)."}</Resultado>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Nota>Coeficientes de transmisión α, β, γ de NCRP 147 (Apéndices B y C) para la distribución de kVp de cada tipo de sala. Las láminas de plomo se venden en espesores comerciales: redondee siempre hacia arriba.</Nota>
    </div>
  );
}

function EspesoresBraqui({ diseno, actualizar, resultado }: PasoSalaProps) {
  const n = diseno.braqui.nuclido;
  return (
    <div className="space-y-4">
      <QueHacer>Elija el material de cada barrera. El sistema convierte la transmisión en número de capas decimorreductoras (TVL) y en espesor.</QueHacer>
      <Formula>n = log₁₀(1 / B) · espesor = n × TVL</Formula>
      <p className="text-sm">
        TVL de {n} (IAEA SRS 47 Tabla 22): hormigón {tvlBraquiMm(n, "hormigon")} mm, plomo {tvlBraquiMm(n, "plomo")} mm, acero {tvlBraquiMm(n, "acero")} mm.
        El cobalto-60 emite fotones de 1,25 MeV y exige muros de búnker; el iridio-192 (0,37 MeV) permite muros más delgados.
      </p>
      <div className="space-y-3">
        {diseno.barreras.map((b) => {
          const r = resultado.barreras.find((x) => x.barrera.id === b.id)?.braqui;
          return (
            <div key={b.id} className="rounded-lg border border-border p-4">
              <div className="font-medium">{b.nombre} <span className="text-xs font-normal text-muted-foreground">· {b.recinto || "sin recinto"}</span></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <CampoSelect etiqueta="Material" valor={b.material} opciones={MATERIALES_BRAQUI} onCambio={(v) => actualizarBarrera(actualizar, b.id, { material: v })} />
                <CampoNumero etiqueta="Espesor proyectado (opcional)" unidad="mm" valor={b.espesorProyectadoMm} onCambio={(v) => actualizarBarrera(actualizar, b.id, { espesorProyectadoMm: v })} />
              </div>
              <div className="mt-3">
                {r ? (
                  <Resultado estado={r.cumpleProyectado === false ? "error" : "ok"}>
                    B = {fmt(r.b, 3)} · n = {fmt(r.nTvl, 2)} TVL × {fmt(r.tvlMm)} mm = <b>{fmt(r.espesorMm, 0)} mm de {etiquetaMaterial(b.material).toLowerCase()}</b>
                    {r.espesorMm === 0 && " (no requiere blindaje)"}
                    {r.cumpleProyectado === true && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm cumple.`}
                    {r.cumpleProyectado === false && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm NO alcanza.`}
                  </Resultado>
                ) : (
                  <Resultado estado="info">Complete los pasos 1 y 2.</Resultado>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Nota>
        Se usa el TVL de atenuación amplia en todas las capas, como en el ejemplo de SRS 47 sección 8.5. En salas con laberinto, la puerta debe además
        verificarse para la radiación dispersa del laberinto; esa contribución no se modela aquí y debe calcularla el físico médico.
      </Nota>
    </div>
  );
}

function EspesoresMn({ diseno, actualizar, resultado }: PasoSalaProps) {
  const i131 = esI131(diseno.mn.tipoSala);
  return (
    <div className="space-y-4">
      {i131 ? (
        <>
          <QueHacer>Para cada barrera elija el material con que se construirá. El sistema entrega el espesor necesario de plomo, hormigón y acero para el I-131 (364 keV).</QueHacer>
          <Formula>n = log₁₀(1 / B) · x = n × TVL (plomo {I131.tvlMm.plomo} mm · hormigón {I131.tvlMm.hormigon} mm · acero {I131.tvlMm.hierro} mm)</Formula>
          <p className="text-sm">
            El I-131 emite fotones de 364 keV: cada 11 mm de plomo reducen la dosis a la décima parte. También se muestra la tasa de dosis instantánea detrás
            de la barrera, útil para revisar puertas y ventanas de zonas con público.
          </p>
        </>
      ) : (
        <>
          <QueHacer>Para cada barrera elija el material con que se construirá. El sistema entrega el espesor necesario de plomo, hormigón y acero para 511 keV.</QueHacer>
          <Formula>x = [1 / (α γ)] × ln[(B^(−γ) − β/α) / (1 + β/α)] (coeficientes de 511 keV, TG-108)</Formula>
          <p className="text-sm">
            A 511 keV el plomo necesario es mucho mayor que en rayos X: una décima parte de la dosis requiere unos 17 mm de plomo o unos 17 cm de hormigón.
            Por eso en PET conviene aprovechar el hormigón de los muros y la distancia.
          </p>
        </>
      )}
      <div className="space-y-3">
        {diseno.barreras.map((b) => {
          const r = resultado.barreras.find((x) => x.barrera.id === b.id)?.mn;
          return (
            <div key={b.id} className="rounded-lg border border-border p-4">
              <div className="font-medium">{b.nombre} <span className="text-xs font-normal text-muted-foreground">· {b.recinto || "sin recinto"}</span></div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <CampoSelect etiqueta="Material" valor={b.material} opciones={MATERIALES_MN} onCambio={(v) => actualizarBarrera(actualizar, b.id, { material: v })} />
                <CampoNumero etiqueta="Espesor proyectado (opcional)" unidad="mm" valor={b.espesorProyectadoMm} onCambio={(v) => actualizarBarrera(actualizar, b.id, { espesorProyectadoMm: v })} />
              </div>
              <div className="mt-3">
                {r ? (
                  <Resultado estado={r.cumpleProyectado === false ? "error" : "ok"}>
                    B = {fmt(r.b, 3)} · plomo {fmt(r.plomoMm, 1)} mm · hormigón {fmt(r.hormigonCm, 1)} cm · acero {fmt(r.hierroCm, 1)} cm ·{" "}
                    <b>{etiquetaMaterial(b.material)}: {fmt(r.espesorMaterialMm, 1)} mm</b>
                    {r.espesorMaterialMm === 0 && " (no requiere blindaje)"}
                    {r.cumpleProyectado === true && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm cumple.`}
                    {r.cumpleProyectado === false && ` · el proyectado de ${fmt(b.espesorProyectadoMm)} mm NO alcanza.`}
                    {r.nTvl !== undefined && (
                      <div className="mt-1 text-xs">
                        {fmt(r.nTvl, 2)} TVL · tasa instantánea sin blindaje {fmt(r.tasaSinBlindajeUSvH ?? 0, 2)} µSv/h → con {b.espesorProyectadoMm ? "el espesor proyectado" : "el espesor calculado"} {fmt(r.tasaConBlindajeUSvH ?? 0, 3)} µSv/h
                      </div>
                    )}
                  </Resultado>
                ) : (
                  <Resultado estado="info">Complete los pasos 1 y 2.</Resultado>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {i131 ? (
        <Nota>
          TVL de haz ancho para I-131: plomo 11 mm (INRS, ficha ED 4300); hormigón normal 186 mm y acero 50,2 mm (simulación Monte Carlo GATE, J Appl Clin Med Phys
          2025). Son valores conservadores frente a los de haz estrecho; el hormigón se supone de densidad normal.
        </Nota>
      ) : (
        <Nota>Coeficientes de Archer para 511 keV en geometría de haz ancho (AAPM TG-108, Tabla 3). El hormigón se supone de densidad normal (2,35 g/cm³).</Nota>
      )}
    </div>
  );
}

// ============================================================================
// PASO 5 - VERIFICACION
// ============================================================================

export function PasoSalaVerificacion({ diseno, actualizar, resultado }: PasoSalaProps) {
  const v = diseno.verificacion;
  const rx = diseno.modalidad === "rx";
  const unidad = rx ? "µGy/sem" : "µSv/sem";
  const set = (c: Partial<typeof v>) => actualizar((d) => ({ ...d, verificacion: { ...d.verificacion, ...c } }));
  const setM = (id: string, c: Partial<(typeof v.mediciones)[number]>) =>
    actualizar((d) => ({ ...d, verificacion: { ...d.verificacion, mediciones: d.verificacion.mediciones.map((m) => (m.id === id ? { ...m, ...c } : m)) } }));
  const agregar = () => set({ mediciones: [...v.mediciones, { id: nuevoId("m"), barreraId: "", punto: "", medidoSemana: null }] });
  const quitar = (id: string) => set({ mediciones: v.mediciones.filter((m) => m.id !== id) });
  return (
    <div className="space-y-4">
      <QueHacer>Una vez construida la sala, registre la verificación: inspección del blindaje y la dosis semanal medida o estimada detrás de cada barrera.</QueHacer>
      <p className="text-sm">
        {rx
          ? "Verifique visualmente la continuidad del plomo (traslapes, cajas eléctricas, marcos de puertas y ventanas) antes de cerrar los muros, y luego mida con el equipo funcionando y un fantoma dispersor. Escale la lectura a la carga semanal de la sala."
          : "Mida con una fuente o un paciente típico y escale la lectura a la carga semanal, o use dosímetros de área durante algunas semanas de operación."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto etiqueta="Fecha de la verificación" valor={v.fecha} onCambio={(x) => set({ fecha: x })} placeholder="AAAA-MM-DD" />
        <CampoTexto etiqueta="Instrumentos (marca, modelo, calibración)" valor={v.instrumentos} onCambio={(x) => set({ instrumentos: x })} />
      </div>
      <Formula>adecuada si dosis medida por semana ≤ P / T</Formula>
      <div className="space-y-3">
        {v.mediciones.map((m) => {
          const r = resultado.mediciones.find((x) => x.m.id === m.id)?.r;
          return (
            <div key={m.id} className="rounded-lg border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <CampoSelect
                  etiqueta="Barrera"
                  valor={m.barreraId || null}
                  vacio="Elegir barrera…"
                  opciones={diseno.barreras.map((b) => ({ valor: b.id, etiqueta: `${b.nombre} · ${b.recinto || "—"}` }))}
                  onCambio={(id) => {
                    const b = diseno.barreras.find((x) => x.id === id);
                    setM(m.id, { barreraId: id, punto: m.punto || (b ? `Detrás de ${b.nombre.toLowerCase()}` : "") });
                  }}
                />
                <CampoTexto etiqueta="Punto de medición" valor={m.punto} onCambio={(x) => setM(m.id, { punto: x })} />
                <CampoNumero etiqueta="Dosis semanal" unidad={unidad} valor={m.medidoSemana} onCambio={(x) => setM(m.id, { medidoSemana: x })} />
                <div className="flex items-end justify-end"><Button type="button" variant="ghost" size="sm" onClick={() => quitar(m.id)}>Quitar</Button></div>
              </div>
              <div className="mt-3">
                {r ? (
                  <Resultado estado={r.adecuada ? "ok" : "error"}>
                    {fmt(m.medidoSemana)} {unidad} {r.adecuada ? "≤" : ">"} P/T = {fmt(r.objetivo)} {unidad}: {r.adecuada ? "barrera adecuada." : "barrera NO adecuada, revisar."}
                  </Resultado>
                ) : (
                  <Resultado estado="info">Elija la barrera e ingrese la dosis semanal.</Resultado>
                )}
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" onClick={agregar}>+ Agregar medición</Button>
      </div>
    </div>
  );
}

// ============================================================================
// PASO 6 - REGISTRO
// ============================================================================

export const PASOS_PROCESO_SALA: { clave: keyof DisenoSala["proceso"]; texto: string }[] = [
  { clave: "colindancias", texto: "Definir la carga de trabajo e identificar cada recinto vecino: ocupación y objetivos de diseño." },
  { clave: "calculos", texto: "Calcular el blindaje de cada barrera, incluidas puertas y ventanas." },
  { clave: "planos", texto: "Llevar los espesores a los planos de arquitectura (alturas, traslapes, penetraciones)." },
  { clave: "construccion", texto: "Inspeccionar la instalación del blindaje antes de cerrar los muros." },
  { clave: "verificacion", texto: "Verificar la sala terminada y emitir el informe." },
  { clave: "autorizacion", texto: "Obtener la autorización regulatoria y reevaluar ante cambios de carga o de uso de recintos." },
];

export interface FilaResumenSala {
  elemento: string;
  resultado: string;
  estado: string;
}

export function construirFilasResumenSala(d: DisenoSala, r: ResultadoSala): FilaResumenSala[] {
  const filas: FilaResumenSala[] = [];
  if (d.modalidad === "rx") {
    if (d.rx.tipoSala === "tc") {
      const metodo = METODOS_TC.find((m) => m.valor === d.rx.tc.metodo)?.etiqueta || d.rx.tc.metodo;
      filas.push({
        elemento: `Tomografía computada, ${d.rx.tc.kvp} kVp · método: ${metodo}`,
        resultado: r.cargaTc ? (r.cargaTc.k1SemanaMGy !== null ? `${fmt(r.cargaTc.k1SemanaMGy, 2)} mGy·m²/sem a 1 m` : `factor de mapa ${fmt(r.cargaTc.factorIsodosisSemana, 1)}`) + ` · ${fmt(r.cargaTc.examenesSemana)} exámenes/sem` : "—",
        estado: r.cargaTc ? "Calculada" : "Pendiente",
      });
    } else {
      filas.push({ elemento: `Tipo de sala: ${TIPOS_SALA_RX[d.rx.tipoSala].etiqueta}`, resultado: d.rx.pacientesSemana ? `${fmt(d.rx.pacientesSemana)} pacientes/semana` : "—", estado: d.rx.pacientesSemana ? "Definida" : "Pendiente" });
    }
  } else if (d.modalidad === "braqui") {
    filas.push({
      elemento: `${TIPOS_BRAQUI[d.braqui.tipo]} · ${d.braqui.nuclido}`,
      resultado: r.cargaBraqui ? `W = ${fmt(r.cargaBraqui.wUGyM2Semana, 0)} µGy·m²/sem · D₀ = ${fmt(r.cargaBraqui.d0UGyM2H, 0)} µGy·m²/h` : "—",
      estado: r.cargaBraqui ? "Calculada" : "Pendiente",
    });
  } else {
    filas.push({
      elemento: esI131(d.mn.tipoSala) ? `${TIPOS_SALA_MN[d.mn.tipoSala]} · ${fmt(d.mn.actividadMCi)} mCi` : `${TIPOS_SALA_MN[d.mn.tipoSala]} · ${d.mn.nuclido}`,
      resultado: r.cargaMn ? `D × d² = ${fmt(r.cargaMn.fuenteSemanal, 0)} µSv·m²/sem` : "—",
      estado: r.cargaMn ? "Calculada" : "Pendiente",
    });
  }
  for (const { barrera: b, rx, mn, braqui, espesorMm } of r.barreras) {
    const cumple = rx?.cumpleProyectado ?? mn?.cumpleProyectado ?? braqui?.cumpleProyectado ?? null;
    let res = "—";
    if (rx) res = `${fmt(espesorMm, 2)} mm ${etiquetaMaterial(b.material).toLowerCase()}${rx.primaria ? " (primaria + secundaria)" : " (secundaria)"}`;
    if (mn) res = `${fmt(espesorMm, 1)} mm ${etiquetaMaterial(b.material).toLowerCase()} (B = ${fmt(mn.b, 3)})`;
    if (braqui) res = `${fmt(espesorMm, 0)} mm ${etiquetaMaterial(b.material).toLowerCase()} (B = ${fmt(braqui.b, 3)}, ${fmt(braqui.nTvl, 2)} TVL)`;
    filas.push({
      elemento: `${b.nombre} (${b.recinto || "—"})`,
      resultado: res,
      estado: espesorMm === null ? "Pendiente" : espesorMm === 0 ? "No requiere" : cumple === false ? "Proyectado insuficiente" : cumple ? "Proyectado cumple" : "Calculada",
    });
  }
  for (const { m, r: x } of r.mediciones) {
    filas.push({
      elemento: `Verificación: ${m.punto || "punto sin nombre"}`,
      resultado: x ? `${fmt(m.medidoSemana)} ${d.modalidad === "rx" ? "µGy" : "µSv"}/sem (P/T = ${fmt(x.objetivo)})` : "—",
      estado: !x ? "Pendiente" : x.adecuada ? "Adecuada" : "No adecuada",
    });
  }
  return filas;
}

export function PasoSalaRegistro({ diseno, actualizar, resultado, onExcel, onPdf, exportando }: PasoSalaProps & { onExcel: () => void; onPdf: () => void; exportando: boolean }) {
  const filas = construirFilasResumenSala(diseno, resultado);
  return (
    <div className="space-y-4">
      <QueHacer>Revise el resumen, marque las etapas cumplidas y descargue el registro de diseño en Excel o PDF.</QueHacer>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pr-2">Elemento</th>
              <th className="py-2 pr-2">Resultado</th>
              <th className="py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i} className="border-b border-border">
                <td className="py-2 pr-2">{f.elemento}</td>
                <td className="py-2 pr-2">{f.resultado}</td>
                <td className="py-2">{f.estado}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4 className="text-sm font-semibold">El proceso de diseño, en orden</h4>
      <div className="space-y-1.5">
        {PASOS_PROCESO_SALA.map((p, i) => (
          <Casilla key={p.clave} etiqueta={`${i + 1}. ${p.texto}`} valor={diseno.proceso[p.clave]} onCambio={(v) => actualizar((d) => ({ ...d, proceso: { ...d.proceso, [p.clave]: v } }))} />
        ))}
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Notas y supuestos</span>
        <textarea className="min-h-[90px] w-full rounded-md border border-input bg-background p-2.5 text-sm" value={diseno.notas} onChange={(e) => actualizar((d) => ({ ...d, notas: e.target.value }))} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onExcel} loading={exportando}>Descargar Excel</Button>
        <Button type="button" variant="outline" onClick={onPdf} loading={exportando}>Descargar PDF</Button>
      </div>
      <Nota>
        Cálculo de apoyo basado en {NORMA[diseno.modalidad]}. Una instalación real debe ser diseñada y verificada por un
        experto calificado con la normativa vigente y aprobada por la autoridad regulatoria.
      </Nota>
    </div>
  );
}
