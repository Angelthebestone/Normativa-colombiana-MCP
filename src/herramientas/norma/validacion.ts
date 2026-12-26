import { TEMAS_ANLA, temaAnlaDe } from '../../fuentes/normas/sectorial.ts'
import { codigoDe, codigoPorNombre } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { institucionDe } from '../../nucleo/norma/instituciones.ts'
import { pedidoDeParagrafos } from '../../nucleo/norma/paragrafos.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { notasDe } from '../../nucleo/respuesta/compacta.ts'
import { soloTexto } from '../../nucleo/respuesta/contenido.ts'
import { avisoExactoSinBuscar, CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'
import { escribirComparacion } from './comparacion.ts'
import { EJEMPLO_COMPARAR, schema, type Elemento, type Resueltos } from './esquema.ts'
import { escribirLectura } from './lectura.ts'
import { escribirListado } from './listado.ts'
import type { Pedido, PedidoLectura, Via } from './pedido.ts'
import { escribirTema, escribirTemaAnla } from './temas.ts'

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
  exigirSinLectura(r)
  exigir(r.palabras || r.institucion || r.tipo, `Indica qué norma leer o qué listar, ${FORMA_LECTURA}; para listar, ${FORMA_LISTA}.`)
  return lista(consultaDe(r), r.limite)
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
