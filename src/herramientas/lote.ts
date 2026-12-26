import { z } from 'zod'
import { exigir } from '../nucleo/parse/errores.ts'
import { estricto } from '../nucleo/parse/normalizar.ts'
import type { Contenido } from '../nucleo/respuesta/contenido.ts'
import { mensajeDe } from '../nucleo/registro.ts'

export const MAXIMO_POR_LOTE = 10

export const sinFormato = <S extends z.ZodTypeAny>(original: z.ZodTypeAny, publicado: S): S => (original.description === undefined ? publicado : publicado.describe(original.description))

/** El elemento de un lote como se publica: sin formatos, para que uno mal escrito no tumbe a los demás. */
export const elementoPublicado = (campos: z.ZodRawShape, formas: Readonly<Record<string, z.ZodTypeAny>>): z.AnyZodObject =>
  estricto(Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, sinFormato(v, formas[k] ?? z.string().optional())])))

type Forma<E> = { readonly que: 'normas' | 'providencias'; readonly elementos: ReadonlyArray<E>; readonly sobran: ReadonlyArray<string>; readonly ejemplo: string }

type Lote<E> = Forma<E> & {
  etiquetaDe(elemento: E): string
  escribir(elemento: E): Promise<Contenido>
}

/** Rechaza un lote vacío, demasiado largo o mezclado con los campos de un pedido simple. */
export function exigirLote({ que, elementos: { length: n }, sobran, ejemplo }: Forma<unknown>): void {
  exigir(n, `«${que}» llegó vacío: pide al menos un elemento, por ejemplo {${que}:[{…}]}, o usa la llamada de siempre.`)
  exigir(n <= MAXIMO_POR_LOTE, `«${que}» admite hasta ${MAXIMO_POR_LOTE} elementos por llamada y llegaron ${n}: pide los primeros ${MAXIMO_POR_LOTE} y el resto en otra llamada.`)
  exigir(
    !sobran.length,
    `«${que}» pide varios documentos en una llamada y cada elemento lleva su propia identificación: no se combina con «${sobran.join('», «')}». Usa la llamada de siempre para ese campo, o quita lo que sobra y deja el lote. Ejemplo: ${ejemplo}.`,
  )
}

type Escrito = Contenido & { readonly fallo?: true }

async function escribirUno<E>(elemento: E, escribir: (elemento: E) => Promise<Contenido>): Promise<Escrito> {
  try {
    return await escribir(elemento)
  } catch (e) {
    return { texto: `Error: ${e instanceof z.ZodError ? e.issues.map((x) => x.message).join(' ') : mensajeDe(e)}`, imagenes: [], fallo: true }
  }
}

/** Escribe los elementos a la vez y en su orden; el que falla dice por qué y no detiene a los demás. El ritmo por portal lo guarda su cola. */
export async function escribirLote<E>({ que, elementos, etiquetaDe, escribir }: Lote<E>): Promise<Contenido> {
  const n = elementos.length
  const escritos = await Promise.all(elementos.map((e) => escribirUno(e, escribir)))
  const bloques = escritos.map(({ texto }, i) => `${i + 1}. ${etiquetaDe(elementos[i]!)}\n${texto}`)
  const leidas = escritos.filter((e) => !e.fallo).length
  const cabecera = `Lote de ${n} ${n === 1 ? que.slice(0, -1) : que}.`
  return { texto: [cabecera, ...bloques, `${leidas} con respuesta, ${n - leidas} con error.`].join('\n\n'), imagenes: escritos.flatMap((e) => e.imagenes) }
}
