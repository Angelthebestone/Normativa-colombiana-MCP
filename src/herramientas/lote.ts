/**
 * Pedir varios documentos en una llamada, para `norma` y `jurisprudencia`. El formato
 * es contrato de las dos herramientas y los escenarios lo comparan byte a byte, así
 * que se escribe una sola vez. Lo que no se comparte es qué identifica a cada
 * elemento ni cómo se nombra: eso lo sabe cada herramienta.
 */
import { z } from 'zod'
import { ArgumentoInvalidoError } from '../nucleo/parse/errores.ts'
import type { BloqueImagen, Contenido } from '../nucleo/respuesta/contenido.ts'

// Diez elementos del tope por defecto (8000 caracteres) son 80.000 caracteres de respuesta:
// lo que un modelo lee sin perder el hilo. Más caudal exige otra llamada, no un lote mayor.
export const MAXIMO_POR_LOTE = 10

// Un elemento se valida y se ejecuta solo: su fallo se escribe en su sitio y no tumba el resto.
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

// La validación de un elemento es pura: puede lanzar por una combinación inválida y aun así
// el resto se lee. El error se guarda, no se traga: sale en la respuesta, en su elemento.
// Un ZodError lleva en `issues` el mensaje de cada campo y su `message` es un volcado JSON: se leen los
// mensajes, que dicen qué campo y qué se esperaba.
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

// Los elementos llevan su propia identificación; los parámetros sueltos de la llamada simple no se reparten
// y un elemento no puede tomarlos de arriba: se rechaza antes de salir a la red.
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
  // Las imágenes de un elemento escaneado van detrás del texto del lote entero, en su orden.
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

// El texto de la llamada: cada elemento del lote si los pide varios, el pedido simple si no.
export function escribirConsulta<T extends object>(
  consulta: T | Lote<T>,
  rotulo: Rotulo,
  asentar: (pedido: T) => Promise<Contenido>,
): Promise<Contenido> {
  return esPedidoSimple(consulta) ? asentar(consulta) : escribirLote(consulta, rotulo, asentar)
}
