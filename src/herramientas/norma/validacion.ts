import { z } from 'zod'
import { temaAnlaDe, TEMAS_ANLA } from '../../fuentes/normas/registro.ts'
import { elementoPublicado, MAXIMO_POR_LOTE, sinFormato } from '../lote.ts'
import { destinoDe, escribirLectura } from './lectura.ts'
import { escribirListado, escribirTema, escribirTemaAnla } from './listado.ts'
import type { Pedido, PedidoLectura, Via } from './pedido.ts'
import { CODIGOS, codigoDe, codigoPorNombre } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/fuente.ts'
import { diferenciaDeTextos } from '../../nucleo/norma/diferencia.ts'
import { articuloPorNumero } from '../../nucleo/norma/documento.ts'
import { institucionDe } from '../../nucleo/norma/cobertura.ts'
import { pedidoDeParagrafos } from '../../nucleo/norma/paragrafos.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { enteroOpcional, estricto, numeroDeArticulo, numeroDeNorma, textoNoVacio, textoOpcional } from '../../nucleo/parse/normalizar.ts'
import { compactar, NOTAS, notasDe } from '../../nucleo/respuesta/compacta.ts'
import { soloTexto } from '../../nucleo/respuesta/contenido.ts'
import { avisoExactoSinBuscar, CARACTERES_MAXIMOS, CARACTERES_MINIMOS, CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'

export const TITULO = 'Leer una norma o buscar normas'

export const DESCRIPCION = 'Lee o lista normas colombianas en Gestor, SUIN, Senado y reguladores; sentencias van en jurisprudencia y Diario Oficial en buscar_diario_oficial. Con tipo+numero+anio, código por nombre o ref lee si hay una coincidencia; con palabras, tema o sin numero solo lista. articulos, buscar, seccion y desde/limite_caracteres acotan la lectura; normas (hasta 10) lee en lote y comparar:true contrasta dos artículos; proyectos:true busca proyectos, no normas. Devuelve texto plano con enlace, cita y fecha sin afirmar vigencia. Más en guia://norma.'

const RESULTADOS = 10

const EJEMPLO_COMPARAR = '{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}'

export const EJEMPLO_LOTE = '{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}'

const IDENTIFICACION = {
  tipo: textoOpcional('Tipo ("ley", "decreto", "resolución"…) o nombre de código ("código civil", "código de comercio")'),
  numero: z.preprocess(numeroDeNorma, z.coerce.string().regex(/^\d+(?:[-\s]\d+)?[A-Za-z]?$/).optional()).describe('Número de la norma, ej. "909" o "101-072"'),
  anio: z.coerce.string().regex(/^\d{4}$/).optional().describe('Año de 4 dígitos'),
  institucion: textoOpcional('Clave del regulador ("creg", "dian", "sic"…; ver catalogo://fuentes)'),
  ref: textoOpcional('Identificador de lista o nota ("gestor:14861", "gestor_anexo:…")'),
  articulos: z
    .array(z.preprocess(numeroDeArticulo, z.string().min(1, '«articulos» trae un número en blanco: pon el número, por ejemplo ["33"] o ["2.2.1.1"].')))
    .optional()
    .describe('Artículos en orden (["5", "6"]) o anexo (["Anexo 1"]). Solo lectura'),
  buscar: textoNoVacio('buscar').optional().describe('Artículos que contienen todas estas palabras. Solo lectura'),
  seccion: z.enum(['considerandos', 'historial', 'jurisprudencia']).optional().describe('"considerandos", "historial" (Gestor) o "jurisprudencia" (SUIN). Solo lectura'),
  historial_desde: enteroOpcional('Solo con seccion="historial": año inicial de reformas anotadas', 1900, 2200),
} as const

export const schema = estricto({
  tipo: IDENTIFICACION.tipo,
  numero: IDENTIFICACION.numero,
  anio: IDENTIFICACION.anio,
  institucion: IDENTIFICACION.institucion,
  ref: IDENTIFICACION.ref,
  palabras: textoNoVacio('palabras').optional().describe('Texto en títulos/resúmenes (no articulado). Solo lista; no se combina con numero ni ref'),
  tema: textoNoVacio('tema').optional().describe('Tema oficial del Gestor (o sección de Eureka con institucion="anla"). Solo lista'),
  articulos: IDENTIFICACION.articulos,
  buscar: IDENTIFICACION.buscar,
  seccion: IDENTIFICACION.seccion,
  historial_desde: IDENTIFICACION.historial_desde,
  desde: enteroOpcional('Bloque inicial en lectura (página en escaneo; salto en anla+tema). Defecto 0', 0),
  limite_caracteres: enteroOpcional(`Tope orientativo de texto (${CARACTERES_MINIMOS}-${CARACTERES_MAXIMOS}, defecto ${CARACTERES_POR_DEFECTO})`, CARACTERES_MINIMOS, CARACTERES_MAXIMOS),
  notas: z.enum(NOTAS as [string, ...string[]]).optional().describe('Lectura: "resumen" (defecto, línea Ver:), "completas" (literales) o "ninguna"'),
  cabecera: z.boolean().optional().describe('Lectura: true añade cita oficial, nivel, vigencia, fechas, medio y PDF'),
  exacto: z.boolean().optional().describe('Con buscar: true busca la frase literal, palabras vacías incluidas'),
  paragrafos: textoNoVacio('paragrafos').optional().describe('Con articulos: "sin" (sin parágrafos), "solo" (solo parágrafos) o cuáles ("2", "1, transitorio 2")'),
  limite: z.coerce.number().int().min(1).max(50).default(RESULTADOS).describe(`Resultados de lista (1-50, defecto ${RESULTADOS})`),
  comparar: z.boolean().optional().describe('Con normas de 2 elementos y 1 artículo cada uno: diferencia literal sin afirmar vigencia'),
  proyectos: z.boolean().optional().describe('true: proyectos de ley, decreto o resolución, que no son normas vigentes (guia://norma)'),
  normas: z.array(estricto(IDENTIFICACION)).optional().describe(`Hasta ${MAXIMO_POR_LOTE} normas con su identificación; fuera solo limite, limite_caracteres, notas, cabecera, exacto y paragrafos, que valen para todas`),
})

const ELEMENTO_PUBLICADO = elementoPublicado(IDENTIFICACION, {
  numero: z.coerce.string().optional(),
  anio: z.coerce.string().optional(),
  articulos: z.array(z.string()).optional(),
  historial_desde: z.union([z.number(), z.string()]).optional(),
})

export const esquemaPublicado = estricto({
  ...schema.shape,
  normas: sinFormato(schema.shape.normas, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type Elemento = { readonly [K in Exclude<keyof typeof IDENTIFICACION, 'articulos' | 'historial_desde'>]?: string } & { readonly articulos?: ReadonlyArray<string>; readonly historial_desde?: number | string }
type Resueltos = z.infer<typeof schema>

type Lado = { readonly dicho: string; readonly texto?: string }

const ROTULO_DE_CAMBIO = { cambiado: 'CAMBIADO', soloEnA: 'SOLO EN A', soloEnB: 'SOLO EN B' } as const
const AVISO = 'Diferencia literal de texto, por párrafo y por palabra: [-sale-] {+entra+}. No interpreta el sentido ni dice cuál de las dos normas prima ni cuál rige.'
const NOTA_DE_EDITOR = [
  /^nota\b/i,
  /^(?:jurisprudencia\s+)?vigencia$|^notas?\s+(?:de\s+vigencia|del\s+editor)$|^concordancias$|^legislaci[oó]n\s+anterior$/i,
  /^(?:art[ií]culo|inciso|numeral|par[aá]grafo|literal|aparte)s?\b.{0,40}\b(?:declarad|modificad|adicionad|derogad|subrogad|sustituid)[oa]s?\b/i,
  /^(?:sentencia\s+)?(?:SU|[CT])[-.]?\s?\d+\s+de\s+\d{4}\.?$/i,
]

async function ladoDe(p: PedidoLectura): Promise<Lado> {
  // El Senado se lee por artículo y no se compara: de esos códigos se busca la norma que los contiene.
  const { via } = p
  const destino = await destinoDe('consulta' in via && via.codigo ? { ...p, via: { ...via, codigo: { ...via.codigo, senado: undefined } } } : p)
  if ('lista' in destino) return { dicho: destino.lista }
  if ('vacio' in destino) {
    const senado = 'consulta' in via && via.codigo?.senado ? via.codigo.nombre : ''
    return { dicho: senado ? `«${senado}» se lee del Senado artículo por artículo y no se compara aquí: léelo con norma.` : destino.vacio }
  }
  if ('senado' in destino) return { dicho: `«${destino.senado.nombre}» se lee del Senado artículo por artículo y no se compara aquí.` }
  const { titulo, lectura, documento, ref } = destino.norma
  if (lectura.sinTexto) return { dicho: `${titulo} es un PDF escaneado: no hay texto que comparar.` }
  const [numero = ''] = p.articulos
  const bloque = articuloPorNumero(documento.bloques, numero)
  if (!bloque) return { dicho: `No encontré el artículo ${numero} en ${titulo}.` }
  return { dicho: `${bloque.rotulo} de ${titulo}\n   ${lectura.url}\n   ref: ${ref}`, texto: bloque.texto }
}

const normativo = (texto: string): string =>
  compactar(texto, 'ninguna').texto.split('\n').filter((l) => !NOTA_DE_EDITOR.some((r) => r.test(l.trim()))).join('\n')

/** En qué difieren, palabra por palabra, un artículo de cada norma. */
async function escribirComparacion(pedidoA: PedidoLectura, pedidoB: PedidoLectura): Promise<string> {
  const a = await ladoDe(pedidoA)
  const b = await ladoDe(pedidoB)
  const cabecera = `A: ${a.dicho}\nB: ${b.dicho}`
  if (a.texto === undefined || b.texto === undefined) return `${cabecera}\n\nNo se comparó: falta el texto de un lado.`
  const { iguales, cambios } = diferenciaDeTextos(normativo(a.texto), normativo(b.texto))
  if (!cambios.length) {
    const soloNotas = diferenciaDeTextos(a.texto, b.texto).cambios.length > 0
    const igual = soloNotas ? 'El texto normativo es idéntico; solo difieren las notas del editor' : 'Los dos artículos son textualmente iguales'
    return `${cabecera}\n\n${igual} (${iguales} párrafo(s)).`
  }
  const lineas = cambios.map((c) => `${ROTULO_DE_CAMBIO[c.clase]}: ${c.texto}`)
  return [cabecera, `${iguales} párrafo(s) iguales y ${cambios.length} con diferencias.`, ...lineas, AVISO].join('\n\n')
}

const FORMA_LECTURA = 'por ejemplo tipo="ley", numero="909", anio="2004" o ref="gestor:14861"'
const FORMA_LISTA = 'por ejemplo palabras="teletrabajo", o institucion="creg" con tipo="resolución" y anio="2021"'

function consultaDe({ tipo, numero, anio, institucion, palabras }: Resueltos): ConsultaNorma {
  return Object.fromEntries(Object.entries({ tipo, numero, anio, institucion, palabras }).filter(([, v]) => v !== undefined))
}

/** Los campos que solo sirven para leer: sin una norma identificada no tienen a qué aplicarse. */
function exigirSinLectura(r: Resueltos, conDesde = false): void {
  const puestos = [
    r.buscar && 'buscar',
    r.seccion && 'seccion',
    r.historial_desde !== undefined && 'historial_desde',
    r.articulos?.length && 'articulos',
    !conDesde && r.desde && 'desde',
    r.limite_caracteres && 'limite_caracteres',
    r.notas && 'notas',
    r.cabecera !== undefined && 'cabecera',
    r.exacto !== undefined && 'exacto',
    r.paragrafos !== undefined && 'paragrafos',
  ].filter(Boolean)
  exigir(!puestos.length, `«${puestos.join('», «')}» necesita una norma identificada: tipo+numero+anio o ref, ${FORMA_LECTURA}.`)
}

const lista = (consulta: ConsultaNorma, limite: number, aviso = ''): Pedido => ({ clase: 'lista', escribir: async () => soloTexto(await escribirListado(consulta, limite, aviso)) })

function pedidoDeTema(r: Resueltos, tema: string): Pedido {
  const { tipo, anio, limite, institucion } = r
  exigir(
    r.palabras === undefined,
    `«tema» y «palabras» listan de dos formas distintas: «tema» usa la clasificación oficial del Gestor y «palabras», el buscador de los portales. Usa una sola: quita palabras para listar el tema, o quita tema para buscar por texto libre, ${FORMA_LISTA}.`,
  )
  exigir(
    r.ref === undefined && r.numero === undefined && !(tipo && codigoPorNombre(tipo)),
    `«tema» solo lista la clasificación temática del Gestor y no identifica una norma. Para leerla, ${FORMA_LECTURA}; para buscar por texto libre dentro de ese tema, palabras="${tema}".`,
  )
  const deAnla = institucion !== undefined && institucionDe(institucion)?.id === 'anla'
  exigirSinLectura(r, deAnla)
  if (institucion === undefined) return { clase: 'lista', escribir: async () => soloTexto(await escribirTema({ tema, limite, tipo, anio })) }
  const clave = deAnla ? temaAnlaDe(tema) : undefined
  if (clave) return { clase: 'lista', escribir: async () => soloTexto(await escribirTemaAnla({ tema, clave, tipo, anio, desde: r.desde ?? 0 })) }
  const aviso = deAnla
    ? `«${tema}» no es una de las clasificaciones temáticas de Eureka (ANLA): se buscó como palabras en su normativa ambiental. Temas: ${TEMAS_ANLA.join(', ')}.${r.desde ? ' Se ignoró «desde»: esta búsqueda por palabras no pagina por posición.' : ''}`
    : `«${institucion}» no clasifica por tema: se buscó «${tema}» como palabras.`
  return lista({ ...consultaDe(r), palabras: tema }, limite, aviso)
}

function lecturaDe(r: Resueltos, via: Via): PedidoLectura {
  const { articulos = [], seccion, buscar, paragrafos } = r
  exigir(paragrafos === undefined || articulos.length, '«paragrafos» se usa con «articulos», por ejemplo articulos=["33"] y paragrafos="2".')
  exigir(paragrafos === undefined || !seccion, `«paragrafos» parte el texto de un artículo y no se combina con seccion="${seccion}": quita uno de los dos.`)
  const sobran = 'ref' in via ? (['tipo', 'numero', 'anio', 'institucion'] as const).filter((k) => r[k] !== undefined) : []
  return {
    via,
    articulos,
    buscar,
    seccion,
    historialDesde: r.historial_desde,
    desde: r.desde ?? 0,
    candidatas: r.limite,
    limite: r.limite_caracteres ?? CARACTERES_POR_DEFECTO,
    notas: notasDe(r.notas),
    cabecera: r.cabecera ?? false,
    exacto: r.exacto ?? false,
    paragrafos: pedidoDeParagrafos(paragrafos),
    avisos: [...(sobran.length ? [`Se usó ref y se ignoró ${sobran.join(', ')}.`] : []), ...avisoExactoSinBuscar(r.exacto, buscar)],
  }
}

/** La norma que el pedido identifica por ref, por nombre de código o por número; `undefined` si solo lista. */
function viaDe(r: Resueltos): Via | undefined {
  const nombrado = r.tipo === undefined ? undefined : codigoPorNombre(r.tipo, r.anio)
  exigir(!nombrado || r.numero === undefined || nombrado.tipo === 'constitucion', `«${nombrado?.nombre}» identifica la norma por su nombre y no lleva numero. Para un artículo usa articulos, por ejemplo articulos=["191"].`)
  if (r.ref !== undefined) return { ref: r.ref }
  if (nombrado) {
    const { tipo, numero, anio } = nombrado
    return { consulta: { tipo, numero, anio, institucion: r.institucion }, codigo: nombrado }
  }
  if (r.numero === undefined) return undefined
  return { consulta: consultaDe(r), codigo: r.tipo ? codigoDe(r.tipo, r.numero, r.anio) : undefined }
}

/** Un «código …» que no está en la lista no puede leerse ni listarse por su nombre: se dice cuáles sí. */
function exigirNombreDeCodigo({ tipo = '', palabras, institucion }: Resueltos): void {
  exigir(
    !/^\s*c[oó]digo\s+\S/i.test(tipo) || palabras !== undefined || institucion !== undefined,
    `No reconozco «${tipo}» entre los códigos que se leen por nombre: ${CODIGOS.map((c) => c.nombre).join(', ')}. Pide cualquier otro por tipo, número y año (el anterior Código Contencioso Administrativo es tipo="decreto", numero="1", anio="1984") o búscalo con palabras.`,
  )
}

export function pedidoDe(r: Resueltos): Pedido {
  exigir(
    r.historial_desde === undefined || r.seccion === 'historial',
    '«historial_desde» filtra por año las reformas anotadas de una norma y solo se usa con seccion="historial". Pide el historial de la norma, por ejemplo {tipo:"ley", numero:"909", anio:"2004", seccion:"historial", historial_desde:2019}.',
  )
  if (r.tema !== undefined) return pedidoDeTema(r, r.tema)
  const via = viaDe(r)
  exigir(!via || r.palabras === undefined, `«palabras» busca en los portales; para buscar dentro de esta norma usa buscar. Quita lo que identifica la norma para listar por palabras, ${FORMA_LISTA}.`)
  if (via) {
    const p = lecturaDe(r, via)
    return { clase: 'lectura', cabecera: p.cabecera, escribir: () => escribirLectura(p) }
  }
  exigirNombreDeCodigo(r)
  exigirSinLectura(r)
  exigir(r.palabras || r.institucion || r.tipo, `Indica qué norma leer o qué listar, ${FORMA_LECTURA}; para listar, ${FORMA_LISTA}.`)
  return lista(consultaDe(r), r.limite)
}

/** La lectura entera de una norma identificada, para guardarla. */
export function pedidoEntero(e: Elemento): PedidoLectura {
  const r = schema.parse({ ...e, cabecera: true, notas: 'completas' })
  const via = viaDe(r)
  exigir(via, `Para descargar una norma identifícala, ${FORMA_LECTURA}.`)
  return lecturaDe(r, via)
}

function ladoComparado(norma: Elemento, limite: number, cual: string): PedidoLectura {
  const r = schema.parse({ ...norma, limite })
  const via = viaDe(r)
  exigir(
    via && r.articulos?.length === 1 && !r.buscar && !r.seccion,
    `En «comparar», la ${cual} norma debe identificar una norma y pedir UN solo artículo en «articulos», sin buscar ni seccion. Ejemplo: ${EJEMPLO_COMPARAR}.`,
  )
  return lecturaDe(r, via)
}

export function pedidoDeComparacion(normas: ReadonlyArray<Elemento>, r: Resueltos): Pedido {
  const [primera, segunda] = normas
  exigir(primera && segunda && normas.length === 2, `«comparar» confronta el artículo de EXACTAMENTE dos normas y llegaron ${normas.length} en «normas». Ejemplo: ${EJEMPLO_COMPARAR}.`)
  const sobran = (['notas', 'cabecera', 'exacto', 'limite_caracteres', 'paragrafos'] as const).filter((k) => r[k] !== undefined)
  exigir(
    !sobran.length,
    `«comparar» no admite «${sobran.join('», «')}»: compara siempre el texto normativo entero de un artículo, sin notas ni cabecera. Quítalos, o lee cada norma por separado con ellos. Ejemplo: ${EJEMPLO_COMPARAR}.`,
  )
  const [a, b] = [ladoComparado(primera, r.limite, 'primera'), ladoComparado(segunda, r.limite, 'segunda')]
  return { clase: 'comparacion', escribir: async () => soloTexto(await escribirComparacion(a, b)) }
}
