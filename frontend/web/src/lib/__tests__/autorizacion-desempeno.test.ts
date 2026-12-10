import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { parseDesempenoText, splitChileanName } from "../autorizacion-desempeno";

// Texto tal como lo entrega pdf.js para una resolución real de seremienlinea.minsal.cl
// (con nombre, RUN, domicilio y firmante reemplazados por datos ficticios).
const SEREMI = readFileSync(join(__dirname, "fixtures/resolucion-desempeno-seremi.txt"), "utf8");
const HOY = new Date(2026, 11, 9);

describe("parseDesempenoText – resolución SEREMI (seremienlinea)", () => {
  const r = parseDesempenoText(SEREMI, HOY);

  it("lee N°, fecha y vigencia de la resolución", () => {
    expect(r.authorization_number).toBe("2509354059");
    expect(r.authorization_issue_date).toBe("2025-07-15");
    expect(r.authorization_expiry_date).toBe("2028-07-15");
    expect(r.sources.authorization_expiry_date).toBe("leido");
  });

  it("lee al trabajador: nombre, RUN y domicilio", () => {
    expect(r.full_name).toBe("MARÍA JOSÉ DE LA FUENTE PÉREZ");
    expect(r.first_names).toBe("María José");
    expect(r.last_name_1).toBe("DE LA FUENTE");
    expect(r.last_name_2).toBe("PÉREZ");
    expect(r.rut).toBe("12.345.678-5");
    expect(r.rut_valid).toBe(true);
    expect(r.address).toBe("AVENIDA ALEMANIA 0123, TEMUCO");
  });

  it("lee categorías, tipo de trámite, organismo y validación", () => {
    expect(r.authorization_categories).toBe("1ª, 2ª y 3ª");
    expect(r.authorization_kind).toBe("Renovación");
    expect(r.authorization_entity).toBe("SEREMI de Salud Región de La Araucanía");
    expect(r.authorization_validation).toBe("Trámite 2509354059 · código AB12CD");
    expect(r.request_number).toBe("2509354059");
    expect(r.request_date).toBe("2025-07-14");
    expect(r.signer).toBe("ANA MARÍA ROJAS SOTO");
    expect(r.scope_note).toMatch(/^La presente autorización no faculta/i);
    expect(r.warnings).toEqual([]);
  });
});

describe("parseDesempenoText – variantes", () => {
  it("resolución antigua sin vigencia explícita: propone + 3 años y avisa", () => {
    const r = parseDesempenoText(
      "SEREMI DE SALUD REGIÓN DE LA ARAUCANÍA RESOLUCIÓN EXENTA N° 1234 Temuco, 3 de marzo de 2023. AUTORÍZASE a don JUAN PÉREZ SOTO, RUT 12.345.678-5, para desempeñarse en instalaciones radiactivas de segunda y tercera categoría.",
      HOY,
    );
    expect(r.authorization_number).toBe("1234");
    expect(r.authorization_issue_date).toBe("2023-03-03");
    expect(r.authorization_expiry_date).toBe("2026-03-03");
    expect(r.sources.authorization_expiry_date).toBe("calculado");
    expect(r.authorization_categories).toBe("2ª y 3ª");
    expect(r.first_names).toBe("Juan");
    expect(r.last_name_1).toBe("PÉREZ");
    expect(r.last_name_2).toBe("SOTO");
    expect(r.warnings.join(" ")).toMatch(/D\.S\. 133/);
    expect(r.warnings.join(" ")).toMatch(/vencida/);
  });

  it("avisa si el RUN tiene dígito verificador inválido", () => {
    const r = parseDesempenoText("AUTORÍZASE a doña ANA SOTO ROJAS, RUN 12345678-9 para desempeñarse en instalaciones radiactivas de 1° categoría. Vigencia hasta el 01/01/2030", HOY);
    expect(r.rut_valid).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/dígito verificador/);
    expect(r.authorization_categories).toBe("1ª");
  });

  it("texto sin datos reconocibles no inventa valores", () => {
    const r = parseDesempenoText("Documento cualquiera sin relación", HOY);
    expect(r.authorization_number).toBeUndefined();
    expect(r.authorization_expiry_date).toBeUndefined();
    expect(r.rut).toBeUndefined();
  });
});

describe("splitChileanName", () => {
  it("separa nombres y dos apellidos", () => {
    expect(splitChileanName("DIEGO ARMANDO SOLÍS CATALÁN")).toEqual({ first_names: "DIEGO ARMANDO", last_name_1: "SOLÍS", last_name_2: "CATALÁN" });
    expect(splitChileanName("ANA SOTO")).toEqual({ first_names: "ANA", last_name_1: "SOTO", last_name_2: "" });
    expect(splitChileanName("PEDRO DEL RÍO VAN DER BERG")).toEqual({ first_names: "PEDRO", last_name_1: "DEL RÍO", last_name_2: "VAN DER BERG" });
  });
});
