import { pedidoDeParagrafos, type PedidoParagrafos } from '../../nucleo/norma/paragrafos.ts'
import { TEMAS_ANLA, temaAnlaDe, type SeccionAnla } from '../../fuentes/normas/actos.ts'
import { codigoDe, codigoPorNombre, type Codigo } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { institucionDe } from '../../nucleo/norma/instituciones.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { comprobarLote, elementoDe, type Lote } from '../lote.ts'
import { etiquetaDe } from './etiqueta.ts'
import { CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'
import { EJEMPLO_COMPARAR, EJEMPLO_LOTE, schema, type ElementoPublicado, type Parametros, type Resueltos } from './esquema.ts'
import { notasDe } from '../../nucleo/respuesta/compacta.ts'
import type { Consulta, Pedido, PedidoComparacion, PedidoLectura, Via } from './pedido.ts'

export type { Parametros } from './esquema.ts'

const FORMA_LECTURA = 'por ejemplo tipo="ley", numero="909", anio="2004" o ref="gestor:14861"'
const FORMA_LISTA = 'por ejemplo palabras="teletrabajo", o institucion="creg" con tipo="resolución"'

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
  'historial_desde',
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
    r.historial_desde === undefined ? '' : 'historial_desde',
    r.articulos?.length ? 'articulos' : '',
    (r.desde ?? 0) > 0 ? 'desde' : '',
    r.limite_caracteres ? 'limite_caracteres' : '',
    r.notas ? 'notas' : '',
    r.cabecera === undefined ? '' : 'cabecera',
    r.exacto === undefined ? '' : 'exacto',
    r.paragrafos === undefined ? '' : 'paragrafos',
  ].filter(Boolean)
}

function errorSinNormaIdentificada(paraLeer: ReadonlyArray<string>): ArgumentoInvalidoError {
  return new ArgumentoInvalidoError(
    `«${paraLeer.join('», «')}» necesita una norma identificada: tipo+numero+anio o ref, ${FORMA_LECTURA}.`,
  )
}

// ANLA clasifica por tema en Eureka: el tema elige su sección y lo que no es sección se busca como palabras.
function pedidoDeTemaAnla(r: Resueltos, tema: string, clave: SeccionAnla): Pedido {
  const sobra = pedidosDeLectura(r).filter((x) => x !== 'desde')
  if (sobra.length) throw errorSinNormaIdentificada(sobra)
  return { clase: 'anla', tema, clave, tipo: r.tipo, anio: r.anio, desde: r.desde ?? 0 }
}

function avisoSinSeccionAnla(r: Resueltos, tema: string): string {
  const sinClasificar = pedidosDeLectura(r).filter((x) => x !== 'desde')
  if (sinClasificar.length) throw errorSinNormaIdentificada(sinClasificar)
  const ignorado = (r.desde ?? 0) > 0 ? ' Se ignoró «desde»: esta búsqueda por palabras no pagina por posición.' : ''
  return (
    `«${tema}» no es una de las clasificaciones temáticas de Eureka (ANLA): se buscó como palabras en su ` +
    `normativa ambiental. Temas: ${TEMAS_ANLA.join(', ')}.${ignorado}`
  )
}

// tema solo lista; con una institución sectorial se degrada a palabras porque su normograma no tiene esa clasificación.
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
  // ANLA va antes del rechazo de los parámetros de lectura: su `desde` es el salto de página de Eureka.
  if (r.institucion !== undefined && institucionDe(r.institucion)?.id === 'anla') {
    const clave = temaAnlaDe(tema)
    if (clave) return pedidoDeTemaAnla(r, tema, clave)
    return {
      clase: 'lista',
      consulta: { ...consultaDe(r), palabras: tema },
      limite: r.limite,
      avisos: [avisoSinSeccionAnla(r, tema)],
    }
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

// Los parágrafos son de un artículo: sin `articulos` no hay de cuál separarlos.
function paragrafosDe(r: Resueltos): PedidoParagrafos {
  if (r.paragrafos !== undefined && !r.articulos?.length) {
    throw new ArgumentoInvalidoError('«paragrafos» se usa con «articulos», por ejemplo articulos=["33"] y paragrafos="2".')
  }
  if (r.paragrafos !== undefined && r.seccion !== undefined) {
    throw new ArgumentoInvalidoError(`«paragrafos» parte el texto de un artículo y no se combina con seccion="${r.seccion}": quita uno de los dos.`)
  }
  return pedidoDeParagrafos(r.paragrafos)
}

function lectura(r: Resueltos, via: Via): Pedido {
  return {
    clase: 'lectura',
    via,
    articulos: r.articulos ?? [],
    buscar: r.buscar,
    seccion: r.seccion,
    historialDesde: r.historial_desde,
    desde: r.desde ?? 0,
    limite: r.limite,
    limiteCaracteres: r.limite_caracteres ?? CARACTERES_POR_DEFECTO,
    notas: notasDe(r.notas),
    cabecera: r.cabecera ?? false,
    exacto: r.exacto ?? false,
    paragrafos: paragrafosDe(r),
    avisos: via.clase === 'ref' ? ignoradosConRef(r) : [],
  }
}

// El esquema publicado es plano porque el SDK no sabe publicar uniones; la combinación se decide aquí, antes de la red.
function pedidoDe(r: Resueltos): Pedido {
  if (r.historial_desde !== undefined && r.seccion !== 'historial') {
    throw new ArgumentoInvalidoError(
      '«historial_desde» filtra por año las reformas anotadas de una norma y solo se usa con seccion="historial". ' +
        'Pide el historial de la norma, por ejemplo {tipo:"ley", numero:"909", anio:"2004", seccion:"historial", ' +
        'historial_desde:2019}.',
    )
  }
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

// La llamada simple: el elemento llega del esquema publicado sin juzgar y `schema` lo valida aquí.
function pedidoSimple(p: unknown): Pedido {
  return pedidoDe(schema.parse(p))
}

function loteDe(normas: ReadonlyArray<ElementoPublicado>, r: Resueltos): Lote<Pedido> {
  const elementos = normas.map((norma) => {
    const conTope = {
      ...norma,
      limite: r.limite,
      ...(r.limite_caracteres === undefined ? {} : { limite_caracteres: r.limite_caracteres }),
      ...(r.notas === undefined ? {} : { notas: r.notas }),
      ...(r.cabecera === undefined ? {} : { cabecera: r.cabecera }),
      ...(r.exacto === undefined ? {} : { exacto: r.exacto }),
      ...(r.paragrafos === undefined ? {} : { paragrafos: r.paragrafos }),
    }
    return elementoDe(etiquetaDe(norma), () => pedidoSimple(conTope))
  })
  return { clase: 'lote', elementos }
}

const sobranDelLote = (p: Parametros): ReadonlyArray<string> => FUERA_DEL_LOTE.filter((k) => p[k] !== undefined)

// «comparar» lee el artículo de dos normas y las confronta: cada lado es una lectura de UN artículo, sin buscar ni sección.
function ladoComparado(norma: ElementoPublicado, r: Resueltos, cual: 'primera' | 'segunda'): PedidoLectura {
  const pedido = pedidoSimple({ ...norma, limite: r.limite })
  if (pedido.clase !== 'lectura' || pedido.articulos.length !== 1 || pedido.buscar || pedido.seccion) {
    throw new ArgumentoInvalidoError(
      `En «comparar», la ${cual} norma debe identificar una norma y pedir UN solo artículo en «articulos», sin buscar ni seccion. Ejemplo: ${EJEMPLO_COMPARAR}.`,
    )
  }
  return pedido
}

function pedidoDeComparacion(normas: ReadonlyArray<ElementoPublicado> | undefined, r: Resueltos): PedidoComparacion {
  const [primera, segunda, ...sobra] = normas ?? []
  if (!primera || !segunda || sobra.length) {
    throw new ArgumentoInvalidoError(
      `«comparar» confronta el artículo de EXACTAMENTE dos normas y llegaron ${normas?.length ?? 0} en «normas». Ejemplo: ${EJEMPLO_COMPARAR}.`,
    )
  }
  const sobranAlComparar = SIN_EFECTO_AL_COMPARAR.filter((k) => r[k] !== undefined)
  if (sobranAlComparar.length) {
    throw new ArgumentoInvalidoError(
      `«comparar» no admite «${sobranAlComparar.join('», «')}»: compara siempre el texto normativo entero de un artículo, sin notas ni cabecera. ` +
        `Quítalos, o lee cada norma por separado con ellos. Ejemplo: ${EJEMPLO_COMPARAR}.`,
    )
  }
  return { a: ladoComparado(primera, r, 'primera'), b: ladoComparado(segunda, r, 'segunda') }
}

// La comparación quita notas y cabecera y no busca ni pagina: estos parámetros no cambiarían nada.
const SIN_EFECTO_AL_COMPARAR = ['notas', 'cabecera', 'exacto', 'limite_caracteres', 'paragrafos'] as const

export function validada(p: Parametros): Consulta {
  comprobarLote({ que: 'normas', elementos: p.normas, sobran: sobranDelLote(p), ejemplo: EJEMPLO_LOTE })
  // Cada elemento tiene su `elementoDe`: uno inválido no puede tumbar a los demás.
  const { normas, ...resto } = p
  const r = schema.parse({ ...resto, normas: undefined })
  if (r.comparar) return { clase: 'comparacion', ...pedidoDeComparacion(normas, r) }
  return normas === undefined ? pedidoDe(r) : loteDe(normas, r)
}
