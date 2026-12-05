import { z } from 'zod'

import { codigoDe, codigoPorNombre, type Codigo } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { estricto, numeroDeArticulo } from '../../nucleo/parse/normalizar.ts'
import { comprobarLote, elementoDe, MAXIMO_POR_LOTE, type Lote } from '../lote.ts'
import { etiquetaDe } from './etiqueta.ts'
import type { Consulta, Pedido, Via } from './pedido.ts'

export const TITULO = 'Leer una norma o buscar normas'

export const DESCRIPCION =
  'Lee una norma o lista normas. Con tipo+numero (y anio) o con ref, si hay UNA coincidencia la lee; con ' +
  'varias, las lista con su ref y no elige. Con palabras, con tema, o con tipo o institucion sin numero, SOLO ' +
  'lista. tema es la clasificación oficial del Gestor por tema y subtema y no identifica una norma: tipo y ' +
  'anio filtran esa lista, y con una institución que no clasifica por tema se busca como palabras, ' +
  'diciéndolo. Los códigos van por nombre en tipo ("código de comercio", "código civil", "estatuto ' +
  'tributario") y el Código Civil se lee del Senado artículo por artículo. articulos lee esos artículos ' +
  'enteros y en ese orden; buscar, los que contienen todas las palabras; seccion="considerandos" o ' +
  '"historial" (reformas anotadas, solo Gestor). desde avanza el troceo y la respuesta trae escrita la ' +
  `llamada del trozo siguiente. normas pide varias normas en UNA llamada, hasta ${MAXIMO_POR_LOTE}, cada elemento con su ` +
  'propia identificación: se leen como llamadas aparte, un elemento que falla sale con su error y los demás ' +
  'igual, y limite_caracteres se aplica a cada uno. La primera línea dice si es una lectura o una lista, y ' +
  'la vigencia que muestre es la que publica la fuente. Las sentencias no se leen aquí. Ejemplos: {tipo:"ley", ' +
  'numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}, ' +
  '{tipo:"resolución", numero:"174", anio:"2021", institucion:"creg"}, {palabras:"teletrabajo"}, ' +
  '{tema:"teletrabajo"}, {ref:"gestor:14861", buscar:"carrera administrativa"}, {normas:[{tipo:"ley", ' +
  'numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}.'

export { ANOTACIONES } from '../../servidor/anotaciones.ts'

const RESULTADOS = 10
const CARACTERES = 8000
const CARACTERES_MINIMOS = 200
const CARACTERES_MAXIMOS = 40_000

const FORMA_LECTURA = 'por ejemplo tipo="ley", numero="909", anio="2004" o ref="gestor:14861"'
const FORMA_LISTA = 'por ejemplo palabras="teletrabajo", o institucion="creg" con tipo="resolución"'
const EJEMPLO_LOTE =
  '{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}'

// Lo que identifica y acota una norma. Es el mismo objeto en la llamada simple y en cada elemento de un
// lote: un hecho, un sitio.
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
    .describe('La ref que devolvió una lista, copiada tal cual: "gestor:14861", "creg:docs/<archivo>.htm"'),
  articulos: z
    .array(z.preprocess(numeroDeArticulo, z.string().min(1)))
    .optional()
    .describe('Artículos enteros y en este orden: ["5", "6"]. Uno que no exista se dice y los demás salen'),
  buscar: z.string().optional().describe('Dentro de la norma: los artículos que contienen todas estas palabras'),
  seccion: z
    .enum(['considerandos', 'historial'])
    .optional()
    .describe('"considerandos" son los motivos; "historial", las reformas anotadas (solo normas del Gestor)'),
} as const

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
        'filtran la lista',
    ),
  articulos: IDENTIFICACION.articulos,
  buscar: IDENTIFICACION.buscar,
  seccion: IDENTIFICACION.seccion,
  desde: z.coerce
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Índice del bloque donde empezar: lo da la respuesta anterior (por defecto 0)'),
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
  normas: z
    .array(estricto(IDENTIFICACION))
    .optional()
    .describe(
      `Varias normas en una llamada, hasta ${MAXIMO_POR_LOTE}; cada elemento lleva su propia identificación ` +
        `(tipo+numero+anio, ref o el nombre de un código) con articulos, buscar o seccion. Un elemento que ` +
        `falla sale con su error y los demás se leen igual. No se combina con los demás parámetros salvo ` +
        `limite y limite_caracteres, que se aplican a cada elemento`,
    ),
})

export type Parametros = z.input<typeof schema>
type Resueltos = z.infer<typeof schema>

// Los parámetros sueltos no se reparten entre los elementos: o van dentro de cada uno o no van.
const FUERA_DEL_LOTE = [
  'tipo',
  'numero',
  'anio',
  'institucion',
  'ref',
  'palabras',
  'tema',
  'articulos',
  'buscar',
  'seccion',
  'desde',
] as const

function consultaDe(r: Resueltos): ConsultaNorma {
  const campos = { tipo: r.tipo, numero: r.numero, anio: r.anio, institucion: r.institucion, palabras: r.palabras }
  return Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined))
}

// El nombre manda: «código de comercio» identifica la norma sin número ni año.
function porNombre(r: Resueltos): Codigo | undefined {
  return r.tipo === undefined ? undefined : codigoPorNombre(r.tipo)
}

function consultaDelCodigo(r: Resueltos, codigo: Codigo): ConsultaNorma {
  return {
    tipo: codigo.tipo,
    numero: codigo.numero,
    anio: codigo.anio,
    ...(r.institucion ? { institucion: r.institucion } : {}),
  }
}

function pedidosDeLectura(r: Resueltos): string[] {
  return [
    r.buscar ? 'buscar' : '',
    r.seccion ? 'seccion' : '',
    r.articulos?.length ? 'articulos' : '',
    (r.desde ?? 0) > 0 ? 'desde' : '',
    r.limite_caracteres ? 'limite_caracteres' : '',
  ].filter(Boolean)
}

function errorSinNormaIdentificada(paraLeer: ReadonlyArray<string>): ArgumentoInvalidoError {
  return new ArgumentoInvalidoError(
    `«${paraLeer.join('», «')}» necesita una norma identificada: tipo+numero+anio o ref, ${FORMA_LECTURA}.`,
  )
}

// tema solo lista: ni identifica una norma ni se combina con palabras. Con una institución sectorial se
// degrada a palabras porque esos normogramas no tienen la clasificación temática del Gestor.
function pedidoDeTema(r: Resueltos, crudo: string): Pedido {
  const tema = crudo.trim()
  if (!tema) {
    throw new ArgumentoInvalidoError(
      '«tema» necesita un tema o subtema del Gestor, por ejemplo tema="teletrabajo"; sin él el portal ' +
        'devolvería su clasificación entera.',
    )
  }
  if (r.palabras !== undefined) {
    throw new ArgumentoInvalidoError(
      '«tema» y «palabras» listan de dos formas distintas: «tema» usa la clasificación oficial del Gestor y ' +
        '«palabras», el buscador de los portales. Usa una sola: quita palabras para listar el tema, o quita ' +
        `tema para buscar por texto libre, ${FORMA_LISTA}.`,
    )
  }
  const nombrado = porNombre(r)
  if (r.ref !== undefined || r.numero !== undefined || nombrado) {
    throw new ArgumentoInvalidoError(
      '«tema» solo lista la clasificación temática del Gestor y no identifica una norma. Para leerla, ' +
        `${FORMA_LECTURA}; para buscar por texto libre dentro de ese tema, palabras="${tema}".`,
    )
  }
  const paraLeer = pedidosDeLectura(r)
  if (paraLeer.length) throw errorSinNormaIdentificada(paraLeer)
  if (r.institucion !== undefined) {
    return {
      clase: 'lista',
      consulta: { ...consultaDe(r), palabras: tema },
      limite: r.limite,
      avisos: [`«${r.institucion}» no clasifica por tema: se buscó «${tema}» como palabras.`],
    }
  }
  return { clase: 'tema', tema, limite: r.limite, tipo: r.tipo, anio: r.anio }
}

function ignoradosConRef(r: Resueltos): ReadonlyArray<string> {
  const sobran = (['tipo', 'numero', 'anio', 'institucion'] as const).filter((k) => r[k] !== undefined)
  return sobran.length ? [`Se usó ref y se ignoró ${sobran.join(', ')}.`] : []
}

function lectura(r: Resueltos, via: Via): Pedido {
  return {
    clase: 'lectura',
    via,
    articulos: r.articulos ?? [],
    buscar: r.buscar,
    seccion: r.seccion,
    desde: r.desde ?? 0,
    limite: r.limite,
    limiteCaracteres: r.limite_caracteres ?? CARACTERES,
    avisos: via.clase === 'ref' ? ignoradosConRef(r) : [],
  }
}

// El esquema publicado es plano porque el SDK no sabe publicar una unión; la combinación se decide aquí,
// antes de salir a la red, con el ejemplo que sí funciona pegado al motivo.
function pedidoDe(r: Resueltos): Pedido {
  if (r.tema !== undefined) return pedidoDeTema(r, r.tema)
  const nombrado = porNombre(r)
  if (nombrado && r.numero !== undefined) {
    throw new ArgumentoInvalidoError(
      `«${nombrado.nombre}» identifica la norma por su nombre y no lleva numero. Para un artículo usa articulos, ` +
        'por ejemplo articulos=["191"].',
    )
  }
  const codigo = nombrado ?? (r.tipo && r.numero ? codigoDe(r.tipo, r.numero, r.anio) : undefined)
  const identificada = r.ref !== undefined || r.numero !== undefined || codigo !== undefined
  if (r.palabras !== undefined && identificada) {
    throw new ArgumentoInvalidoError(
      '«palabras» busca en los portales; para buscar dentro de esta norma usa buscar. Quita lo que identifica ' +
        `la norma para listar por palabras, ${FORMA_LISTA}.`,
    )
  }
  const paraLeer = pedidosDeLectura(r)
  if (!identificada && paraLeer.length) throw errorSinNormaIdentificada(paraLeer)
  if (r.ref !== undefined) return lectura(r, { clase: 'ref', ref: r.ref })
  if (codigo) return lectura(r, { clase: 'identidad', consulta: nombrado ? consultaDelCodigo(r, codigo) : consultaDe(r), codigo })
  if (r.numero !== undefined) return lectura(r, { clase: 'identidad', consulta: consultaDe(r) })
  if (!r.palabras && !r.institucion && !r.tipo) {
    throw new ArgumentoInvalidoError(
      `Indica qué norma leer o qué listar, ${FORMA_LECTURA}; para listar, ${FORMA_LISTA}.`,
    )
  }
  return { clase: 'lista', consulta: consultaDe(r), limite: r.limite, avisos: [] }
}

// La llamada simple: el parseo y la decisión, también para cada elemento del lote.
function pedidoSimple(p: Parametros): Pedido {
  return pedidoDe(schema.parse(p))
}

function loteDe(r: Resueltos): Lote<Pedido> {
  const normas = r.normas ?? []
  const elementos = normas.map((norma) => {
    const conTope = {
      ...norma,
      limite: r.limite,
      ...(r.limite_caracteres === undefined ? {} : { limite_caracteres: r.limite_caracteres }),
    }
    return elementoDe(etiquetaDe(norma), () => pedidoSimple(conTope))
  })
  return { clase: 'lote', elementos }
}

const sobranDelLote = (p: Parametros): ReadonlyArray<string> => FUERA_DEL_LOTE.filter((k) => p[k] !== undefined)

export function validada(p: Parametros): Consulta {
  comprobarLote({ que: 'normas', elementos: p.normas, sobran: sobranDelLote(p), ejemplo: EJEMPLO_LOTE })
  const r = schema.parse(p)
  return r.normas === undefined ? pedidoDe(r) : loteDe(r)
}
