"use client";

import * as React from "react";
import { Button } from "@/components/ui";
import {
  barreraVacia,
  esAltaEnergia,
  fmt,
  nuevoId,
  OBJETIVO_P_MSV_SEMANA,
  OPCIONES_FACTOR_T,
  ubicacionesPrimarias,
  type Barrera,
  type DisenoLinac,
  type EnergiaLinac,
  type ResultadoDiseno,
  type UbicacionBarrera,
  type ZonaProtegida,
} from "@/lib/blindaje-linac-wizard";
import { obtenerTVLBarreraPrimaria, obtenerTVLFugaHormigon, FUERZA_FUENTE_NEUTRONES_NCRP151 } from "@/lib/ncrp151-acelerador-barreras-references";
import { CampoNumero, CampoSelect, CampoTexto, Casilla, Formula, Nota, QueHacer, Resultado } from "./campos";

export type Actualizar = (fn: (d: DisenoLinac) => DisenoLinac) => void;

export interface PasoProps {
  diseno: DisenoLinac;
  actualizar: Actualizar;
  resultado: ResultadoDiseno;
}

const ENERGIAS: { valor: EnergiaLinac; etiqueta: string }[] = [
  { valor: "6", etiqueta: "6 MV" },
  { valor: "10", etiqueta: "10 MV" },
  { valor: "15", etiqueta: "15 MV" },
  { valor: "18", etiqueta: "18 MV" },
  { valor: "20", etiqueta: "20 MV" },
  { valor: "25", etiqueta: "25 MV" },
];

const UBICACIONES: { valor: UbicacionBarrera; etiqueta: string }[] = [
  { valor: "norte", etiqueta: "Muro norte" },
  { valor: "sur", etiqueta: "Muro sur" },
  { valor: "este", etiqueta: "Muro este" },
  { valor: "oeste", etiqueta: "Muro oeste" },
  { valor: "techo", etiqueta: "Techo" },
  { valor: "piso", etiqueta: "Piso" },
];

const ZONAS: { valor: ZonaProtegida; etiqueta: string }[] = [
  { valor: "controlada", etiqueta: `Controlada (personal) · P = ${OBJETIVO_P_MSV_SEMANA.controlada} mSv/sem` },
  { valor: "no_controlada", etiqueta: `No controlada (público) · P = ${OBJETIVO_P_MSV_SEMANA.no_controlada} mSv/sem` },
];

const etiquetaUbicacion = (u: UbicacionBarrera) => UBICACIONES.find((x) => x.valor === u)?.etiqueta || u;
const pMicro = (z: ZonaProtegida) => OBJETIVO_P_MSV_SEMANA[z] * 1000;

function actualizarBarrera(actualizar: Actualizar, id: string, cambios: Partial<Barrera>) {
  actualizar((d) => ({ ...d, barreras: d.barreras.map((b) => (b.id === id ? { ...b, ...cambios } : b)) }));
}

// ============================================================================
// PASO 1 - CARGA DE TRABAJO
// ============================================================================

export function PasoCarga({ diseno, actualizar, resultado }: PasoProps) {
  const g = diseno.general;
  const c = diseno.carga;
  const setG = (k: keyof typeof g, v: string) => actualizar((d) => ({ ...d, general: { ...d.general, [k]: v } }));
  const setC = (k: keyof typeof c, v: number | null) => actualizar((d) => ({ ...d, carga: { ...d.carga, [k]: v } }));
  const r = resultado.carga;
  return (
    <div className="space-y-4">
      <QueHacer>Identifique el búnker y el equipo, y luego ingrese cuántos pacientes se tratarán, cuántos días a la semana y la dosis por paciente en el isocentro.</QueHacer>
      <p className="text-sm">
        Todo cálculo de blindaje parte de la <b>carga de trabajo W</b>: la dosis absorbida a 1 m del blanco (isocentro) en una semana,
        sumando todos los usos del haz, incluido el control de calidad. Como el búnker se usa por décadas, W debe ser una estimación realista
        pero conservadora para toda la vida útil de la sala.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto etiqueta="Nombre del diseño *" valor={g.nombre} onCambio={(v) => setG("nombre", v)} placeholder="Búnker acelerador 1" />
        <CampoTexto etiqueta="Institución" valor={g.institucion} onCambio={(v) => setG("institucion", v)} />
        <CampoTexto etiqueta="Sala / ubicación" valor={g.sala} onCambio={(v) => setG("sala", v)} />
        <CampoTexto etiqueta="Fabricante y modelo del acelerador" valor={g.fabricanteModelo} onCambio={(v) => setG("fabricanteModelo", v)} />
        <CampoSelect etiqueta="Energía máxima de fotones" valor={g.energiaMV} opciones={ENERGIAS} onCambio={(v) => setG("energiaMV", v)} />
        <CampoTexto etiqueta="Físico médico responsable" valor={g.fisicoMedico} onCambio={(v) => setG("fisicoMedico", v)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoNumero etiqueta="Pacientes por día" valor={c.pacientesDia} onCambio={(v) => setC("pacientesDia", v)} />
        <CampoNumero etiqueta="Días de tratamiento por semana" valor={c.diasSemana} onCambio={(v) => setC("diasSemana", v)} />
        <CampoNumero etiqueta="Dosis por paciente en isocentro" unidad="Gy" valor={c.gyPorPaciente} onCambio={(v) => setC("gyPorPaciente", v)} />
        <CampoNumero etiqueta="Dosis adicional (QA, física, TBI)" unidad="Gy/sem" valor={c.gyAdicionalSemana} onCambio={(v) => setC("gyAdicionalSemana", v)} />
        <CampoNumero etiqueta="Fracción de pacientes con IMRT/VMAT" unidad="0 a 1" valor={c.fraccionIMRT} onCambio={(v) => setC("fraccionIMRT", v)} />
        <CampoNumero etiqueta="Factor IMRT (C_I)" valor={c.factorIMRT} onCambio={(v) => setC("factorIMRT", v)} ayuda="Relación de unidades monitor IMRT/convencional, típicamente 2 a 10." />
      </div>
      <Formula>W = pacientes/día × días/semana × Gy/paciente (+ dosis adicional)</Formula>
      <Formula>W_L = W × [(1 − f_IMRT) + f_IMRT × C_I]</Formula>
      {r ? (
        <Resultado estado="ok">
          <b>W = {fmt(r.wGySemana)} Gy/semana</b> · <b>W_L = {fmt(r.wlGySemana)} Gy/semana</b>
          <div className="mt-1 font-mono text-xs">{r.detalle}</div>
        </Resultado>
      ) : (
        <Resultado estado="info">Complete pacientes por día, días por semana y dosis por paciente para calcular W.</Resultado>
      )}
      <Nota>
        W se usa para el haz primario y la dispersión del paciente. W_L (carga de fuga) se usa para la fuga del cabezal: en IMRT se necesitan más
        unidades monitor por Gy, por lo que la fuga crece aunque la dosis en el isocentro sea la misma (NCRP 151, sección 3.2).
      </Nota>
    </div>
  );
}

// ============================================================================
// PASO 2 - COLINDANCIAS Y OBJETIVOS
// ============================================================================

export function PasoColindancias({ diseno, actualizar }: PasoProps) {
  const prim = ubicacionesPrimarias(diseno.general.ejeGiro);
  const crearTodas = () =>
    actualizar((d) => {
      const existentes = new Set(d.barreras.map((b) => b.ubicacion));
      const nuevas = UBICACIONES.filter((u) => !existentes.has(u.valor)).map((u) => {
        const b = barreraVacia(u.valor, ubicacionesPrimarias(d.general.ejeGiro).includes(u.valor) ? "primaria" : "secundaria");
        b.nombre = u.etiqueta;
        return b;
      });
      return { ...d, barreras: [...d.barreras, ...nuevas] };
    });
  const agregar = () => actualizar((d) => ({ ...d, barreras: [...d.barreras, { ...barreraVacia("norte", "secundaria"), nombre: "Nueva barrera" }] }));
  const quitar = (id: string) => actualizar((d) => ({ ...d, barreras: d.barreras.filter((b) => b.id !== id) }));

  const incompletas = diseno.barreras.filter((b) => !b.factorT || !b.recinto.trim()).length;

  return (
    <div className="space-y-4">
      <QueHacer>Defina el eje de giro del gantry, cree las barreras del búnker y, para cada una, indique qué hay al otro lado, el tipo de zona y el factor de ocupación T.</QueHacer>
      <p className="text-sm">
        Revise cada recinto vecino del búnker. Para cada uno se elige el <b>factor de ocupación T</b> (fracción del tiempo que la persona más expuesta
        permanece allí, NCRP 151 Tabla B.1) y el <b>objetivo de diseño P</b>: {OBJETIVO_P_MSV_SEMANA.controlada} mSv/semana en zonas controladas
        (personal) y {OBJETIVO_P_MSV_SEMANA.no_controlada} mSv/semana en zonas no controladas (público). Si la normativa nacional fija valores más
        estrictos, use esos.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelect
          etiqueta="Eje de giro del gantry"
          valor={diseno.general.ejeGiro}
          opciones={[
            { valor: "norte_sur", etiqueta: "Norte–sur (el haz apunta a este, oeste, techo y piso)" },
            { valor: "este_oeste", etiqueta: "Este–oeste (el haz apunta a norte, sur, techo y piso)" },
          ]}
          onCambio={(v) => actualizar((d) => ({ ...d, general: { ...d.general, ejeGiro: v } }))}
        />
        <div className="flex items-end gap-2">
          <Button type="button" variant="outline" onClick={crearTodas}>Crear las 6 barreras</Button>
          <Button type="button" variant="ghost" onClick={agregar}>+ Agregar barrera</Button>
        </div>
      </div>
      <Resultado estado="info">
        Con este eje, las barreras primarias son: {prim.map((p) => etiquetaUbicacion(p).toLowerCase()).join(", ")}. El piso solo necesita blindaje si
        hay un espacio ocupado debajo (sótano u otro piso); si la sala está sobre el terreno, elimínelo de la lista.
      </Resultado>

      {diseno.barreras.length === 0 ? (
        <Resultado estado="alerta">Aún no hay barreras. Use «Crear las 6 barreras» para partir.</Resultado>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2">Barrera</th>
                <th className="py-2 pr-2">Tipo</th>
                <th className="py-2 pr-2">Recinto al otro lado</th>
                <th className="py-2 pr-2">Zona / P</th>
                <th className="py-2 pr-2">Factor T</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {diseno.barreras.map((b) => (
                <tr key={b.id} className="border-b border-border align-top">
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.ubicacion} opciones={UBICACIONES} onCambio={(v) => actualizarBarrera(actualizar, b.id, { ubicacion: v, nombre: etiquetaUbicacion(v) })} />
                  </td>
                  <td className="py-2 pr-2">
                    <CampoSelect
                      valor={b.tipo}
                      opciones={[{ valor: "primaria", etiqueta: "Primaria" }, { valor: "secundaria", etiqueta: "Secundaria" }]}
                      onCambio={(v) => actualizarBarrera(actualizar, b.id, {
                        tipo: v,
                        factorU: v === "primaria" ? b.factorU ?? 0.25 : b.factorU,
                        distanciaScaM: v === "secundaria" ? b.distanciaScaM ?? 1 : b.distanciaScaM,
                        anguloDispersion: v === "secundaria" ? b.anguloDispersion ?? 90 : b.anguloDispersion,
                        areaCampoCm2: v === "secundaria" ? b.areaCampoCm2 ?? 400 : b.areaCampoCm2,
                      })}
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                      value={b.recinto}
                      placeholder="Ej. oficina administrativa"
                      onChange={(e) => actualizarBarrera(actualizar, b.id, { recinto: e.target.value })}
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.zona} opciones={ZONAS} onCambio={(v) => actualizarBarrera(actualizar, b.id, { zona: v })} />
                  </td>
                  <td className="py-2 pr-2">
                    <CampoSelect valor={b.factorT} opciones={OPCIONES_FACTOR_T.map((o) => ({ valor: o.valor, etiqueta: o.etiqueta }))} onCambio={(v) => actualizarBarrera(actualizar, b.id, { factorT: v })} />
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
      {diseno.barreras.length > 0 && (
        incompletas > 0
          ? <Resultado estado="alerta">{incompletas} barrera(s) sin recinto o sin factor T.</Resultado>
          : <Resultado estado="ok">Todas las barreras tienen recinto, zona y factor T.</Resultado>
      )}
      <Nota>Un recinto con T = 1 y zona no controlada (por ejemplo, una oficina de público) es el caso más exigente: P = 0,02 mSv/semana sin reducción por ocupación.</Nota>
    </div>
  );
}

// ============================================================================
// PASO 3 - BARRERA PRIMARIA
// ============================================================================

export function PasoPrimaria({ diseno, actualizar, resultado }: PasoProps) {
  const tvl = obtenerTVLBarreraPrimaria(diseno.general.energiaMV, "hormigon");
  const w = resultado.carga?.wGySemana;
  return (
    <div className="space-y-4">
      <QueHacer>Para cada barrera primaria, ingrese la distancia desde el blanco hasta el punto protegido y el factor de uso U. El sistema calcula la transmisión B, el número de TVL, el espesor de hormigón y el ancho de la franja.</QueHacer>
      <Formula>B = P × d² / (W × U × T) · n = log₁₀(1/B) · t = TVL₁ + (n − 1) × TVLₑ</Formula>
      <Nota>
        Hormigón ordinario 2,35 g/cm³, {diseno.general.energiaMV} MV (NCRP 151 Tabla B.2): TVL₁ = {tvl?.tvl1Cm ?? "—"} cm, TVLₑ = {tvl?.tvleCm ?? "—"} cm.
        d se mide desde el blanco hasta 0,3 m más allá de la cara exterior de la barrera. Para muros, U = 1/4 es el valor habitual (NCRP 151 Tabla 3.1 mide cerca de 21 % a 90° y 270°).
      </Nota>
      {!w && <Resultado estado="alerta">Primero calcule la carga de trabajo W en el paso 1.</Resultado>}
      {resultado.primarias.length === 0 && <Resultado estado="alerta">No hay barreras primarias. Defínalas en el paso 2.</Resultado>}
      {resultado.primarias.map(({ barrera: b, r }) => (
        <div key={b.id} className="rounded-lg border border-border p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-semibold">{b.nombre} · {b.recinto || "recinto sin definir"}</h4>
            <span className="text-xs text-muted-foreground">T = {fmt(b.factorT, 3)} · P = {pMicro(b.zona)} µSv/sem</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoNumero etiqueta="Distancia d" unidad="m" valor={b.distanciaM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaM: v })} />
            <CampoNumero etiqueta="Factor de uso U" valor={b.factorU} onCambio={(v) => actualizarBarrera(actualizar, b.id, { factorU: v })} />
            <CampoNumero etiqueta="Espesor proyectado (opcional)" unidad="cm" valor={b.espesorProyectadoCm} onCambio={(v) => actualizarBarrera(actualizar, b.id, { espesorProyectadoCm: v })} />
          </div>
          {r ? (
            <div className="mt-3 space-y-2">
              <Formula>
                1 · B = {fmt(pMicro(b.zona))}×10⁻⁶ × {fmt(b.distanciaM)}² / ({fmt(w)} × {fmt(b.factorU, 3)} × {fmt(b.factorT, 3)}) = <b>{fmt(r.b, 3)}</b>
                <br />2 · n = log₁₀(1 / {fmt(r.b, 3)}) = <b>{fmt(r.n)} TVL</b>
                <br />3 · t = {r.tvl1Cm} + ({fmt(r.n)} − 1) × {r.tvleCm} = <b>{fmt(r.espesorCm, 1)} cm de hormigón</b>
                <br />4 · ancho de franja w = 0,566 × {fmt(b.distanciaM)} + 0,6 = <b>{fmt(r.anchoFranjaM)} m</b>
              </Formula>
              {r.cumpleProyectado === true && <Resultado estado="ok">El espesor proyectado ({fmt(b.espesorProyectadoCm, 1)} cm) cubre el requerido.</Resultado>}
              {r.cumpleProyectado === false && <Resultado estado="error">El espesor proyectado ({fmt(b.espesorProyectadoCm, 1)} cm) es menor que el requerido ({fmt(r.espesorCm, 1)} cm).</Resultado>}
              {r.aproximacionNMenorQueUno && <Resultado estado="alerta">Se requiere menos de 1 TVL: el espesor se aproximó como n × TVL₁.</Resultado>}
            </div>
          ) : (
            <div className="mt-3"><Resultado estado="info">Faltan datos: W (paso 1), T (paso 2), d y U.</Resultado></div>
          )}
        </div>
      ))}
      <Nota>
        La franja debe cubrir el campo más grande (40 × 40 cm girado 45°, diagonal 0,566 m a 1 m) proyectado hasta el exterior de la barrera, más 0,3 m a
        cada lado por dispersión de ángulo pequeño, centrada en el plano de rotación. Las tablas, ecuaciones y convenciones de distancia deben salir todas
        de la misma referencia.
      </Nota>
    </div>
  );
}

// ============================================================================
// PASO 4 - BARRERA SECUNDARIA
// ============================================================================

export function PasoSecundaria({ diseno, actualizar, resultado }: PasoProps) {
  const tvlF = obtenerTVLFugaHormigon(diseno.general.energiaMV);
  const carga = resultado.carga;
  return (
    <div className="space-y-4">
      <QueHacer>Para cada barrera secundaria ingrese la distancia para la fuga del cabezal y, si corresponde, los datos de dispersión del paciente. Use W_L (no W) para la fuga.</QueHacer>
      <p className="text-sm">
        Las barreras secundarias reciben <b>fuga del cabezal</b> y <b>radiación dispersada por el paciente</b>. La fuga se asume igual al 0,1 % (10⁻³) del haz útil
        a 1 m, con factor de uso 1. Cada componente se calcula por separado y luego se combinan con la <b>regla de las dos fuentes</b>.
      </p>
      <Formula>B_L = P × d_L² / (10⁻³ × W_L × T) · B_ps = P × d_sca² × d_sec² × 400 / (a(θ) × W × T × F)</Formula>
      <Nota>TVL de fuga en hormigón, {diseno.general.energiaMV} MV (NCRP 151 Tabla B.7): TVL₁ = {tvlF?.tvl1Cm ?? "—"} cm, TVLₑ = {tvlF?.tvleCm ?? "—"} cm. a(θ) de la Tabla B.4 y TVL de dispersión de la Tabla B.5a.</Nota>
      {!carga && <Resultado estado="alerta">Primero calcule W y W_L en el paso 1.</Resultado>}
      {resultado.secundarias.length === 0 && <Resultado estado="alerta">No hay barreras secundarias. Defínalas en el paso 2.</Resultado>}
      {resultado.secundarias.map(({ barrera: b, r }) => (
        <div key={b.id} className="rounded-lg border border-border p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-semibold">{b.nombre} · {b.recinto || "recinto sin definir"}</h4>
            <span className="text-xs text-muted-foreground">T = {fmt(b.factorT, 3)} · P = {pMicro(b.zona)} µSv/sem</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoNumero etiqueta="d_L: isocentro → punto protegido" unidad="m" valor={b.distanciaFugaM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaFugaM: v })} />
            <CampoNumero etiqueta="d_sca: blanco → paciente" unidad="m" valor={b.distanciaScaM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaScaM: v })} />
            <CampoNumero etiqueta="d_sec: paciente → punto protegido" unidad="m" valor={b.distanciaSecM} onCambio={(v) => actualizarBarrera(actualizar, b.id, { distanciaSecM: v })} />
            <CampoNumero etiqueta="Ángulo de dispersión θ" unidad="°" valor={b.anguloDispersion} onCambio={(v) => actualizarBarrera(actualizar, b.id, { anguloDispersion: v })} />
            <CampoNumero etiqueta="Área de campo F a 1 m" unidad="cm²" valor={b.areaCampoCm2} onCambio={(v) => actualizarBarrera(actualizar, b.id, { areaCampoCm2: v })} />
            <CampoNumero etiqueta="Espesor proyectado (opcional)" unidad="cm" valor={b.espesorProyectadoCm} onCambio={(v) => actualizarBarrera(actualizar, b.id, { espesorProyectadoCm: v })} />
          </div>
          {r && carga ? (
            <div className="mt-3 space-y-2">
              <Formula>
                1 · Fuga: B_L = {fmt(pMicro(b.zona))}×10⁻⁶ × {fmt(b.distanciaFugaM)}² / (10⁻³ × {fmt(carga.wlGySemana)} × {fmt(b.factorT, 3)}) = <b>{fmt(r.bFuga, 3)}</b>, n = {fmt(r.nFuga)}
                <br />   t_L = {r.tvl1FugaCm} + ({fmt(r.nFuga)} − 1) × {r.tvleFugaCm} = <b>{fmt(r.espesorFugaCm, 1)} cm</b>
                {r.espesorDispersionCm !== null ? (
                  <>
                    <br />2 · Dispersión: a(θ) = {fmt(r.aFraccion, 3)}, B_ps = <b>{fmt(r.bDispersion, 3)}</b>, n = {fmt(r.nDispersion)}, TVL = {r.tvlDispersionCm} cm
                    <br />   t_ps = <b>{fmt(r.espesorDispersionCm, 1)} cm</b>
                  </>
                ) : (
                  <><br />2 · Dispersión del paciente: sin datos (ingrese d_sec y θ).</>
                )}
                <br />3 · {r.criterio}: <b>{fmt(r.espesorFinalCm, 1)} cm de hormigón</b>
              </Formula>
              {r.requiereRevision && <Resultado estado="alerta">La diferencia entre ambos espesores está entre 1 HVL y 1 TVL; se adoptó el criterio conservador. Requiere revisión del físico médico.</Resultado>}
              {r.cumpleProyectado === true && <Resultado estado="ok">El espesor proyectado cubre el requerido.</Resultado>}
              {r.cumpleProyectado === false && <Resultado estado="error">El espesor proyectado ({fmt(b.espesorProyectadoCm, 1)} cm) es menor que el requerido ({fmt(r.espesorFinalCm, 1)} cm).</Resultado>}
            </div>
          ) : (
            <div className="mt-3"><Resultado estado="info">Faltan datos: W_L (paso 1), T (paso 2) y d_L.</Resultado></div>
          )}
        </div>
      ))}
      <Nota>
        Regla de las dos fuentes: si los dos espesores difieren en 1 TVL o más, se usa el mayor; si son casi iguales (diferencia ≤ 1 HVL), se suma 1 HVL
        (0,301 × TVL) al mayor. En la mayoría de las salas de alta energía la fuga del cabezal es la que define el espesor secundario.
      </Nota>
    </div>
  );
}

// ============================================================================
// PASO 5 - LABERINTO Y PUERTA
// ============================================================================

export function PasoLaberinto({ diseno, actualizar, resultado }: PasoProps) {
  const l = diseno.laberinto;
  const alta = esAltaEnergia(diseno.general.energiaMV);
  const set = (c: Partial<typeof l>) => actualizar((d) => ({ ...d, laberinto: { ...d.laberinto, ...c } }));
  const setBaja = (k: keyof typeof l.baja, v: number | null) => actualizar((d) => ({ ...d, laberinto: { ...d.laberinto, baja: { ...d.laberinto.baja, [k]: v } } }));
  const setAlta = (k: keyof typeof l.alta, v: number | null) => actualizar((d) => ({ ...d, laberinto: { ...d.laberinto, alta: { ...d.laberinto.alta, [k]: v } } }));
  const p = resultado.puerta;
  const equipos = FUERZA_FUENTE_NEUTRONES_NCRP151.filter((f) => f.h0MSvGy !== undefined && f.energiaNominalMV >= 10);

  return (
    <div className="space-y-4">
      <QueHacer>Indique dónde está la puerta y qué hay detrás. Luego ingrese la dosis estimada en la puerta (o calcúlela con NCRP 151) para obtener el blindaje de la puerta, y revise el trazado de los ductos.</QueHacer>
      <p className="text-sm">
        El <b>laberinto</b> obliga a la radiación a dispersarse varias veces antes de llegar a la entrada. Debe permitir el paso de la camilla y, durante la
        instalación, del propio equipo. Bajo 10 MV llegan a la puerta la dispersión del haz en la pared, la fuga dispersada por las paredes, la dispersión del
        paciente y la fuga transmitida por el muro interior del laberinto. Sobre 10 MV dominan los <b>fotoneutrones</b> y los <b>rayos gamma de captura</b> de neutrones.
      </p>
      <Casilla etiqueta="La sala tiene laberinto y puerta" valor={l.tieneLaberinto} onCambio={(v) => set({ tieneLaberinto: v })} />
      {l.tieneLaberinto && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <CampoSelect etiqueta="Muro de la puerta" valor={l.ubicacionPuerta} opciones={UBICACIONES.filter((u) => u.valor !== "techo" && u.valor !== "piso")} onCambio={(v) => set({ ubicacionPuerta: v })} />
            <CampoTexto etiqueta="Recinto detrás de la puerta" valor={l.recintoPuerta} onCambio={(v) => set({ recintoPuerta: v })} />
            <CampoSelect etiqueta="Zona" valor={l.zonaPuerta} opciones={ZONAS} onCambio={(v) => set({ zonaPuerta: v })} />
            <CampoSelect etiqueta="Factor T" valor={l.factorTPuerta} opciones={OPCIONES_FACTOR_T} onCambio={(v) => set({ factorTPuerta: v })} />
          </div>
          <CampoSelect
            etiqueta="¿Cómo obtener la dosis en la puerta?"
            valor={l.modo}
            opciones={[
              { valor: "directo", etiqueta: "Ingresar la dosis estimada en la puerta (más simple)" },
              { valor: "ncrp151", etiqueta: "Calcular con las ecuaciones de NCRP 151 (geometría completa)" },
            ]}
            onCambio={(v) => set({ modo: v })}
          />

          {l.modo === "directo" ? (
            alta ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <CampoNumero etiqueta="Neutrones en la puerta, sin puerta" unidad="µSv/sem" valor={l.hNeutronesDirectoMicroSv} onCambio={(v) => set({ hNeutronesDirectoMicroSv: v })} />
                <CampoNumero etiqueta="Gamma de captura en la puerta, sin puerta" unidad="µSv/sem" valor={l.hGammaDirectoMicroSv} onCambio={(v) => set({ hGammaDirectoMicroSv: v })} />
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <CampoNumero etiqueta="H_Tot en la puerta, sin puerta" unidad="µSv/sem" valor={l.hTotDirectoMicroSv} onCambio={(v) => set({ hTotDirectoMicroSv: v })} />
                <CampoNumero etiqueta="TVL del material de la puerta" unidad="cm" valor={l.tvlPuertaBajaEnergiaCm} onCambio={(v) => set({ tvlPuertaBajaEnergiaCm: v })} ayuda="Para fotones dispersos de baja energía (plomo, ~0,5 cm según el espectro)." />
              </div>
            )
          ) : (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <h4 className="text-sm font-semibold">Fotones en la puerta (NCRP 151, ec. 2.9 a 2.14)</h4>
              <div className="grid gap-3 sm:grid-cols-4">
                <CampoNumero etiqueta="U_G (pared G)" valor={l.baja.uG} onCambio={(v) => setBaja("uG", v)} />
                <CampoNumero etiqueta="f (transmisión paciente)" valor={l.baja.f} onCambio={(v) => setBaja("f", v)} />
                <CampoNumero etiqueta="α₀" valor={l.baja.alfa0} onCambio={(v) => setBaja("alfa0", v)} />
                <CampoNumero etiqueta="A₀" unidad="m²" valor={l.baja.a0M2} onCambio={(v) => setBaja("a0M2", v)} />
                <CampoNumero etiqueta="α_z" valor={l.baja.alfaZ} onCambio={(v) => setBaja("alfaZ", v)} />
                <CampoNumero etiqueta="A_z" unidad="m²" valor={l.baja.azM2} onCambio={(v) => setBaja("azM2", v)} />
                <CampoNumero etiqueta="d_h" unidad="m" valor={l.baja.dhM} onCambio={(v) => setBaja("dhM", v)} />
                <CampoNumero etiqueta="d_r" unidad="m" valor={l.baja.drM} onCambio={(v) => setBaja("drM", v)} />
                <CampoNumero etiqueta="d_z" unidad="m" valor={l.baja.dzM} onCambio={(v) => setBaja("dzM", v)} />
                <CampoNumero etiqueta="α₁ (fuga)" valor={l.baja.alfa1Fuga} onCambio={(v) => setBaja("alfa1Fuga", v)} />
                <CampoNumero etiqueta="A₁" unidad="m²" valor={l.baja.a1M2} onCambio={(v) => setBaja("a1M2", v)} />
                <CampoNumero etiqueta="d_sec (fuga)" unidad="m" valor={l.baja.dsecFugaM} onCambio={(v) => setBaja("dsecFugaM", v)} />
                <CampoNumero etiqueta="d_zz" unidad="m" valor={l.baja.dzzM} onCambio={(v) => setBaja("dzzM", v)} />
                <CampoNumero etiqueta="a(θ) paciente" valor={l.baja.aTheta} onCambio={(v) => setBaja("aTheta", v)} />
                <CampoNumero etiqueta="α₁ (paciente)" valor={l.baja.alfa1Paciente} onCambio={(v) => setBaja("alfa1Paciente", v)} />
                <CampoNumero etiqueta="d_sca" unidad="m" valor={l.baja.dscaM} onCambio={(v) => setBaja("dscaM", v)} />
                <CampoNumero etiqueta="d_sec (paciente)" unidad="m" valor={l.baja.dsecPacienteM} onCambio={(v) => setBaja("dsecPacienteM", v)} />
                <CampoNumero etiqueta="B pared interior (Z)" valor={l.baja.bParedZ} onCambio={(v) => setBaja("bParedZ", v)} />
                <CampoNumero etiqueta="d_L a la puerta" unidad="m" valor={l.baja.dLM} onCambio={(v) => setBaja("dLM", v)} />
                {!alta && <CampoNumero etiqueta="TVL del material de la puerta" unidad="cm" valor={l.tvlPuertaBajaEnergiaCm} onCambio={(v) => set({ tvlPuertaBajaEnergiaCm: v })} />}
              </div>
              <Formula>H_G = f·H_S + H_LS + H_ps + H_LT · H_Tot = 2,64 × H_G</Formula>
              {resultado.laberintoBaja && Number.isFinite(resultado.laberintoBaja.hsSv) && (
                <Resultado estado="info">
                  H_S = {fmt(resultado.laberintoBaja.hsSv * 1e6, 3)}, H_LS = {fmt(resultado.laberintoBaja.hlsSv * 1e6, 3)}, H_ps = {fmt(resultado.laberintoBaja.hpsSv * 1e6, 3)},
                  H_LT = {fmt(resultado.laberintoBaja.hltSv * 1e6, 3)} µSv/sem → <b>H_Tot = {fmt(resultado.laberintoBaja.hTotSv * 1e6, 3)} µSv/sem</b>
                </Resultado>
              )}
              {alta && (
                <>
                  <h4 className="pt-2 text-sm font-semibold">Neutrones y gamma de captura (NCRP 151, ec. 2.15 a 2.18)</h4>
                  <CampoSelect
                    etiqueta="Cargar Qn y H₀ de un equipo (Tabla B.9)"
                    valor={null}
                    vacio="Elegir equipo de referencia…"
                    opciones={equipos.map((f, i) => ({ valor: i, etiqueta: `${f.vendedor} ${f.modelo} · ${f.energiaNominalMV} MV (Qn ${f.qnX1e12}×10¹², H₀ ${f.h0MSvGy} mSv/Gy)` }))}
                    onCambio={(i) => {
                      const f = equipos[i];
                      if (f) actualizar((d) => ({ ...d, laberinto: { ...d.laberinto, alta: { ...d.laberinto.alta, qnX1e12: f.qnX1e12, h0MSvGy: f.h0MSvGy ?? null } } }));
                    }}
                  />
                  <div className="grid gap-3 sm:grid-cols-4">
                    <CampoNumero etiqueta="Qn" unidad="×10¹² n/Gy" valor={l.alta.qnX1e12} onCambio={(v) => setAlta("qnX1e12", v)} />
                    <CampoNumero etiqueta="H₀ a 1,41 m" unidad="mSv/Gy" valor={l.alta.h0MSvGy} onCambio={(v) => setAlta("h0MSvGy", v)} />
                    <CampoNumero etiqueta="β (blindaje cabezal)" valor={l.alta.beta} onCambio={(v) => setAlta("beta", v)} ayuda="1 plomo, 0,85 tungsteno" />
                    <CampoNumero etiqueta="d₁: isocentro → punto A" unidad="m" valor={l.alta.d1M} onCambio={(v) => setAlta("d1M", v)} />
                    <CampoNumero etiqueta="d₂: punto A → puerta" unidad="m" valor={l.alta.d2M} onCambio={(v) => setAlta("d2M", v)} />
                    <CampoNumero etiqueta="S₀: entrada interior" unidad="m²" valor={l.alta.s0M2} onCambio={(v) => setAlta("s0M2", v)} />
                    <CampoNumero etiqueta="S₁: sección del laberinto" unidad="m²" valor={l.alta.s1M2} onCambio={(v) => setAlta("s1M2", v)} />
                    <CampoNumero etiqueta="S_r: superficie de la sala" unidad="m²" valor={l.alta.srM2} onCambio={(v) => setAlta("srM2", v)} />
                  </div>
                  {resultado.laberintoAlta && Number.isFinite(resultado.laberintoAlta.phiA) && (
                    <Resultado estado="info">
                      H_n,D = {fmt(resultado.laberintoAlta.hnDSvPorGy, 3)} Sv/Gy → H_n = {fmt(resultado.laberintoAlta.hnSv * 1e6, 3)} µSv/sem ·
                      φ_A = {fmt(resultado.laberintoAlta.phiA, 3)} m⁻²/Gy, h = {fmt(resultado.laberintoAlta.hSvPorGy, 3)} Sv/Gy → H_cg = {fmt(resultado.laberintoAlta.hcgSv * 1e6, 3)} µSv/sem
                    </Resultado>
                  )}
                </>
              )}
            </div>
          )}

          <h4 className="text-sm font-semibold">Blindaje de la puerta</h4>
          {alta ? <Formula>espesor = TVL × log₁₀(H / objetivo) · BPE para neutrones (TVL {p?.tvlBPECm ?? 4.5} cm) · plomo para gamma de captura (TVL {p?.tvlPlomoCm ?? 6.1} cm)</Formula>
            : <Formula>B_puerta = objetivo / H_Tot · espesor = n × TVL del material</Formula>}
          {p ? (
            <div className="space-y-2">
              <Resultado estado={p.cumple ? "ok" : "alerta"}>
                Objetivo en la puerta: {fmt(p.objetivoSv * 1e6)} µSv/sem (P/T). Sin puerta llegan {fmt(p.hSinPuertaSv * 1e6, 2)} µSv/sem: {p.cumple ? "no se necesita blindaje adicional en la puerta." : "la puerta debe blindarse."}
              </Resultado>
              {alta && !p.cumple && (
                <Resultado estado="info">
                  Polietileno borado (BPE): <b>{fmt(p.espesorBPECm, 1)} cm</b> · Plomo: <b>{fmt(p.espesorPlomoCm, 1)} cm</b> (objetivo repartido en partes iguales entre neutrones y gamma de captura).
                </Resultado>
              )}
              {!alta && !p.cumple && (
                <Resultado estado="info">
                  B = {fmt(p.bPuerta, 3)}, n = {fmt(p.nPuerta)} TVL → {p.espesorPuertaCm !== null ? <b>{fmt(p.espesorPuertaCm, 2)} cm</b> : "ingrese el TVL del material para obtener el espesor"}.
                </Resultado>
              )}
            </div>
          ) : (
            <Resultado estado="info">Ingrese la zona, el factor T y la dosis en la puerta para calcular su blindaje.</Resultado>
          )}
        </>
      )}

      <h4 className="text-sm font-semibold">Ductos y penetraciones</h4>
      <div className="space-y-1.5">
        <Casilla etiqueta="Los ductos atraviesan una barrera secundaria, nunca la franja primaria" valor={l.ductoPorBarreraSecundaria} onCambio={(v) => set({ ductoPorBarreraSecundaria: v })} />
        <Casilla etiqueta="Los ductos pasan en ángulo o con codos, no en línea recta" valor={l.ductoConAnguloOCodos} onCambio={(v) => set({ ductoConAnguloOCodos: v })} />
        <Casilla etiqueta="Los ductos van sobre el techo del laberinto, cerca de la entrada exterior" valor={l.ductoSobreTechoLaberinto} onCambio={(v) => set({ ductoSobreTechoLaberinto: v })} />
      </div>
      <Nota>El factor 2,64 supone ángulos de gantry distribuidos de forma pareja; con TBI u otras distribuciones no uniformes no es válido. Sobre 10 MV, la captura de neutrones en el hormigón emite gamma de hasta ~8 MeV (2,2 MeV en hidrógeno).</Nota>
    </div>
  );
}

// ============================================================================
// PASO 6 - LEVANTAMIENTO RADIOMETRICO
// ============================================================================

export function PasoLevantamiento({ diseno, actualizar, resultado }: PasoProps) {
  const lv = diseno.levantamiento;
  const set = (c: Partial<typeof lv>) => actualizar((d) => ({ ...d, levantamiento: { ...d.levantamiento, ...c } }));
  const setM = (id: string, c: Partial<(typeof lv.mediciones)[number]>) =>
    actualizar((d) => ({ ...d, levantamiento: { ...d.levantamiento, mediciones: d.levantamiento.mediciones.map((m) => (m.id === id ? { ...m, ...c } : m)) } }));
  const agregar = () =>
    actualizar((d) => ({
      ...d,
      levantamiento: {
        ...d.levantamiento,
        mediciones: [...d.levantamiento.mediciones, { id: nuevoId("m"), punto: "", barreraId: "", idrMicroSvH: null, d0GyH: null, factorU: null, factorT: null, pMicroSvSemana: null }],
      },
    }));
  const quitar = (id: string) => actualizar((d) => ({ ...d, levantamiento: { ...d.levantamiento, mediciones: d.levantamiento.mediciones.filter((m) => m.id !== id) } }));
  const alta = esAltaEnergia(diseno.general.energiaMV);

  return (
    <div className="space-y-4">
      <QueHacer>Registre el levantamiento radiométrico de la sala terminada: instrumentos, condiciones y, para cada punto, la tasa de dosis medida. El sistema verifica cada barrera con la tasa de dosis promediada en el tiempo.</QueHacer>
      <p className="text-sm">
        El blindaje existe solo tal como se construyó. Antes del uso clínico se verifica con un <b>levantamiento radiométrico</b> de la sala terminada (IAEA SRS 47).
        Las barreras primarias se miden con el haz apuntando a cada una, a la energía y tasa máximas, con el campo más grande y el colimador a 45°.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto etiqueta="Fecha del levantamiento" valor={lv.fecha} onCambio={(v) => set({ fecha: v })} placeholder="AAAA-MM-DD" />
        <CampoTexto etiqueta="Instrumentos (marca, modelo, calibración)" valor={lv.instrumentos} onCambio={(v) => set({ instrumentos: v })} />
      </div>
      <div className="space-y-1.5">
        <Casilla etiqueta="Detector rápido de barrido para buscar defectos (fisuras, ductos, juntas)" valor={lv.instrumentoBarrido} onCambio={(v) => set({ instrumentoBarrido: v })} />
        <Casilla etiqueta="Monitor con cámara de ionización para tasas de dosis" valor={lv.camaraIonizacion} onCambio={(v) => set({ camaraIonizacion: v })} />
        <Casilla etiqueta={`Detector de neutrones${alta ? " (obligatorio a 10 MV o más)" : " (solo a 10 MV o más)"}`} valor={lv.detectorNeutrones} onCambio={(v) => set({ detectorNeutrones: v })} />
        <Casilla etiqueta="Medición a energía y tasa máximas, campo máximo, colimador a 45°" valor={lv.condicionesMaximas} onCambio={(v) => set({ condicionesMaximas: v })} />
      </div>
      {alta && !lv.detectorNeutrones && <Resultado estado="alerta">A {diseno.general.energiaMV} MV debe medirse también la dosis de neutrones.</Resultado>}
      <Formula>R_W = IDR × W × U / D₀ · adecuada si R_W × T ≤ P</Formula>
      <div className="space-y-3">
        {lv.mediciones.map((m) => {
          const r = resultado.mediciones.find((x) => x.m.id === m.id)?.r;
          return (
            <div key={m.id} className="rounded-lg border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <CampoTexto etiqueta="Punto de medición" valor={m.punto} onCambio={(v) => setM(m.id, { punto: v })} />
                <CampoSelect
                  etiqueta="Barrera"
                  valor={m.barreraId || null}
                  vacio="Elegir barrera…"
                  opciones={diseno.barreras.map((b) => ({ valor: b.id, etiqueta: `${b.nombre} · ${b.recinto || "—"}` }))}
                  onCambio={(id) => {
                    const b = diseno.barreras.find((x) => x.id === id);
                    setM(m.id, { barreraId: id, factorT: b?.factorT ?? m.factorT, factorU: b ? (b.tipo === "primaria" ? b.factorU : 1) : m.factorU, pMicroSvSemana: b ? pMicro(b.zona) : m.pMicroSvSemana, punto: m.punto || (b ? `Detrás de ${b.nombre.toLowerCase()}` : "") });
                  }}
                />
                <CampoNumero etiqueta="IDR medida" unidad="µSv/h" valor={m.idrMicroSvH} onCambio={(v) => setM(m.id, { idrMicroSvH: v })} />
                <CampoNumero etiqueta="Tasa de salida D₀ a 1 m" unidad="Gy/h" valor={m.d0GyH} onCambio={(v) => setM(m.id, { d0GyH: v })} ayuda="Ej. 6 Gy/min = 360 Gy/h" />
                <CampoNumero etiqueta="U" valor={m.factorU} onCambio={(v) => setM(m.id, { factorU: v })} />
                <CampoNumero etiqueta="T" valor={m.factorT} onCambio={(v) => setM(m.id, { factorT: v })} />
                <CampoNumero etiqueta="P" unidad="µSv/sem" valor={m.pMicroSvSemana} onCambio={(v) => setM(m.id, { pMicroSvSemana: v })} />
                <div className="flex items-end justify-end"><Button type="button" variant="ghost" size="sm" onClick={() => quitar(m.id)}>Quitar</Button></div>
              </div>
              <div className="mt-3">
                {r ? (
                  <Resultado estado={r.adecuada ? "ok" : "error"}>
                    R_W = {fmt(m.idrMicroSvH)} × {fmt(resultado.carga?.wGySemana)} × {fmt(m.factorU, 3)} / {fmt(m.d0GyH)} = <b>{fmt(r.rwMicroSvSemana)} µSv/sem</b>;
                    × T = {fmt(r.dosisSemanalMicroSv)} µSv/sem {r.adecuada ? `≤ ${fmt(m.pMicroSvSemana)}: barrera adecuada.` : `> ${fmt(m.pMicroSvSemana)}: barrera NO adecuada, revisar.`}
                  </Resultado>
                ) : (
                  <Resultado estado="info">Complete IDR, D₀, U, T y P (y W en el paso 1).</Resultado>
                )}
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" onClick={agregar}>+ Agregar medición</Button>
      </div>
      <Nota>La seguridad de la instalación la demuestran en conjunto el cálculo, una construcción de calidad, el levantamiento y la autorización regulatoria; ninguno basta por sí solo.</Nota>
    </div>
  );
}

// ============================================================================
// PASO 7 - REGISTRO DE DISENO
// ============================================================================

export const PASOS_PROCESO: { clave: keyof DisenoLinac["proceso"]; texto: string }[] = [
  { clave: "sitio", texto: "Definir los servicios, seleccionar y evaluar el sitio." },
  { clave: "equiposYCarga", texto: "Definir equipos, energías y carga de trabajo (incluye IMRT, TBI y QA)." },
  { clave: "colindancias", texto: "Identificar cada recinto vecino: ocupación y objetivos de diseño." },
  { clave: "calculos", texto: "Calcular barreras primarias y secundarias, laberinto, puerta y neutrones (alta energía)." },
  { clave: "coordinacionArquitectura", texto: "Coordinar con arquitectura y estructuras; diseñar penetraciones." },
  { clave: "sistemasSeguridad", texto: "Sistemas de seguridad: enclavamientos, último en salir, luces de advertencia, parada de emergencia." },
  { clave: "construccionInspeccion", texto: "Construir e inspeccionar: densidad, vaciado continuo, camisas, traslape de la puerta; planos as-built." },
  { clave: "levantamientoInforme", texto: "Levantamiento radiométrico e informe." },
  { clave: "autorizacion", texto: "Obtener la autorización regulatoria y reevaluar ante cualquier cambio." },
];

export function PasoRegistro({ diseno, actualizar, resultado, onExcel, onPdf, exportando }: PasoProps & { onExcel: () => void; onPdf: () => void; exportando: boolean }) {
  const filas = construirFilasResumen(diseno, resultado);
  return (
    <div className="space-y-4">
      <QueHacer>Revise el resumen del búnker, marque las etapas del proceso cumplidas y descargue el registro de diseño en Excel o PDF.</QueHacer>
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
        {PASOS_PROCESO.map((p, i) => (
          <Casilla key={p.clave} etiqueta={`${i + 1}. ${p.texto}`} valor={diseno.proceso[p.clave]} onCambio={(v) => actualizar((d) => ({ ...d, proceso: { ...d.proceso, [p.clave]: v } }))} />
        ))}
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Notas y supuestos</span>
        <textarea
          className="min-h-[90px] w-full rounded-md border border-input bg-background p-2.5 text-sm"
          value={diseno.notas}
          onChange={(e) => actualizar((d) => ({ ...d, notas: e.target.value }))}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onExcel} loading={exportando}>Descargar Excel</Button>
        <Button type="button" variant="outline" onClick={onPdf} loading={exportando}>Descargar PDF</Button>
      </div>
      <Nota>Cálculo de apoyo basado en NCRP 151 (2005) e IAEA SRS 47 (2006). Una instalación real debe ser diseñada y verificada por un experto calificado con la normativa vigente y aprobada por la autoridad regulatoria.</Nota>
    </div>
  );
}

export interface FilaResumen {
  elemento: string;
  resultado: string;
  estado: string;
}

export function construirFilasResumen(d: DisenoLinac, r: ResultadoDiseno): FilaResumen[] {
  const filas: FilaResumen[] = [];
  filas.push({
    elemento: "Carga de trabajo W / W_L",
    resultado: r.carga ? `${fmt(r.carga.wGySemana)} / ${fmt(r.carga.wlGySemana)} Gy/sem` : "—",
    estado: r.carga ? "Calculada" : "Pendiente",
  });
  for (const { barrera: b, r: x } of r.primarias) {
    filas.push({
      elemento: `${b.nombre} (primaria, ${b.recinto || "—"})`,
      resultado: x ? `${fmt(x.espesorCm, 1)} cm hormigón · franja ${fmt(x.anchoFranjaM)} m` : "—",
      estado: !x ? "Pendiente" : x.cumpleProyectado === false ? "Proyectado insuficiente" : x.cumpleProyectado ? "Proyectado cumple" : "Calculada",
    });
  }
  for (const { barrera: b, r: x } of r.secundarias) {
    filas.push({
      elemento: `${b.nombre} (secundaria, ${b.recinto || "—"})`,
      resultado: x ? `${fmt(x.espesorFinalCm, 1)} cm hormigón (fuga ${fmt(x.espesorFugaCm, 1)}${x.espesorDispersionCm !== null ? `, dispersión ${fmt(x.espesorDispersionCm, 1)}` : ""})` : "—",
      estado: !x ? "Pendiente" : x.requiereRevision ? "Requiere revisión" : x.cumpleProyectado === false ? "Proyectado insuficiente" : x.cumpleProyectado ? "Proyectado cumple" : "Calculada",
    });
  }
  if (d.laberinto.tieneLaberinto) {
    const p = r.puerta;
    let res = "—";
    if (p) {
      if (p.cumple) res = "Sin blindaje adicional";
      else if (esAltaEnergia(d.general.energiaMV)) res = `BPE ${fmt(p.espesorBPECm, 1)} cm + plomo ${fmt(p.espesorPlomoCm, 1)} cm`;
      else res = p.espesorPuertaCm !== null ? `${fmt(p.espesorPuertaCm, 2)} cm (n = ${fmt(p.nPuerta)} TVL)` : `n = ${fmt(p.nPuerta)} TVL`;
    }
    filas.push({ elemento: `Puerta del laberinto, ${d.general.energiaMV} MV`, resultado: res, estado: p ? "Calculada" : "Pendiente" });
  }
  for (const { m, r: x } of r.mediciones) {
    filas.push({
      elemento: `Levantamiento: ${m.punto || "punto sin nombre"}`,
      resultado: x ? `R_W × T = ${fmt(x.dosisSemanalMicroSv)} µSv/sem (P = ${fmt(m.pMicroSvSemana)})` : "—",
      estado: !x ? "Pendiente" : x.adecuada ? "Adecuada" : "No adecuada",
    });
  }
  return filas;
}
