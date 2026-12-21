import { inflateRaw } from 'node:zlib'
import { promisify } from 'node:util'

export type EntradaZip = { readonly metodo: number; readonly comprimido: number; readonly offLocal: number }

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
