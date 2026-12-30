import { z } from 'zod'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { pedir, pedirBytes } from '../../../nucleo/http/index.ts'
import { avisoSinTexto, pdfEsEscaneo, pdfSoloTraeSello } from '../../../nucleo/parse/pdf.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios, decodificarEntidades, limpiarTermino, textoONada } from '../../../nucleo/parse/texto.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { recortar } from '../celdas.ts'
import { exigirSinFiltros, type ConsultaDatos, type FiltroDatos, JSON_ACEPTADO, textoBuscado } from '../filtros.ts'

const ORIGEN = 'https://babel.banrepcultural.org'
const COLECCION = 'p17054coll18'
const API = `${ORIGEN}/digital/api`
const PORTAL = `${ORIGEN}/digital/collection/${COLECCION}`
const QUE = 'Publicaciones del Banco de la República (Biblioteca Virtual)'
const ID = /^\d{1,7}$/
// Medido el 2026-12-30: la colección p17054coll18 tenía 1.217 ítems; «!» lista el catálogo.
const TODOS = '!'
const MAX_DESC = 320
const MAX_TEXTO = 1_200
const PLAZO_PDF = 90_000
// Algunas portadas dibujan el título varias veces (medido el 2026-12-30 en el documento 66: «INFLACIÓN» ×4).
const TITULO_REPETIDO = /(\p{L}{4,})\1{1,}/u

const CAMPO_BUSQUEDA = z.object({ field: z.string(), value: TEXTO_OPCIONAL })
const ITEM_BUSQUEDA = z.object({
  itemId: z.string(),
  title: z.string(),
  filetype: TEXTO_OPCIONAL,
  metadataFields: z.array(CAMPO_BUSQUEDA).nullish(),
})
const BUSQUEDA = z.object({ totalResults: z.number(), items: z.array(ITEM_BUSQUEDA) })
const CAMPO_FICHA = z.object({ key: z.string(), label: z.string(), value: TEXTO_OPCIONAL })
const PAGINA = z.object({ pagetitle: z.string(), pageptr: z.string() })
const FICHA = z.object({
  contentType: TEXTO_OPCIONAL,
  filename: TEXTO_OPCIONAL,
  fields: z.array(CAMPO_FICHA),
  downloadUri: TEXTO_OPCIONAL,
  parentId: TEXTO_OPCIONAL,
  objectInfo: z.union([z.object({ page: z.array(PAGINA) }), z.object({ code: z.string(), message: z.string() })]).nullish(),
})
type Ficha = z.output<typeof FICHA>
type ItemBusqueda = z.output<typeof ITEM_BUSQUEDA>

const enlaceDe = (id: string): string => `${PORTAL}/id/${id}`
const descargaDe = (id: string): string => `${API}/collection/${COLECCION}/id/${id}/download`
const campoDe = (ficha: Ficha, clave: string): string | undefined => {
  const valor = ficha.fields.find((c) => c.key === clave)?.value
  return textoONada(valor ? decodificarEntidades(valor) : undefined)
}
const metaDe = (item: ItemBusqueda, campo: string): string | undefined =>
  textoONada(item.metadataFields?.find((c) => c.field === campo)?.value ?? undefined)

function terminoDe(filtro: FiltroDatos): string {
  const limpio = limpiarTermino(textoBuscado(filtro).replaceAll('/', ' '))
  return limpio || TODOS
}

function urlBusqueda(termino: string, desde: number, cuantos: number): string {
  const orden = termino === TODOS ? 'date' : 'nosort'
  const sentido = termino === TODOS ? 'desc' : 'asc'
  return `${API}/search/collection/${COLECCION}/searchterm/${encodeURIComponent(termino)}/field/all/mode/all/conn/and/order/${orden}/ad/${sentido}/maxRecords/${cuantos}/start/${desde + 1}`
}

function registroDeLista(item: ItemBusqueda): Registro {
  if (!ID.test(item.itemId)) throw new CanarioError(`${QUE}: un resultado llegó sin itemId numérico («${item.itemId}»)`)
  const titulo = textoONada(item.title)
  if (!titulo) throw new CanarioError(`${QUE}: el ítem ${item.itemId} llegó sin título`)
  return {
    id: item.itemId,
    titulo,
    datos: [
      ['Fecha', metaDe(item, 'date')],
      ['Formato', textoONada(item.filetype)?.toUpperCase()],
      ['Descripción', recortar(metaDe(item, 'descri'), MAX_DESC)],
    ],
    enlace: enlaceDe(item.itemId),
  }
}

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const r = await pedir(urlBusqueda(terminoDe(filtro), desde, cuantos), JSON_ACEPTADO)
  if (r.status !== 200) throw new Error(`${QUE} respondió HTTP ${r.status} al buscar.`)
  const data = jsonConForma(BUSQUEDA, r.cuerpo, QUE)
  if (data.items.length && data.totalResults < data.items.length) throw new CanarioError(`${QUE}: la búsqueda trajo ítems y totalResults menor`)
  return {
    registros: data.items.map(registroDeLista),
    hayMas: desde + data.items.length < data.totalResults,
    nota: filtro.tema ? 'La biblioteca no filtra por tema aquí: «tema» se buscó como palabras.' : undefined,
  }
}

async function pedirFicha(id: string): Promise<Ficha | undefined> {
  const r = await pedir(`${API}/singleitem/collection/${COLECCION}/id/${id}`, JSON_ACEPTADO)
  if (r.status === 404) return undefined
  if (r.status !== 200) throw new Error(`${QUE} respondió HTTP ${r.status} al leer el ítem ${id}.`)
  const ficha = jsonConForma(FICHA, r.cuerpo, `${QUE} (ítem ${id})`)
  if (!campoDe(ficha, 'title')) throw new CanarioError(`${QUE}: el ítem ${id} llegó sin título`)
  return ficha
}

const capitulosDe = (ficha: Ficha): ReadonlyArray<{ readonly titulo: string; readonly id: string }> => {
  const info = ficha.objectInfo
  if (!info || !('page' in info)) return []
  return info.page.map((p) => {
    if (!ID.test(p.pageptr)) throw new CanarioError(`${QUE}: un capítulo llegó sin pageptr numérico («${p.pageptr}»)`)
    const titulo = textoONada(p.pagetitle)
    if (!titulo) throw new CanarioError(`${QUE}: el capítulo ${p.pageptr} llegó sin título`)
    return { titulo, id: p.pageptr }
  })
}

function extractoDe(texto: string): string {
  const resumen = /(?:^|\n)Resumen\b/i.exec(texto)
  const desdeResumen = resumen ? texto.slice(resumen.index).trim() : texto
  const lineas = desdeResumen.split('\n')
  const utiles = TITULO_REPETIDO.test(desdeResumen.slice(0, 400)) ? lineas.filter((l) => !TITULO_REPETIDO.test(l)) : lineas
  return recortar(colapsarEspacios(sinDatosPersonales(utiles.join('\n'))), MAX_TEXTO) ?? ''
}

async function textoDelPdf(id: string): Promise<{ readonly extracto?: string; readonly aviso: string }> {
  const r = await pedirBytes(descargaDe(id), { plazo: PLAZO_PDF })
  if (r.status !== 200) return { aviso: `La descarga del PDF respondió HTTP ${r.status}. Ábrelo en el enlace oficial.` }
  if (!r.datos.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    return { aviso: 'La descarga no llegó como PDF. Ábrelo en el enlace oficial.' }
  }
  if (pdfEsEscaneo(r.datos)) return { aviso: avisoSinTexto(0, enlaceDe(id), true) }
  try {
    const leido = textoDePdf(r.datos)
    const texto = leido.texto.trim()
    if (!texto || pdfSoloTraeSello(r.datos, texto)) return { aviso: avisoSinTexto(texto.length, enlaceDe(id), true) }
    const extracto = extractoDe(texto)
    if (!extracto) return { aviso: avisoSinTexto(0, enlaceDe(id), true) }
    return {
      extracto,
      aviso: `Texto extraído del PDF (${leido.totalPaginas} página(s)${leido.ilegibles.length ? `, ${leido.ilegibles.length} ilegible(s)` : ''}). El extracto no sustituye el documento: ábrelo en el enlace oficial.`,
    }
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e)
    return { aviso: `No se pudo extraer el texto del PDF (${motivo}). Ábrelo en el enlace oficial.` }
  }
}

function datosDeFicha(ficha: Ficha, extra: ReadonlyArray<Dato>): ReadonlyArray<Dato> {
  return [
    ['Autor', campoDe(ficha, 'creato')],
    ['Colaboradores', campoDe(ficha, 'colabo')],
    ['Editor', campoDe(ficha, 'editor')],
    ['Fecha', campoDe(ficha, 'date')],
    ['Editorial', campoDe(ficha, 'publis')],
    ['Tipo', campoDe(ficha, 'type')],
    ['Formato', campoDe(ficha, 'format')],
    ['Idioma', campoDe(ficha, 'langua')],
    ['Cobertura', campoDe(ficha, 'cobert')],
    ['Materias', campoDe(ficha, 'subjec')],
    ['Palabras clave', campoDe(ficha, 'palabr')],
    ['Subcolección', campoDe(ficha, 'subcol')],
    ['Descripción', recortar(campoDe(ficha, 'descri'), MAX_DESC)],
    ['Tabla de contenidos', recortar(campoDe(ficha, 'descria'), MAX_DESC)],
    ['Derechos', campoDe(ficha, 'rights')],
    ...extra,
  ]
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  exigirSinFiltros(extra, () => 'Una publicación del Banco de la República es una ficha, no filas: no admite palabras, territorio, desde ni hasta. Busca otra sin ref con fuente="banrep_publicaciones".')
  const ficha = await pedirFicha(id)
  if (!ficha) return undefined
  const titulo = campoDe(ficha, 'title')
  if (!titulo) throw new CanarioError(`${QUE}: el ítem ${id} llegó sin título`)
  const capitulos = capitulosDe(ficha)
  const padre = ficha.parentId && ficha.parentId !== '-1' && ID.test(ficha.parentId) ? ficha.parentId : undefined
  if (capitulos.length) {
    return {
      id,
      titulo,
      datos: datosDeFicha(ficha, [
        ['Capítulos', capitulos.map((c) => `${c.titulo} (id ${c.id})`).join('\n')],
        ['Descarga', 'El libro está partido en capítulos: pide la ref de cada uno para leer su PDF.'],
      ]),
      enlace: enlaceDe(id),
      notas: [
        'Colección «Publicaciones - Banco de la República» de la Biblioteca Virtual. No es el repositorio institucional (repositorio.banrep.gov.co), que redirige a captcha Radware.',
        padre ? `Forma parte del ítem ${padre}.` : undefined,
      ].filter((n): n is string => Boolean(n)),
    }
  }
  const pdf = ficha.contentType === 'application/pdf' || /\.pdf$/i.test(ficha.filename ?? '') ? await textoDelPdf(id) : { aviso: 'Este ítem no publica un PDF descargable aquí. Ábrelo en el enlace oficial.' }
  return {
    id,
    titulo,
    datos: datosDeFicha(ficha, [
      ['PDF', descargaDe(id)],
      ['Texto (inicio)', pdf.extracto],
    ]),
    enlace: enlaceDe(id),
    notas: [
      pdf.aviso,
      'Colección «Publicaciones - Banco de la República» de la Biblioteca Virtual. No es el repositorio institucional (repositorio.banrep.gov.co), que redirige a captcha Radware.',
      padre ? `Capítulo del ítem ${padre}: pide esa ref para ver el libro completo.` : undefined,
    ].filter((n): n is string => Boolean(n)),
  }
}

export const BANREP_PUBLICACIONES: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'banrep_publicaciones',
    dominio: 'datos',
    nombre: 'Publicaciones del Banco de la República (Biblioteca Virtual)',
    portal: PORTAL,
    cobertura: 'Libros, informes y documentos de trabajo de la colección «Publicaciones - Banco de la República» (p17054coll18) en babel.banrepcultural.org: 1.217 ítems medidos el 2026-12-30, con ficha y PDF cuando el ítem lo publica.',
    limitaciones: 'No es el repositorio institucional repositorio.banrep.gov.co (redirige a captcha Radware; medido el 2026-12-30). Un libro compuesto se lee por capítulos. El extracto de texto no sustituye el PDF. No afirma vigencia ni cubre las series de SUAMECA (fuente banrep). Sin desglose territorial.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '1',
  esId: (id) => ID.test(id),
  buscar,
  leer,
}
