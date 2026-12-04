/** AES en CBC tal como lo usa el cifrado estándar de PDF (con relleno PKCS#5 en el flujo). */
import { createDecipheriv } from 'node:crypto'

const BLOQUE = 16

export function aesCbcDescifrar(clave: Uint8Array, datos: Uint8Array): Uint8Array {
  if (datos.length <= BLOQUE) return new Uint8Array(0)
  const iv = datos.subarray(0, BLOQUE)
  const cifrado = datos.subarray(BLOQUE)
  if (cifrado.length % BLOQUE !== 0) {
    // Un flujo truncado no se puede completar: se devuelve lo que quepa entero.
    const util = cifrado.length - (cifrado.length % BLOQUE)
    if (util === 0) return new Uint8Array(0)
    return quitarRelleno(descifrar(clave, iv, cifrado.subarray(0, util)))
  }
  return quitarRelleno(descifrar(clave, iv, cifrado))
}

function descifrar(clave: Uint8Array, iv: Uint8Array, datos: Uint8Array): Buffer {
  const algoritmo = clave.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc'
  const d = createDecipheriv(algoritmo, clave, iv)
  d.setAutoPadding(false)
  return Buffer.concat([d.update(datos), d.final()])
}

function quitarRelleno(datos: Uint8Array): Uint8Array {
  const ultimo = datos[datos.length - 1] ?? 0
  if (ultimo >= 1 && ultimo <= BLOQUE && datos.length >= ultimo) {
    let valido = true
    for (let i = 0; i < ultimo; i++) if (datos[datos.length - 1 - i] !== ultimo) valido = false
    if (valido) return datos.subarray(0, datos.length - ultimo)
  }
  return datos
}

/** AES-256-CBC sin relleno para /UE y /OE (32 bytes exactos). */
export function aesSinRelleno(clave: Uint8Array, iv: Uint8Array, datos: Uint8Array): Uint8Array {
  const algoritmo = clave.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc'
  const d = createDecipheriv(algoritmo, clave, iv)
  d.setAutoPadding(false)
  return Buffer.concat([d.update(datos), d.final()])
}
