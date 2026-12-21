import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

type Prompt = { readonly nombre: string; readonly titulo: string; readonly descripcion: string; readonly argumentos: ReadonlyArray<string>; readonly texto: (...valores: ReadonlyArray<string>) => string }

const PROMPTS: ReadonlyArray<Prompt> = [
  {
    nombre: 'normas-sobre',
    titulo: '¿Qué normas aplican sobre un tema?',
    descripcion: 'Busca la normativa aplicable a un tema y explica por qué aplica cada una.',
    argumentos: ['tema'],
    texto: (tema) =>
      `¿Qué normas colombianas aplican sobre "${tema}"? Usa norma con palabras, y para las más relevantes léelas con norma por su ref y busca dentro con buscar para decirme qué disponen sobre el tema. Cita siempre con enlace.`,
  },
  {
    nombre: 'sigue-vigente',
    titulo: '¿Esta norma sigue vigente?',
    descripcion: 'Revisa el texto en busca de derogatorias y modificaciones.',
    argumentos: ['norma'],
    texto: (norma) =>
      `¿"${norma}" sigue vigente? Léela con norma: traslada el estado que publique la fuente y las marcas de derogatoria o modificación del texto; con seccion="historial" verás las reformas anotadas. Dime qué encontraste y advierte con claridad si no puedes confirmarlo.`,
  },
  {
    nombre: 'explicar-sencillo',
    titulo: 'Explícame esta norma en lenguaje sencillo',
    descripcion: 'Resume una norma sin jerga, para cualquier persona.',
    argumentos: ['norma'],
    texto: (norma) =>
      `Explícame "${norma}" en lenguaje sencillo, sin jerga jurídica: qué regula, a quién aplica y qué obliga. Consúltala primero con norma y cita los artículos con su enlace.`,
  },
  {
    nombre: 'comparar-normas',
    titulo: 'Compara dos normas',
    descripcion: 'Contrasta el alcance de dos normas.',
    argumentos: ['primera', 'segunda'],
    texto: (primera, segunda) =>
      `Compara "${primera}" y "${segunda}": qué regula cada una, en qué se solapan y en qué se contradicen. Consulta ambas y cita con enlaces.`,
  },
  {
    nombre: 'aclarar-consulta',
    titulo: 'Aclarar una consulta ambigua',
    descripcion: 'Haz las preguntas precisas antes de consultar una norma.',
    argumentos: ['consulta'],
    texto: (consulta) =>
      `Antes de responder a "${consulta}", si falta algún dato, pregunta lo siguiente:\n1. ¿Qué año de la norma necesitas? (el número solo no identifica la norma: "Decreto 1072" son varios)\n2. ¿Qué jurisdicción aplica? (nacional, sectorial, de una alta corte…)\n3. ¿Qué sector o entidad está involucrado?\n4. ¿Buscas texto, vigencia, historial o jurisprudencia?\n5. ¿Necesitas la norma completa o solo un artículo?\nHaz solo las preguntas que falten; no repitas las que ya estén respondidas. Luego consulta con las herramientas de este MCP.`,
  },
]

export function registrarPrompts(server: McpServer): void {
  for (const { nombre, titulo, descripcion, argumentos, texto } of PROMPTS) {
    const argsSchema = Object.fromEntries(argumentos.map((a) => [a, z.string()]))
    server.registerPrompt(nombre, { title: titulo, description: descripcion, argsSchema }, (valores) => ({
      messages: [{ role: 'user', content: { type: 'text', text: texto(...argumentos.map((a) => String(valores[a]))) } }],
    }))
  }
}
