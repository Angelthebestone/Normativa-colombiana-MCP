import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { Memoria } from '../cache/memoria.ts'
import { entradasZip, esZip, leerEntradaZip } from './xlsx.ts'
import type { Nodo } from '../html/index.ts'
import { exigirOrigen, type Origen, pedir, pedirBytes, pedirOk } from '../http/index.ts'
import type { Lectura } from '../norma/fuente.ts'
import { type DocumentoAvance, leerAvanceJuridico, traeCajas } from '../parse/avance_juridico.ts'
import { CanarioError } from '../parse/errores.ts'
import { listaJson } from '../parse/json.ts'
import { cargar, textoDe } from '../parse/limpieza.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO, pdfEsEscaneo, pdfSoloTraeSello } from '../parse/pdf.ts'
import { decodificarEntidades, textoDeFragmento } from '../parse/texto.ts'
import { textoDePdf } from '../pdf/texto/index.ts'
import { mensajeDe, registrar } from '../registro.ts'

const CAMPOS = ['nombre', 'link', 'entidad', 'epigrafe', 'tipo', 'year', 'numero'] as const

/** Un documento del buscador de Avance Jurídico, con sus textos ya limpios. */
export type HallazgoAvance = Readonly<Record<(typeof CAMPOS)[number], string>>

type Buscador = { readonly buscador: string; readonly quien: string; readonly plazo?: number; readonly rechazo?: (status: number) => Error }

/** Lo que halla el buscador de normogramas de Avance Jurídico, que entrega la lista entera. @example buscarAvance({ buscador: 'prueba-dian', quien: 'la DIAN' }, 'retención') */
export async function buscarAvance({ buscador, quien, plazo, rechazo }: Buscador, consulta: string): Promise<ReadonlyArray<HallazgoAvance>> {
  const url = `https://normograma.info/${buscador}/buscador/Buscar.ashx?texto=${encodeURIComponent(consulta)}`
  const { cuerpo } = await pedirOk(`El buscador del normograma de ${quien}`, url, { plazo, rechazo, accept: 'application/json,*/*' })
  if (/^\W*no se encontraron resultados/i.test(cuerpo)) return []
  const items = listaJson<Partial<Record<keyof HallazgoAvance, string | null>>>(cuerpo, `la respuesta del buscador del normograma de ${quien}`)
  return items.map((d) => Object.fromEntries(CAMPOS.map((c) => [c, textoDeFragmento(d[c] ?? '').replace(/\ufffd$/, '…')])) as HallazgoAvance)
}

type Cuerpo = Pick<Lectura, 'texto' | 'sinTexto' | 'ilegibles' | 'urlPdf' | 'notas' | 'original'> & { readonly ficha?: ReadonlyArray<string> }

const avances = new Memoria<{ readonly notas: string; readonly documento: DocumentoAvance | null }>({ entradas: 4 })

// El Decreto 1625 (6,5 M de caracteres) pasa de 205 a 135 MB de pico con V8 ahorrando memoria, a cambio de CPU (2026-12-21).
const PAGINA_GRANDE = 5_000_000

// Bun no lleva V8: acepta las banderas sin efecto y no tiene `gc` (medido con la 1.4.5 el 2026-12-22).
export const ES_V8 = process.versions['bun'] === undefined

// Ocioso, V8 no devuelve lo que dejó el análisis: se le pide una recogida ya enviada la respuesta. Corre en un temporizador: si lanzara, cerraría el servidor.
function recoger(): void {
  try {
    setFlagsFromString('--expose-gc')
    runInNewContext('gc')()
    setFlagsFromString('--no-expose-gc')
  } catch (e) {
    registrar({ aviso: 'no se pudo pedir la recogida de memoria', error: mensajeDe(e) })
  }
}

export function conPocaMemoria<T>(grande: boolean, hacer: () => T): T {
  if (grande) setFlagsFromString('--optimize-for-size')
  try {
    return hacer()
  } finally {
    if (grande) {
      setFlagsFromString('--no-optimize-for-size')
      setTimeout(recoger, 1000).unref()
    }
  }
}

/** El documento de un visor de Avance Jurídico con las notas de su fichero de datos, o null si la página no es de ese visor. */
export async function leerDocumentoAvance(url: string, html: string): Promise<DocumentoAvance | null> {
  if (!traeCajas(html)) return leerAvanceJuridico(html, null)
  const datos = url.replace(/\/([^/?#]+)\.html?(?:[?#].*)?$/i, '/js/$1.js')
  const r = await pedir(datos, { plazo: 90_000 })
  if (r.status !== 200) throw new CanarioError(`el fichero de notas ${datos} respondió ${r.status}; la página trae cajas de notas`)
  const leido = avances.obtener(html)
  if (leido?.notas === r.cuerpo) return leido.documento
  const documento = conPocaMemoria(ES_V8 && html.length > PAGINA_GRANDE, () => leerAvanceJuridico(html, r.cuerpo))
  return avances.poner(html, { notas: r.cuerpo, documento }).documento
}

/** El texto de un PDF ya descargado; si es un escaneo o solo trae el sello, el aviso de que no hay texto. */
export function cuerpoDeBytes(datos: Buffer, url: string): Cuerpo {
  const leido = pdfEsEscaneo(datos) ? undefined : textoDePdf(datos)
  const texto = leido?.texto.trim()
  if (!leido || !texto || pdfSoloTraeSello(datos, texto)) return { texto: '', sinTexto: avisoSinTexto(0, url, true), urlPdf: url }
  return { texto, urlPdf: url, ilegibles: { paginas: leido.ilegibles, total: leido.totalPaginas } }
}

export async function cuerpoPdf(o: Origen, url: string): Promise<Cuerpo> {
  exigirOrigen(o, url)
  const { status, datos } = await pedirBytes(url)
  if (status !== 200) throw new Error(`El PDF respondió ${status}.`)
  return cuerpoDeBytes(datos, url)
}

const ACEPTA_WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,*/*'
const OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0])

function textoDeXml(xml: string): string {
  const conSaltos = xml
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>|<w:tab\b[^>]*\/>/gi, ' ')
    .replace(/<w:br\b[^>]*\/>|<\/w:p>/gi, '\n')
    .replace(/<[^<>]+>/g, '')
  return decodificarEntidades(conSaltos).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

async function textoDeZip(datos: Buffer): Promise<string | undefined> {
  try {
    const entrada = entradasZip(datos).get('word/document.xml')
    return entrada && (textoDeXml(new TextDecoder().decode(await leerEntradaZip(datos, entrada))) || undefined)
  } catch {
    return undefined
  }
}

/** El texto de un .docx, o undefined si es un .doc binario o no trae ninguno. */
export async function textoDeWord(o: Origen, url: string): Promise<string | undefined> {
  exigirOrigen(o, url)
  const { status, datos } = await pedirBytes(url, { accept: ACEPTA_WORD })
  if (status !== 200) throw new Error(`El documento Word respondió ${status}.`)
  if (datos.subarray(0, 4).equals(OLE2)) return undefined
  if (!esZip(datos)) throw new Error(`El documento en ${url} no es un Word legible: el portal lo publica en otro formato o dañado. No significa que no diga nada: ábrelo en el enlace.`)
  return textoDeZip(datos)
}

// Lo que la propia página marca como contenido, para no leer su menú; si no marca nada, entera.
const CONTENIDOS = ['[itemprop="articleBody"]', '[data-elementor-type="single-post"]', 'main']

function textoPrincipal(pagina: Nodo): string {
  for (const selector of CONTENIDOS) {
    const texto = textoDe(pagina.find(selector))
    if (texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return texto
  }
  return textoDe(pagina.find('body'))
}

async function cuerpoHtml(url: string, html: string): Promise<Cuerpo> {
  const avance = await leerDocumentoAvance(url, html)
  const texto = avance?.texto ?? textoPrincipal(cargar(html))
  if (texto.length < CARACTERES_MINIMOS_DE_TEXTO) return { texto: '', sinTexto: avisoSinTexto(texto.length, url) }
  return { texto, ficha: avance?.ficha, notas: avance?.notas }
}

async function cuerpoBinario(o: Origen, url: string): Promise<Cuerpo> {
  const { status, datos } = await pedirBytes(url, { plazo: 90_000, accept: '*/*' })
  if (status !== 200) throw new Error(`El enlace del acto respondió ${status}.`)
  if (datos.subarray(0, 1024).includes('%PDF-')) return cuerpoDeBytes(datos, url)
  if (datos.subarray(0, 4).equals(OLE2)) {
    return { texto: '', original: async () => datos, sinTexto: `El enlace publica un documento binario de Office (.doc/.xls) sin texto legible aquí: ábrelo en ${url}` }
  }
  if (esZip(datos)) {
    const texto = await textoDeZip(datos)
    return texto
      ? { texto, original: async () => datos }
      : { texto: '', original: async () => datos, sinTexto: `El enlace publica un archivo comprimido o de Office (.docx/.xlsx/.zip) sin texto legible aquí: ábrelo en ${url}` }
  }
  return cuerpoPdf(o, url)
}

const FIRMAS_BINARIAS = ['\u00d0\u00cf\u0011\u00e0', '\ufffd\ufffd\u0011\ufffd', 'PK\x03\x04']

async function cuerpoDe(o: Origen, url: string): Promise<Cuerpo> {
  exigirOrigen(o, url)
  const ruta = url.split(/[?#]/)[0]!
  if (/\.pdf(?:$|\/)/i.test(ruta)) return cuerpoPdf(o, url)
  if (/\.(docx?|zip)$/i.test(ruta)) {
    const texto = await textoDeWord(o, url)
    return texto ? { texto } : { texto: '', sinTexto: `${avisoSinTexto(0, url)} (los .doc binarios de Office y los .zip con anexos no se pueden leer aquí).` }
  }
  const { cuerpo, cabeceras } = await pedirOk('El enlace del acto', url, { plazo: 90_000 })
  const ct = cabeceras['content-type'] ?? ''
  const cd = cabeceras['content-disposition'] ?? ''
  // Hay portales que sirven PDF, Word o ZIP en una ruta sin extensión.
  if (cuerpo.slice(0, 1024).includes('%PDF-') || /application\/pdf/i.test(ct)) return cuerpoPdf(o, url)
  const pareceBinario =
    FIRMAS_BINARIAS.some((f) => cuerpo.startsWith(f)) ||
    /(?:msword|officedocument|vnd\.ms-excel|zip)/i.test(ct) ||
    /\.(?:docx?|xlsx?|zip)(?:$|["';\s])/i.test(cd)
  if (pareceBinario) return cuerpoBinario(o, url)
  return cuerpoHtml(url, cuerpo)
}

const lectura = (titulo: string, url: string, { ficha = [], ...cuerpo }: Cuerpo): Lectura => ({ titulo, url, ...cuerpo, ficha })

/** Lee un acto por su enlace: PDF, Word, visor de Avance Jurídico o página HTML. */
export const leerActo = async (o: Origen, url: string): Promise<Lectura> => lectura(`Acto de ${o.nombre}`, url, await cuerpoDe(o, url))

export const leerPdf = async (o: Origen, { titulo, url, urlPdf = url }: { readonly titulo: string; readonly url: string; readonly urlPdf?: string }): Promise<Lectura> =>
  lectura(titulo, exigirOrigen(o, url), await cuerpoPdf(o, exigirOrigen(o, urlPdf)))
