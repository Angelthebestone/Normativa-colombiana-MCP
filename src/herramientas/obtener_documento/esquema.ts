/** Esquema, contrato por fuente y tipos de `obtener_documento`. */
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { estricto } from '../../nucleo/normalizar.ts'
import { proyectar } from '../../nucleo/alcance.ts'

export const TITULO = 'Obtener el texto de una providencia'

export const DESCRIPCION =
  'Devuelve el texto (troceado, nunca entero) de una providencia de las tres altas cortes. CADA FUENTE EXIGE LO ' +
  'SUYO: corte necesita ruta; suprema, ruta y sala; consejo, token. Una combinación que no encaje se rechaza ' +
  'antes de salir a la red. seccion acota la parte (y entonces buscar_en_texto no se aplica); desde solo avanza ' +
  'el troceo, no los pasajes de buscar_en_texto. Informa total/mostrado/omitido y el "desde" del trozo siguiente. ' +
  'ESCRIBE EN DISCO solo con entero o ruta_destino (texto-<fuente>.txt, sin sobrescribir; consejo no lo admite). ' +
  'Para encontrar la providencia usa antes buscar_jurisprudencia o el buscador de su corte. Las normas se leen ' +
  'con leer_norma.'

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
}

const comun = {
  buscar_en_texto: z.string().optional().describe('Devuelve solo los fragmentos que mencionan este término'),
  desde: z.coerce.number().int().min(0).default(0),
  max_pasajes: z.coerce.number().int().positive().optional().describe('Máximo de pasajes con buscar_en_texto (por defecto 10)'),
  limite_caracteres: z.coerce
    .number()
    .int()
    .positive()
    .default(8000)
    .describe('Tope del TEXTO devuelto; se ajusta al rango 200–40.000'),
  entero: z
    .boolean()
    .optional()
    .describe('En vez de trocear, escribe el documento a disco y devuelve la ruta con un trozo del texto'),
  ruta_destino: z.string().optional().describe('Carpeta donde guardar el archivo'),
}

const SECCIONES_PROVIDENCIA = [
  'encabezado',
  'antecedentes',
  'consideraciones',
  'decision',
  'salvamentos',
  'aclaraciones',
  'notas',
] as const

export const schema = estricto({
  // Solo las fuentes encendidas (FUENTES): la llamada a una apagada no se puede ni escribir.
  fuente: z.enum(proyectar(['corte', 'suprema', 'consejo'] as const, (f) => f)).describe('De qué corte sale'),
  ...comun,
  ruta: z.string().optional().describe('corte y suprema: ruta de la providencia'),
  seccion: z
    .enum(SECCIONES_PROVIDENCIA)
    .optional()
    .describe(
      'Devuelve solo esa parte. "consideraciones" es la motivación de la MAYORÍA; "salvamentos" y "aclaraciones" ' +
        'son los votos particulares, que NO son doctrina de la Sala.',
    ),
  sala: z.string().optional().describe('Solo suprema: la MISMA sala con la que se encontró'),
  token: z.string().optional().describe('Solo consejo: token que devuelve buscar_jurisprudencia_consejo_estado'),
})

export type Parametros = z.input<typeof schema>
/** Ya validado y con los defaults aplicados. */
export type Resueltas = z.infer<typeof schema>

const EXIGE = { corte: ['ruta'], suprema: ['ruta', 'sala'], consejo: ['token'] } as const

const EJEMPLO = {
  corte: '{"fuente":"corte","ruta":"2021/SU-371-21.htm"}',
  suprema: '{"fuente":"suprema","ruta":"<la de buscar_jurisprudencia_suprema>","sala":"Laboral"}',
  consejo: '{"fuente":"consejo","token":"<el de buscar_jurisprudencia_consejo_estado>"}',
}

/** Parámetro exclusivo → fuentes que lo admiten. Con otra se RECHAZA en vez de ignorarse. */
const EXCLUSIVOS: Record<'sala' | 'token' | 'ruta', ReadonlyArray<Resueltas['fuente']>> = {
  sala: ['suprema'],
  token: ['consejo'],
  ruta: ['corte', 'suprema'],
}

/** El error de una combinación imposible (qué falta o sobra y qué sí funciona), o null si vale. */
export function problemaDeFuente(r: Resueltas): string | null {
  const faltan = EXIGE[r.fuente].filter((k) => r[k] === undefined)
  const sobran = (['sala', 'token', 'ruta'] as const).filter(
    (k) => r[k] !== undefined && !EXCLUSIVOS[k].includes(r.fuente),
  )
  if (!faltan.length && !sobran.length) return null
  const motivo = [
    faltan.length ? `hace falta ${faltan.join(' y ')}` : '',
    sobran.length ? `sobra ${sobran.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('; ')
  return `Con fuente="${r.fuente}": ${motivo}. Ejemplo mínimo que funciona: ${EJEMPLO[r.fuente]}`
}

export const topeDe = (l: number | undefined): number => Math.min(Math.max(l ?? 8000, 200), 40_000)
