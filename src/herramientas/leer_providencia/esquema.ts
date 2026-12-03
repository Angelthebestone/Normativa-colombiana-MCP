/**
 * Esquema de `leer_providencia`: lo que se publica en `tools/list` y la unión
 * por corte que decide qué combinación existe.
 *
 * El SDK no admite uniones en `inputSchema` y esto está medido sobre el bundle:
 * `registerTool` pasa el esquema por `normalizeObjectSchema`, que exige un
 * `ZodObject`, y con `z.discriminatedUnion(...)` —o con cualquier `ZodEffects`—
 * publica `{"type":"object","properties":{}}`, es decir, ningún parámetro. Por
 * eso `schema` es un objeto plano, que es lo que ve el cliente, y `porCorte` la
 * unión estricta que se aplica antes de salir a la red. Un campo que exista en
 * la unión y no aquí el SDK lo rechaza nombrando lo que sobra, así que el
 * desajuste entre las dos se ve en la primera llamada.
 */
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { SALAS } from '../../fuentes/jurisprudencia/cortesuprema.ts'
import { estricto } from '../../nucleo/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'

export const TITULO = 'Leer una providencia'

export const DESCRIPCION =
  'Lee una providencia de una de las tres altas cortes, por partes enteras: nunca corta un párrafo a la mitad. ' +
  'CADA CORTE EXIGE LO SUYO: corte="constitucional" necesita cita ("C-337/11", "T-099 de 2024", "SU-214/16") o ' +
  'la ruta de la relatoría; corte="suprema", ruta y sala, copiadas de buscar_jurisprudencia_suprema; ' +
  'corte="consejo_estado", el token de buscar_jurisprudencia_consejo_estado. seccion acota a una parte de la ' +
  'providencia y cada bloque sale rotulado con la suya (los votos particulares NO son doctrina de la Sala). ' +
  'buscar devuelve los bloques que contienen todas esas palabras: recorre la providencia entera, así que ignora ' +
  'seccion y lo dice. desde avanza el troceo y la respuesta trae escrita la llamada del trozo siguiente. La URL ' +
  'va una sola vez, en la cabecera. La providencia leída queda en memoria: otro trozo o una búsqueda en ella no ' +
  'vuelven a la red. Las normas se leen con leer_norma.'

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

// Los campos comunes a las tres cortes se definen una vez y los usan los dos esquemas.
const seccion = z
  .enum(CLAVES_TRAMO)
  .optional()
  .describe(
    'Devuelve solo esa parte. "consideraciones" es la motivación de la MAYORÍA; "salvamentos" y "aclaraciones" ' +
      'son los votos particulares, que NO son doctrina de la Sala.',
  )
const buscar = z
  .string()
  .optional()
  .describe(
    'Bloques (párrafos) que contienen TODAS estas palabras, sin importar tildes ni mayúsculas. Mira la ' +
      'providencia entera, no la sección.',
  )
const desde = z.coerce.number().int().min(0).default(0).describe('Índice del bloque por el que empezar: lo da la respuesta anterior')
const limite = z.coerce
  .number()
  .int()
  .min(200)
  .max(40_000)
  .default(8000)
  .describe('Tope del texto devuelto: un bloque entra entero aunque lo pase')

const COMUNES = { seccion, buscar, desde, limite_caracteres: limite }

const CITA = z.string().optional().describe('constitucional: "C-337/11", "T-099 de 2024", "SU-214/16". Basta la cita o la ruta')
const RUTA = z
  .string()
  .optional()
  .describe('constitucional y suprema: la ruta de la providencia. En suprema es obligatoria, junto con sala')

/** Lo que publica `tools/list`: un objeto plano, con cada campo diciendo de qué corte es. */
export const schema = estricto({
  corte: z.enum(['constitucional', 'suprema', 'consejo_estado']).describe('De qué corte es la providencia'),
  cita: CITA,
  ruta: RUTA,
  sala: z
    .enum(SALAS)
    .optional()
    .describe('suprema: obligatoria. La MISMA sala con la que se encontró: con otra, el buscador devuelve otra cosa o nada'),
  token: z
    .string()
    .optional()
    .describe('consejo_estado: obligatorio. El token que da buscar_jurisprudencia_consejo_estado; caduca en una hora'),
  ...COMUNES,
})

/** La combinación que de verdad existe: lo que cada corte exige y lo que le sobra a las demás. */
export const porCorte = z
  .discriminatedUnion('corte', [
    estricto({ corte: z.literal('constitucional'), cita: CITA, ruta: RUTA, ...COMUNES }),
    estricto({
      corte: z.literal('suprema'),
      ruta: z.string().min(1).describe('La ruta que da buscar_jurisprudencia_suprema, tal cual'),
      sala: z.enum(SALAS).describe('La MISMA sala con la que se encontró'),
      ...COMUNES,
    }),
    estricto({ corte: z.literal('consejo_estado'), token: z.string().min(1).describe('El token del buscador del Consejo'), ...COMUNES }),
  ])
  .superRefine((r, ctx) => {
    if (r.corte === 'constitucional' && !r.cita && !r.ruta) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Con corte="constitucional" hace falta cita ("C-337/11", "T-099 de 2024") o ruta "2024/T-099-24.htm": ' +
          'sin una de las dos no hay providencia que pedir.',
      })
    }
  })

export type Parametros = z.input<typeof schema>
/** Ya validado y con los defaults aplicados. */
export type Resueltas = z.infer<typeof porCorte>
