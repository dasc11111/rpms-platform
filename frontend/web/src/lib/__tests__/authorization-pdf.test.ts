import { describe, expect, it } from "vitest";
import { parseAuthorizationText, addYears, authorizationState } from "../authorization-pdf";

describe("parseAuthorizationText", () => {
  it("lee una resolución SEREMI con plazo en años", () => {
    const txt = `SECRETARÍA REGIONAL MINISTERIAL DE SALUD REGIÓN DE LA ARAUCANÍA
      RESOLUCIÓN EXENTA N° 2345 Temuco, 15 de marzo de 2024
      VISTOS ... autorízase la operación del equipo de rayos X, instalación radiactiva de segunda categoría,
      Marca: Siemens Modelo: Luminos dRF N° de serie: 12345-AB ubicado en el Servicio de Imagenología.
      La presente autorización tendrá una vigencia de cinco (5) años a contar de la fecha de la presente resolución.`;
    const r = parseAuthorizationText(txt);
    expect(r.authorization_number).toBe("2345");
    expect(r.authorization_date).toBe("2024-03-15");
    expect(r.validity_years).toBe(5);
    expect(r.authorization_expiry).toBe("2029-03-15");
    expect(r.authorizing_entity).toBe("SEREMI de Salud Región de La Araucanía");
    expect(r.installation_category).toBe("2ª");
    expect(r.serial_number).toBe("12345-AB");
  });

  it("prefiere la fecha de vencimiento explícita", () => {
    const txt = `Autorización de operación N° AO-09/2022. Fecha de emisión: 01/06/2022. Válida hasta el 01-06-2027.`;
    const r = parseAuthorizationText(txt);
    expect(r.authorization_number).toBe("AO-09/2022");
    expect(r.authorization_date).toBe("2022-06-01");
    expect(r.authorization_expiry).toBe("2027-06-01");
  });

  it("no inventa datos si el texto no los tiene", () => {
    const r = parseAuthorizationText("Documento sin datos relevantes");
    expect(r.authorization_number).toBeUndefined();
    expect(r.authorization_expiry).toBeUndefined();
  });
});

describe("utilidades", () => {
  it("addYears maneja 29 de febrero", () => {
    expect(addYears("2024-02-29", 1)).toBe("2025-02-28");
  });
  it("authorizationState", () => {
    const hoy = new Date(2026, 11, 8);
    expect(authorizationState("1", "2026-12-01", hoy).state).toBe("vencida");
    expect(authorizationState("1", "2027-01-15", hoy).state).toBe("por_vencer");
    expect(authorizationState("1", "2028-01-15", hoy).state).toBe("vigente");
    expect(authorizationState(null, null, hoy).state).toBe("sin_autorizacion");
  });
});
