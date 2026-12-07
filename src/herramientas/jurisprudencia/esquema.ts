import { z } from 'zod'

import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { estricto } from '../../nucleo/parse/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'
import { MAXIMO_POR_LOTE } from '../lote.ts'
import { CLAVES_PROCESO } from './comun.ts'
import { CORTES } from './pedido.ts'

export const TITULO = 'Leer una providencia o buscar jurisprudencia'

export const DESCRIPCION =
  'Lista o lee providencias de la Corte Constitucional, la Corte Suprema, el Consejo de Estado y la SIC. Las normas se leen con norma; el Diario Oficial, con buscar_diario_oficial.\n' +
  '\n' +
  'Modos (la primera línea de la respuesta dice si es una lectura o una lista):\n' +
  '- LEE, con identificación estructurada: Constitucional, tipo (C, T, SU, A)+numero+anio; Consejo de Estado, el id de sus listas o el radicado (devuelve las providencias de ese proceso); SIC, el id o el expediente; Suprema, la ruta de sus listas y la sala. Con varias coincidencias lista y no elige.\n' +
  '- SOLO LISTA: palabras o tema. tema es el tesauro oficial en la SIC; donde no hay, busca las palabras y lo dice.\n' +
  '- corte es obligatoria en la llamada simple; en un lote va en cada elemento. Una combinación que no aplica (palabras con identificación, buscar o seccion sin ella, un filtro ajeno a la corte) se rechaza con el ejemplo que funciona, no se ignora.\n' +
  '\n' +
  'Dentro de una providencia:\n' +
  '- seccion: encabezado, antecedentes, consideraciones, decision, salvamentos, aclaraciones o notas; "citada_por" (solo Constitucional) lista quién la cita en vez de leerla.\n' +
  '- buscar: los bloques con todas esas palabras. desde y limite_caracteres: troceo por bloques.\n' +
  '\n' +
  'En una lista: desde y hasta filtran por fecha (en la SIC, por año), pagina recorre resultados y sala es obligatoria en la Suprema. La Constitucional pagina en bloques de 100 y cada salto puede perder el documento del índice 100: la respuesta lo declara.\n' +
  '\n' +
  'Varias a la vez: providencias, hasta 10, cada una con su corte, su identificación y su seccion o buscar; un elemento que falla sale con su error y los demás se leen.\n' +
  '\n' +
  'Qué devuelve: texto plano con enlace oficial y fecha de consulta. Nunca afirma vigencia; los votos particulares no son doctrina de la Sala y la respuesta lo dice.\n' +
  '\n' +
  'Ejemplos: {corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"constitucional", palabras:"teletrabajo", desde:"2024-01-01", limite:5}, {corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"citada_por"}, {corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}, {corte:"consejo_estado", radicado:"11001-03-28-000-2022-00132-00"}, {corte:"sic", tema:"garantía legal"}, {corte:"sic", expediente:"21-266213"}, {providencias:[{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"sic", expediente:"21-266213"}]}.'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'

const SECCIONES = [...CLAVES_TRAMO, 'citada_por'] as const

export const EJEMPLO_LOTE =
  '{providencias:[{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, ' +
  '{corte:"sic", expediente:"21-266213"}]}'

// Lo que identifica una providencia. Es el mismo objeto en la llamada simple y en cada elemento de un lote.
const CAMPOS = {
  tipo: z
    .string()
    .optional()
    .describe(
      'Tipo de providencia. Constitucional: C, T, SU o A (o tutela, constitucionalidad, unificacion, auto); ' +
        'con numero y anio identifica y sin numero filtra la lista, donde admite varios: "C,T,SU". SIC: ' +
        '"sentencia" o "auto". La Suprema y el Consejo no filtran por tipo.',
    ),
  numero: z
    .string()
    .optional()
    .describe('Constitucional: solo el número de la sentencia ("337", "099"); con tipo y anio lee la C-337/11'),
  anio: z.coerce
    .string()
    .regex(/^\d{4}$/)
    .optional()
    .describe(
      'Año de cuatro dígitos. Constitucional: parte de la identificación (tipo+numero+anio). Suprema: filtro ' +
        'de la lista. En la SIC va en desde/hasta.',
    ),
  ruta: z
    .string()
    .optional()
    .describe(
      'Constitucional y Suprema: la ruta que devolvió una lista ("2011/C-337-11.htm"). En la Suprema exige sala',
    ),
  sala: z
    .enum(SALAS)
    .optional()
    .describe('Suprema: obligatoria, también para leer. La MISMA sala con la que apareció la providencia'),
  radicado: z
    .string()
    .optional()
    .describe(
      'Consejo de Estado: radicado de 23 dígitos, con o sin guiones (11001-03-28-000-2022-00132-00). Devuelve ' +
        'las providencias tituladas de ese proceso; no lee ni pagina',
    ),
  id: z
    .string()
    .optional()
    .describe(
      'Consejo de Estado (<radicado>:<64 hex>) o SIC (el de su lista, con o sin el prefijo "sic:"). Lee esa ' +
        'providencia',
    ),
  expediente: z
    .string()
    .optional()
    .describe('SIC: como lo publica la relatoría, "21-266213". Si hay UNA providencia la lee; con varias las lista'),
  seccion: z
    .enum(SECCIONES)
    .optional()
    .describe(
      'Parte de la providencia: "consideraciones" es la motivación de la MAYORÍA; "salvamentos" y ' +
        '"aclaraciones" son votos particulares, que NO son doctrina de la Sala. "citada_por" (solo ' +
        'Constitucional) lista quién la cita y no lee',
    ),
  buscar: z
    .string()
    .optional()
    .describe(
      'Dentro de una providencia identificada: bloques que contienen TODAS estas palabras, sin importar tildes ' +
        'ni mayúsculas. Mira la providencia entera e ignora seccion, diciéndolo',
    ),
} as const

const ELEMENTO = estricto({ corte: z.enum(CORTES).describe('Corte de ESTA providencia'), ...CAMPOS })

export const schema = estricto({
  corte: z
    .enum(CORTES)
    .optional()
    .describe(
      '"constitucional", "suprema", "consejo_estado" o "sic". Obligatoria salvo con providencias, donde cada ' +
        'elemento lleva la suya',
    ),
  tipo: CAMPOS.tipo,
  numero: CAMPOS.numero,
  anio: CAMPOS.anio,
  ruta: CAMPOS.ruta,
  sala: CAMPOS.sala,
  radicado: CAMPOS.radicado,
  id: CAMPOS.id,
  expediente: CAMPOS.expediente,
  palabras: z
    .string()
    .optional()
    .describe(
      'Texto libre para el buscador de la corte; solo lista y no se combina con la identificación. Entre ' +
        'comillas pide frase exacta en la Suprema y el Consejo; la Constitucional y la SIC buscan por palabras',
    ),
  tema: z
    .string()
    .optional()
    .describe(
      'Lista por la clasificación oficial. En la SIC es su tesauro (categoría, descriptor y restrictor); en ' +
        'las demás no hay tesauro y se busca como palabras, diciéndolo. No se combina con palabras',
    ),
  tipo_proceso: z
    .enum(CLAVES_PROCESO)
    .optional()
    .describe(
      'SIC: consumidor; competencia_desleal; propiedad_industrial; competencia_y_propiedad (las dos últimas en ' +
        'un mismo proceso)',
    ),
  magistrado: z.string().optional().describe('Suprema: nombre del magistrado ponente'),
  exacto: z
    .boolean()
    .optional()
    .describe(
      'Suprema y Consejo: frase exacta (activado). Si no aparece, se amplía sola a OR y la respuesta lo avisa; ' +
        'no lo pongas en false para eso.',
    ),
  seccion: CAMPOS.seccion,
  buscar: CAMPOS.buscar,
  desde: z.coerce
    .string()
    .optional()
    .describe(
      'En una lista: fecha inicial AAAA-MM-DD (en la SIC, año AAAA). En una lectura: índice del bloque donde ' +
        'empezar, un entero desde 0 (lo da la respuesta anterior)',
    ),
  hasta: z.coerce
    .string()
    .optional()
    .describe('En una lista: fecha final AAAA-MM-DD, inclusiva (en la SIC, año AAAA). No se usa en una lectura'),
  pagina: z.coerce
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'Página de resultados, desde 1. Constitucional: bloques de 100 (limite solo recorta el bloque y cada ' +
        'salto puede perder el documento del índice 100). Consejo: páginas de ~10 de SAMAI. SIC: from/size. ' +
        'Suprema: bloque de limite (máx. 10)',
    ),
  limite: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe(
      'Resultados de una lista. Máximo por corte: Constitucional 100, Suprema 10, Consejo 10, SIC 20. En una ' +
        'lectura no se usa: usa limite_caracteres',
    ),
  limite_caracteres: z.coerce
    .number()
    .int()
    .min(200)
    .max(40_000)
    .optional()
    .describe('Tope del texto de una lectura, de 200 a 40.000: un bloque entra entero aunque lo pase (por defecto 8000)'),
  providencias: z
    .array(ELEMENTO)
    .optional()
    .describe(
      `Varias providencias en una llamada, hasta ${MAXIMO_POR_LOTE}; cada elemento lleva su corte y su ` +
        `identificación, con seccion o buscar. Un elemento que falla sale con su error y los demás se leen ` +
        `igual. No se combina con los demás parámetros salvo limite y limite_caracteres, que se aplican a cada ` +
        `elemento`,
    ),
})

/** Descripción del original, formato aparte: el campo publicado conserva lo que lee un agente. */
const sinFormato = <S extends z.ZodTypeAny>(original: z.ZodTypeAny, publicado: S): S =>
  original.description === undefined ? publicado : publicado.describe(original.description)

// El SDK valida el elemento publicado antes de la herramienta; los formatos se comprueban en `elementoDe` para no tumbar el lote (medido el 2026-12-05).
const ELEMENTO_PUBLICADO = estricto({
  corte: sinFormato(ELEMENTO.shape.corte, z.string()),
  tipo: sinFormato(CAMPOS.tipo, z.string().optional()),
  numero: sinFormato(CAMPOS.numero, z.string().optional()),
  anio: sinFormato(CAMPOS.anio, z.coerce.string().optional()),
  ruta: sinFormato(CAMPOS.ruta, z.string().optional()),
  sala: sinFormato(CAMPOS.sala, z.string().optional()),
  radicado: sinFormato(CAMPOS.radicado, z.string().optional()),
  id: sinFormato(CAMPOS.id, z.string().optional()),
  expediente: sinFormato(CAMPOS.expediente, z.string().optional()),
  seccion: sinFormato(CAMPOS.seccion, z.string().optional()),
  buscar: sinFormato(CAMPOS.buscar, z.string().optional()),
})

export const esquemaPublicado = estricto({
  ...schema.shape,
  providencias: sinFormato(schema.shape.providencias, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type ElementoPublicado = z.infer<typeof ELEMENTO_PUBLICADO>
export type Crudo = z.infer<typeof schema>
