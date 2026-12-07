import { z } from 'zod'

import { estricto, numeroDeArticulo } from '../../nucleo/parse/normalizar.ts'
import { MAXIMO_POR_LOTE } from '../lote.ts'

export const TITULO = 'Leer una norma o buscar normas'

export const DESCRIPCION =
  'Lee una norma o lista normas. Con tipo+numero (y anio) o con ref, si hay UNA coincidencia la lee; con ' +
  'varias, las lista con su ref y no elige. Con palabras, con tema, o con tipo o institucion sin numero, SOLO ' +
  'lista. tema es la clasificación oficial del Gestor por tema y subtema y no identifica una norma: tipo y ' +
  'anio filtran esa lista, y con una institución que no clasifica por tema se busca como palabras, ' +
  'diciéndolo. Con institucion="anla" el tema elige una de las secciones temáticas de Eureka. Los códigos van por nombre en tipo ("código de comercio", "código civil", "estatuto ' +
  'tributario") y el Código Civil se lee del Senado artículo por artículo. articulos lee esos artículos ' +
  'enteros y en ese orden (un anexo, por su rótulo: "Anexo 1"); buscar, los que contienen todas las palabras; seccion="considerandos" o ' +
  '"historial" (reformas anotadas, solo Gestor) o "jurisprudencia" (las providencias que SUIN-Juriscol registra ' +
  'sobre la norma); con historial, historial_desde (año) deja solo las reformas ' +
  'anotadas desde ese año. desde avanza el troceo y la respuesta trae escrita la ' +
  'llamada del trozo siguiente; en un PDF escaneado desde es la página y las páginas vuelven como ' +
  'imágenes para que las lea el modelo, sin OCR. Los normogramas (DIAN, CREG, Supersalud…) traen sus notas de ' +
  'vigencia, concordancias y doctrina junto a cada artículo, copiadas tal cual; un archivo que el Gestor enlaza como ' +
  'anexo sale como nota con la ref que lo lee. normas pide varias normas en UNA llamada, hasta ' +
  `${MAXIMO_POR_LOTE}, cada elemento con su ` +
  'propia identificación: se leen como llamadas aparte, un elemento que falla sale con su error y los demás ' +
  'igual, y limite_caracteres se aplica a cada uno. comparar:true con normas de DOS elementos y UN artículo en ' +
  'cada uno marca lo que cambia entre los dos textos, por párrafo y por palabra: es una diferencia literal que ' +
  'no dice cuál prima ni cuál rige. La primera línea dice si es una lectura o una lista, y ' +
  'la vigencia que muestre es la que publica la fuente. La lectura trae la cita oficial de la norma compuesta ' +
  'con lo que publica la ficha, y declara lo que no consta; dice también su nivel en la pirámide normativa, ' +
  'derivado del tipo y nunca de la vigencia. Las sentencias no se leen aquí. Ejemplos: {tipo:"ley", ' +
  'numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}, ' +
  '{tipo:"resolución", numero:"174", anio:"2021", institucion:"creg"}, {palabras:"teletrabajo"}, ' +
  '{tema:"teletrabajo"}, {ref:"gestor:14861", buscar:"carrera administrativa"}, {normas:[{tipo:"ley", ' +
  'numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}.'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'

const RESULTADOS = 10
export const CARACTERES = 8000
const CARACTERES_MINIMOS = 200
const CARACTERES_MAXIMOS = 40_000

export const EJEMPLO_COMPARAR =
  '{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}'

export const EJEMPLO_LOTE =
  '{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}'

// Lo que identifica y acota una norma; el mismo objeto en la llamada simple y en cada elemento del lote.
const IDENTIFICACION = {
  tipo: z
    .string()
    .optional()
    .describe(
      '"ley", "decreto", "resolución", "acuerdo", "circular", "concepto"… o el NOMBRE de un código: ' +
        '"código de comercio", "código civil", "estatuto tributario"',
    ),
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
  ref: z
    .string()
    .optional()
    .describe(
      'La ref que devolvió una lista o una nota, copiada tal cual: "gestor:14861", "creg:docs/<archivo>.htm", ' +
        '"gestor_anexo:<id>:documentos/<archivo>.pdf" (un anexo que el Gestor enlaza en el texto)',
    ),
  articulos: z
    .array(z.preprocess(numeroDeArticulo, z.string().min(1)))
    .optional()
    .describe(
      'Artículos enteros y en este orden: ["5", "6"]; un anexo con su rótulo: ["Anexo 1"]. Uno que no exista se dice ' +
        'y los demás salen',
    ),
  buscar: z.string().optional().describe('Dentro de la norma: los artículos que contienen todas estas palabras'),
  seccion: z
    .enum(['considerandos', 'historial', 'jurisprudencia'])
    .optional()
    .describe(
      '"considerandos" son los motivos; "historial", las reformas anotadas (solo normas del Gestor); ' +
        '"jurisprudencia", las providencias que SUIN-Juriscol registra sobre la norma (solo numeración nacional)',
    ),
  historial_desde: z.coerce
    .number()
    .int()
    .min(1900)
    .max(2200)
    .optional()
    .describe(
      'Solo con seccion="historial": año desde el cual listar las reformas anotadas. Las notas sin año no se ' +
        'pueden situar y se cuentan aparte. No es «desde», que avanza el troceo del texto',
    ),
} as const

const ELEMENTO = estricto(IDENTIFICACION)

export const schema = estricto({
  tipo: IDENTIFICACION.tipo,
  numero: IDENTIFICACION.numero,
  anio: IDENTIFICACION.anio,
  institucion: IDENTIFICACION.institucion,
  ref: IDENTIFICACION.ref,
  palabras: z
    .string()
    .optional()
    .describe('Busca en los portales por términos distintivos; evita frases largas. Solo lista'),
  tema: z
    .string()
    .optional()
    .describe(
      'Lista normas y conceptos de Función Pública que el Gestor Normativo clasifica en un tema o subtema ' +
        'oficial: "teletrabajo", "prima de servicios". Sin tildes ni mayúsculas. Solo lista; tipo y anio ' +
        'filtran la lista. Con institucion="anla" usa las secciones temáticas de Eureka ("licencia ambiental", ' +
        '"cambio climatico", "biodiversidad"…), que agrupan también jurisprudencia y cartillas',
    ),
  articulos: IDENTIFICACION.articulos,
  buscar: IDENTIFICACION.buscar,
  seccion: IDENTIFICACION.seccion,
  historial_desde: IDENTIFICACION.historial_desde,
  desde: z.coerce
    .number()
    .int()
    .min(0)
    .optional()
    .describe(
      'Índice del bloque donde empezar: lo da la respuesta anterior (por defecto 0); en un PDF escaneado ' +
        'es la PÁGINA, y la respuesta lo dice. Con institucion="anla" y tema, es el salto de página de ' +
        'Eureka: usa el que da la respuesta',    ),
  limite_caracteres: z.coerce
    .number()
    .int()
    .min(CARACTERES_MINIMOS)
    .max(CARACTERES_MAXIMOS)
    .optional()
    .describe(
      `Tope orientativo del texto devuelto, de ${CARACTERES_MINIMOS} a 40.000: un artículo nunca se corta ` +
        '(por defecto 8000)',
    ),
  limite: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(RESULTADOS)
    .describe(`Resultados de una lista (por defecto ${RESULTADOS})`),
  comparar: z
    .boolean()
    .optional()
    .describe(
      'Con normas de EXACTAMENTE dos elementos, cada uno con UN artículo en articulos: marca por párrafo y por ' +
        'palabra lo que cambia entre los dos textos. Es una diferencia literal; no dice cuál norma prima ni cuál rige',
    ),
  normas: z
    .array(ELEMENTO)
    .optional()
    .describe(
      `Varias normas en una llamada, hasta ${MAXIMO_POR_LOTE}; cada elemento lleva su propia identificación ` +
        `(tipo+numero+anio, ref o el nombre de un código) con articulos, buscar o seccion. Un elemento que ` +
        `falla sale con su error y los demás se leen igual. No se combina con los demás parámetros salvo ` +
        `limite y limite_caracteres, que se aplican a cada elemento`,
    ),
})

/** Descripción del original, formato aparte: el campo publicado conserva lo que lee un agente. */
const sinFormato = <S extends z.ZodTypeAny>(original: z.ZodTypeAny, publicado: S): S =>
  original.description === undefined ? publicado : publicado.describe(original.description)

// El SDK valida el elemento publicado antes de la herramienta; los formatos se comprueban en `elementoDe` para no tumbar el lote (medido el 2026-12-05).
const ELEMENTO_PUBLICADO = estricto({
  tipo: sinFormato(IDENTIFICACION.tipo, z.string().optional()),
  numero: sinFormato(IDENTIFICACION.numero, z.coerce.string().optional()),
  anio: sinFormato(IDENTIFICACION.anio, z.coerce.string().optional()),
  institucion: sinFormato(IDENTIFICACION.institucion, z.string().optional()),
  ref: sinFormato(IDENTIFICACION.ref, z.string().optional()),
  articulos: sinFormato(IDENTIFICACION.articulos, z.array(z.string()).optional()),
  buscar: sinFormato(IDENTIFICACION.buscar, z.string().optional()),
  seccion: sinFormato(IDENTIFICACION.seccion, z.string().optional()),
  historial_desde: sinFormato(IDENTIFICACION.historial_desde, z.coerce.number().optional()),
})

export const esquemaPublicado = estricto({
  ...schema.shape,
  normas: sinFormato(schema.shape.normas, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type ElementoPublicado = z.infer<typeof ELEMENTO_PUBLICADO>
export type Resueltos = z.infer<typeof schema>
