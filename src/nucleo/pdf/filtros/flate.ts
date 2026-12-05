/** FlateDecode con predictor (el filtro de casi todos los PDF). */
import { constants, inflateRawSync, inflateSync } from 'node:zlib'
import { PdfIlegibleError } from '../errores.ts'
import { errorDeTope, TOPE_DESCOMPRIDO } from './limites.ts'
import { aplicarPredictor, type Predictor } from './predictor.ts'

/** El zlib de Node avisa con este código cuando se pasa de `maxOutputLength`. */
function excedeElTope(e: unknown): boolean {
  return typeof e === 'object' && e !== null && 'code' in e && e.code === 'ERR_BUFFER_TOO_LARGE'
}

export function inflar(datos: Uint8Array): Uint8Array {
  // Z_SYNC_FLUSH: los PDF del Estado traen flujos truncados y hay que quedarse
  // con lo que llegó en vez de tirar la página entera.
  const opciones = { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: TOPE_DESCOMPRIDO }
  try {
    return inflateSync(datos, opciones)
  } catch (e) {
    if (excedeElTope(e)) throw errorDeTope('FlateDecode')
    try {
      // Algunos productores omiten la cabecera zlib de dos bytes.
      return inflateRawSync(datos, opciones)
    } catch (sinCabecera) {
      if (excedeElTope(sinCabecera)) throw errorDeTope('FlateDecode')
      throw new PdfIlegibleError(`FlateDecode no descifra el flujo: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
}

export function flate(datos: Uint8Array, predictor: Predictor | undefined): Uint8Array {
  const salida = inflar(datos)
  return predictor ? aplicarPredictor(salida, predictor) : salida
}
