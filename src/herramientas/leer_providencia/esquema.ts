// Medido sobre el bundle: registerTool exige ZodObject y con discriminatedUnion publica objeto vacío.
import { z } from 'zod'

import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { estricto } from '../../nucleo/parse/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'

export const TITULO = 'Leer una providencia'

export const DESCRIPCION =
  'Lee una providencia de una de las tres altas cortes o de la relatoría jurisdiccional de la SIC, por partes ' +
  'enteras: nunca corta un párrafo a la mitad. CADA CORTE EXIGE LO SUYO: corte="constitucional" necesita cita ' +
  '("C-337/11", "T-099 de 2024", "SU-214/16") o la ruta de la relatoría; corte="suprema", ruta y sala, ' +
  'copiadas de buscar_jurisprudencia_suprema; corte="consejo_estado", el id de buscar_jurisprudencia_consejo_estado; ' +
  'corte="sic", el id o la ref de buscar_jurisprudencia_sic. seccion acota a una parte de la ' +
  'providencia y cada bloque sale rotulado con la suya (los votos particulares NO son doctrina de la Sala). ' +
  'buscar devuelve los bloques que contienen todas esas palabras: recorre la providencia entera, así que ignora ' +
  'seccion y lo dice. desde avanza el troceo y la respuesta trae escrita la llamada del trozo siguiente. La URL ' +
  'va una sola vez, en la cabecera. La providencia leída queda en memoria: otro trozo o una búsqueda en ella no ' +
  'vuelven a la red. Las normas se leen con leer_norma.'

export { ANOTACIONES } from '../../servidor/anotaciones.ts'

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

export const schema = estricto({
  corte: z.enum(['constitucional', 'suprema', 'consejo_estado', 'sic']).describe('De qué corporación es la providencia'),
  cita: CITA,
  ruta: RUTA,
  sala: z
    .enum(SALAS)
    .optional()
    .describe('suprema: obligatoria. La MISMA sala con la que se encontró: con otra, el buscador devuelve otra cosa o nada'),
  id: z
    .string()
    .optional()
    .describe(
      'consejo_estado: obligatorio, el id de buscar_jurisprudencia_consejo_estado (<radicado>:<guid>). ' +
        'sic: obligatorio, el id de buscar_jurisprudencia_sic, con o sin el prefijo "sic:"',
    ),
  ...COMUNES,
})

export const porCorte = z
  .discriminatedUnion('corte', [
    estricto({ corte: z.literal('constitucional'), cita: CITA, ruta: RUTA, ...COMUNES }),
    estricto({
      corte: z.literal('suprema'),
      ruta: z.string().min(1).describe('La ruta que da buscar_jurisprudencia_suprema, tal cual'),
      sala: z.enum(SALAS).describe('La MISMA sala con la que se encontró'),
      ...COMUNES,
    }),
    estricto({ corte: z.literal('consejo_estado'), id: z.string().min(1).describe('El id del buscador del Consejo'), ...COMUNES }),
    estricto({
      corte: z.literal('sic'),
      id: z.string().min(1).describe('El id o la ref que da buscar_jurisprudencia_sic'),
      ...COMUNES,
    }),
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
export type Resueltas = z.infer<typeof porCorte>
