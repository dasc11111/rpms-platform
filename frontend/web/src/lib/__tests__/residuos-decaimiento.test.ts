import { describe, expect, it } from "vitest";
import {
  bqPorCm2, calcularDecaimiento, parametrosPorTipo, separarEtiquetaLote,
  filasDesdeEstadistica, tipoDesdeExcel, estadoResiduo, NUCLIDOS,
} from "../residuos-decaimiento";

describe("fórmulas de la planilla", () => {
  it("Bq/cm² = (CPS − fondo)·(100/15)/15", () => {
    expect(bqPorCm2(40, 2)).toBeCloseTo(16.8889, 3);
    expect(bqPorCm2(297, 3)).toBeCloseTo(130.6667, 3);
  });

  it("λ por radionúclido coincide con la planilla", () => {
    expect(NUCLIDOS["I-131"].lambdaDia).toBeCloseTo(0.0864, 3);
    expect(NUCLIDOS["Mo-99"].lambdaDia).toBeCloseTo(0.252, 3);
    expect(NUCLIDOS["Tc-99m"].lambdaDia).toBeCloseTo(2.769, 2);
  });

  it("generador Mo-99: igual a la fila 668 (LN(130,67/0,4)/0,252 ≈ 22,97 d)", () => {
    const r = calcularDecaimiento({ fechaDispensa: "2026-06-01", cps: 297, fondo: 3, params: parametrosPorTipo("generador_mo99") });
    expect(r.dias).toBeCloseTo(22.96, 1);
    expect(r.metodo).toBe("medicion");
    expect(r.fechaEliminacion).toBe("2026-06-24");
  });

  it("cortopunzante Tc-99m: fila 661 (LN(1132/0,4)/2,769 ≈ 2,87 d)", () => {
    const r = calcularDecaimiento({ fechaDispensa: "2026-05-20", cps: 2550, fondo: 3, params: parametrosPorTipo("cortopunzante_tc99m") });
    expect(r.dias).toBeCloseTo(2.87, 1);
    expect(r.fechaEliminacion).toBe("2026-05-23");
  });

  it("capacho I-131 usa la semivida del I-131", () => {
    const r = calcularDecaimiento({ fechaDispensa: "2026-06-08", cps: 40, fondo: 2, params: parametrosPorTipo("capacho_i131") });
    expect(r.dias).toBeCloseTo(Math.log(16.8889 / 0.4) / (Math.LN2 / 8.0252), 2);
    expect(r.diasEnteros).toBe(44);
  });

  it("bajo el límite: eliminable el mismo día (la planilla daba #NUM!)", () => {
    const r = calcularDecaimiento({ fechaDispensa: "2026-06-08", cps: 2, fondo: 2, params: parametrosPorTipo("capacho_i131") });
    expect(r.metodo).toBe("bajo_limite");
    expect(r.fechaEliminacion).toBe("2026-06-08");
  });

  it("sin medición: días de referencia (66/3/81)", () => {
    expect(calcularDecaimiento({ fechaDispensa: "2026-01-01", cps: null, fondo: null, params: parametrosPorTipo("generador_mo99") }).fechaEliminacion).toBe("2026-03-08");
    expect(calcularDecaimiento({ fechaDispensa: "2026-01-01", cps: null, fondo: null, params: parametrosPorTipo("cortopunzante_tc99m") }).diasEnteros).toBe(3);
    expect(calcularDecaimiento({ fechaDispensa: "2026-01-01", cps: null, fondo: null, params: parametrosPorTipo("almohada_i131") }).diasEnteros).toBe(81);
  });
});

describe("importación", () => {
  it("separa etiqueta y lote", () => {
    expect(separarEtiquetaLote("674/2052")).toEqual({ etiqueta: 674, lote: "2052" });
    expect(separarEtiquetaLote("668/4-20731")).toEqual({ etiqueta: 668, lote: "4-20731" });
    expect(separarEtiquetaLote(669)).toEqual({ etiqueta: 669, lote: null });
  });

  it("reconoce los tipos de la planilla", () => {
    expect(tipoDesdeExcel("CORTOPUNZANTE Tc99M")).toBe("cortopunzante_tc99m");
    expect(tipoDesdeExcel("BASURA BAÑO I-131")).toBe("basura_bano_i131");
    expect(tipoDesdeExcel("BASURA COMUN I-131")).toBe("basura_comun_i131");
    expect(tipoDesdeExcel("GENERADOR")).toBe("generador_mo99");
    expect(tipoDesdeExcel("Ejemplo")).toBeNull();
  });

  it("lee filas de la hoja Estadistica", () => {
    const { filas, omitidas } = filasDesdeEstadistica([
      ["GESTION DE RESIDUOS"],
      [null, "463/1027", 14, 5, null, null, 66, new Date(2025, 0, 30)],
      ["CAPACHO I-131", "674/2052", 2, 2, 0.2, 0, null, new Date(2026, 5, 8), null, null, null, null, null, 0, "OK", "DSC"],
      ["GENERADOR", "668/4-20731", 297, 3, 57, 130, null, 46174, null, null, 2, 2, 0.2, 0, "PENDIENTE", "PENDIENTE"],
      ["CAPACHO I-131", "", 2, 2],
    ]);
    expect(omitidas).toBe(1);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({ tipo: "capacho_i131", n_etiqueta: 674, n_lote: "2052", fecha_dispensa: "2026-06-08", eliminado: true, firma_opr: "DSC" });
    expect(filas[1]).toMatchObject({ tipo: "generador_mo99", n_lote: "4-20731", fecha_dispensa: "2026-06-01", eliminado: false, firma_opr: null, cps_final: 2 });
  });

  it("estado", () => {
    expect(estadoResiduo({ eliminado: false, fecha_eliminacion: "2026-01-01" }, "2026-02-01")).toBe("listo");
    expect(estadoResiduo({ eliminado: false, fecha_eliminacion: "2026-03-01" }, "2026-02-01")).toBe("en_decaimiento");
    expect(estadoResiduo({ eliminado: true, fecha_eliminacion: "2026-03-01" }, "2026-02-01")).toBe("eliminado");
  });
});
