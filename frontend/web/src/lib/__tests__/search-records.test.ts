import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  sql: {
    query: async (text: string) => {
      if (text.includes("FROM workers")) return [
        { id: 1, name: "María José González Pérez", rut: "12345678", dv: "5", service: "Medicina Nuclear", role: "Tecnólogo médico", status: "active" },
        { id: 2, name: "Pedro Soto Muñoz", rut: "9876543", dv: "2", service: "Radioterapia", role: "Físico médico", status: "inactive" },
      ];
      if (text.includes("FROM equipment")) return [{ id: 7, name: "Tomógrafo", brand: "Siemens", model: "Somatom go.Up", serial_number: "SN-1234", clinical_service: "Imagenología" }];
      if (text.includes("FROM residuos_decaimiento")) return [{ id: 3, n_etiqueta: 612, radionuclido: "I-131", tipo: "Sólido", ubicacion: "Bodega" }];
      if (text.includes("FROM radionuclides")) return [{ code: "I-131", name: "Yodo-131", symbol: "I-131", half_life_days: 8.02 }];
      throw new Error("relation does not exist");
    },
  },
}));

import { searchRecords } from "@/lib/search/records";

describe("registros", () => {
  it("encuentra personas con errores y sin tildes, y por RUN", async () => {
    expect((await searchRecords("gonzales")).hits[0]?.id).toBe("worker-1");
    expect((await searchRecords("maria perez")).hits[0]?.id).toBe("worker-1");
    expect((await searchRecords("12.345.678-5")).hits[0]?.id).toBe("worker-1");
    expect((await searchRecords("munos")).hits[0]?.id).toBe("worker-2");
  });
  it("asigna módulo y enlace", async () => {
    const h = (await searchRecords("somatom")).hits[0]!;
    expect(h.type).toBe("equipment");
    expect(h.moduleSlug).toBe("instrumentacion");
    expect(h.href).toContain("/equipment?q=");
  });
  it("sinónimos e isótopos", async () => {
    const ids = (await searchRecords("yodo")).hits.map((h) => h.id);
    expect(ids).toContain("rn-I-131");
    const w = (await searchRecords("residuo 612")).hits[0]!;
    expect(w.id).toBe("waste-3");
  });
});
