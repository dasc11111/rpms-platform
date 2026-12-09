import { describe, expect, it } from "vitest";
import { normalize, tokenize } from "@/lib/search/text";
import { editDistance, fuzzyMatch, highlightParts, suggestCorrection } from "@/lib/search/fuzzy";
import { catalogVocabulary, searchCatalog } from "@/lib/search/catalog";

const top = (q: string, n = 3) => searchCatalog(q, { limit: n }).map((r) => r.item.href);

describe("normalización", () => {
  it("quita tildes y une isótopos", () => {
    expect(normalize("Dosimetría I-131")).toBe("dosimetria i131");
    expect(normalize("131I y Tc 99m")).toBe("i131 y tc99m");
    expect(tokenize("Trabajadores expuestos")).toEqual(["trabajador", "expuesto"]);
  });
  it("Damerau con transposición", () => {
    expect(editDistance("dosimetira", "dosimetria", 2)).toBe(1);
    expect(editDistance("abc", "xyz", 1)).toBe(2);
  });
});

describe("catálogo", () => {
  it("encuentra pantallas sin tildes y con errores de tipeo", () => {
    expect(top("dosimetria")).toContain("/dosimetria");
    expect(top("dosimetira")).toContain("/dosimetria");
    expect(top("activimetro")[0]).toBe("/quality-control/activimetro");
    expect(top("actvimetro")).toContain("/quality-control/activimetro");
    expect(top("yodo")).toContain("/i131");
    expect(top("I 131")).toContain("/i131");
    expect(top("residuos")).toContain("/residuos");
    expect(top("resiudos")).toContain("/residuos");
    expect(top("embarazada")).toContain("/special-surveillance");
    expect(top("delantal plomado")).toContain("/ppe-radiation");
    expect(top("blindage")).toContain("/blindaje");
  });
  it("sugiere mientras se escribe (prefijo)", () => {
    expect(top("trabaj")).toContain("/workers");
    expect(top("calib", 6)).toContain("/instruments/calibrations");
  });
  it("encuentra módulos y subcategorías", () => {
    const r = searchCatalog("medicina nuclear", { limit: 5 }).map((x) => x.item.id);
    expect(r).toContain("module:medicina-nuclear");
    const s = searchCatalog("dosimetria interna", { limit: 5 }).map((x) => x.item.kind);
    expect(s).toContain("section");
  });
  it("prioriza el módulo actual", () => {
    const r = searchCatalog("incidentes", { moduleSlug: "radioterapia", limit: 1 });
    expect(r[0]!.item.moduleSlug).toBe("radioterapia");
  });
  it("¿Quisiste decir?", () => {
    expect(suggestCorrection("dosimetira", catalogVocabulary())).toBe("dosimetria");
    expect(suggestCorrection("dosimetria", catalogVocabulary())).toBeNull();
  });
});

describe("utilidades", () => {
  it("fuzzyMatch", () => {
    expect(fuzzyMatch("gonzales", "María González Pérez")).toBe(true);
    expect(fuzzyMatch("perez maria", "María González Pérez")).toBe(true);
    expect(fuzzyMatch("xyz", "María González Pérez")).toBe(false);
  });
  it("resalta coincidencias", () => {
    const p = highlightParts("Dosimetría POE (registros)", "dosimetria");
    expect(p.find((x) => x.hit)?.text).toBe("Dosimetría");
  });
});
