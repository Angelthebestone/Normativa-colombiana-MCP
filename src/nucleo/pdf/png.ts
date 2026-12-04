/**
 * Codificador PNG con la biblioteca estándar (zlib). Un escaneo de 1 bit pesa
 * 16–43 KB por página y se codifica en 5–10 ms (medido el 2026-12-04); el
 * deflado es determinista, así que el SHA-256 de la prueba no cambia entre
 * corridas.
 */
import { deflateSync } from 'node:zlib'

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const TABLA = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(bytes: Buffer): number {
  let c = -1
  for (const b of bytes) c = (TABLA[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function trozo(tipo: string, datos: Buffer): Buffer {
  const largo = Buffer.alloc(4)
  largo.writeUInt32BE(datos.length)
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(cuerpo))
  return Buffer.concat([largo, cuerpo, crc])
}

/** Color type de PNG para 1 o 3 canales (gris, RGB). */
const TIPO_COLOR = { 1: 0, 3: 2 } as const

function cabecera(ancho: number, alto: number, bits: number, canales: 1 | 3): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(ancho, 0)
  ihdr.writeUInt32BE(alto, 4)
  ihdr[8] = bits
  ihdr[9] = TIPO_COLOR[canales]
  return ihdr
}

/**
 * PNG de 1 bit por píxel desde filas empaquetadas (1 = blanco, 0 = negro), la
 * convención de una imagen /CCITTFaxDecode ya descodificada.
 */
export function pngDesdeFilas1Bit(filas: Uint8Array, ancho: number, alto: number, porFila: number): Buffer {
  const crudo = Buffer.alloc((porFila + 1) * alto)
  for (let y = 0; y < alto; y++) {
    crudo[y * (porFila + 1)] = 0 // filtro None
    Buffer.from(filas.buffer, filas.byteOffset + y * porFila, porFila).copy(crudo, y * (porFila + 1) + 1)
  }
  return Buffer.concat([
    FIRMA,
    trozo('IHDR', cabecera(ancho, alto, 1, 1)),
    trozo('IDAT', deflateSync(crudo, { level: 9 })),
    trozo('IEND', Buffer.alloc(0)),
  ])
}

/** PNG en escala de grises de 8 bits desde bytes ya empaquetados por fila. */
export function pngGris8(filas: Uint8Array, ancho: number, alto: number): Buffer {
  const crudo = Buffer.alloc((ancho + 1) * alto)
  for (let y = 0; y < alto; y++) {
    crudo[y * (ancho + 1)] = 0
    Buffer.from(filas.buffer, filas.byteOffset + y * ancho, ancho).copy(crudo, y * (ancho + 1) + 1)
  }
  return Buffer.concat([
    FIRMA,
    trozo('IHDR', cabecera(ancho, alto, 8, 1)),
    trozo('IDAT', deflateSync(crudo, { level: 6 })),
    trozo('IEND', Buffer.alloc(0)),
  ])
}

/** PNG RGB de 8 bits desde bytes ya empaquetados por fila (3 por píxel). */
export function pngRgb8(filas: Uint8Array, ancho: number, alto: number): Buffer {
  const porFila = ancho * 3
  const crudo = Buffer.alloc((porFila + 1) * alto)
  for (let y = 0; y < alto; y++) {
    crudo[y * (porFila + 1)] = 0
    Buffer.from(filas.buffer, filas.byteOffset + y * porFila, porFila).copy(crudo, y * (porFila + 1) + 1)
  }
  return Buffer.concat([
    FIRMA,
    trozo('IHDR', cabecera(ancho, alto, 8, 3)),
    trozo('IDAT', deflateSync(crudo, { level: 6 })),
    trozo('IEND', Buffer.alloc(0)),
  ])
}
