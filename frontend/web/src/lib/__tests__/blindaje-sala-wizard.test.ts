import { describe, it, expect } from "vitest";
import {
  disenoSalaVacio,
  barreraSalaVacia,
  calcularCargaMn,
  calcularBarreraMn,
  calcularBarreraRx,
  calcularMedicionSala,
  normalizarDisenoSala,
} from "@/lib/blindaje-sala-wizard";

describe("medicina nuclear PET (TG-108)", () => {
  it("sala de captación: ejemplo con 40 pacientes de 555 MBq, 60 min, 4 m", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, tipoSala: "captacion", nuclido: "F-18", actividadMBq: 555, pacientesSemana: 40, tiempoCaptacionMin: 60 };
    const carga = calcularCargaMn(d)!;
    expect(carga.rt).toBeCloseTo(0.831, 2);
    const b = { ...barreraSalaVacia("mn", "norte"), factorT: 1, distanciaM: 4, zona: "no_controlada" as const };
    const r = calcularBarreraMn(b, carga)!;
    // D = 0,092 x 40 x 555 x 1 x 0,831 / 16 ~ 106 uSv
    expect(r.dosisSinBlindajeUSv).toBeGreaterThan(100);
    expect(r.dosisSinBlindajeUSv).toBeLessThan(110);
    expect(r.b).toBeCloseTo(20 / r.dosisSinBlindajeUSv, 6);
    expect(r.plomoMm).toBeGreaterThan(0);
    expect(r.hormigonCm).toBeGreaterThan(r.plomoMm / 10);
  });

  it("sala de imagen aplica vaciado vesical y decaimiento previo", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, tipoSala: "imagen", nuclido: "F-18", actividadMBq: 555, pacientesSemana: 40, tiempoCaptacionMin: 60, tiempoImagenMin: 30 };
    const carga = calcularCargaMn(d)!;
    expect(carga.fu).toBeCloseTo(Math.exp(-0.693 * 60 / 109.8), 4);
    const b = { ...barreraSalaVacia("mn", "norte"), factorT: 1, distanciaM: 3 };
    const r = calcularBarreraMn(b, carga)!;
    expect(r.dosisSinBlindajeUSv).toBeGreaterThan(55);
    expect(r.dosisSinBlindajeUSv).toBeLessThan(65);
  });

  it("si no hace falta blindaje el espesor es cero", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, actividadMBq: 100, pacientesSemana: 1, tiempoCaptacionMin: 30 };
    const r = calcularBarreraMn({ ...barreraSalaVacia("mn", "norte"), factorT: 1 / 40, distanciaM: 8 }, calcularCargaMn(d))!;
    expect(r.b).toBeGreaterThan(1);
    expect(r.espesorMaterialMm).toBe(0);
  });
});

describe("rayos X (NCRP 147)", () => {
  it("barrera secundaria y primaria con preblindaje bucky", () => {
    const d = disenoSalaVacio("rx");
    d.rx = { ...d.rx, tipoSala: "general", pacientesSemana: 120 };
    const sec = { ...barreraSalaVacia("rx", "este"), factorT: 1, distanciaM: 2.5, zona: "no_controlada" as const };
    const rs = calcularBarreraRx(sec, d)!;
    expect(rs.primaria).toBeNull();
    expect(rs.secundaria.kermaSinBlindajeMGy).toBeCloseTo((rs.secundaria.k1 * 120) / 6.25, 8);
    expect(rs.secundaria.b).toBeCloseTo(0.02 / rs.secundaria.kermaSinBlindajeMGy, 8);
    expect(rs.espesorMm).toBeGreaterThan(0);

    const pri = { ...sec, primaria: true, haz: "Sala Rx (bucky de torax)" as const, factorU: 1, preblindaje: "bucky" as const };
    const rp = calcularBarreraRx(pri, d)!;
    expect(rp.primaria).not.toBeNull();
    expect(rp.primaria!.preblindajeMm).toBe(0.85);
    const sinPre = calcularBarreraRx({ ...pri, preblindaje: "ninguno" }, d)!;
    expect(sinPre.primaria!.espesorMm - rp.primaria!.espesorMm).toBeCloseTo(0.85, 6);
    expect(rp.espesorMm).toBeGreaterThanOrEqual(rs.espesorMm);
  });

  it("devuelve null si faltan datos", () => {
    const d = disenoSalaVacio("rx");
    expect(calcularBarreraRx(barreraSalaVacia("rx", "norte"), d)).toBeNull();
  });

  it("verificación compara contra P/T en µGy", () => {
    const d = disenoSalaVacio("rx");
    const b = { ...barreraSalaVacia("rx", "norte"), factorT: 0.5, zona: "controlada" as const };
    d.barreras = [b];
    const r = calcularMedicionSala({ id: "m", barreraId: b.id, punto: "p", medidoSemana: 150 }, d)!;
    expect(r.objetivo).toBeCloseTo(200, 6);
    expect(r.adecuada).toBe(true);
  });

  it("normaliza datos guardados incompletos", () => {
    const d = normalizarDisenoSala({ barreras: [{ ubicacion: "sur" }] }, "rx");
    expect(d.barreras[0]!.material).toBe("Plomo");
    expect(d.rx.tipoSala).toBe("general");
  });
});

import { calcularCargaTc, calcularCargaBraqui, calcularBarreraBraqui, calcularDisenoSala, protocoloTcVacio } from "@/lib/blindaje-sala-wizard";

describe("tomografía computada (NCRP 147 sección 5.6)", () => {
  it("método DLP: cabeza y cuerpo con contraste", () => {
    const d = disenoSalaVacio("rx");
    d.rx.tipoSala = "tc";
    d.rx.tc.metodo = "dlp";
    d.rx.tc.protocolos = [
      { ...protocoloTcVacio("Cabeza", "cabeza", 1200), examenesSemana: 100, fraccionContraste: 0.4 },
      { ...protocoloTcVacio("Cuerpo", "cuerpo", 550), examenesSemana: 150, fraccionContraste: 0.4 },
    ];
    const c = calcularCargaTc(d)!;
    const esperado = 9e-5 * 1200 * 1.4 * 100 + 1.2 * 3e-4 * 550 * 1.4 * 150;
    expect(c.k1SemanaMGy).toBeCloseTo(esperado, 6);
    const b = { ...barreraSalaVacia("rx", "este"), factorT: 1, distanciaM: 4, zona: "no_controlada" as const };
    const r = calcularBarreraRx(b, d)!;
    expect(r.secundaria.kermaSinBlindajeMGy).toBeCloseTo(esperado / 16, 6);
    expect(r.espesorMm).toBeGreaterThan(1);
  });

  it("método CTDI: CTDIw = 1/3 centro + 2/3 periferia, DLP = CTDIvol × L", () => {
    const d = disenoSalaVacio("rx");
    d.rx.tipoSala = "tc";
    d.rx.tc.metodo = "ctdi";
    d.rx.tc.protocolos = [{ ...protocoloTcVacio("Abdomen", "cuerpo", null), examenesSemana: 10, ctdiCentroMGy: 9, ctdiPerifMGy: 18, pitch: 1.5, longitudCm: 30 }];
    const c = calcularCargaTc(d)!;
    const p = c.protocolos[0]!;
    expect(p.ctdiW).toBeCloseTo(15, 6);
    expect(p.ctdiVol).toBeCloseTo(10, 6);
    expect(p.dlp).toBeCloseTo(300, 6);
    expect(c.k1SemanaMGy).toBeCloseTo(1.2 * 3e-4 * 300 * 10, 6);
  });

  it("método isodosis: escala el mapa y aplica inverso del cuadrado", () => {
    const d = disenoSalaVacio("rx");
    d.rx.tipoSala = "tc";
    d.rx.tc.metodo = "isodosis";
    d.rx.tc.isodosis = { puntos: [{ id: "a", distanciaM: 2, kermaUGy: 4 }], mAsReferencia: 100, mAsSitio: 200, rotacionesPorExamen: 10, examenesSemana: 50, fraccionContraste: 0 };
    const b = { ...barreraSalaVacia("rx", "norte"), factorT: 1, distanciaM: 4 };
    d.barreras = [b];
    const r = calcularDisenoSala(d).barreras[0]!.rx!;
    // 4 uGy × (2/4)² × 2 × 10 × 50 = 1000 uGy = 1 mGy/sem
    expect(r.secundaria.kermaSinBlindajeMGy).toBeCloseTo(1, 6);
    const r2 = calcularBarreraRx({ ...b, isodosisUGy: 2 }, d)!;
    expect(r2.secundaria.kermaSinBlindajeMGy).toBeCloseTo(2, 6);
  });
});

describe("braquiterapia (IAEA SRS 47 sección 8.5)", () => {
  it("HDR Co-60: ejemplo semanal de 15 fuentes de 18,5 GBq (554 mm)", () => {
    const d = disenoSalaVacio("braqui");
    d.braqui = { tipo: "hdr", nuclido: "Co-60", actividadGBq: 15 * 18.5, actividadMaxGBq: 15 * 18.5, tiempoTratamientoH: 0.1, tratamientosSemana: 30 };
    const c = calcularCargaBraqui(d)!;
    expect(c.wUGyM2Semana).toBeCloseTo(2.56e5, -3);
    const b = { ...barreraSalaVacia("braqui", "norte"), factorT: 0.1, distanciaM: 3.5, pPersonalizado: 6, zona: "controlada" as const };
    const r = calcularBarreraBraqui(b, d, c)!;
    expect(r.bSemanal).toBeCloseTo(2.87e-3, 4);
    expect(r.tvlMm).toBe(218);
  });

  it("HDR Co-60: criterio instantáneo con 20 fuentes (676 mm)", () => {
    const d = disenoSalaVacio("braqui");
    d.braqui = { tipo: "hdr", nuclido: "Co-60", actividadGBq: 15 * 18.5, actividadMaxGBq: 20 * 18.5, tiempoTratamientoH: 0.1, tratamientosSemana: 30 };
    const c = calcularCargaBraqui(d)!;
    const b = { ...barreraSalaVacia("braqui", "norte"), factorT: 0.1, distanciaM: 3.5, pPersonalizado: 6, zona: "controlada" as const };
    const r = calcularBarreraBraqui(b, d, c)!;
    expect(r.bIdr).toBeCloseTo(8.06e-4, 5);
    expect(r.criterio).toBe("instantaneo");
    expect(r.espesorMm!).toBeGreaterThan(670);
    expect(r.espesorMm!).toBeLessThan(680);
  });
});

import { normalizarMapaExtraido, elegirPaginas } from "@/lib/blindaje-isodosis-extraccion";

describe("lectura del mapa de isodosis desde PDF", () => {
  it("valida y ordena el JSON del lector, descartando puntos inválidos", () => {
    const r = normalizarMapaExtraido('Aquí está:\n{"equipo":"TC 64","kvpReferencia":"120","mAsReferencia":100,"fantoma":"cuerpo","unidadOriginal":"uGy/rot","baseValor":"por rotación","puntos":[{"distanciaM":2,"kermaUGy":"2,4","direccion":"lateral","original":"2.4"},{"distanciaM":1,"kermaUGy":9.5},{"distanciaM":-1,"kermaUGy":3},{"distanciaM":3}],"avisos":["curva aproximada"]}');
    expect(r.kvpReferencia).toBe(120);
    expect(r.puntos.map((p) => p.distanciaM)).toEqual([1, 2]);
    expect(r.puntos[1]!.kermaUGy).toBeCloseTo(2.4, 6);
    expect(r.avisos).toContain("curva aproximada");
  });

  it("falla con un mensaje claro si no hay JSON", () => {
    expect(() => normalizarMapaExtraido("no encontré nada")).toThrow();
  });

  it("elige las páginas que mencionan el mapa o las primeras si no hay texto", () => {
    expect(elegirPaginas(["índice", "Scatter radiation isodose map µGy", "garantía"])).toEqual([1]);
    expect(elegirPaginas(["", "", ""], 2)).toEqual([0, 1]);
  });

  it("usa la estimación más alta entre los puntos del mapa", () => {
    const d = disenoSalaVacio("rx");
    d.rx.tipoSala = "tc";
    d.rx.tc.metodo = "isodosis";
    d.rx.tc.isodosis = { puntos: [{ id: "a", distanciaM: 1, kermaUGy: 10 }, { id: "b", distanciaM: 2, kermaUGy: 4 }], mAsReferencia: 100, mAsSitio: 100, rotacionesPorExamen: 1, examenesSemana: 1000, fraccionContraste: 0 };
    const r = calcularBarreraRx({ ...barreraSalaVacia("rx", "norte"), factorT: 1, distanciaM: 4 }, d)!;
    // punto b: 4 × (2/4)² = 1 uGy; punto a: 10 × (1/4)² = 0,625 → 1 uGy × 1000 = 1 mGy
    expect(r.secundaria.kermaSinBlindajeMGy).toBeCloseTo(1, 6);
  });
});

describe("medicina nuclear I-131 (laboratorio y desechos)", () => {
  it("laboratorio: 150 mCi, 5 operaciones de 10 min por semana, 2 m, zona no controlada", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, tipoSala: "lab_i131", actividadMCi: 150, operacionesSemana: 5, tiempoOperacionMin: 10 };
    const carga = calcularCargaMn(d)!;
    // 0,071 × 5550 MBq = 394,05 µSv·m²/h × 50/60 h = 328,4 µSv·m²/sem
    expect(carga.tasaUSvM2H).toBeCloseTo(394.05, 2);
    expect(carga.fuenteSemanal).toBeCloseTo(328.375, 2);
    const r = calcularBarreraMn({ ...barreraSalaVacia("mn", "norte"), factorT: 1, distanciaM: 2, zona: "no_controlada", material: "plomo" }, carga)!;
    // D = 82,09 µSv/sem; B = 20/82,09 = 0,2436 → n = 0,613 TVL → 6,75 mm Pb
    expect(r.b).toBeCloseTo(0.2436, 3);
    expect(r.plomoMm).toBeCloseTo(11 * Math.log10(1 / r.b), 6);
    expect(r.espesorMaterialMm).toBeCloseTo(6.74, 1);
    expect(r.tasaSinBlindajeUSvH).toBeCloseTo(98.51, 1);
  });

  it("desechos: 168 h, con y sin decaimiento", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, tipoSala: "desechos_i131", actividadMCi: 10, horasSemana: 168, decaimientoDesechos: false };
    const sin = calcularCargaMn(d)!;
    expect(sin.fuenteSemanal).toBeCloseTo(0.071 * 370 * 168, 6);
    d.mn.decaimientoDesechos = true;
    const con = calcularCargaMn(d)!;
    // T½ = 192,5 h: R_t = 1,443 × 192,5/168 × (1 − e^(−0,693×168/192,5)) ≈ 0,77
    expect(con.rt).toBeGreaterThan(0.75);
    expect(con.rt).toBeLessThan(0.79);
    const r = calcularBarreraMn({ ...barreraSalaVacia("mn", "norte"), factorT: 1, distanciaM: 3, zona: "controlada", material: "hormigon" }, sin)!;
    expect(r.espesorMaterialMm).toBeCloseTo(186 * Math.log10(1 / r.b), 6);
  });

  it("devuelve null si falta la actividad", () => {
    const d = disenoSalaVacio("mn");
    d.mn = { ...d.mn, tipoSala: "lab_i131", actividadMCi: null, operacionesSemana: 5, tiempoOperacionMin: 10 };
    expect(calcularCargaMn(d)).toBeNull();
  });
});

describe("selección de páginas por título de sección", () => {
  it("prioriza la sección 'Radiation scatter' frente a páginas con muchas unidades", () => {
    const textos = ["Dose report µGy mGy µSv uGy kerma mGy/", "4.3 Radiation scatter (head phantom)", "Specifications"];
    expect(elegirPaginas(textos, 1)).toEqual([1]);
  });
});

import { extraerMapaDesdeTexto, valoresDosis, distanciaDigitalizada, type TextoPdf } from "@/lib/blindaje-isodosis-extraccion";

describe("lectura gratuita del texto del PDF", () => {
  const t = (str: string, x: number, y: number, pagina = 3): TextoPdf => ({ str, x, y, pagina });

  it("convierte unidades de dosis a µGy", () => {
    expect(valoresDosis("0,5 mR/scan")[0]!.valorUGy).toBeCloseTo(4.385, 3);
    expect(valoresDosis("2.4 µGy")[0]!.valorUGy).toBeCloseTo(2.4, 6);
    expect(valoresDosis("0.01 mGy")[0]!.valorUGy).toBeCloseTo(10, 6);
  });

  it("lee renglones distancia + dosis y la técnica de referencia", () => {
    const items = [
      t("Radiation scatter", 50, 700), t("Body phantom, 120 kV, 100 mAs, CTDIvol 8.5 mGy", 50, 680),
      t("1 m", 50, 600), t("9.5 µGy", 150, 600),
      t("2 m", 50, 580), t("2.4 µGy", 150, 580),
      t("Otro", 50, 500, 4), t("3 m", 50, 480, 4), t("99 µGy", 150, 480, 4),
    ];
    const { mapa } = extraerMapaDesdeTexto(items, [3]);
    expect(mapa.puntos.map((p) => [p.distanciaM, p.kermaUGy])).toEqual([[1, 9.5], [2, 2.4]]);
    expect(mapa.kvpReferencia).toBe(120);
    expect(mapa.mAsReferencia).toBe(100);
    expect(mapa.ctdiVolMGy).toBe(8.5);
    expect(mapa.fantoma).toBe("cuerpo");
  });

  it("lee una tabla con encabezado de distancia en cm", () => {
    const items = [t("Distance (cm)", 50, 600), t("Air kerma (µGy)", 200, 600), t("100", 50, 580), t("6.1", 200, 580), t("200", 50, 560), t("1.5", 200, 560)];
    const { mapa } = extraerMapaDesdeTexto(items, [3]);
    expect(mapa.puntos.map((p) => [p.distanciaM, p.kermaUGy])).toEqual([[1, 6.1], [2, 1.5]]);
  });

  it("en un dibujo entrega los rótulos de las curvas para el digitalizador", () => {
    const items = [t("Radiation scatter", 50, 700), t("10 µGy", 300, 400), t("2 µGy", 380, 420), t("0.5 µGy", 450, 440)];
    const { mapa, etiquetas } = extraerMapaDesdeTexto(items, [3]);
    expect(mapa.puntos).toHaveLength(0);
    expect(etiquetas.map((e) => e.kermaUGy)).toEqual([10, 2, 0.5]);
    expect(mapa.avisos.join(" ")).toMatch(/digitalizador/);
  });

  it("digitalizador: distancia por escala", () => {
    expect(distanciaDigitalizada({ x: 100, y: 100 }, { x: 400, y: 500 }, 250)).toBeCloseTo(2, 6);
  });
});

import { parsearGrillaScatter, ubicarTablasScatter, mapaDesdeGrillas, quitarLineas } from "@/lib/blindaje-isodosis-ocr";
import grilla1 from "@/lib/__tests__/fixtures/somatom-grilla1.json";
import grilla2 from "@/lib/__tests__/fixtures/somatom-grilla2.json";

describe("OCR de la grilla 'Radiation scatter' (plano Siemens SOMATOM go)", () => {
  const val = (r: ReturnType<typeof parsearGrillaScatter>, x: number, y: number) => r.nodos.find((n) => Math.abs(n.x - x) < 1 && Math.abs(n.y - y) < 1)?.valor;

  it("vista superior: ejes en pulgadas y valores por nodo", () => {
    const r = parsearGrillaScatter(grilla1 as never);
    expect(r.paso).toBeCloseTo(19.7, 1);
    expect(r.nodos.length).toBeGreaterThanOrEqual(70);
    expect(val(r, -59.1, 78.7)).toBe(0.027);
    expect(val(r, 0, -19.7)).toBe(0.84);
    expect(val(r, -19.7, -19.7)).toBe(0.453);
    expect(val(r, 59.1, -137.8)).toBe(0.013);
  });

  it("vista lateral: rótulos pegados y signos mal leídos no desplazan la grilla", () => {
    const r = parsearGrillaScatter(grilla2 as never);
    expect(val(r, -78.7, 59.1)).toBe(0.03);
    expect(val(r, 137.8, 59.1)).toBe(0.015);
    expect(val(r, -19.7, 0)).toBe(0.828);
    expect(val(r, 19.7, 19.7)).toBe(0.418);
  });

  it("arma el mapa: distancia en metros, por mA·s, 140 kV", () => {
    const r = parsearGrillaScatter(grilla1 as never);
    const m = mapaDesdeGrillas([{ resultado: r, contexto: "RADIATION SCATTER INCHES MEASUREMENT IN uGy/1 mAs 140 kV 32 CM", pagina: 1 }], "");
    expect(m.mAsReferencia).toBe(1);
    expect(m.kvpReferencia).toBe(140);
    expect(m.fantoma).toBe("cuerpo");
    const p = m.puntos.find((x) => x.kermaUGy === 0.84)!;
    expect(p.distanciaM).toBeCloseTo(0.5, 2);
  });

  it("ubica las dos grillas por sus títulos y rótulos INCHES", () => {
    const w = (t: string, x0: number, y0: number, x1: number, y1: number) => ({ t, b: { x0, y0, x1, y1 } });
    const pal = [
      w("RADIATION", 2105, 225, 2303, 255), w("SCATTER", 2336, 225, 2504, 255), w("INCHES", 1981, 277, 2050, 292), w("INCHES", 2571, 989, 2640, 1004),
      w("RADIATION", 3261, 875, 3459, 904), w("SCATTER", 3492, 875, 3660, 904), w("INCHES", 2773, 926, 2841, 941), w("INCHES", 3530, 1375, 3599, 1390),
    ];
    const t = ubicarTablasScatter(pal);
    expect(t).toHaveLength(2);
    expect(t[0]!.caja.x0).toBeLessThan(1981);
    expect(t[0]!.caja.y1).toBeGreaterThan(1004);
    expect(t[0]!.caja.y1).toBeLessThan(1100);
    expect(t[1]!.caja.x0).toBeLessThan(2773);
    expect(t[1]!.caja.y1).toBeGreaterThan(1390);
  });

  it("borra las líneas largas antes del OCR", () => {
    const w = 60, h = 10, d = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let x = 0; x < w; x++) d[(5 * w + x) * 4] = d[(5 * w + x) * 4 + 1] = d[(5 * w + x) * 4 + 2] = 0;
    d[(2 * w + 3) * 4] = d[(2 * w + 3) * 4 + 1] = d[(2 * w + 3) * 4 + 2] = 0;
    quitarLineas(d, w, h, 40);
    expect(d[(5 * w + 10) * 4]).toBe(255);
    expect(d[(2 * w + 3) * 4]).toBe(0);
  });
});

describe("OCR: grilla sin título legible", () => {
  it("la ubica por sus rótulos INCHES", () => {
    const w = (t: string, x0: number, y0: number, x1: number, y1: number) => ({ t, b: { x0, y0, x1, y1 } });
    const pal = [
      w("INCHES", 1981, 277, 2050, 292), w("(INCHES)", 3821, 281, 3908, 303), w("RADIATION", 3261, 874, 3459, 905), w("SCATTER", 3492, 874, 3660, 905),
      w("INCHES", 2772, 926, 2841, 941), w("INCHES", 2571, 989, 2640, 1004), w("INCHES", 3530, 1375, 3599, 1390),
    ];
    const t = ubicarTablasScatter(pal);
    expect(t).toHaveLength(2);
    const sinTitulo = t.find((x) => x.caja.x0 < 1981)!;
    expect(sinTitulo.caja.y1).toBeGreaterThan(1004);
    expect(sinTitulo.caja.x1).toBeGreaterThan(2640);
  });
});
