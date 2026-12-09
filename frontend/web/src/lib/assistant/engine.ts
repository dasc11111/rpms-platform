/**
 * Motor de respuesta del Asistente IA experto del RPMS.
 *
 * 1. Respuesta instantánea local (gratis, sin IA externa): detecta la
 *    intención, ejecuta la herramienta de consulta (solo lectura) y responde
 *    con datos reales y enlaces.
 * 2. Si hay un modelo configurado (Gemini gratis o Claude) y la pregunta no es
 *    una consulta directa, el modelo razona y llama a las MISMAS herramientas.
 * 3. Si el modelo falla, se vuelve al motor local: el asistente nunca queda mudo.
 */
import { detectarIntencion, esPreguntaConceptual, limpiarConsulta } from "./intent";
import { buscarSistema, mapaModulos, normativa, runTool } from "./tools";
import { matchKnowledge, localAnswer } from "./local-knowledge";

export interface EngineAnswer {
  reply: string;
  provider: "local" | "gemini" | "anthropic";
  tools: string[];
  ms: number;
}

export async function respuestaLocal(pregunta: string, moduleLabel?: string): Promise<EngineAnswer> {
  const t0 = Date.now();
  const tools: string[] = [];
  const done = (reply: string): EngineAnswer => ({ reply, provider: "local", tools, ms: Date.now() - t0 });

  const intent = detectarIntencion(pregunta);
  if (intent) {
    tools.push(intent.tool);
    if (intent.tool === "mapa_modulos") {
      return done(`### Módulos del RPMS\n${mapaModulos(false)}\n\nPregúntame "¿dónde registro…?" y te llevo a la pantalla exacta.`);
    }
    const r = await runTool(intent.tool, intent.args);
    if (r.found) return done(r.markdown);
    // Sin resultados: intenta el buscador global antes de rendirse
    const g = await buscarSistema(limpiarConsulta(pregunta));
    tools.push("buscar_sistema");
    return done(g.found ? `${r.markdown}\n\n${g.markdown}` : r.markdown);
  }

  if (esPreguntaConceptual(pregunta)) {
    const kb = matchKnowledge(pregunta);
    const n = await normativa(limpiarConsulta(pregunta));
    tools.push("normativa");
    if (kb) return done(n.found ? `${kb}\n\n---\n${n.markdown}` : kb);
    if (n.found) return done(n.markdown);
  }

  const consulta = limpiarConsulta(pregunta);
  if (consulta.length >= 2 && consulta.split(" ").length <= 8) {
    const g = await buscarSistema(consulta);
    tools.push("buscar_sistema");
    if (g.found) {
      const kb = matchKnowledge(pregunta, 4);
      return done(kb ? `${g.markdown}\n\n---\n${kb}` : g.markdown);
    }
  }
  return done(localAnswer(pregunta, moduleLabel));
}

/** ¿Conviene responder localmente aunque haya un modelo de IA disponible? */
export function esConsultaDirecta(pregunta: string): boolean {
  const i = detectarIntencion(pregunta);
  return !!i && i.confidence === "alta";
}
