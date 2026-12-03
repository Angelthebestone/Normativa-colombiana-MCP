/**
 * `buscar_normas`: una sola puerta para encontrar una norma por su identidad o
 * por palabras. Pregunta en cascada y dice quién respondió.
 */
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { enCascada, type Cascada } from '../fuentes/normas/cascada.ts'
import { refATexto, type ConsultaNorma, type Hallazgo } from '../nucleo/consulta.ts'
import { estricto } from '../nucleo/normalizar.ts'
import { ArgumentoInvalidoError } from '../nucleo/parse/errores.ts'

export const TITULO = 'Buscar normas'

export const DESCRIPCION =
  'Encuentra leyes, decretos, resoluciones, circulares, acuerdos y conceptos. Pregunta en orden al Gestor ' +
  'Normativo, a SUIN-Juriscol y, si se da institucion, a su normograma (CREG, DIAN, UPME, ANH, ANLA o un ' +
  'regulador sectorial), y para en la primera que tenga resultados. Exige numero o palabras; con tipo, numero y ' +
  'anio solo devuelve esa norma. Cada resultado trae una ref para leer_norma. Las palabras buscan en resúmenes y ' +
  'epígrafes, no dentro del articulado: para eso, leer_norma con buscar.'

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

export const identificacion = {
  tipo: z.string().optional().describe('"ley", "decreto", "resolución", "acuerdo", "circular", "concepto"…'),
  numero: z.coerce
    .string()
    .regex(/^\d+(?:[-\s]\d+)?$/)
    .optional()
    .describe('Número de la norma, como texto: "909", "101-072"'),
  anio: z.coerce.string().regex(/^\d{4}$/).optional().describe('Año de cuatro dígitos'),
  institucion: z
    .string()
    .optional()
    .describe('Quién la expidió: "creg", "upme", "anh", "anla", "dian" o un regulador sectorial ("sic", "ica"…)'),
}

export const schema = estricto({
  ...identificacion,
  palabras: z.string().optional().describe('Términos distintivos; evita frases largas'),
  limite: z.coerce.number().int().min(1).max(50).default(10),
})

type Params = z.input<typeof schema>

const RESUMEN_MAXIMO = 400

function bloque(h: Hallazgo): string {
  const resumen = h.resumen.length > RESUMEN_MAXIMO ? `${h.resumen.slice(0, RESUMEN_MAXIMO)}…` : h.resumen
  return [
    `- ${h.titulo}`,
    resumen ? `  ${resumen}` : '',
    h.estado ? `  Estado: ${h.estado}` : '',
    `  ref: ${refATexto(h.ref)}`,
    `  ${h.url}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Qué se consultó sin éxito y qué falló, para que un vacío no se lea como inexistencia. */
export function recorrido(r: Cascada): string {
  return [
    r.fuente ? `Fuente: ${r.fuente.nombre}` : '',
    r.sinResultado.length ? `Consultadas sin resultado: ${r.sinResultado.join(', ')}` : '',
    r.fallos.length ? `No se pudo consultar: ${r.fallos.join('; ')}` : '',
    ...r.notas,
  ]
    .filter(Boolean)
    .join('\n')
}

export async function escribir(p: Params): Promise<string> {
  const { limite, ...resto } = schema.parse(p)
  if (!resto.numero && !resto.palabras) throw new ArgumentoInvalidoError('Indica numero o palabras: sin uno de los dos no hay qué buscar.')
  const consulta: ConsultaNorma = Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== undefined))
  const r = await enCascada(consulta, limite)
  if (!r.hallazgos.length) {
    return (
      `No encontré normas para ${JSON.stringify(consulta)}.\n${recorrido(r)}\n\n` +
      'Esto no prueba que la norma no exista. Prueba con otro año, sin tipo o indicando institucion.'
    )
  }
  return `${recorrido(r)}\n\n${r.hallazgos.map(bloque).join('\n')}\n\nPara leer una: leer_norma con su ref.`
}
