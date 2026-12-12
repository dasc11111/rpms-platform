import { describe, expect, it } from "vitest";
import items from "./fixtures/lista-envio-items.json";
import {
  archivoEntrega, lineasDesdeItems, limpiarFilas, nombrePlanilla, parsearListaEnvio, parsearTextoPlano, tituloEntrega,
  type ItemTexto,
} from "@/lib/entrega-dosimetros";

// Lista de envío con el formato del laboratorio (Sievert) y datos ficticios.
describe("lista de envío del laboratorio", () => {
  const lista = parsearListaEnvio(lineasDesdeItems(items as ItemTexto[]));

  it("lee el encabezado: servicio, cliente, trimestre, año y mes", () => {
    expect(lista.servicio).toBe("MEDICINA NUCLEAR");
    expect(lista.cliente).toBe("HOSP. DR. HERNAN HENRIQUEZ ARAVENA");
    expect(lista.codigoCliente).toBe("0908");
    expect(lista.quarter).toBe(4);
    expect(lista.year).toBe(2026);
    expect(lista.mes).toBe(10);
  });

  it("lee nombre, RUN y dosímetro de cada fila (una fila por dosímetro)", () => {
    expect(lista.filas).toHaveLength(5);
    expect(lista.filas[0]).toEqual({ codigo: "06103", nombre: "PEREZ SOTO ANA", run: "11111111", dv: "1", tipo: "I1", dosimetro: "XA04400483L" });
    expect(lista.filas[1]).toMatchObject({ tipo: "I5", dosimetro: "XA04400400Z" });
    expect(lista.filas[2]).toMatchObject({ nombre: "DE LA FUENTE DON JUAN MARÍA JOSÉ", run: "12345678", dv: "5", dosimetro: "XA04400194O" });
    expect(lista.filas[3]).toMatchObject({ nombre: "ROJAS ROJAS LORETO ANDREA", dosimetro: "XA043914057" });
    expect(lista.filas[4]).toMatchObject({ nombre: "MUÑOZ VARGAS VÍCTOR", run: "16672389", dv: "2" });
  });

  it("no avisa errores cuando los RUN son válidos", () => {
    expect(lista.avisos).toEqual([]);
  });
});

describe("texto plano (OCR)", () => {
  it("encuentra las filas aunque todo venga en una sola línea", () => {
    const t = "LISTA DE ENVIO T2 - 2025 CODIGO CLIENTE 0908 IMAGENOLOGIA 0908 HOSP. DR. HERNAN HENRIQUEZ ARAVENA " +
      "CODIGO PARTICIPANTE NOMBRE PARTICIPANTE DOCUMENTO TIPO DOSÍMETRO FIRMA FECHA " +
      "06103 PEREZ SOTO,Ana 11.111.111-1 I1 XA04400483L 30885 MUÑOZ VARGAS,Víctor 16672389-2 I5 XA 043910683";
    const l = parsearTextoPlano(t);
    expect(l.quarter).toBe(2);
    expect(l.year).toBe(2025);
    expect(l.servicio).toBe("IMAGENOLOGIA");
    expect(l.filas.map((f) => f.dosimetro)).toEqual(["XA04400483L", "XA043910683"]);
    expect(l.filas[0]!.run).toBe("11111111");
  });

  it("avisa un DV que no calza y descarta dosímetros repetidos", () => {
    const l = parsearListaEnvio([
      "06103 PEREZ SOTO,Ana 11111111-2 I1 XA04400483L",
      "06103 PEREZ SOTO,Ana 11111111-2 I1 XA04400483L",
    ]);
    expect(l.filas).toHaveLength(1);
    expect(l.avisos.some((a) => a.includes("dígito verificador"))).toBe(true);
    expect(l.avisos.some((a) => a.includes("más de una vez"))).toBe(true);
  });
});

describe("planilla", () => {
  it("formatea títulos, nombres y archivos", () => {
    expect(nombrePlanilla("CISTERNA BASSO,Nathalie")).toBe("CISTERNA BASSO NATHALIE");
    expect(tituloEntrega("Medicina Nuclear", 4, 2026)).toBe("DOSIMETRÍA T4-2026 MEDICINA NUCLEAR");
    expect(archivoEntrega("Pabellón CMA", 1, 2027)).toBe("entrega-dosimetros-T1-2027-pabellon-cma");
  });
  it("limpia las filas recibidas", () => {
    expect(limpiarFilas([{ nombre: "perez, ana", run: "11.111.111", dv: "k", dosimetro: "xa 0440-0483l" }, {}])).toEqual([
      { codigo: "", nombre: "PEREZ ANA", run: "11111111", dv: "K", tipo: "", dosimetro: "XA04400483L" },
    ]);
  });
});
