import { describe, it, expect } from "vitest";
import { evaluarPunto, horasHazSemana, resumirLevantamiento, clasificarEventoDosis, evaluarVerificacion, itemsPara, verificacionVigente, porcentajeCumplimiento, sumarMeses, ITEMS_VERIFICACION, REQUISITOS } from "./rt-pr";

// 1000 Gy/semana a 6 Gy/min ⇒ 2,78 h de haz por semana
const C = { cargaGySemana: 1000, tasaIsocentroGyMin: 6 };

describe("levantamiento radiométrico (NS‑04.0 §1.2.1, NS‑02.0 §6)", () => {
  it("horas de haz = W / (Ḋ·60)", () => {
    expect(horasHazSemana(C)).toBeCloseTo(2.7778, 3);
    expect(Number.isNaN(horasHazSemana({ cargaGySemana: 0, tasaIsocentroGyMin: 6 }))).toBe(true);
  });

  it("punto de público dentro de 1 mSv/año", () => {
    // 2 µSv/h · 2,78 h · U 1 · T 1/5 = 1,11 µSv/sem ⇒ 0,056 mSv/año
    const e = evaluarPunto({ punto: "Pasillo", poblacion: "publico", ocupacion: 1 / 5, uso: 1, tasaUsvH: 2 }, C);
    expect(e.semanalUsv).toBeCloseTo(1.111, 2);
    expect(e.anualMsv).toBeCloseTo(0.0556, 3);
    expect(e.cumple).toBe(true);
    expect(e.semaforo).toBe("verde");
  });

  it("resta el fondo y marca rojo sobre la restricción del público", () => {
    // (40 − 0,1) µSv/h · 2,78 h · T 1 ⇒ 110,8 µSv/sem ⇒ 5,54 mSv/año > 1
    const e = evaluarPunto({ punto: "Sala de espera", poblacion: "publico", ocupacion: 1, uso: 1, tasaUsvH: 40, fondoUsvH: 0.1 }, C);
    expect(e.netaUsvH).toBeCloseTo(39.9, 5);
    expect(e.anualMsv).toBeCloseTo(5.542, 2);
    expect(e.cumple).toBe(false);
    expect(e.semaforo).toBe("rojo");
  });

  it("el mismo valor es aceptable para POE (5 mSv/año) pero amarillo sobre 50 %", () => {
    const e = evaluarPunto({ punto: "Consola", poblacion: "ocupacional", ocupacion: 1, uso: 1, tasaUsvH: 30 }, C);
    // 30·2,78·50/1000 = 4,17 mSv/año ⇒ 83 % de 5
    expect(e.anualMsv).toBeCloseTo(4.1667, 3);
    expect(e.semaforo).toBe("amarillo");
    expect(e.referencias.find((r) => r.id === "arn_opt")!.cumple).toBe(true); // ≤ 6
  });

  it("zona prohibida si la tasa supera 1 mSv/h (NS‑02.0 §4.2.1)", () => {
    const e = evaluarPunto({ punto: "Laberinto interior", poblacion: "ocupacional", ocupacion: 1 / 40, uso: 1, tasaUsvH: 1500 }, C);
    expect(e.prohibida).toBe(true);
  });

  it("resumen: veredicto y puntos de público que deben ser zona controlada", () => {
    const r = resumirLevantamiento([
      { punto: "A", poblacion: "publico", ocupacion: 1 / 5, uso: 1, tasaUsvH: 2 },
      { punto: "B", poblacion: "publico", ocupacion: 1, uso: 1, tasaUsvH: 40 },
    ], C);
    expect(r.veredicto).toBe("no_conforme");
    expect(r.noConformes).toBe(1);
    expect(r.publicoComoControlada).toEqual(["B"]);
    expect(r.peor!.punto).toBe("B");
    expect(resumirLevantamiento([], C).veredicto).toBe("incompleto");
  });
});

describe("verificación de barreras de seguridad", () => {
  it("la anual incluye a la mensual y la diaria", () => {
    expect(itemsPara("diaria").every((i) => i.frecuencia === "diaria")).toBe(true);
    expect(itemsPara("anual").length).toBe(ITEMS_VERIFICACION.length);
  });
  it("un enclavamiento de puerta no conforme bloquea el uso clínico", () => {
    const res = Object.fromEntries(itemsPara("diaria").map((i) => [i.id, "conforme" as const]));
    expect(evaluarVerificacion("diaria", res).aptoParaTratar).toBe(true);
    const r = evaluarVerificacion("diaria", { ...res, puerta_interrumpe: "no_conforme" });
    expect(r.aptoParaTratar).toBe(false);
    expect(r.bloqueantes.map((b) => b.id)).toEqual(["puerta_interrumpe"]);
    // la luz de haz falla pero no bloquea
    expect(evaluarVerificacion("diaria", { ...res, luz_haz: "no_conforme" }).aptoParaTratar).toBe(true);
  });
  it("la diaria del viernes cubre el fin de semana, no el lunes", () => {
    expect(verificacionVigente("diaria", "2026-12-11", "2026-12-13")).toBe(true); // vie → dom
    expect(verificacionVigente("diaria", "2026-12-11", "2026-12-14")).toBe(false); // vie → lun
    expect(verificacionVigente("mensual", "2026-11-15", "2026-12-11")).toBe(true);
  });
});

describe("eventos de dosis (ARPANSA RPS 14.3 §7, NS‑04.0 §1.3.10)", () => {
  it("clasifica por magnitud", () => {
    expect(clasificarEventoDosis(3, { total: false, sistematico: false }).nivel).toBe("registro");
    expect(clasificarEventoDosis(-7, { total: false, sistematico: false }).nivel).toBe("investigar");
    expect(clasificarEventoDosis(7, { total: false, sistematico: true }).nivel).toBe("notificar");
    expect(clasificarEventoDosis(12, { total: true, sistematico: false }).nivel).toBe("notificar");
  });
});

describe("programa", () => {
  it("ids únicos y con fuente", () => {
    expect(new Set(REQUISITOS.map((r) => r.id)).size).toBe(REQUISITOS.length);
    expect(new Set(ITEMS_VERIFICACION.map((r) => r.id)).size).toBe(ITEMS_VERIFICACION.length);
    expect(REQUISITOS.every((r) => r.fuentes.length > 0)).toBe(true);
  });
  it("porcentaje ignora no aplica / sin evaluar", () => {
    expect(porcentajeCumplimiento(["cumple", "parcial", "no_aplica", "sin_evaluar"])).toBe(75);
    expect(porcentajeCumplimiento(["no_aplica"])).toBeNull();
    expect(sumarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMeses("2026-12-11", 36)).toBe("2029-12-11");
  });
});
