import * as ccb from '../../fuentes/jurisprudencia/ccb/index.ts'
import * as jep from '../../fuentes/jurisprudencia/jep/index.ts'
import * as tesauro from '../../fuentes/jurisprudencia/supersociedades/index.ts'
import { type Crudo, CAMPOS_DE_LECTURA, conAvisos, palabrasDe, type Pedido, rangoDe, soloAdmite } from './pedido.ts'
import { cargada, type Cargada, type Destino, lectura, noHallada } from './lectura.ts'
import { VENTANA_MAXIMA } from '../../nucleo/http/elastic.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/contenido.ts'

const TOPE = 20

type Tramo = { readonly pagina: number; readonly limite: number }

/** La línea que cierra una lista paginada: cuántas quedan y cómo pedirlas. */
export const loQueQueda = (total: number, fin: number, pagina: number): string => (fin < total ? `Quedan ${total - fin}: repite con pagina=${pagina + 1}.` : 'No hay más páginas.')

type Lista<T> = Tramo & {
  readonly clave: string
  /** Qué se cuenta, como «laudo(s)». */
  readonly unidad: string
  /** Lo que sigue al total: orden o alcance de la búsqueda. */
  readonly criterio: string
  readonly buscado: string
  readonly consejo: string
  readonly fichaDe: (x: T) => string
  readonly pie?: string | false
}

/** Una página de una relatoría que cuenta sus resultados y los numera. */
function escribirPagina<T>({ total, items }: { readonly total: number; readonly items: ReadonlyArray<T> }, l: Lista<T>): string {
  const uso = alcance(l.clave, `${items.length} ${l.unidad}`)
  if (!items.length) return vacio(l.buscado, total ? `La búsqueda tiene ${total}: la página ${l.pagina} no existe.` : l.consejo, uso)
  const antes = (l.pagina - 1) * l.limite
  const fin = antes + items.length
  return [uso, `${total} ${l.unidad}${l.criterio}; se muestran ${antes + 1}–${fin}.`, items.map(l.fichaDe).join('\n'), loQueQueda(total, fin, l.pagina), l.pie].filter(Boolean).join('\n\n')
}

type Buscador = { readonly nombre: string; readonly ventana?: { readonly quien: string; readonly maxima: number } }

/** Las palabras y el tramo de una relatoría sin tesauro, donde «tema» vale por «palabras». */
function busquedaDe(r: Crudo, { nombre, ventana }: Buscador): Tramo & { readonly texto?: string } {
  exigir(r.palabras === undefined || r.tema === undefined, `«palabras» y «tema» buscan lo mismo en ${nombre}: usa una sola.`)
  const { limite = 10, pagina = 1 } = r
  exigir(limite <= TOPE, `«limite» en ${nombre} llega a ${TOPE} por llamada: recibí ${limite}. Para ver más usa pagina.`)
  if (ventana) exigir(pagina * limite <= ventana.maxima, `${ventana.quien} deja recorrer ${ventana.maxima} resultados: con limite ${limite}, la página máxima es ${Math.floor(ventana.maxima / limite)}.`)
  const crudo = r.palabras ?? r.tema
  return { texto: crudo === undefined ? undefined : palabrasDe(crudo).texto, pagina, limite }
}

/** La providencia lista para leer o, si el portal no publica su texto, la ficha con el porqué. */
const cargadaOSinTexto = (cabecera: ReadonlyArray<string>, texto: string | undefined, sinTexto: string): Cargada | string =>
  texto ? cargada(cabecera, texto) : `${cabecera.join('\n')}\n\n${sinTexto}`

const TEMAS_VISIBLES = 5

export function destinoDeCcb(id: string): Destino {
  return {
    args: `corte="ccb", id="${id}"`,
    async cargar() {
      const l = await ccb.leer(id)
      if (!l) return noHallada(`No hay un laudo con el id "${id}" en la biblioteca de la CCB. El id sale de una lista de jurisprudencia con corte="ccb".`)
      const cabecera = ['Laudo arbitral — Centro de Arbitraje y Conciliación de la Cámara de Comercio de Bogotá', l.titulo, `Fecha: ${l.fecha}`, 'Fuente: Biblioteca digital de la CCB', `URL: ${l.url}`, ...(l.cortado ? ['ATENCIÓN: la biblioteca corta este texto en 100.000 caracteres y el laudo sigue, a menudo con la decisión, en el PDF del enlace.'] : [])]
      return cargadaOSinTexto(cabecera, l.texto, `La biblioteca no publica el texto extraído de este laudo: abre el fichero en ${l.url}. Que aquí no haya texto NO significa que el laudo no diga nada.`)
    },
  }
}

const fichaDeCcb = (l: ccb.Laudo): string =>
  [
    `- ${l.titulo} (${l.fecha})`,
    l.contrato && `  Contrato: ${l.contrato}`,
    l.temas.length > 0 && `  Temas: ${l.temas.slice(0, TEMAS_VISIBLES).join(' · ')}`,
    `  ${l.url}`,
    `  Texto completo: jurisprudencia con corte="ccb" e id="${l.id}"`,
  ].filter(Boolean).join('\n')

export function pedidoCcb(r: Crudo): Pedido {
  if (r.id !== undefined) {
    soloAdmite(r, { corte: 'ccb', modo: 'una lectura', permitidos: ['id', ...CAMPOS_DE_LECTURA], alternativa: 'Un laudo se lee con el id de una lista; para listar quita id y usa palabras.' })
    return lectura(r, destinoDeCcb(r.id.trim()))
  }
  soloAdmite(r, { corte: 'ccb', modo: 'una lista', permitidos: ['palabras', 'tema', 'desde', 'hasta', 'pagina', 'limite'], alternativa: 'Los laudos de la CCB se buscan con palabras, desde/hasta, pagina y limite; para leer usa el id de la lista.' })
  const f = { ...busquedaDe(r, { nombre: 'la CCB' }), ...rangoDe(r) }
  const avisos = r.tema === undefined ? [] : [`La biblioteca de la CCB no clasifica por tema en esta búsqueda: se buscó «${f.texto}» como palabras.`]
  const lista = {
    clave: 'ccb_laudos',
    unidad: 'laudo(s)',
    criterio: f.texto ? ', por relevancia' : ', del más reciente al más antiguo',
    buscado: `laudos de la CCB${f.texto ? ` con "${f.texto}"` : ''}`,
    consejo: 'Prueba un término más general o quita las fechas.',
    fichaDe: fichaDeCcb,
    pie: 'Un laudo decide el caso de sus partes: no es precedente obligatorio ni dice si su criterio se sostiene.',
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await ccb.buscar(f), { ...lista, ...f })) }
}

const CLAVES_MAXIMO = 240

export function destinoDeJep(ruta: string): Destino {
  return {
    args: `corte="jep", ruta="${ruta}"`,
    async cargar() {
      const l = await jep.leer(ruta)
      const cabecera = ['Jurisdicción Especial para la Paz (JEP)', 'Fuente: Relatoría de la JEP', `URL: ${l.url}`]
      return cargadaOSinTexto(cabecera, l.texto, `${l.sinTexto ?? 'El documento no trae texto.'} Que aquí no haya texto NO significa que la providencia no diga nada.`)
    },
  }
}

function fichaDeJep(p: jep.Providencia): string {
  return [
    `- ${p.tipo} ${p.radicado}${p.fecha ? ` del ${p.fecha}` : ''}`,
    p.sala && `  Sala o sección: ${p.sala}`,
    p.expediente && `  Expediente: ${p.expediente}`,
    p.claves && `  Palabras clave: ${recortado(p.claves, CLAVES_MAXIMO)}`,
    p.url ? `  ${p.url}` : '  (sin documento publicado)',
    p.ruta && `  Texto completo: jurisprudencia con corte="jep" y ruta="${p.ruta}"`,
  ].filter(Boolean).join('\n')
}

export function pedidoJep(r: Crudo): Pedido {
  if (r.ruta !== undefined) {
    soloAdmite(r, { corte: 'jep', modo: 'una lectura', permitidos: ['ruta', ...CAMPOS_DE_LECTURA], alternativa: 'La JEP se lee con la ruta que da una lista; para listar quita ruta y usa palabras.' })
    return lectura(r, destinoDeJep(r.ruta.trim()))
  }
  soloAdmite(r, { corte: 'jep', modo: 'una lista', permitidos: ['palabras', 'tema', 'pagina', 'limite'], alternativa: 'La relatoría de la JEP busca por palabras del texto y recorre con pagina y limite; para leer usa la ruta de la lista.' })
  const { texto, pagina, limite } = busquedaDe(r, { nombre: 'la JEP', ventana: { quien: 'La relatoría de la JEP', maxima: VENTANA_MAXIMA } })
  exigir(texto !== undefined, 'La relatoría de la JEP exige palabras: por ejemplo {corte:"jep", palabras:"amnistía"}.')
  const avisos = r.tema === undefined ? [] : [`La JEP no clasifica por tema en esta búsqueda: se buscó «${texto}» como palabras.`]
  const lista = {
    clave: 'jep_relatoria',
    unidad: 'providencia(s)',
    criterio: ' con esas palabras en su texto',
    buscado: `providencias de la JEP con "${texto}"`,
    consejo: 'Prueba un término más general.',
    fichaDe: fichaDeJep,
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await jep.buscar(texto, pagina, limite), { ...lista, pagina, limite })) }
}

const DESCRIPTORES_VISIBLES = 3
const TEMA_MAXIMO = 200
const NO_ES_JURISPRUDENCIA = 'Un concepto (oficio) es la opinión de la Superintendencia ante una consulta: no es una sentencia ni obliga como precedente.'

export function destinoDeSupersociedades(id: string): Destino {
  return {
    args: `corte="supersociedades", id="${id}"`,
    async cargar() {
      const d = await tesauro.leer(id)
      if (!d) return noHallada(`No hay un documento con el id "${id}" en el tesauro de la Supersociedades. El id sale de una lista de jurisprudencia con corte="supersociedades".`)
      const cabecera = ['Superintendencia de Sociedades', `${d.clase} ${d.numero} del ${d.fecha}${d.proceso ? `, proceso ${d.proceso}` : ''}`, d.titulo, 'Fuente: Tesauro de la Supersociedades', `URL: ${d.url}`]
      return cargadaOSinTexto(cabecera, d.texto, `El tesauro no publica el texto de este documento: ábrelo en ${d.url}. Que aquí no haya texto NO significa que no diga nada.`)
    },
  }
}

const fichaDeSupersociedades = (d: tesauro.Documento): string =>
  [
    `- ${d.clase} ${d.numero} del ${d.fecha}${d.proceso ? `, proceso ${d.proceso}` : ''}`,
    `  ${d.titulo}`,
    d.tema && d.tema.trim().toLowerCase() !== d.titulo.trim().toLowerCase() && `  Tema: ${recortado(d.tema, TEMA_MAXIMO)}`,
    d.descriptores.length > 0 && `  Descriptores: ${d.descriptores.slice(0, DESCRIPTORES_VISIBLES).join(' · ')}`,
    `  ${d.url}`,
    `  Texto completo: jurisprudencia con corte="supersociedades" e id="${d.id}"`,
  ].filter(Boolean).join('\n')

function tipoDe(valor: string | undefined): tesauro.Tipo {
  const tipo = (valor ?? 'sentencia').trim().toLowerCase()
  const clave = (['sentencia', 'concepto'] as const).find((t) => tipo === t || tipo === `${t}s`)
  exigir(clave, `«tipo» en la Supersociedades es "sentencia" (defecto) o "concepto": recibí «${valor}».`)
  return clave
}

export function pedidoSupersociedades(r: Crudo): Pedido {
  if (r.id !== undefined) {
    soloAdmite(r, { corte: 'supersociedades', modo: 'una lectura', permitidos: ['id', ...CAMPOS_DE_LECTURA], alternativa: 'Un documento se lee con el id de una lista; para listar quita id y usa palabras.' })
    return lectura(r, destinoDeSupersociedades(r.id.trim()))
  }
  soloAdmite(r, { corte: 'supersociedades', modo: 'una lista', permitidos: ['palabras', 'tema', 'tipo', 'desde', 'hasta', 'pagina', 'limite'], alternativa: 'Se busca con palabras, tipo ("sentencia" o "concepto"), desde/hasta, pagina y limite; para leer usa el id de la lista.' })
  const buscador = { nombre: 'la Supersociedades', ventana: { quien: 'El tesauro', maxima: VENTANA_MAXIMA } }
  const f = { ...busquedaDe(r, buscador), tipo: tipoDe(r.tipo), ...rangoDe(r) }
  const avisos = r.tema === undefined ? [] : [`La búsqueda de la Supersociedades va por palabras: se buscó «${f.texto}» en título, tema y texto.`]
  const unidad = f.tipo === 'concepto' ? 'concepto(s)' : 'sentencia(s)'
  const lista = {
    clave: 'supersociedades_relatoria',
    unidad,
    criterio: f.texto ? ', por relevancia' : ', de lo más reciente a lo más antiguo',
    buscado: `${unidad} de la Supersociedades${f.texto ? ` con "${f.texto}"` : ''}`,
    consejo: 'Prueba un término más general, quita las fechas o cambia tipo entre "sentencia" y "concepto".',
    fichaDe: fichaDeSupersociedades,
    pie: f.tipo === 'concepto' && NO_ES_JURISPRUDENCIA,
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await tesauro.buscar(f), { ...lista, ...f })) }
}
