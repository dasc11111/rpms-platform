import { describe, it, expect } from "vitest";
import { calcularPrecision, calcularLinealidad, calcularFondo, calcularGeometria, num, vencimiento } from "@/lib/activimetro-tecdoc";

// Datos reales de la hoja Precision_Exactitud del Anexo QA 08 (CRC‑55t, 19‑10‑2026)
const LECTURAS = [173.2, 173.2, 173.4, 173.3, 173.4, 173.5, 173.2, 173.8, 173.7, 173.2];

describe("Precisión y exactitud (hoja Precision_Exactitud)", () => {
  const base = {
    radionuclido: "Cs-137", actividad_cert: 0.219, fecha_cert: "2016-01-21", vida_media: 30.27,
    unidad_vida_media: "años" as const, fecha_medicion: "2026-10-19", fondo: 0.471,
    unidad_lectura: "µCi" as const, lecturas: LECTURAS.map((valor) => ({ valor })),
  };

  it("reproduce los valores calculados por Excel", () => {
    const r = calcularPrecision({ ...base, unidad_cert: "mCi" });
    expect(r.media).toBeCloseTo(172.919, 3); // C22
    expect(r.desviacion).toBeCloseTo(0.2183269719, 8); // C23
    expect(r.cv).toBeCloseTo(0.1262596776, 8); // C24
    expect(r.maxPrecision).toBeCloseTo(0.2371052342, 8); // C25
    expect(r.resultadoPrecision).toBe("PASO");
    expect(r.diasTranscurridos).toBe(3924); // C30
  });

  it("calcula la exactitud con la actividad certificada en mCi (≈ +1 %)", () => {
    const r = calcularPrecision({ ...base, unidad_cert: "mCi" });
    expect(r.actividadCorregida).toBeCloseTo(171.25, 1);
    expect(r.exactitud).toBeGreaterThan(0.8);
    expect(r.exactitud).toBeLessThan(1.2);
    expect(r.resultadoExactitud).toBe("PASO");
    expect(r.avisoUnidades).toBeNull();
  });

  it("avisa si la unidad certificada parece cruzada (0,219 µCi vs lecturas en µCi)", () => {
    const r = calcularPrecision({ ...base, unidad_cert: "µCi" });
    expect(r.avisoUnidades).toMatch(/unidad/);
    expect(r.resultadoExactitud).toBe("NO PASO");
  });

  it("queda pendiente sin lecturas", () => {
    const r = calcularPrecision({ ...base, unidad_cert: "mCi", lecturas: [] });
    expect(r.resultado).toBe("PENDIENTE");
  });
});

describe("Linealidad", () => {
  it("decaimiento ideal de Tc‑99m: desviación 0 y T½ medida = nominal", () => {
    const T = 6.02, A0 = 200;
    const lecturas = [0, 6, 12, 24, 30, 48].map((h) => {
      const d = new Date(Date.UTC(2026, 9, 1, 8, 0) + h * 3_600_000);
      const iso = d.toISOString().slice(0, 16);
      return { fecha: iso, valor: A0 * Math.exp((-Math.LN2 * h) / T) };
    });
    const r = calcularLinealidad({ radionuclido: "Tc-99m", vida_media_h: T, actividad_inicial: A0, unidad: "mCi", inicio: "2026-10-01T08:00", fondo: 0, lecturas });
    expect(r.maxDesviacion).toBeLessThan(1e-6);
    expect(r.vidaMediaMedida).toBeCloseTo(T, 6);
    expect(r.resultado).toBe("PASO");
  });
});

describe("Respuesta al fondo", () => {
  it("línea base = promedio de las primeras 4 lecturas; ≥ 20 % investigar", () => {
    const r = calcularFondo([
      { fecha: "2026-01-05", lectura: 10 }, { fecha: "2026-01-12", lectura: 11 },
      { fecha: "2026-01-19", lectura: 9 }, { fecha: "2026-01-26", lectura: 10 },
      { fecha: "2026-02-02", lectura: 12 },
    ]);
    expect(r.lineaBase).toBe(10);
    expect(r.filas[4]!.variacion).toBeCloseTo(20);
    expect(r.filas[4]!.estado).toBe("INVESTIGAR");
    expect(r.resultado).toBe("INVESTIGAR");
  });
});

describe("Geometría / volumen", () => {
  it("compara contra la fila de referencia", () => {
    const r = calcularGeometria({ radionuclido: "Tc-99m", actividad_nominal: 10, unidad: "mCi", lecturas: [{ volumen: 1, valor: 100 }, { volumen: 5, valor: 97 }, { volumen: 25, valor: 89 }] });
    expect(r.filas[1]!.desviacion).toBeCloseTo(-3);
    expect(r.maxDesviacion).toBeCloseTo(11);
    expect(r.resultado).toBe("NO PASO");
  });
});

describe("utilidades", () => {
  it("lee coma decimal", () => {
    expect(num("30,27")).toBe(30.27);
    expect(num("1.234,5")).toBe(1234.5);
    expect(num("")).toBeNull();
  });
  it("vencimiento trimestral", () => {
    expect(vencimiento("precision", "2026-10-19", "2026-12-09").estado).toBe("al_dia");
    expect(vencimiento("fondo", "2026-11-01", "2026-12-09").estado).toBe("vencido");
  });
});

import { armarInforme } from "@/lib/activimetro-informe";

describe("Informe (vista previa y PDF)", () => {
  it("arma el informe de precisión con las 10 lecturas y el resultado", () => {
    const inf = armarInforme({
      tipo: "precision", fecha: "2026-10-19", responsable: null, observaciones: null, estado: "PASO", equipo: null,
      entrada: { radionuclido: "Cs-137", actividad_cert: 0.219, unidad_cert: "mCi", fecha_cert: "2016-01-21", vida_media: 30.27, unidad_vida_media: "años", fondo: 0.471, unidad_lectura: "µCi", lecturas: LECTURAS.map((valor) => ({ valor })) },
    });
    expect(inf.resultado).toBe("PASO");
    const tabla = inf.secciones.find((s) => s.tabla)!.tabla!;
    expect(tabla.body).toHaveLength(10);
    expect(tabla.body[7]![4]).toBe("0,237");
  });
  it("informe de fondo de toda la categoría", () => {
    const inf = armarInforme({ tipo: "fondo", fecha: "2026-02-02", responsable: null, observaciones: null, estado: "", entrada: {}, equipo: null,
      fondo: { lineaBase: 10, maxVariacion: 20, filas: [{ fecha: "2026-01-05", lectura: 10, variacion: 0, estado: "DENTRO" }, { fecha: "2026-02-02", lectura: 12, variacion: 20, estado: "INVESTIGAR" }] } });
    expect(inf.resultado).toBe("INVESTIGAR");
    expect(inf.secciones.find((s) => s.tabla)!.tabla!.resaltar).toEqual([1]);
  });
});
