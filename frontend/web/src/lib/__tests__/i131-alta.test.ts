import { describe, expect, it } from "vitest";
import { analizarI131, clasificarIndicacion, desviacionPct, tasaDosisNumero, checklist } from "../i131-analitica";
import { calcularPunto, DETECTOR_ACTA_DEFAULT, calibracionVigente, remanenteMci, eficienciaTotal } from "../alta-habitacion";

describe("I-131 analítica", () => {
  it("clasifica indicaciones", () => {
    expect(clasificarIndicacion("CANCER DE TIROIDES OPERADO")).toBe("cdt");
    expect(clasificarIndicacion("HIPERTIROIDISMO")).toBe("hiper");
    expect(clasificarIndicacion("Enfermedad de Graves")).toBe("hiper");
    expect(clasificarIndicacion("PROGRAMADA PARA EXPLORACION DG")).toBe("otra");
  });
  it("desviación y tasa de dosis", () => {
    expect(desviacionPct(100, 110)).toBeCloseTo(10);
    expect(desviacionPct(null, 10)).toBeNull();
    expect(tasaDosisNumero("30uSv")).toBe(30);
    expect(tasaDosisNumero("5,4 µSv/h")).toBe(5.4);
  });
  it("checklist acepta sí / textos", () => {
    expect(checklist({ identidad_confirmada: true, embarazo_descartado: "no_aplica", lactancia_consultada: "si", segunda_verificacion_responsable: "TM X", actividad_dentro_tolerancia: true, informacion_radioproteccion_entregada: false }).ok).toBe(5);
  });
  it("retratamientos y acumulada por RUN", () => {
    const base = { admin_year: 2026, admin_month: 1, diagnostico: "CANCER DE TIROIDES OPERADO", cantidad_solicitada: null, tasa_dosis: null };
    const a = analizarI131([
      { ...base, id: 1, admin_date: "2025-01-10", paciente_nombre: "Ana", paciente_run: "11.111.111-1", dosis_administrada: 400 },
      { ...base, id: 2, admin_date: "2026-01-10", paciente_nombre: "ANA P", paciente_run: "111111111", dosis_administrada: 250 },
      { ...base, id: 3, admin_date: "2026-02-10", paciente_nombre: "Luis", paciente_run: null, diagnostico: "HIPERTIROIDISMO", dosis_administrada: 20, cantidad_solicitada: 25 },
    ], new Date(2026, 5, 1));
    expect(a.kpis.pacientes).toBe(2);
    expect(a.retratamientos[0]?.acumuladaMci).toBe(650);
    expect(a.kpis.sobreAcumulada).toBe(1);
    expect(a.kpis.fueraTolerancia).toBe(1);
    expect(a.kpis.hospitalizadas).toBe(2);
    expect(a.mensual.length).toBe(14);
  });
});

describe("Alta de habitación: Bq/cm² con detector", () => {
  it("reproduce la fórmula histórica (15 %, 15 cm², CPS)", () => {
    const r = calcularPunto(20, 3, 30, DETECTOR_ACTA_DEFAULT);
    expect(r.bqCm2).toBeCloseTo((20 - 3) / 2.25, 6); // 7,556 como en las actas guardadas
    expect(r.contaminado).toBe(false);
  });
  it("CPM, ISO 7503-1 e incertidumbre", () => {
    const d = { ...DETECTOR_ACTA_DEFAULT, unidad: "cpm" as const, metodo: "iso7503" as const, eficienciaPct: 30, eficienciaFuentePct: 50, areaCm2: 15.5, tiempoConteoS: 60 };
    expect(eficienciaTotal(d)).toBeCloseTo(0.15);
    const r = calcularPunto(600, 60, 3, d); // 10 cps − 1 cps = 9 cps
    expect(r.bqCm2).toBeCloseTo(9 / (0.15 * 15.5), 6);
    expect(r.incertidumbre).toBeCloseTo((2 * Math.sqrt(10 / 60 + 1 / 60)) / (0.15 * 15.5), 6);
    expect(r.contaminado).toBe(true);
  });
  it("bajo límite de detección", () => {
    const r = calcularPunto(3.2, 3, 30, DETECTOR_ACTA_DEFAULT);
    expect(r.bajoLd).toBe(true);
  });
  it("calibración y remanente", () => {
    expect(calibracionVigente("2025-01-01", new Date(2026, 5, 1)).estado).toBe("vencida");
    expect(calibracionVigente("2026-01-01", new Date(2026, 5, 1)).estado).toBe("vigente");
    expect(remanenteMci(100, "2026-01-01", "2026-01-09")!).toBeCloseTo(100 * Math.pow(2, -8 / 8.0252), 6);
  });
});
