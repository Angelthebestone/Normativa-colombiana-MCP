/** FlateDecode con predictor (el filtro de casi todos los PDF). */
import { constants, inflateRawSync, inflateSync } from 'node:zlib'
import { PdfIlegibleError } from '../errores.ts'
import { aplicarPredictor, type Predictor } from './predictor.ts'

export function inflar(datos: Uint8Array): Uint8Array {
  // Z_SYNC_FLUSH: los PDF del Estado traen flujos truncados y hay que quedarse
  // con lo que llegó en vez de tirar la página entera.
  const opciones = { finishFlush: constants.Z_SYNC_FLUSH }
  try {
    return inflateSync(datos, opciones)
  } catch (e) {
    try {
      // Algunos productores omiten la cabecera zlib de dos bytes.
      return inflateRawSync(datos, opciones)
    } catch {
      throw new PdfIlegibleError(`FlateDecode no descifra el flujo: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
}

export function flate(datos: Uint8Array, predictor: Predictor | undefined): Uint8Array {
  const salida = inflar(datos)
  return predictor ? aplicarPredictor(salida, predictor) : salida
}
