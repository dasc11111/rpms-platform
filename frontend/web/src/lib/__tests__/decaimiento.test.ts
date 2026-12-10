import { describe, it, expect } from "vitest";
import {
  calcular, convertirActividad, ajustarExponencial, analizarSerie, agrupar, aHoras, semanaIso, clavePeriodo,
} from "@/lib/decaimiento";

describe("calculadora de decaimiento", () => {
  it("una vida media deja la mitad", () => {
    const r = calcular("final", { tMediaH: 6.01, a0: 1000, tH: 6.01 });
    if (typeof r === "string") throw new Error(r);
    expect(r.a).toBeCloseTo(500, 6);
    expect(r.vidasMedias).toBeCloseTo(1, 9);
    expect(r.factor).toBeCloseTo(0.5, 9);
  });
  it("Mo-99 tras 24 h", () => {
    const r = calcular("final", { tMediaH: 65.94, a0: 100, tH: 24 });
    if (typeof r === "string") throw new Error(r);
    expect(r.a).toBeCloseTo(100 * Math.pow(0.5, 24 / 65.94), 9);
  });
  it("calcula tiempo y actividad inicial", () => {
    const t = calcular("tiempo", { tMediaH: aHoras(8.02, "d"), a0: 200, a: 50 });
    if (typeof t === "string") throw new Error(t);
    expect(t.tH / 24).toBeCloseTo(16.04, 6);
    const i = calcular("inicial", { tMediaH: 10, a: 25, tH: 20 });
    if (typeof i === "string") throw new Error(i);
    expect(i.a0).toBeCloseTo(100, 9);
  });
  it("valida entradas", () => {
    expect(typeof calcular("final", { tMediaH: 0, a0: 1, tH: 1 })).toBe("string");
    expect(typeof calcular("final", { tMediaH: 1, tH: 1 })).toBe("string");
  });
  it("convierte unidades", () => {
    expect(convertirActividad(1, "mCi", "MBq")).toBeCloseTo(37, 9);
    expect(convertirActividad(1, "Ci", "GBq")).toBeCloseTo(37, 9);
    expect(convertirActividad(1000, "kBq", "MBq")).toBeCloseTo(1, 12);
  });
});

describe("curva medida", () => {
  it("el ajuste recupera la vida media exacta", () => {
    const pts = [0, 24, 48, 72, 96].map((t) => ({ tH: t, a: 500 * Math.exp((-Math.LN2 / 65.94) * t) }));
    const a = ajustarExponencial(pts)!;
    expect(a.tMediaH).toBeCloseTo(65.94, 6);
    expect(a.a0).toBeCloseTo(500, 6);
    expect(a.r2).toBeCloseTo(1, 9);
  });
  it("con un solo punto no hay ajuste", () => {
    expect(ajustarExponencial([{ tH: 1, a: 1 }])).toBeNull();
  });
  it("desviación medida vs esperada y estado", () => {
    const s = { isotopo: "Mo-99", t_media_h: 65.94, a0: 1000, unidad: "mCi" as const, fecha_ref: "2026-12-07T08:00:00Z", tolerancia: 5 };
    const esperada24 = 1000 * Math.pow(0.5, 24 / 65.94);
    const r = analizarSerie(s, [
      { fecha_hora: "2026-12-08T08:00:00Z", actividad: esperada24 * 1.03 },
      { fecha_hora: "2026-12-07T08:00:00Z", actividad: 1000 },
    ]);
    expect(r.puntos[0]!.tH).toBe(0);
    expect(r.puntos[1]!.desviacion).toBeCloseTo(3, 6);
    expect(r.puntos[1]!.estado).toBe("ok");
    expect(r.estado).toBe("ok");
    expect(r.ajuste).not.toBeNull();
    const fuera = analizarSerie(s, [{ fecha_hora: "2026-12-08T08:00:00Z", actividad: esperada24 * 0.85 }]);
    expect(fuera.estado).toBe("fuera");
    expect(fuera.ajuste).toBeNull();
  });
});

describe("agrupación", () => {
  it("semana ISO", () => {
    expect(semanaIso("2026-12-07")).toEqual({ anio: 2026, semana: 50 });
    expect(semanaIso("2027-01-01")).toEqual({ anio: 2026, semana: 53 });
    expect(clavePeriodo("2026-12-07", "mes").etiqueta).toBe("dic 2026");
  });
  it("agrupa por mes y año", () => {
    const base = { isotopo: "Mo-99", t_media_h: 65.94, n: 5, desvMaxAbs: 2 };
    const g = agrupar([
      { ...base, id: 1, semana_inicio: "2026-11-02", tMediaEf: 66, difTMedia: 0.1, desvMedia: 1 },
      { ...base, id: 2, semana_inicio: "2026-11-09", tMediaEf: 65, difTMedia: -1.4, desvMedia: -1 },
      { ...base, id: 3, semana_inicio: "2026-12-07", tMediaEf: null, difTMedia: null, desvMedia: 3 },
    ], "mes");
    expect(g.map((x) => x.clave)).toEqual(["2026-11", "2026-12"]);
    expect(g[0]!.tMediaEf).toBeCloseTo(65.5, 9);
    expect(g[0]!.desvMedia).toBeCloseTo(0, 9);
    expect(g[1]!.tMediaEf).toBeNull();
    expect(agrupar([], "anio")).toEqual([]);
  });
});
