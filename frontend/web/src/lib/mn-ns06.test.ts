import { describe, it, expect } from "vitest";
import {
  frotisDesdeCps, promedioLecturas, FROTIS_MAX_BQCM2,
  evaluarEgresoI131, factorDistancia, tasaA1m, periodoEfectivoHoras, I131, evaluarRecepcion, decaer, normalizarNuclido,
  grupoRadiotoxicidad, aplicaNs06, limiteSuperficial, evaluarDosisTrabajador, evaluarMedicion30, evaluarVerificacion, itemsPara,
  estadoDependencias, verificacionVigente, porcentajeCumplimiento, REQUISITOS, ITEMS_VERIFICACION, DEPENDENCIAS,
} from "./mn-ns06";

describe("egreso de pacientes con I‑131 (NS‑06.0 §2.3.2 d, OIEA SRS 63 Anexo II)", () => {
  it("reproduce la Tabla II‑2: 0,07 mSv/h a 1 m ≈ 5 mSv al cuidador", () => {
    const r = evaluarEgresoI131({ actividadAdministradaMBq: 3700, tasaMedidaUsvH: 70, distanciaMedicionM: 1 });
    expect(r.cuidador.dosisMsv).toBeCloseTo(4.86, 1);
    expect(r.retenidaMBq).toBeCloseTo(1200, 0);
    expect(r.tabla.cumple5).toBe(true);
    expect(r.periodoFisico).toBe(true);
  });

  it("calcula los días de restricción para que el público no supere 1 mSv", () => {
    const r = evaluarEgresoI131({ actividadAdministradaMBq: 5550, tasaMedidaUsvH: 25, distanciaMedicionM: 1 });
    expect(r.cuidador.cumple).toBe(true);
    expect(r.publico.cumple).toBe(false);
    // D∞ = 25·1·0,25·(192,6/ln2)/1000 = 1,737 mSv ⇒ t = 277,9 h · ln(1,737) ≈ 6,4 d ⇒ 7
    expect(r.publico.dosisMsv).toBeCloseTo(1.737, 2);
    expect(r.publico.diasRestriccion).toBe(7);
    expect(r.egresoAutorizable).toBe(true);
  });

  it("no autoriza el egreso si el cuidador supera 5 mSv", () => {
    const r = evaluarEgresoI131({ actividadAdministradaMBq: 5550, tasaMedidaUsvH: 120, distanciaMedicionM: 1 });
    expect(r.egresoAutorizable).toBe(false);
    expect(r.texto).toMatch(/No egresar/);
  });

  it("usa la medición inicial para la actividad retenida (A_R = A₀·D/D₀)", () => {
    const r = evaluarEgresoI131({ actividadAdministradaMBq: 3700, tasaMedidaUsvH: 20, distanciaMedicionM: 1, tasaInicial1mUsvH: 200 });
    expect(r.metodoRetenida).toBe("medicion_inicial");
    expect(r.retenidaMBq).toBeCloseTo(370, 6);
  });

  it("factor de distancia: x^-1,5 bajo 3 m, inverso del cuadrado desde 3 m", () => {
    expect(factorDistancia(1)).toBe(1);
    expect(factorDistancia(2)).toBeCloseTo(Math.pow(2, -1.5), 9);
    expect(factorDistancia(6)).toBeCloseTo(Math.pow(3, -1.5) / 4, 9);
    expect(tasaA1m(factorDistancia(2) * 50, 2)).toBeCloseTo(50, 9);
  });

  it("período efectivo con lecturas seriadas, acotado al físico", () => {
    expect(periodoEfectivoHoras({ horas: 0, tasa: 100 }, { horas: 24, tasa: 50 })).toBeCloseTo(24, 6);
    expect(periodoEfectivoHoras({ horas: 0, tasa: 100 }, { horas: 24, tasa: 99.9 })).toBeCloseTo(I131.tMedioDias * 24, 6);
    expect(periodoEfectivoHoras({ horas: 0, tasa: 100 }, { horas: 24, tasa: 120 })).toBeNull();
  });
});

describe("recepción de bultos (NS‑06.0 §2.3.2 a)", () => {
  it("corrige por decaimiento y evalúa la tolerancia", () => {
    const r = evaluarRecepcion({ nuclido: "I-131", actividadDeclarada: 100, fechaCalibracion: "2026-12-01T12:00", actividadMedida: 92, fechaMedicion: "2026-12-02T12:00", integridad: true });
    expect(r.esperada).toBeCloseTo(100 * Math.exp(-Math.LN2 / 8.0252), 3);
    expect(Math.abs(r.desviacionPct!)).toBeLessThan(10);
    expect(r.aceptable).toBe(true);
  });
  it("rechaza bulto dañado, sobre el límite o contaminado", () => {
    const r = evaluarRecepcion({ nuclido: "Mo-99", actividadDeclarada: 10, fechaCalibracion: null, actividadMedida: 12, fechaMedicion: null, limiteAutorizado: 11, integridad: false, frotisBqCm2: 6 });
    expect(r.superaLimite).toBe(true);
    expect(r.frotisOk).toBe(false);
    expect(r.aceptable).toBe(false);
    expect(r.observaciones.length).toBe(3);
  });
  it("categoría del bulto por IT y tasa de contacto (SSR‑6)", () => {
    expect(evaluarRecepcion({ nuclido: "Tc-99m", actividadDeclarada: 1, fechaCalibracion: null, actividadMedida: null, fechaMedicion: null, integridad: true, contactoUsvH: 3, unMetroUsvH: 0.2 }).categoria).toBe("I-BLANCA");
    expect(evaluarRecepcion({ nuclido: "Mo-99", actividadDeclarada: 1, fechaCalibracion: null, actividadMedida: null, fechaMedicion: null, integridad: true, contactoUsvH: 300, unMetroUsvH: 8 }).categoria).toBe("II-AMARILLA");
    expect(evaluarRecepcion({ nuclido: "Mo-99", actividadDeclarada: 1, fechaCalibracion: null, actividadMedida: null, fechaMedicion: null, integridad: true, contactoUsvH: 900, unMetroUsvH: 30 }).categoria).toBe("III-AMARILLA");
  });
  it("decaimiento del inventario", () => {
    expect(decaer(100, "Tc-99m", 6.006)).toBeCloseTo(50, 1);
    expect(decaer(100, "Desconocido", 10)).toBe(100);
  });
});

describe("Anexos A y B", () => {
  it("normaliza nombres de radionúclidos", () => {
    expect(normalizarNuclido("TC-99M")).toBe("Tc-99m");
    expect(normalizarNuclido("I131")).toBe("I-131");
    expect(normalizarNuclido("99mTc")).toBe("Tc-99m");
    expect(normalizarNuclido("lu-177")).toBe("Lu-177");
  });
  it("grupos de radiotoxicidad del Anexo A", () => {
    expect(grupoRadiotoxicidad("I-131")).toBe(2);
    expect(grupoRadiotoxicidad("MO-99")).toBe(2);
    expect(grupoRadiotoxicidad("Tc-99m")).toBe(3);
    expect(grupoRadiotoxicidad("Y-90")).toBe(1);
    expect(grupoRadiotoxicidad("F-18")).toBe(3);
    expect(aplicaNs06(["TC-99M", "F-18"]).aplica).toBe(false);
    expect(aplicaNs06(["TC-99M", "I-131"]).grupos12).toEqual(["I-131"]);
  });
  it("límites derivados del Anexo B", () => {
    expect(limiteSuperficial("I-131", "controlada").bqcm2).toBe(30);
    expect(limiteSuperficial("I-131", "supervisada").bqcm2).toBe(3);
    expect(limiteSuperficial("Tc-99m", "controlada").bqcm2).toBe(300);
    expect(limiteSuperficial("Tc-99m", "cuerpo").bqcm2).toBe(30);
    const lu = limiteSuperficial("Lu-177", "controlada");
    expect(lu.supuesto).toBe(true);
    expect(lu.bqcm2).toBe(30);
  });
});

describe("dosis (NS‑06.0 §1.3.2.5 y §1.3.6)", () => {
  it("semáforo frente al límite de diseño", () => {
    expect(evaluarDosisTrabajador({ cuerpo12: 1, cristalino12: 1, extremidad12: 20 }).semaforo).toBe("verde");
    expect(evaluarDosisTrabajador({ cuerpo12: 3, cristalino12: 1, extremidad12: 20 }).semaforo).toBe("amarillo");
    const r = evaluarDosisTrabajador({ cuerpo12: 1, cristalino12: 1, extremidad12: 130 });
    expect(r.semaforo).toBe("rojo");
    expect(r.superaDiseno).toEqual(["extremidades"]);
    expect(r.superaLimite).toEqual([]);
  });
  it("levantamiento a 30 cm contra 5 / 1 mSv", () => {
    const e = evaluarMedicion30({ dependencia: "espera", punto: "Muro", poblacion: "publico", tasaUsvH: 1.2, fondoUsvH: 0.2, ocupacion: 0.2, horasSemana: 40 });
    expect(e.anualMsv).toBeCloseTo(0.4, 6);
    expect(e.semaforo).toBe("verde");
    expect(evaluarMedicion30({ dependencia: "paso", punto: "x", poblacion: "poe", tasaUsvH: 2, ocupacion: 1, horasSemana: 40 }).cumple).toBe(true);
    expect(evaluarMedicion30({ dependencia: "paso", punto: "x", poblacion: "publico", tasaUsvH: 3, ocupacion: 1, horasSemana: 40 }).cumple).toBe(false);
  });
});

describe("verificación de la instalación", () => {
  it("la anual incluye la mensual y la diaria", () => {
    expect(itemsPara("diaria").every((i) => i.frecuencia === "diaria")).toBe(true);
    expect(itemsPara("anual").length).toBe(ITEMS_VERIFICACION.length);
  });
  it("un ítem bloqueante no conforme impide operar", () => {
    const r = Object.fromEntries(itemsPara("diaria").map((i) => [i.id, "conforme" as const]));
    expect(evaluarVerificacion("diaria", r).aptoParaOperar).toBe(true);
    r.d_extraccion = "no_conforme" as never;
    const e = evaluarVerificacion("diaria", r);
    expect(e.aptoParaOperar).toBe(false);
    expect(estadoDependencias(r).aire).toBe("bloquea");
    expect(estadoDependencias(r).laboratorio).toBe("ok");
  });
  it("la verificación diaria del viernes cubre el fin de semana", () => {
    expect(verificacionVigente("diaria", "2026-12-11", "2026-12-13")).toBe(true); // vie → dom
    expect(verificacionVigente("diaria", "2026-12-10", "2026-12-11")).toBe(false);
    expect(verificacionVigente("mensual", "2026-11-20", "2026-12-12")).toBe(true);
  });
  it("cada ítem apunta a una dependencia del plano", () => {
    const ids = new Set(DEPENDENCIAS.map((d) => d.id));
    expect(ITEMS_VERIFICACION.every((i) => ids.has(i.dependencia))).toBe(true);
  });
});

describe("matriz de requisitos", () => {
  it("ids únicos y todas las citas a NS‑06.0", () => {
    expect(new Set(REQUISITOS.map((r) => r.id)).size).toBe(REQUISITOS.length);
    expect(REQUISITOS.every((r) => r.fuentes.some((f) => f.norma === "NS06"))).toBe(true);
  });
  it("porcentaje ignora no aplica y sin evaluar", () => {
    expect(porcentajeCumplimiento(["cumple", "parcial", "no_cumple", "no_aplica", "sin_evaluar"])).toBe(50);
    expect(porcentajeCumplimiento(["sin_evaluar"])).toBeNull();
  });
});

describe("frotis en CPS → Bq/cm²", () => {
  it("usa el criterio RPMS (15 %, 15 cm²)", () => {
    const r = frotisDesdeCps({ cps: 12, fondoCps: 3 })!;
    expect(r.netoCps).toBe(9);
    expect(r.bqCm2).toBeCloseTo((9 * (100 / 15)) / 15, 6);
  });
  it("neto nunca negativo y respeta ε y área propios", () => {
    expect(frotisDesdeCps({ cps: 2, fondoCps: 5 })!.bqCm2).toBe(0);
    expect(frotisDesdeCps({ cps: 30, fondoCps: 0, eficienciaPct: 25, areaCm2: 20 })!.bqCm2).toBeCloseTo(6, 6);
    expect(frotisDesdeCps({ cps: null })).toBeNull();
  });
  it("el límite de 4 Bq/cm² equivale a 9 CPS netos con 15 %/15 cm²", () => {
    expect(frotisDesdeCps({ cps: 9 })!.bqCm2).toBeCloseTo(FROTIS_MAX_BQCM2, 6);
  });
  it("promedia varias lecturas", () => {
    expect(promedioLecturas("8 9 7,5")).toEqual({ media: 8.166666666666666, n: 3 });
    expect(promedioLecturas("")).toBeNull();
    expect(promedioLecturas("a")).toBeNull();
  });
});
