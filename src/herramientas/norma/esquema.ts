import { z } from 'zod'

import { estricto, numeroDeArticulo, numeroDeNorma, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { NOTAS } from '../../nucleo/respuesta/compacta.ts'
import { MAXIMO_POR_LOTE, sinFormato } from '../lote.ts'

export const TITULO = 'Leer una norma o buscar normas'

export const DESCRIPCION =
  'Lee o lista normas colombianas en Gestor, SUIN, Senado y reguladores; sentencias van en jurisprudencia y Diario Oficial en buscar_diario_oficial. ' +
  'Con tipo+numero+anio, código por nombre o ref lee si hay una coincidencia; con palabras, tema o sin numero solo lista. ' +
  'articulos, buscar, seccion y desde/limite_caracteres acotan la lectura; normas (hasta 10) lee en lote y comparar:true contrasta dos artículos. ' +
  'Devuelve texto plano con enlace, cita y fecha sin afirmar vigencia. Más en guia://norma.'

import { CARACTERES_MAXIMOS, CARACTERES_MINIMOS, CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'

const RESULTADOS = 10

export const EJEMPLO_COMPARAR =
  '{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}'

export const EJEMPLO_LOTE =
  '{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}'

// Lo que identifica y acota una norma; el mismo objeto en la llamada simple y en cada elemento del lote.
const IDENTIFICACION = {
  tipo: z
    .string()
    .optional()
    .describe('Tipo ("ley", "decreto", "resolución"…) o nombre de código ("código civil", "código de comercio")'),
  numero: z
    .preprocess(numeroDeNorma, z.coerce.string().regex(/^\d+(?:[-\s]\d+)?$/).optional())
    .describe('Número de la norma, ej. "909" o "101-072"'),
  anio: z.coerce.string().regex(/^\d{4}$/).optional().describe('Año de 4 dígitos'),
  institucion: z
    .string()
    .optional()
    .describe('Clave del regulador ("creg", "dian", "sic"…; ver catalogo://fuentes)'),
  ref: z
    .string()
    .optional()
    .describe('Identificador de lista o nota ("gestor:14861", "gestor_anexo:…")'),
  articulos: z
    .array(z.preprocess(numeroDeArticulo, z.string().min(1, '«articulos» trae un número en blanco: pon el número, por ejemplo ["33"] o ["2.2.1.1"].')))
    .optional()
    .describe('Artículos en orden (["5", "6"]) o anexo (["Anexo 1"]). Solo lectura'),
  buscar: textoNoVacio('buscar').optional().describe('Artículos que contienen todas estas palabras. Solo lectura'),
  seccion: z
    .enum(['considerandos', 'historial', 'jurisprudencia'])
    .optional()
    .describe('"considerandos", "historial" (Gestor) o "jurisprudencia" (SUIN). Solo lectura'),
  historial_desde: z.coerce
    .number()
    .int()
    .min(1900)
    .max(2200)
    .optional()
    .describe('Solo con seccion="historial": año inicial de reformas anotadas'),
} as const

const ELEMENTO = estricto(IDENTIFICACION)

export const schema = estricto({
  tipo: IDENTIFICACION.tipo,
  numero: IDENTIFICACION.numero,
  anio: IDENTIFICACION.anio,
  institucion: IDENTIFICACION.institucion,
  ref: IDENTIFICACION.ref,
  palabras: textoNoVacio('palabras')
    .optional()
    .describe('Texto en títulos/resúmenes (no articulado). Solo lista; no se combina con numero ni ref'),
  tema: textoNoVacio('tema')
    .optional()
    .describe('Tema oficial del Gestor (o sección de Eureka con institucion="anla"). Solo lista'),
  articulos: IDENTIFICACION.articulos,
  buscar: IDENTIFICACION.buscar,
  seccion: IDENTIFICACION.seccion,
  historial_desde: IDENTIFICACION.historial_desde,
  desde: z.coerce
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Bloque inicial en lectura (página en escaneo; salto en anla+tema). Defecto 0'),
  limite_caracteres: z.coerce
    .number()
    .int()
    .min(CARACTERES_MINIMOS)
    .max(CARACTERES_MAXIMOS)
    .optional()
    .describe(`Tope orientativo de texto (${CARACTERES_MINIMOS}-${CARACTERES_MAXIMOS}, defecto ${CARACTERES_POR_DEFECTO})`),
  notas: z
    .enum(NOTAS as [string, ...string[]])
    .optional()
    .describe('Lectura: "resumen" (defecto, línea Ver:), "completas" (literales) o "ninguna"'),
  cabecera: z.boolean().optional().describe('Lectura: true añade cita oficial, nivel, vigencia, fechas, medio y PDF'),
  exacto: z.boolean().optional().describe('Con buscar: true busca la frase literal, palabras vacías incluidas'),
  paragrafos: textoNoVacio('paragrafos')
    .optional()
    .describe('Con articulos: "sin" (sin parágrafos), "solo" (solo parágrafos) o cuáles ("2", "1, transitorio 2")'),
  limite: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(RESULTADOS)
    .describe(`Resultados de lista (1-50, defecto ${RESULTADOS})`),
  comparar: z
    .boolean()
    .optional()
    .describe('Con normas de 2 elementos y 1 artículo cada uno: diferencia literal sin afirmar vigencia'),
  normas: z
    .array(ELEMENTO)
    .optional()
    .describe(`Hasta ${MAXIMO_POR_LOTE} normas con su identificación; fuera solo limite, limite_caracteres, notas, cabecera, exacto y paragrafos, que valen para todas`),
})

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
  historial_desde: sinFormato(IDENTIFICACION.historial_desde, z.union([z.number(), z.string()]).optional()),
})

export const esquemaPublicado = estricto({
  ...schema.shape,
  normas: sinFormato(schema.shape.normas, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type ElementoPublicado = z.infer<typeof ELEMENTO_PUBLICADO>
export type Resueltos = z.infer<typeof schema>
