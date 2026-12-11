import { describe, it, expect } from "vitest";
import {
  prueba, evaluar, chi2, limitesChi2, plazo, programaEquipo, uniformidadIntegral, suvCilindro, actividadDecaida,
  PRUEBAS, TIPOS_EQUIPO, type EquipoQC,
} from "./qc-tecdoc";

const eq = (o: Partial<EquipoQC> = {}): EquipoQC => ({
  id: 1, tipo: "spect", nombre: "SPECT", marca: null, modelo: null, serie: null, ubicacion: null, estado: "en_servicio",
  fuente: null, referencias: {}, tolerancias: {}, frecuencias: {}, notas: null, activimetro_id: null, ...o,
});

describe("catálogo", () => {
  it("cada tipo tiene pruebas y cada prueba tiene códigos únicos", () => {
    const cods = PRUEBAS.map((p) => p.codigo);
    expect(new Set(cods).size).toBe(cods.length);
    for (const t of TIPOS_EQUIPO) expect(PRUEBAS.some((p) => p.tipos.includes(t.id))).toBe(true);
  });
});

describe("χ² (TECDOC 3.3.6)", () => {
  it("límites exactos para 9 g.l.", () => {
    expect(limitesChi2(9)).toEqual({ min: 3.325, max: 16.919 });
  });
  it("Wilson–Hilferty cerca de la tabla para 19 g.l. (10,12 – 30,14)", () => {
    const l = limitesChi2(19);
    expect(l.min).toBeCloseTo(10.12, 0);
    expect(l.max).toBeCloseTo(30.14, 0);
  });
  it("conteos de Poisson razonables cumplen", () => {
    const c = [-150, 120, 30, -200, 180, 60, -90, 140, -40, -50].map((x) => x + 20000);
    const r = chi2(c)!;
    expect(r.media).toBeCloseTo(20000, 1);
    const e = evaluar(prueba("cp_chi2")!, { cuentas: c }, null, "2026-12-11");
    expect(e.estado).toBe("cumple");
  });
  it("variación excesiva no cumple", () => {
    const e = evaluar(prueba("cp_chi2")!, { cuentas: [10000, 11000, 9000, 10500, 9500, 10800, 9200, 10000, 10300, 9700] }, null, "2026-12-11");
    expect(e.estado).toBe("no_cumple");
  });
});

describe("fondo (+20 % investigar)", () => {
  it("19 % cumple, 20 % investigar", () => {
    const p = prueba("gc_fondo")!;
    expect(evaluar(p, { fondo: 119, fondo_ref: 100 }, null, "2026-12-11").estado).toBe("cumple");
    expect(evaluar(p, { fondo: 120, fondo_ref: 100 }, null, "2026-12-11").estado).toBe("advertencia");
  });
  it("sin referencia queda incompleto", () => {
    expect(evaluar(prueba("gc_fondo")!, { fondo: 120 }, null, "2026-12-11").estado).toBe("incompleto");
  });
});

describe("gammacámara", () => {
  it("uniformidad integral desde máximo y mínimo", () => {
    expect(uniformidadIntegral(10400, 9600)).toBeCloseTo(4, 6);
  });
  it("UI CFOV sobre el límite del equipo no cumple; override del fabricante", () => {
    const p = prueba("gc_uniformidad")!;
    expect(evaluar(p, { ui_cfov: 3.2 }, eq(), "2026-12-11").estado).toBe("cumple");
    expect(evaluar(p, { ui_cfov: 3.2 }, eq({ tolerancias: { gc_uniformidad: { ui_cfov: 3 } } }), "2026-12-11").estado).toBe("no_cumple");
  });
  it("pico de Tc‑99m: 143 keV (+1,8 %) cumple, 144 keV (+2,5 %) no", () => {
    const p = prueba("gc_pha")!;
    expect(evaluar(p, { energia: 140.5, pico: 143 }, null, "2026-12-11").estado).toBe("cumple");
    expect(evaluar(p, { energia: 140.5, pico: 144 }, null, "2026-12-11").estado).toBe("no_cumple");
  });
  it("COR 0,6 píxel no cumple", () => {
    expect(evaluar(prueba("sp_cor")!, { offsets: [0.2, -0.6] }, null, "2026-12-11").estado).toBe("no_cumple");
    expect(evaluar(prueba("sp_cor")!, { offsets: [0.2, -0.4] }, null, "2026-12-11").estado).toBe("cumple");
  });
});

describe("activímetro reproducibilidad (±5 %)", () => {
  it("usa la fuente decaída como esperada", () => {
    const e1 = eq({ tipo: "activimetro", fuente: { nuclido: "Cs-137", actividad_mbq: 7.4, fecha: "2016-12-11" } });
    const a = actividadDecaida(7.4, "Cs-137", "2016-12-11", "2026-12-11")!;
    expect(a).toBeCloseTo(7.4 * Math.pow(0.5, 3652 / 11019), 4);
    expect(evaluar(prueba("act_reproducibilidad")!, { lectura: a * 1.04 }, e1, "2026-12-11").estado).toBe("cumple");
    expect(evaluar(prueba("act_reproducibilidad")!, { lectura: a * 1.06 }, e1, "2026-12-11").estado).toBe("no_cumple");
  });
});

describe("PET SUV", () => {
  it("cilindro bien calibrado da SUV ≈ 1", () => {
    // 60 MBq en 6000 ml medidos 30 min antes → 10 kBq/ml × e^(−ln2·30/109,77)
    const c = 10 * Math.exp((-Math.LN2 * 30) / 109.77);
    expect(suvCilindro({ concentracion_kbq_ml: c, actividad_mbq: 60, volumen_ml: 6000, minutos: 30 })).toBeCloseTo(1, 6);
  });
});

describe("plazos y aptitud", () => {
  it("diaria: pendiente si no se hizo hoy", () => {
    expect(plazo("diaria", "2026-12-10", "2026-12-11").estado).toBe("pendiente_hoy");
    expect(plazo("diaria", "2026-12-11", "2026-12-11").estado).toBe("al_dia");
  });
  it("mensual vencida a los 32 días", () => {
    expect(plazo("mensual", "2026-11-09", "2026-12-11").estado).toBe("vencido");
    expect(plazo("mensual", "2026-11-12", "2026-12-11").estado).toBe("por_vencer");
  });
  it("una prueba bloqueante que no cumple deja el equipo no apto", () => {
    const r = programaEquipo(eq(), [{ prueba: "sp_cor", fecha: "2026-12-10", estado: "no_cumple" }], "2026-12-11");
    expect(r.aptitud).toBe("no_apto");
  });
  it("sin controles diarios hoy → pendiente", () => {
    const hoy = "2026-12-11";
    const ult = PRUEBAS.filter((p) => p.tipos.includes("spect") && p.frecuencia !== "diaria").map((p) => ({ prueba: p.codigo, fecha: hoy, estado: "cumple" as const }));
    expect(programaEquipo(eq(), ult, hoy).aptitud).toBe("pendiente");
  });
});
