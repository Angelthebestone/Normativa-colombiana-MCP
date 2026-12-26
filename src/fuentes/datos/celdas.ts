import type { Dato, Tramo } from '../../nucleo/dominios/portal.ts'
import { sinDatosPersonales } from '../../nucleo/parse/cedulas.ts'
import { textoONada } from '../../nucleo/parse/texto.ts'
import { sinCedulaEnNit } from './personales.ts'

const NO_PUBLICADO = 'no publicado'

/** El texto de un campo que llega con etiquetas HTML. */
export const sinEtiquetas = (v: unknown): string | undefined => textoONada(textoONada(v)?.replace(/<[^>]+>/g, ' '))

/** El principio de un texto largo; con «…» si se cortó. */
export const recortar = (s: string | undefined, tope: number): string | undefined => (s && s.length > tope ? `${s.slice(0, tope - 1)}…` : s)

// Una fecha sin hora sale sola; con hora, sin la «T» ni los segundos.
const FECHA_Y_HORA = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/

function crudo(v: unknown): string {
  if (typeof v === 'string') return v
  if (v === undefined || v === null) return ''
  // Las columnas de enlace de Socrata llegan como objeto.
  if (typeof v === 'object' && 'url' in v && typeof v.url === 'string') return v.url
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** El valor de una celda como texto legible y sin datos personales. */
function textoDeCelda(v: unknown): string {
  const limpio = crudo(v).replace(/\s+/g, ' ').trim()
  const fecha = FECHA_Y_HORA.exec(limpio)
  if (fecha) return fecha[2] === '00:00' ? fecha[1]! : `${fecha[1]} ${fecha[2]}`
  return limpio ? sinDatosPersonales(limpio) : NO_PUBLICADO
}

/** Una fila como la escriben todas las fuentes de datos: «Fila N: columna: valor | …». */
const filaADato = (numero: number, celdas: ReadonlyArray<readonly [columna: string, valor: unknown]>): Dato => [
  `Fila ${numero}`,
  celdas.map(([columna, valor]) => `${columna}: ${sinCedulaEnNit(columna, textoDeCelda(valor))}`).join(' | '),
]

export function notaDeFilas(mostradas: number, { desde, cuantos }: Tramo, hayMas: boolean): string {
  const pagina = Math.floor(desde / cuantos) + 1
  if (!mostradas) return `0 filas para los filtros pedidos (página ${pagina}). Un vacío no prueba que no existan datos.`
  return `Mostrando ${mostradas} fila(s) (página ${pagina}, desde fila ${desde + 1}); ${hayMas ? `hay más filas: pide pagina=${pagina + 1}` : 'no hay más filas'}.`
}

/** Las filas de una página, numeradas desde la primera del conjunto. */
export const escribirFilas = <F>(vistas: ReadonlyArray<F>, { desde }: Tramo, celdas: (fila: F) => ReadonlyArray<readonly [string, unknown]>): ReadonlyArray<Dato> =>
  vistas.map((f, i) => filaADato(desde + i + 1, celdas(f)))

/** La página pedida de unas filas que llegaron todas, con su nota. */
export function ventanaDe<F>(todas: ReadonlyArray<F>, tramo: Tramo): { readonly vistas: ReadonlyArray<F>; readonly nota: string } {
  const fin = tramo.desde + tramo.cuantos
  const vistas = todas.slice(tramo.desde, fin)
  return { vistas, nota: notaDeFilas(vistas.length, tramo, todas.length > fin) }
}
