import { promisify } from 'node:util'
import { inflateRaw } from 'node:zlib'
import { conPocaMemoria, ES_V8, PAGINA_GRANDE } from './memoria_v8.ts'
import { CanarioError } from '../parse/errores.ts'
import { colapsarEspacios, decodificarEntidades } from '../parse/texto.ts'

type EntradaZip = { readonly metodo: number; readonly comprimido: number; readonly offLocal: number }

const FIN = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

export const esZip = (b: Buffer): boolean => b.length >= 4 && b.readUInt32LE(0) === LOCAL

export function entradasZip(b: Buffer): Map<string, EntradaZip> {
  let fin = b.length - 22
  while (fin >= Math.max(0, b.length - 65557) && b.readUInt32LE(fin) !== FIN) fin--
  if (fin < Math.max(0, b.length - 65557)) throw new Error('el archivo no es un ZIP válido (sin fin de directorio central)')
  let p = b.readUInt32LE(fin + 16)
  const limite = Math.min(p + b.readUInt32LE(fin + 12), b.length)
  const mapa = new Map<string, EntradaZip>()
  while (p + 46 <= limite && b.readUInt32LE(p) === CENTRAL) {
    const largo = b.readUInt16LE(p + 28)
    mapa.set(b.toString('utf8', p + 46, p + 46 + largo), { metodo: b.readUInt16LE(p + 10), comprimido: b.readUInt32LE(p + 20), offLocal: b.readUInt32LE(p + 42) })
    p += 46 + largo + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32)
  }
  return mapa
}

export async function leerEntradaZip(b: Buffer, e: EntradaZip): Promise<Buffer> {
  if (e.offLocal + 30 > b.length || b.readUInt32LE(e.offLocal) !== LOCAL) throw new Error('cabecera local de la entrada ZIP inválida')
  const inicio = e.offLocal + 30 + b.readUInt16LE(e.offLocal + 26) + b.readUInt16LE(e.offLocal + 28)
  const fin = inicio + e.comprimido
  if (fin > b.length) throw new Error('entrada ZIP truncada')
  const datos = b.subarray(inicio, fin)
  if (e.metodo === 0) return datos
  if (e.metodo !== 8) throw new Error(`método de compresión ZIP ${e.metodo} no soportado`)
  return promisify<Buffer, Buffer>(inflateRaw)(datos)
}

/** Las filas con algún texto de una hoja; cada celda queda en la posición de su columna (A = 0). */
export type Hoja = ReadonlyArray<ReadonlyArray<string>>

const deExcel = (s: string): string => decodificarEntidades(s).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

const textosCompartidos = (xml: string): string[] =>
  [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((si) => colapsarEspacios([...si[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => deExcel(t[1]!)).join('')))

const columnaDe = (atributos: string): number | undefined => {
  const letras = /\br="([A-Z]+)\d+"/.exec(atributos)?.[1]
  return letras ? [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : undefined
}

// Con `indexOf`: una expresión regular perezosa sobre una hoja de 17,6 MB tardaba 8 s (directorio de la DIAN, medido el 2026-12-29).
function* contenidosDeFila(xml: string): Generator<string> {
  const apertura = /<row\b/g
  while (apertura.exec(xml)) {
    const dentro = xml.indexOf('>', apertura.lastIndex) + 1
    const fin = dentro ? xml.indexOf('</row>', dentro) : -1
    if (fin < 0) return
    yield xml.slice(dentro, fin)
    apertura.lastIndex = fin + '</row>'.length
  }
}

// O(celdas): cada fila se recorre una sola vez.
function filasDeHoja(xml: string, compartidos: ReadonlyArray<string>): Hoja {
  const filas: string[][] = []
  for (const contenido of contenidosDeFila(xml)) {
    const fila: string[] = []
    let siguiente = 0
    for (const [, atributos = '', dentro = ''] of contenido.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const columna = columnaDe(atributos) ?? siguiente
      siguiente = columna + 1
      const valor = (/<v>([\s\S]*?)<\/v>/.exec(dentro) ?? /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(dentro))?.[1] ?? ''
      const texto = colapsarEspacios(dentro && /\bt="s"/.test(atributos) ? (compartidos[Number(valor)] ?? '') : deExcel(valor))
      if (texto) fila[columna] = texto
    }
    if (fila.length) filas.push(Array.from(fila, (celda) => celda ?? ''))
  }
  return filas
}

/** Las hojas de un .xlsx en orden. Ejemplo: `(await hojasXlsx(datos, 'Gaceta SIPI'))[0]?.[0]`. */
export async function hojasXlsx(datos: Buffer, que: string): Promise<ReadonlyArray<Hoja>> {
  try {
    const entradas = entradasZip(datos)
    const xmlDe = async (nombre: string): Promise<string> => new TextDecoder().decode(await leerEntradaZip(datos, entradas.get(nombre)!))
    const compartidos = entradas.has('xl/sharedStrings.xml') ? textosCompartidos(await xmlDe('xl/sharedStrings.xml')) : []
    const hojas = [...entradas.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
    return await Promise.all(hojas.map(async (h) => {
      const xml = await xmlDe(h)
      return conPocaMemoria(ES_V8 && xml.length > PAGINA_GRANDE, () => filasDeHoja(xml, compartidos))
    }))
  } catch (e) {
    throw new CanarioError(`${que} no se pudo leer como .xlsx: ${(e as Error).message}`)
  }
}
