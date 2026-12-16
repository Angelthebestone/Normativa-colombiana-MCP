/**
 * La `ref` de un registro de dominio: clave de fuente, identificador nativo y una suma corta que delata
 * una ref copiada a medias o editada. No guarda estado: se decodifica sola, en cualquier proceso.
 */
import { createHash } from 'node:crypto'
import { ArgumentoInvalidoError } from '../parse/errores.ts'

export type RefDominio = { readonly fuente: string; readonly id: string }

/** Lo que una fuente acepta como identificador nativo; se comprueba sin red. */
export type ValidarId = (id: string) => boolean

export type ContextoRef = {
  readonly dominio: string
  readonly fuentes: ReadonlyMap<string, ValidarId>
  readonly ejemplo: string
}

// Seis cifras hexadecimales: una en 16,7 millones de que una ref editada pase la suma por azar.
const LARGO_SUMA = 6

const suma = (fuente: string, id: string): string =>
  createHash('sha256').update(`${fuente}:${id}`).digest('hex').slice(0, LARGO_SUMA)

/** @example codificarRef('secop', 'CO1.PCCNTR.4433833') // 'secop:CO1.PCCNTR.4433833:<6 hex>' */
export const codificarRef = (fuente: string, id: string): string => `${fuente}:${id}:${suma(fuente, id)}`

function invalida(texto: string, motivo: string, contexto: ContextoRef): ArgumentoInvalidoError {
  return new ArgumentoInvalidoError(
    `La ref «${texto}» no es válida en ${contexto.dominio}: ${motivo}. Usa una ref tal como la devuelve un ` +
      `listado de ${contexto.dominio}, sin editarla; formato fuente:identificador:control, ej. ${contexto.ejemplo}. ` +
      'No se consultó ningún portal.',
  )
}

/** Decodifica y valida sin red: fuente del dominio, identificador con la forma de esa fuente y suma correcta. */
export function decodificarRef(texto: string, contexto: ContextoRef): RefDominio {
  const limpio = texto.trim()
  const primero = limpio.indexOf(':')
  const ultimo = limpio.lastIndexOf(':')
  if (primero <= 0 || ultimo <= primero) throw invalida(limpio, 'no tiene las tres partes', contexto)
  const fuente = limpio.slice(0, primero).toLowerCase()
  const id = limpio.slice(primero + 1, ultimo)
  const validar = contexto.fuentes.get(fuente)
  if (!validar) {
    const validas = [...contexto.fuentes.keys()].join(', ')
    throw invalida(limpio, `«${fuente}» no es una fuente activa de ${contexto.dominio} (fuentes: ${validas})`, contexto)
  }
  if (!validar(id)) throw invalida(limpio, `«${id}» no tiene la forma de un identificador de ${fuente}`, contexto)
  if (limpio.slice(ultimo + 1) !== suma(fuente, id)) throw invalida(limpio, 'el control no corresponde', contexto)
  return { fuente, id }
}
