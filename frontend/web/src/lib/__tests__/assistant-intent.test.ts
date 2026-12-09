import { describe, expect, it } from "vitest";
import { detectarIntencion, extraerNombre, esPreguntaConceptual } from "@/lib/assistant/intent";

const tool = (q: string) => detectarIntencion(q)?.tool ?? null;

describe("intención del asistente", () => {
  it("trabajador por RUN o nombre", () => {
    expect(detectarIntencion("19.196.923-5")).toMatchObject({ tool: "ficha_trabajador", args: { q: "19.196.923-5" } });
    expect(detectarIntencion("busca el rut 13316000-0")?.tool).toBe("ficha_trabajador");
    expect(detectarIntencion("dosis de María González")).toMatchObject({ tool: "ficha_trabajador", args: { q: "maria gonzalez" } });
    expect(detectarIntencion("ficha del trabajador Pedro Soto")).toMatchObject({ tool: "ficha_trabajador", args: { q: "pedro soto" } });
  });

  it("dosímetro por código", () => {
    expect(detectarIntencion("dónde está el dosímetro xa02340087i")).toMatchObject({ tool: "dosimetro", args: { codigo: "XA02340087I" } });
  });

  it("ranking y estadística de dosis", () => {
    expect(detectarIntencion("¿quiénes tienen más dosis el 3T 2026?")).toMatchObject({ tool: "resumen_dosis", args: { year: 2026, quarter: 3 } });
    expect(detectarIntencion("mayores dosis de hemodinamia")).toMatchObject({ tool: "resumen_dosis", args: { servicio: "hemodinamia" } });
    expect(detectarIntencion("dosis promedio del segundo trimestre")).toMatchObject({ tool: "resumen_dosis", args: { quarter: 2 } });
    expect(tool("top 5 dosis 2025")).toBe("resumen_dosis");
  });

  it("vencimientos por ámbito y plazo", () => {
    expect(detectarIntencion("¿qué vence en los próximos 60 días?")).toMatchObject({ tool: "vencimientos", args: { dias: 60, ambito: "todo" } });
    expect(detectarIntencion("calibraciones vencidas")).toMatchObject({ tool: "vencimientos", args: { ambito: "calibraciones" } });
    expect(detectarIntencion("autorizaciones por vencer este mes")).toMatchObject({ tool: "vencimientos", args: { ambito: "autorizaciones", dias: 30 } });
    expect(detectarIntencion("resoluciones SEREMI de equipos vencidas")).toMatchObject({ args: { ambito: "equipos" } });
  });

  it("indicadores, resumen, módulos y normativa", () => {
    expect(tool("¿cómo están los indicadores PR?")).toBe("indicadores_pr");
    expect(tool("cuántos trabajadores POE hay")).toBe("resumen_sistema");
    expect(tool("¿Dónde registro la devolución de dosímetros?")).toBe("donde_esta");
    expect(detectarIntencion("¿dónde registro la devolución de dosímetros?")?.args.q).toMatch(/devolucion|devolución/);
    expect(tool("qué módulos hay")).toBe("mapa_modulos");
    expect(tool("¿qué dice el DS 3 sobre embarazadas?")).toBe("normativa");
    expect(tool("equipos de imagenología")).toBe("equipos");
  });

  it("consultas libres quedan para el buscador / modelo", () => {
    expect(detectarIntencion("Somatom")).toBeNull();
    expect(detectarIntencion("residuo 612")).toBeNull();
  });

  it("utilidades", () => {
    expect(extraerNombre("muéstrame la ficha de Juan Pérez por favor")).toBe("juan perez");
    expect(esPreguntaConceptual("¿Qué es la dosis efectiva?")).toBe(true);
    expect(esPreguntaConceptual("Somatom")).toBe(false);
  });
});
