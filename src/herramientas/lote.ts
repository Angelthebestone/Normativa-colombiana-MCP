import { z } from 'zod'
import { ArgumentoInvalidoError } from '../nucleo/parse/errores.ts'
import type { BloqueImagen, Contenido } from '../nucleo/respuesta/contenido.ts'

export const MAXIMO_POR_LOTE = 10

export const sinFormato = <S extends z.ZodTypeAny>(original: z.ZodTypeAny, publicado: S): S =>
  original.description === undefined ? publicado : publicado.describe(original.description)

type Elemento<T> =
  | { readonly clase: 'pedido'; readonly etiqueta: string; readonly pedido: T }
  | { readonly clase: 'error'; readonly etiqueta: string; readonly error: Error }

export type Lote<T> = { readonly clase: 'lote'; readonly elementos: ReadonlyArray<Elemento<T>> }

type Rotulo = { readonly singular: string; readonly plural: string }

type DefinicionDeLote = {
  readonly que: string
  readonly elementos: ReadonlyArray<unknown> | undefined
  readonly sobran: ReadonlyArray<string>
  readonly ejemplo: string
}

function comoError(e: unknown): Error {
  if (e instanceof z.ZodError) return new ArgumentoInvalidoError(e.issues.map((i) => i.message).join(' '))
  return e instanceof Error ? e : new Error(String(e))
}

export function elementoDe<T>(etiqueta: string, validar: () => T): Elemento<T> {
  try {
    return { clase: 'pedido', etiqueta, pedido: validar() }
  } catch (e) {
    return { clase: 'error', etiqueta, error: comoError(e) }
  }
}

export function comprobarLote({ que, elementos, sobran, ejemplo }: DefinicionDeLote): void {
  if (!Array.isArray(elementos)) return
  if (elementos.length === 0) {
    throw new ArgumentoInvalidoError(
      `«${que}» llegó vacío: pide al menos un elemento, por ejemplo {${que}:[{…}]}, o usa la llamada de siempre.`,
    )
  }
  if (elementos.length > MAXIMO_POR_LOTE) {
    throw new ArgumentoInvalidoError(
      `«${que}» admite hasta ${MAXIMO_POR_LOTE} elementos por llamada y llegaron ${elementos.length}: pide los ` +
        `primeros ${MAXIMO_POR_LOTE} y el resto en otra llamada.`,
    )
  }
  if (!sobran.length) return
  throw new ArgumentoInvalidoError(
    `«${que}» pide varios documentos en una llamada y cada elemento lleva su propia identificación: no se ` +
      `combina con «${sobran.join('», «')}». Usa la llamada de siempre para ese campo, o quita lo que sobra y ` +
      `deja el lote. Ejemplo: ${ejemplo}.`,
  )
}

const cabeceraDelLote = (cuantos: number, rotulo: Rotulo): string =>
  `Lote de ${cuantos} ${cuantos === 1 ? rotulo.singular : rotulo.plural}.`

async function escribirLote<T>(
  lote: Lote<T>,
  rotulo: Rotulo,
  asentar: (pedido: T) => Promise<Contenido>,
): Promise<Contenido> {
  const bloques: string[] = []
  const imagenes: BloqueImagen[] = []
  let leidas = 0
  let conError = 0
  for (const [indice, elemento] of lote.elementos.entries()) {
    const cabecera = `${indice + 1}. ${elemento.etiqueta}`
    if (elemento.clase === 'error') {
      conError += 1
      bloques.push(`${cabecera}\nError: ${elemento.error.message}`)
      continue
    }
    try {
      const r = await asentar(elemento.pedido)
      bloques.push(`${cabecera}\n${r.texto}`)
      imagenes.push(...r.imagenes)
      leidas += 1
    } catch (e) {
      conError += 1
      bloques.push(`${cabecera}\nError: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const resumen = `${leidas} ${leidas === 1 ? 'leída' : 'leídas'}, ${conError} con error.`
  return { texto: `${cabeceraDelLote(lote.elementos.length, rotulo)}\n\n${bloques.join('\n\n')}\n\n${resumen}`, imagenes }
}

const esPedidoSimple = <T extends object>(consulta: T | Lote<T>): consulta is T => !('elementos' in consulta)

export function escribirConsulta<T extends object>(
  consulta: T | Lote<T>,
  rotulo: Rotulo,
  asentar: (pedido: T) => Promise<Contenido>,
): Promise<Contenido> {
  return esPedidoSimple(consulta) ? asentar(consulta) : escribirLote(consulta, rotulo, asentar)
}
