import { createHash } from 'node:crypto'
import type { Portal } from './portal.ts'
import { esFechaIso } from '../fecha.ts'
import { ArgumentoInvalidoError, exigir } from '../parse/errores.ts'
import { activa } from '../respuesta/alcance.ts'

type RefDominio = { readonly fuente: string; readonly id: string }

type ValidarId = (id: string) => boolean

type ContextoRef = {
  readonly dominio: string
  readonly fuentes: ReadonlyMap<string, ValidarId>
  readonly ejemplo: string
}

const LARGO_SUMA = 6

const suma = (fuente: string, id: string): string =>
  createHash('sha256').update(`${fuente}:${id}`).digest('hex').slice(0, LARGO_SUMA)

export const codificarRef = (fuente: string, id: string): string => `${fuente}:${id}:${suma(fuente, id)}`

function invalida(texto: string, motivo: string, contexto: ContextoRef): ArgumentoInvalidoError {
  return new ArgumentoInvalidoError(
    `La ref «${texto}» no es válida en ${contexto.dominio}: ${motivo}. Usa una ref tal como la devuelve un listado de ${contexto.dominio}, sin editarla; formato fuente:identificador:control, ej. ${contexto.ejemplo}. No se consultó ningún portal.`,
  )
}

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

export const LIMITE_MAXIMO = 10
const PAGINA_MAXIMA = 1_000
const SIN_RED = 'No se consultó ningún portal.'

export type Paginacion = { readonly limite: number; readonly pagina: number }

// Lo que sigue al rechazo de cada campo; una herramienta con su propio texto ya publicado lo conserva.
const SIN_CONSULTA = { limite: ` ${SIN_RED}`, pagina: ` ${SIN_RED}` }

function entero(campo: keyof Paginacion, valor: number, maximo: number, cola: typeof SIN_CONSULTA): number {
  exigir(valor >= 1 && valor <= maximo, `"${campo}" admite de 1 a ${maximo} y llegó ${valor}.${cola[campo]}`)
  return valor
}

export const paginacionDe = (p: { readonly limite?: number; readonly pagina?: number }, porDefecto: number, cola = SIN_CONSULTA): Paginacion => ({
  limite: entero('limite', p.limite ?? porDefecto, LIMITE_MAXIMO, cola),
  pagina: entero('pagina', p.pagina ?? 1, PAGINA_MAXIMA, cola),
})

/** Un rango de días AAAA-MM-DD ya comprobado. @example rangoDeFechas({ desde: '2024-01-01' }) // { desde: '2024-01-01', hasta: undefined } */
export function rangoDeFechas(p: { readonly desde?: string; readonly hasta?: string }): { readonly desde?: string; readonly hasta?: string } {
  const [desde, hasta] = [p.desde?.trim(), p.hasta?.trim()]
  for (const [campo, valor] of [['desde', desde], ['hasta', hasta]] as const)
    exigir(valor === undefined || esFechaIso(valor), `"${campo}": «${valor}» no es una fecha AAAA-MM-DD que exista (ej. "2024-01-31"). ${SIN_RED}`)
  exigir(!desde || !hasta || desde <= hasta, `"desde" (${desde}) es posterior a "hasta" (${hasta}). ${SIN_RED}`)
  return { desde, hasta }
}

/** Rechaza los parámetros que no son del modo pedido, sin ignorar ninguno. */
export function exigirModo<P extends object>(p: P, ajenos: ReadonlyArray<keyof P & string>, modo: string, modos: string): void {
  const sobran = ajenos.filter((k) => p[k] !== undefined)
  exigir(!sobran.length, `En modo ${modo} no aplica «${sobran.join('», «')}». ${modos} ${SIN_RED}`)
}

/** Los portales que responden: el pedido en `fuente` o todos los del dominio. */
export function portalesDe<F, E>(portales: ReadonlyArray<Portal<F, E>>, fuente: string | undefined): ReadonlyArray<Portal<F, E>> {
  if (fuente === undefined) return portales
  const elegido = portales.filter((p) => p.descriptor.clave === fuente.trim().toLowerCase())
  exigir(elegido.length, `"fuente" no admite «${fuente}»; usa una de: ${portales.map((p) => p.descriptor.clave).join(', ')}. ${SIN_RED}`)
  return elegido
}

/** El portal y el identificador que nombra una ref; una fuente apagada se reconoce y la herramienta decide qué decir. */
export function abrirRef<F, E>(ref: string, dominio: string, portales: ReadonlyArray<Portal<F, E>>): { readonly portal: Portal<F, E>; readonly id: string } {
  const muestra = portales.find((p) => activa(p.descriptor.clave)) ?? portales[0]
  const { fuente, id } = decodificarRef(ref, {
    dominio,
    fuentes: new Map(portales.map((p) => [p.descriptor.clave, p.esId])),
    ejemplo: `${muestra?.descriptor.clave}:${muestra?.ejemploId}:<control>`,
  })
  return { portal: portales.find((p) => p.descriptor.clave === fuente)!, id }
}
