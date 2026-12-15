import { inflateRaw } from 'node:zlib'

export type EntradaZip = { readonly metodo: number; readonly comprimido: number; readonly offLocal: number }

export const esZip = (b: Uint8Array): boolean =>
  b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04

function finZip(v: DataView, largo: number): { offCentral: number; tamCentral: number } {
  const tope = Math.max(0, largo - 65557)
  for (let i = largo - 22; i >= tope; i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      return { offCentral: v.getUint32(i + 16, true), tamCentral: v.getUint32(i + 12, true) }
    }
  }
  throw new Error('el archivo no es un ZIP válido (sin fin de directorio central)')
}

export function entradasZip(b: Uint8Array): Map<string, EntradaZip> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const { offCentral, tamCentral } = finZip(v, b.length)
  const limite = Math.min(offCentral + tamCentral, b.length)
  let p = offCentral
  const mapa = new Map<string, EntradaZip>()
  while (p + 46 <= limite) {
    if (v.getUint32(p, true) !== 0x02014b50) break
    const nlen = v.getUint16(p + 28, true)
    const elen = v.getUint16(p + 30, true)
    const clen = v.getUint16(p + 32, true)
    const nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nlen))
    mapa.set(nombre, {
      metodo: v.getUint16(p + 10, true),
      comprimido: v.getUint32(p + 20, true),
      offLocal: v.getUint32(p + 42, true),
    })
    p += 46 + nlen + elen + clen
  }
  return mapa
}

export async function leerEntradaZip(b: Uint8Array, e: EntradaZip): Promise<Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (e.offLocal + 30 > b.length || v.getUint32(e.offLocal, true) !== 0x04034b50) {
    throw new Error('cabecera local de la entrada ZIP inválida')
  }
  const inicio = e.offLocal + 30 + v.getUint16(e.offLocal + 26, true) + v.getUint16(e.offLocal + 28, true)
  const fin = inicio + e.comprimido
  if (fin > b.length) throw new Error('entrada ZIP truncada')
  const datos = b.subarray(inicio, fin)
  if (e.metodo === 0) return datos
  if (e.metodo !== 8) throw new Error(`método de compresión ZIP ${e.metodo} no soportado`)
  return new Promise((resolver, rechazar) =>
    inflateRaw(datos, (error, resultado) => (error ? rechazar(error) : resolver(resultado))),
  )
}
