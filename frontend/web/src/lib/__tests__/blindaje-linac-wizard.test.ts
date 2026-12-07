import { describe, expect, it } from "vitest";
import {
  barreraVacia,
  calcularAnchoFranjaPrimaria,
  calcularCargaTrabajo,
  calcularDiseno,
  calcularMedicion,
  calcularPrimaria,
  calcularPuerta,
  calcularSecundaria,
  disenoVacio,
  normalizarDiseno,
  ubicacionesPrimarias,
} from "@/lib/blindaje-linac-wizard";

const carga = { pacientesDia: 40, diasSemana: 5, gyPorPaciente: 2.5, gyAdicionalSemana: 0, fraccionIMRT: 1, factorIMRT: 3 };

describe("asistente bunker LINAC - NCRP 151", () => {
  it("paso 1: W y W_L con factor IMRT", () => {
    const r = calcularCargaTrabajo(carga)!;
    expect(r.wGySemana).toBeCloseTo(500);
    expect(r.wlGySemana).toBeCloseTo(1500);
    const mixto = calcularCargaTrabajo({ ...carga, fraccionIMRT: 0.5 })!;
    expect(mixto.wlGySemana).toBeCloseTo(500 * (0.5 + 0.5 * 3));
    expect(calcularCargaTrabajo({ ...carga, pacientesDia: null })).toBeNull();
  });

  it("paso 2: barreras primarias segun eje de giro", () => {
    expect(ubicacionesPrimarias("norte_sur")).toEqual(["este", "oeste", "techo", "piso"]);
    expect(ubicacionesPrimarias("este_oeste")).toContain("norte");
  });

  it("paso 3: barrera primaria 6 MV, oficina no controlada", () => {
    const b = { ...barreraVacia("este", "primaria"), factorT: 1, distanciaM: 6, factorU: 0.25, zona: "no_controlada" as const };
    const r = calcularPrimaria(b, 500, "6")!;
    expect(r.b).toBeCloseTo(5.76e-6, 8);
    expect(r.n).toBeCloseTo(5.24, 2);
    expect(r.espesorCm).toBeCloseTo(37 + (r.n - 1) * 33, 6);
    expect(r.espesorCm).toBeGreaterThan(176);
    expect(r.espesorCm).toBeLessThan(178);
    expect(calcularAnchoFranjaPrimaria(6)).toBeCloseTo(0.4 * Math.SQRT2 * 6 + 0.6, 6);
    expect(r.cumpleProyectado).toBeNull();
    expect(calcularPrimaria({ ...b, espesorProyectadoCm: 180 }, 500, "6")!.cumpleProyectado).toBe(true);
  });

  it("paso 4: barrera secundaria por fuga y regla de dos fuentes", () => {
    const c = calcularCargaTrabajo(carga)!;
    const b = { ...barreraVacia("norte", "secundaria"), factorT: 1, distanciaFugaM: 5, distanciaSecM: null };
    const solo = calcularSecundaria(b, c, "6")!;
    expect(solo.bFuga).toBeCloseTo(3.333e-4, 6);
    expect(solo.espesorFugaCm).toBeCloseTo(34 + (solo.nFuga - 1) * 29, 6);
    expect(solo.espesorFinalCm).toBeCloseTo(solo.espesorFugaCm, 6);
    const conDisp = calcularSecundaria({ ...b, distanciaSecM: 5 }, c, "6")!;
    expect(conDisp.espesorDispersionCm).not.toBeNull();
    expect(conDisp.espesorFinalCm).toBeGreaterThanOrEqual(Math.max(conDisp.espesorFugaCm, conDisp.espesorDispersionCm!));
  });

  it("paso 5: puerta alta energia en modo directo", () => {
    const d = disenoVacio();
    d.general.energiaMV = "18";
    d.carga = carga;
    d.laberinto.zonaPuerta = "no_controlada";
    d.laberinto.factorTPuerta = 1;
    d.laberinto.hNeutronesDirectoMicroSv = 300;
    d.laberinto.hGammaDirectoMicroSv = 160;
    const r = calcularDiseno(d).puerta!;
    expect(r.objetivoSv).toBeCloseTo(20e-6);
    expect(r.espesorBPECm).toBeCloseTo(4.5 * Math.log10(300 / 10), 6);
    expect(r.espesorPlomoCm).toBeCloseTo(6.1 * Math.log10(160 / 10), 6);
    expect(r.cumple).toBe(false);
  });

  it("paso 5: puerta baja energia necesita TVL del material", () => {
    const d = disenoVacio();
    d.carga = carga;
    d.laberinto.hTotDirectoMicroSv = 50;
    d.laberinto.zonaPuerta = "controlada";
    d.laberinto.tvlPuertaBajaEnergiaCm = 0.5;
    const r = calcularDiseno(d).puerta!;
    expect(r.cumple).toBe(true);
    expect(r.espesorPuertaCm).toBe(0);
    expect(calcularPuerta({ ...d.laberinto, factorTPuerta: null }, "6", null, null)).toBeNull();
  });

  it("paso 6: levantamiento con tasa promediada en el tiempo", () => {
    const r = calcularMedicion({ id: "m", punto: "Oficina", barreraId: "", idrMicroSvH: 10, d0GyH: 360, factorU: 0.25, factorT: 1, pMicroSvSemana: 20 }, 500)!;
    expect(r.rwMicroSvSemana).toBeCloseTo(3.47, 2);
    expect(r.adecuada).toBe(true);
  });

  it("normaliza un JSON parcial guardado", () => {
    const d = normalizarDiseno({ general: { nombre: "Bunker 1" }, barreras: [{ ubicacion: "este", tipo: "primaria", factorT: 1 }] });
    expect(d.general.nombre).toBe("Bunker 1");
    expect(d.general.energiaMV).toBe("6");
    expect(d.barreras[0]?.factorU).toBe(0.25);
    expect(d.laberinto.modo).toBe("directo");
  });
});
