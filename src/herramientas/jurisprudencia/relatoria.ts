import { exigir } from '../../nucleo/parse/errores.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import type { Crudo } from './esquema.ts'
import { cargada, type Cargada } from './lectura.ts'
import { palabrasDe } from './pedido.ts'

const TOPE = 20

type Tramo = { readonly pagina: number; readonly limite: number }

/** La línea que cierra una lista paginada: cuántas quedan y cómo pedirlas. */
export const loQueQueda = (total: number, fin: number, pagina: number): string => (fin < total ? `Quedan ${total - fin}: repite con pagina=${pagina + 1}.` : 'No hay más páginas.')

type Lista<T> = Tramo & {
  readonly clave: string
  /** Qué se cuenta, como «laudo(s)». */
  readonly unidad: string
  /** Lo que sigue al total: orden o alcance de la búsqueda. */
  readonly criterio: string
  readonly buscado: string
  readonly consejo: string
  readonly fichaDe: (x: T) => string
  readonly pie?: string | false
}

/** Una página de una relatoría que cuenta sus resultados y los numera. */
export function escribirPagina<T>({ total, items }: { readonly total: number; readonly items: ReadonlyArray<T> }, l: Lista<T>): string {
  const uso = alcance(l.clave, `${items.length} ${l.unidad}`)
  if (!items.length) return vacio(l.buscado, total ? `La búsqueda tiene ${total}: la página ${l.pagina} no existe.` : l.consejo, uso)
  const antes = (l.pagina - 1) * l.limite
  const fin = antes + items.length
  return [uso, `${total} ${l.unidad}${l.criterio}; se muestran ${antes + 1}–${fin}.`, items.map(l.fichaDe).join('\n'), loQueQueda(total, fin, l.pagina), l.pie].filter(Boolean).join('\n\n')
}

type Buscador = { readonly nombre: string; readonly ventana?: { readonly quien: string; readonly maxima: number } }

/** Las palabras y el tramo de una relatoría sin tesauro, donde «tema» vale por «palabras». */
export function busquedaDe(r: Crudo, { nombre, ventana }: Buscador): Tramo & { readonly texto?: string } {
  exigir(r.palabras === undefined || r.tema === undefined, `«palabras» y «tema» buscan lo mismo en ${nombre}: usa una sola.`)
  const { limite = 10, pagina = 1 } = r
  exigir(limite <= TOPE, `«limite» en ${nombre} llega a ${TOPE} por llamada: recibí ${limite}. Para ver más usa pagina.`)
  if (ventana) exigir(pagina * limite <= ventana.maxima, `${ventana.quien} deja recorrer ${ventana.maxima} resultados: con limite ${limite}, la página máxima es ${Math.floor(ventana.maxima / limite)}.`)
  const crudo = r.palabras ?? r.tema
  return { texto: crudo === undefined ? undefined : palabrasDe(crudo).texto, pagina, limite }
}

/** La providencia lista para leer o, si el portal no publica su texto, la ficha con el porqué. */
export const cargadaOSinTexto = (cabecera: ReadonlyArray<string>, texto: string | undefined, sinTexto: string): Cargada | string =>
  texto ? cargada(cabecera, texto) : `${cabecera.join('\n')}\n\n${sinTexto}`
