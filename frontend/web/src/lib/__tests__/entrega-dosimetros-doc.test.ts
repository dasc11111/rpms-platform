import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { generarEntregasPdf, generarEntregasXlsx, nombreHoja, type DatosEntrega } from "@/lib/entrega-dosimetros-doc";

const fila = (n: number, dos: string) => ({ codigo: String(n), nombre: `PEREZ SOTO,Ana ${n}`, run: "11111111", dv: "1", tipo: "I1", dosimetro: dos });
const mn: DatosEntrega = { servicio: "Medicina Nuclear", year: 2026, quarter: 4, filas: [fila(1, "XA0001"), fila(2, "XA0002")], institucion: "Hospital" };
const angio: DatosEntrega = { servicio: "Angiógrafo Imagenología", year: 2026, quarter: 4, filas: [fila(3, "XA0003")], institucion: "Hospital" };

describe("documento de entrega con varios servicios", () => {
  it("Excel: una hoja por servicio, cada una con sus personas", async () => {
    const buf = await generarEntregasXlsx([mn, angio]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["MEDICINA NUCLEAR", "ANGIÓGRAFO IMAGENOLOGÍA"]);
    const [h1, h2] = wb.worksheets;
    expect(h1!.getCell("G3").value).toBe("XA0001");
    expect(h1!.getCell("G4").value).toBe("XA0002");
    expect(h2!.getCell("G3").value).toBe("XA0003");
    expect(h2!.getCell("G4").value).toBeNull();
    expect(h2!.headerFooter.oddHeader).toContain("ANGIÓGRAFO IMAGENOLOGÍA");
  });

  it("Excel con un solo servicio conserva la hoja «PRE LISTA»", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await generarEntregasXlsx([mn])) as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["PRE LISTA"]);
  });

  it("PDF: cada servicio parte en hoja nueva", async () => {
    const pdf = Buffer.from(await generarEntregasPdf([mn, angio])).toString("latin1");
    expect((pdf.match(/\/Type \/Page[^s]/g) ?? []).length).toBe(2);
  });

  it("nombres de hoja válidos y sin repetir", () => {
    const u = new Set<string>();
    expect(nombreHoja("Pabellón [CMA]: 1/2", u)).toBe("PABELLÓN CMA 1 2");
    expect(nombreHoja("pabellón cma 1 2", u)).toBe("PABELLÓN CMA 1 2 2");
    expect(nombreHoja("X".repeat(40), u)).toHaveLength(31);
  });
});
