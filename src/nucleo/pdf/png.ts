import { deflateSync } from 'node:zlib'

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const TIPO_COLOR = { 1: 0, 3: 2 } as const

type Imagen = { readonly filas: Uint8Array; readonly ancho: number; readonly alto: number; readonly porFila: number; readonly bits: 1 | 8; readonly canales: 1 | 3 }

const CRC = Int32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})

// `zlib.crc32` no existe antes de Node 20.15.
const crc32 = (bytes: Buffer): number => (bytes.reduce((c, b) => CRC[(c ^ b) & 0xff]! ^ (c >>> 8), -1) ^ -1) >>> 0

function trozo(tipo: string, datos: Uint8Array): Buffer {
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos])
  const marco = Buffer.alloc(8)
  marco.writeUInt32BE(datos.length, 0)
  marco.writeUInt32BE(crc32(cuerpo), 4)
  return Buffer.concat([marco.subarray(0, 4), cuerpo, marco.subarray(4)])
}

/** Un PNG a partir de sus filas de píxeles, sin filtro. */
export function pngDe({ filas, ancho, alto, porFila, bits, canales }: Imagen): Buffer {
  const cabecera = Buffer.alloc(13)
  cabecera.writeUInt32BE(ancho, 0)
  cabecera.writeUInt32BE(alto, 4)
  cabecera[8] = bits
  cabecera[9] = TIPO_COLOR[canales]
  // Cada fila va precedida de un byte de filtro, que se queda en cero.
  const crudo = Buffer.alloc((porFila + 1) * alto)
  for (let y = 0; y < alto; y++) crudo.set(filas.subarray(y * porFila, (y + 1) * porFila), y * (porFila + 1) + 1)
  return Buffer.concat([FIRMA, trozo('IHDR', cabecera), trozo('IDAT', deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))])
}
