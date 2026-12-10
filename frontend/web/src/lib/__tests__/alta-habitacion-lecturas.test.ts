import { describe, expect, it } from "vitest";
import { DETECTOR_ACTA_DEFAULT, calcularPunto, leerLecturas } from "@/lib/alta-habitacion";

describe("leerLecturas", () => {
  it("promedia varias lecturas con coma decimal", () => {
    const r = leerLecturas("8 9 7,5");
    expect(r.n).toBe(3);
    expect(r.media).toBeCloseTo(8.1667, 3);
  });
  it("marca valores no numéricos", () => {
    expect(leerLecturas("8 x").invalido).toBe(true);
    expect(leerLecturas("").media).toBeNull();
  });
});

describe("calcularPunto con lecturas promediadas", () => {
  it("con una lectura reproduce el límite de detección histórico (4,65·√(RB/t))", () => {
    const r = calcularPunto(10, 3, 30, DETECTOR_ACTA_DEFAULT);
    const esperado = (2.71 / 10 + 4.65 * Math.sqrt(3 / 10)) / (0.15 * 15);
    expect(r.mda!).toBeCloseTo(esperado, 2); // 3,29·√2 = 4,653
  });
  it("más lecturas reducen la incertidumbre y el límite de detección", () => {
    const a = calcularPunto(10, 3, 30, DETECTOR_ACTA_DEFAULT);
    const b = calcularPunto(10, 3, 30, DETECTOR_ACTA_DEFAULT, { nLecturas: 3, nFondo: 3 });
    expect(b.bqCm2).toBeCloseTo(a.bqCm2!, 6);
    expect(b.incertidumbre!).toBeLessThan(a.incertidumbre!);
    expect(b.mda!).toBeLessThan(a.mda!);
  });
});
