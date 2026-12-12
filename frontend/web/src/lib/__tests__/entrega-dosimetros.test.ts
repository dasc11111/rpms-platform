import { describe, expect, it } from "vitest";
import items from "./fixtures/lista-envio-items.json";
import { servicioClinico } from "@/lib/dosimeter-returns-shared";
import { CLINICAL_SERVICES } from "@/lib/clinical-services";
import {
  archivoEntrega, lineasDesdeItems, lineasPorPagina, parsearPaginas, servicioDeLista, limpiarFilas, nombrePlanilla, parsearListaEnvio, parsearTextoPlano, tituloEntrega,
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
    expect(lista.filas[0]).toEqual({ codigo: "06103", nombre: "PEREZ SOTO,Ana", run: "11111111", dv: "1", tipo: "I1", dosimetro: "XA04400483L" });
    expect(lista.filas[1]).toMatchObject({ tipo: "I5", dosimetro: "XA04400400Z" });
    expect(lista.filas[2]).toMatchObject({ nombre: "DE LA FUENTE DON JUAN,María José", run: "12345678", dv: "5", dosimetro: "XA04400194O" });
    expect(lista.filas[3]).toMatchObject({ nombre: "ROJAS ROJAS,Loreto Andrea", dosimetro: "XA043914057" });
    expect(lista.filas[4]).toMatchObject({ nombre: "MUÑOZ VARGAS,Víctor", run: "16672389", dv: "2" });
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
    expect(nombrePlanilla("PALMA  PALMA ,Loreto Andrea")).toBe("PALMA PALMA,Loreto Andrea");
    expect(tituloEntrega(4, 2024)).toBe("DOSIMETRIA TRIMESTRE 4-2024");
    expect(archivoEntrega("Pabellón CMA", 1, 2027)).toBe("entrega-dosimetros-T1-2027-pabellon-cma");
  });
  it("limpia las filas recibidas", () => {
    expect(limpiarFilas([{ nombre: "PEREZ, Ana", run: "11.111.111", dv: "k", dosimetro: "xa 0440-0483l" }, {}])).toEqual([
      { codigo: "", nombre: "PEREZ,Ana", run: "11111111", dv: "K", tipo: "", dosimetro: "XA04400483L" },
    ]);
  });
});

describe("servicio del encabezado", () => {
  it("lo encuentra aunque el bloque CLIENTE venga partido en varias líneas", () => {
    const l = parsearListaEnvio([
      "LISTA DE ENVIO", "T4 - 2026", "CODIGO", "CLIENTE", "0908", "ANGIOGRAFIA", "0908", "HOSP. DR. HERNAN HENRIQUEZ ARAVENA",
      "CODIGO PARTICIPANTE NOMBRE PARTICIPANTE DOCUMENTO TIPO DOSÍMETRO", "06103 PEREZ SOTO,Ana 11111111-1 I1 XA04400483L",
    ]);
    expect(l.servicio).toBe("ANGIOGRAFIA");
    expect(l.cliente).toBe("HOSP. DR. HERNAN HENRIQUEZ ARAVENA");
  });
  it("lo lleva al servicio del sistema", () => {
    const lista = [...CLINICAL_SERVICES, "Electrofisiología"];
    expect(servicioDeLista("MEDICINA NUCLEAR", lista, servicioClinico)).toBe("Medicina Nuclear");
    expect(servicioDeLista("ANGIOGRAFIA", lista, servicioClinico)).toBe("Angiógrafo Imagenología");
    expect(servicioDeLista("PABELLON CMA", lista, servicioClinico)).toBe("Pabellón CMA");
    expect(servicioDeLista("ELECTROFISIOLOGIA", lista, servicioClinico)).toBe("Electrofisiología");
    expect(servicioDeLista("ONCOLOGIA", lista, servicioClinico)).toBeNull();
  });
});

describe("PDF con varias hojas y servicios", () => {
  it("asigna las personas al servicio de su hoja y continúa en las hojas sin encabezado", async () => {
    const multi = (await import("./fixtures/lista-envio-multi-items.json")).default as ItemTexto[];
    const l = parsearPaginas(lineasPorPagina(multi));
    expect(l.quarter).toBe(4);
    expect(l.grupos!.map((g) => [g.servicio, g.paginas, g.filas.map((f) => f.dosimetro)])).toEqual([
      ["MEDICINA NUCLEAR", [1, 2], ["XA04400483L", "XA04400400Z", "XA043910683"]],
      ["ANGIOGRAFIA", [3, 4], ["XA04400194O", "XA043914057", "XA02072048F"]],
    ]);
    expect(l.grupos![1]!.cliente).toBe("HOSP. DR. HERNAN HENRIQUEZ ARAVENA");
    expect(l.avisos).toEqual([]);
  });
});
