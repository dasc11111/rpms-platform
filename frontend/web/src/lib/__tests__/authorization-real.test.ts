import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { parseAuthorizationText, detectRegulator, formatRut } from "../authorization-pdf";
import { findEquipmentDuplicates, findInstallationDuplicates, normKey } from "../equipment-dedupe";

const fx = (f: string) => readFileSync(join(__dirname, "fixtures", f), "utf8");

describe("resolución SEREMI de Salud (equipo de rayos X dental)", () => {
  const r = parseAuthorizationText(fx("seremi-rx-dental.txt"));
  it("toma N° y fecha del encabezado, no de los VISTOS", () => {
    expect(r.regulator).toBe("seremi");
    expect(r.authorization_number).toBe("2309663529");
    expect(r.authorization_date).toBe("2024-01-23");
    expect(r.authorizing_entity).toBe("SEREMI de Salud Región de La Araucanía");
  });
  it("vigencia de tres años con prórroga automática", () => {
    expect(r.validity_years).toBe(3);
    expect(r.authorization_expiry).toBe("2027-01-23");
    expect(r.auto_renewal).toBe(true);
    expect(r.installation_category).toBe("2ª");
  });
  it("lee el equipo individualizado", () => {
    expect(r.equipment_type).toBe("EQUIPO DE RAYOS X DENTAL");
    expect(r.brand).toBe("INSTRUMENTARIUM");
    expect(r.serial_number).toBe("F 22489");
    expect(r.model).toBe("FOCUS");
    expect(r.manufacture_year).toBe(2014);
    expect(r.tube_serial).toBe("15209");
    expect(r.kvp_max).toBe(70);
    expect(r.ma_max).toBe(7);
    expect(r.installed_address).toBe("MANUEL MONTT Nº 115, COMUNA TEMUCO");
  });
  it("lee los datos del hospital del CONSIDERANDO", () => {
    expect(r.request_number).toBe("2309663529");
    expect(r.holder_name).toBe("HOSPITAL DR HERNAN HENRIQUEZ ARAVENA");
    expect(r.holder_rut).toBe("61.602.232-6");
    expect(r.legal_representative).toBe("HEBER RICKENBERG TORREJON");
    expect(r.legal_representative_rut).toBe("10.077.046-6");
    expect(r.holder_address).toBe("MANUEL MONTT Nº 115");
    expect(r.holder_comuna).toBe("TEMUCO");
  });
});

describe("autorización CCHEN (instalación de medicina nuclear)", () => {
  const r = parseAuthorizationText(fx("cchen-mn.txt"));
  it("se reconoce como CCHEN y no como SEREMI", () => {
    expect(r.regulator).toBe("cchen");
    expect(r.authorizing_entity).toBe("CCHEN");
    expect(r.practice).toBe("mn");
    expect(r.installation_category).toBe("1ª");
  });
  it("lee N°, vigencia y la autorización que reemplaza", () => {
    expect(r.authorization_number).toBe("MN 038-062-042");
    expect(r.authorization_expiry).toBe("2032-06-24");
    expect(r.superseded_number).toBe("MN 038-076-082");
    expect(r.request_number).toBe("39870");
    // Las fechas de los decretos citados no son la fecha de emisión.
    expect(r.authorization_date).toBeUndefined();
  });
  it("lee el explotador y la instalación", () => {
    expect(r.installation_type).toBe("LABORATORIO DE ALTA RADIOTOXICIDAD CON FINES DE MEDICINA NUCLEAR");
    expect(r.holder_name).toBe("HOSPITAL Dr. HERNÁN HENRÍQUEZ ARAVENA");
    expect(r.holder_rut).toBe("61.602.232-6");
    expect(r.legal_representative).toBe("SERGIO CASTILLO CARDENAS");
    expect(r.holder_address).toBe("CALLE MANUEL MONTT N°115, COMUNA DE TEMUCO, REGIÓN DE LA ARAUCANÍA");
    expect(r.holder_comuna).toBe("TEMUCO");
  });
  it("lee los materiales radiactivos autorizados", () => {
    expect(r.authorized_materials).toEqual([
      { nuclide: "I-131", form: "Cápsula", activity_gbq: 15, activity_mci: 405 },
      { nuclide: "Generador Mo-99/Tc-99m ó Tc-99m", form: "Solución", activity_gbq: 37, activity_mci: 1000 },
    ]);
  });
});

describe("detección y duplicados", () => {
  it("detectRegulator", () => {
    expect(detectRegulator("Comisión Chilena de Energía Nuclear. Explotador")).toBe("cchen");
    expect(detectRegulator("SEREMI DE SALUD REGIÓN DE LA ARAUCANÍA")).toBe("seremi");
    expect(detectRegulator("texto cualquiera")).toBeUndefined();
  });
  it("formatRut", () => {
    expect(formatRut("616022326")).toBe("61.602.232-6");
    expect(formatRut("10077046-6")).toBe("10.077.046-6");
  });
  const list = [
    { id: 1, equipment_code: "RX-ODO-01", name: "Rayos X dental", brand: "INSTRUMENTARIUM", serial_number: "F 22489", authorization_number: "2309663529" },
    { id: 2, equipment_code: "RX-IMG-01", name: "Rayos X sala 1", brand: "Siemens", serial_number: "12345", authorization_number: null },
  ];
  it("detecta el mismo N° de serie escrito distinto", () => {
    expect(normKey("F-22489")).toBe(normKey("f 22489"));
    const d = findEquipmentDuplicates({ equipment_code: "NUEVO", serial_number: "f-22489", brand: "Instrumentarium" }, list);
    expect(d).toHaveLength(1);
    expect(d[0]!.field).toBe("serial_number");
    expect(d[0]!.existing.id).toBe(1);
  });
  it("detecta la misma resolución y el mismo código", () => {
    expect(findEquipmentDuplicates({ equipment_code: "X", authorization_number: "2309663529" }, list)[0]!.field).toBe("authorization_number");
    expect(findEquipmentDuplicates({ equipment_code: "rx-img-01" }, list)[0]!.field).toBe("equipment_code");
  });
  it("no se marca a sí mismo ni a otra marca con igual serie", () => {
    expect(findEquipmentDuplicates({ id: 1, equipment_code: "RX-ODO-01", serial_number: "F 22489", authorization_number: "2309663529" }, list)).toHaveLength(0);
    expect(findEquipmentDuplicates({ equipment_code: "Y", serial_number: "12345", brand: "Philips" }, list)).toHaveLength(0);
  });
  it("instalaciones CCHEN por N° de autorización", () => {
    const inst = [{ id: 7, authorization_number: "MN 038-062-042" }];
    expect(findInstallationDuplicates({ authorization_number: "MN038-062-042" }, inst)).toHaveLength(1);
    expect(findInstallationDuplicates({ id: 7, authorization_number: "MN 038-062-042" }, inst)).toHaveLength(0);
  });
});
