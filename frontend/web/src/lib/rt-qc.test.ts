import { describe, it, expect } from "vitest";
import { evaluarPrueba, evaluarFila, estadoDelPlan, modoDeUnidad } from "./rt-qc";

describe("evaluarPrueba", () => {
  it("dosis: desviación relativa", () => {
    const e = evaluarPrueba({ esperado: "100", obtenido: "100.2", tolerancia: "2%", unidad: "cGy" });
    expect(e.modo).toBe("relativa");
    expect(e.desviacion).toBe(0.2);
    expect(e.semaforo).toBe("verde");
  });
  it("geometría con esperado 0: diferencia absoluta (antes quedaba verde)", () => {
    const e = evaluarFila({ expected_value: "0", obtained_value: "3.5", tolerance: "2", unit: "mm", status: "cumple" });
    expect(e.modo).toBe("absoluta");
    expect(e.desviacion).toBe(3.5);
    expect(e.semaforo).toBe("rojo");
    expect(e.cumple).toBe(false);
  });
  it("geometría 10→15 mm no se expresa como 50 %", () => {
    const e = evaluarFila({ expected_value: "10", obtained_value: "15", tolerance: "2", unit: "mm" });
    expect(e.desviacion).toBe(5);
    expect(e.desviacionPct).toBeNull();
  });
  it("banda amarilla entre 1 y 1,5 × tolerancia", () => {
    expect(evaluarPrueba({ esperado: 0, obtenido: 2.1, tolerancia: 1.5, unidad: "mm" }).semaforo).toBe("amarillo");
    expect(evaluarPrueba({ esperado: 100, obtenido: 102.9, tolerancia: 3, unidad: "%" }).semaforo).toBe("verde");
  });
  it("funcional", () => {
    expect(evaluarPrueba({ esperado: null, obtenido: null, tolerancia: null, unidad: "funcional", estadoFuncional: "no_cumple" }).semaforo).toBe("rojo");
    expect(modoDeUnidad("°")).toBe("absoluta");
    expect(modoDeUnidad("pp")).toBe("absoluta");
  });
  it("relativa con esperado 0 pide unidad absoluta", () => {
    expect(evaluarPrueba({ esperado: 0, obtenido: 1, tolerancia: 2, unidad: "%" }).semaforo).toBe("sin_dato");
  });
});

describe("estadoDelPlan", () => {
  it("marca vencidos y sin registro", () => {
    const filas = [
      { periodicity: "diario", test_name: "Constancia de salida de fotones", test_date: "2026-12-10", expected_value: "100", obtained_value: "100.5", tolerance: "3", unit: "%" },
      { periodicity: "mensual", test_name: "Exactitud de posicion de laminas", test_date: "2026-10-01", expected_value: "0", obtained_value: "0.4", tolerance: "1", unit: "mm" },
    ];
    const p = estadoDelPlan(filas, "2026-12-10");
    expect(p.find((x) => x.prueba.id === "d-out-x")!.estado).toBe("al_dia");
    expect(p.find((x) => x.prueba.id === "m-mlc")!.estado).toBe("vencida");
    expect(p.find((x) => x.prueba.id === "d-laser")!.estado).toBe("nunca");
  });
  it("el lunes cubre el viernes en los diarios", () => {
    const filas = [{ periodicity: "diario", test_name: "Constancia de salida de fotones", test_date: "2026-12-04", expected_value: "100", obtained_value: "100", tolerance: "3", unit: "%" }];
    expect(estadoDelPlan(filas, "2026-12-07")[0]!.estado).toBe("al_dia");
  });
});
