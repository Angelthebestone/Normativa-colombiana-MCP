/**
 * `obtener_documento`: el texto de una providencia de las tres altas cortes. Las
 * normas se leen con `leer_norma`.
 *
 * Con `entero=true` o `ruta_destino` se escribe a disco y se devuelve la ruta.
 */
import { alcance } from '../nucleo/alcance.ts'
import { problemaDeFuente, schema, topeDe, type Parametros, type Resueltas } from './obtener_documento/esquema.ts'
import { pedidoDe } from './obtener_documento/formato.ts'
import { consejoDocumento, corteDocumento, supremaDocumento } from './obtener_documento/providencias.ts'
import { enteroDocumento } from './obtener_documento/guardado.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './obtener_documento/esquema.ts'

const POR_FUENTE: Record<Resueltas['fuente'], (p: Resueltas, tope: number) => Promise<string>> = {
  corte: corteDocumento,
  suprema: supremaDocumento,
  consejo: consejoDocumento,
}

export async function escribir(p: Parametros): Promise<string> {
  // El esquema valida los tipos; la COMBINACIÓN se comprueba antes de tocar la red.
  const r = schema.parse(p)
  const problema = problemaDeFuente(r)
  if (problema) throw new Error(problema)
  const tope = topeDe(r.limite_caracteres)
  // Con ruta_destino la orden es guardar, no leer: se obedece antes que el troceo.
  const cuerpo = r.ruta_destino || r.entero ? await enteroDocumento(r, tope) : await POR_FUENTE[r.fuente](r, tope)
  return `${alcance([{ clave: r.fuente, detalle: pedidoDe(r) }])}\n\n${cuerpo}`
}
