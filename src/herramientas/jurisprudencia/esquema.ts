import { z } from 'zod'

import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { estricto } from '../../nucleo/parse/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'
import { comprobarLote, elementoDe, MAXIMO_POR_LOTE, type Lote } from '../lote.ts'
import { CLAVES_PROCESO } from './comun.ts'
import { pedidoConsejo } from './consejo.ts'
import { pedidoConstitucional } from './constitucional.ts'
import { etiquetaDe } from './etiqueta.ts'
import type { Consulta, Corte, Pedido } from './pedido.ts'
import { pedidoSic } from './sic.ts'
import { pedidoSuprema } from './suprema.ts'

export const TITULO = 'Leer una providencia o buscar jurisprudencia'

export const DESCRIPCION =
  'Lista o lee providencias de la Corte Constitucional, la Corte Suprema, el Consejo de Estado y la SIC. ' +
  'corte es obligatoria en la llamada simple; en un lote va en cada elemento. Con identificación ' +
  'estructurada LEE: en la Constitucional, tipo (C, T, SU, A) + numero + anio; en el Consejo, el id de sus ' +
  'listas (o radicado, que devuelve las providencias de ese proceso); en la SIC, el id o el expediente; en ' +
  'la Suprema, la ruta de sus listas y la sala. Con varias coincidencias lista y no elige. Con palabras o ' +
  'tema SOLO lista; tema es el tesauro oficial en la SIC y, donde no hay tesauro, busca las palabras ' +
  'diciéndolo. palabras con identificación, o buscar/seccion sin identificación, se rechazan con el ejemplo ' +
  'que funciona. seccion acota la lectura a una parte (encabezado, antecedentes, consideraciones, decision, ' +
  'salvamentos, aclaraciones, notas); seccion="citada_por" (solo Constitucional) lista quién cita la ' +
  'sentencia en vez de leerla. buscar trae los bloques con todas esas palabras; desde avanza los bloques de ' +
  'la lectura y limite_caracteres la acota. En una lista, desde/hasta filtran por fecha (en la SIC, por año), ' +
  'pagina recorre resultados y sala es obligatoria en la Suprema; un filtro que no aplica a la corte se ' +
  `rechaza, no se ignora. providencias pide varias en UNA llamada, hasta ${MAXIMO_POR_LOTE}, cada elemento con su corte, su ` +
  'identificación y su seccion o buscar: se leen como llamadas aparte, un elemento que falla sale con su ' +
  'error y los demás igual, y limite_caracteres se aplica a cada uno. La Constitucional pagina en bloques de ' +
  '100 y cada salto puede perder el documento del índice 100: la respuesta lo declara. La primera línea dice ' +
  'si es una lectura o una lista, y ninguna afirma vigencia. Las normas se leen con norma. Ejemplos: {corte:' +
  '"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"constitucional", ' +
  'palabras:"teletrabajo", desde:"2024-01-01", limite:5}, {corte:"constitucional", tipo:"C", numero:"337", ' +
  'anio:"2011", seccion:"citada_por"}, {corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}, ' +
  '{corte:"consejo_estado", radicado:"11001-03-28-000-2022-00132-00"}, {corte:"sic", tema:"garantía legal"}, ' +
  '{corte:"sic", expediente:"21-266213"}, {providencias:[{corte:"constitucional", tipo:"C", numero:"337", ' +
  'anio:"2011", seccion:"decision"}, {corte:"sic", expediente:"21-266213"}]}.'

export { ANOTACIONES } from '../../servidor/anotaciones.ts'

const CORTES = ['constitucional', 'suprema', 'consejo_estado', 'sic'] as const
const SECCIONES = [...CLAVES_TRAMO, 'citada_por'] as const

const EJEMPLO_LOTE =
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
    .array(estricto({ corte: z.enum(CORTES).describe('Corte de ESTA providencia'), ...CAMPOS }))
    .optional()
    .describe(
      `Varias providencias en una llamada, hasta ${MAXIMO_POR_LOTE}; cada elemento lleva su corte y su ` +
        `identificación, con seccion o buscar. Un elemento que falla sale con su error y los demás se leen ` +
        `igual. No se combina con los demás parámetros salvo limite y limite_caracteres, que se aplican a cada ` +
        `elemento`,
    ),
})

export type Parametros = z.input<typeof schema>
export type Crudo = z.infer<typeof schema>

// Los parámetros sueltos no se reparten entre los elementos: o van dentro de cada uno o no van.
const FUERA_DEL_LOTE = [
  'corte',
  'tipo',
  'numero',
  'anio',
  'ruta',
  'sala',
  'radicado',
  'id',
  'expediente',
  'palabras',
  'tema',
  'tipo_proceso',
  'magistrado',
  'exacto',
  'seccion',
  'buscar',
  'desde',
  'hasta',
  'pagina',
] as const

const FALTA_CORTE =
  'Falta «corte»: di de qué corte es la providencia ("constitucional", "suprema", "consejo_estado" o "sic"), o ' +
  'pide varias en una llamada con providencias, cada una con su corte. Ejemplo: {corte:"constitucional", ' +
  'tipo:"C", numero:"337", anio:"2011"} o ' +
  EJEMPLO_LOTE +
  '.'

// El esquema publicado es plano porque el SDK no publica uniones; la combinación se decide aquí, antes de
// salir a la red, con el ejemplo que sí funciona pegado al motivo. `corte` llega ya resuelta para que la
// variante de cada corte no pueda quedarse sin ella.
function pedidoDe(r: Crudo, corte: Corte): Pedido {
  if (r.seccion === 'citada_por' && corte !== 'constitucional') {
    throw new ArgumentoInvalidoError(
      '«seccion»="citada_por" solo existe en la Corte Constitucional: es la relación de citantes que mantiene su ' +
        `relatoría. Para leer una providencia de corte="${corte}" usa su identificación con seccion o buscar.`,
    )
  }
  switch (corte) {
    case 'constitucional':
      return pedidoConstitucional(r)
    case 'suprema':
      return pedidoSuprema(r)
    case 'consejo_estado':
      return pedidoConsejo(r)
    case 'sic':
      return pedidoSic(r)
    default: {
      const imposible: never = corte
      return imposible
    }
  }
}

function loteDe(r: Crudo): Lote<Pedido> {
  const providencias = r.providencias ?? []
  const elementos = providencias.map((providencia) => {
    const conTope = {
      ...providencia,
      ...(r.limite === undefined ? {} : { limite: r.limite }),
      ...(r.limite_caracteres === undefined ? {} : { limite_caracteres: r.limite_caracteres }),
    }
    return elementoDe(etiquetaDe(providencia), () => pedidoDe(schema.parse(conTope), providencia.corte))
  })
  return { clase: 'lote', elementos }
}

const sobranDelLote = (p: Parametros): ReadonlyArray<string> => FUERA_DEL_LOTE.filter((k) => p[k] !== undefined)

export function validada(p: Parametros): Consulta {
  comprobarLote({ que: 'providencias', elementos: p.providencias, sobran: sobranDelLote(p), ejemplo: EJEMPLO_LOTE })
  const r = schema.parse(p)
  if (r.providencias !== undefined) return loteDe(r)
  if (r.corte === undefined) throw new ArgumentoInvalidoError(FALTA_CORTE)
  return pedidoDe(r, r.corte)
}
