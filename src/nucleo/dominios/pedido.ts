import { esFechaIso } from '../fecha.ts'
import { exigir } from '../parse/errores.ts'
import { activa } from '../respuesta/alcance.ts'
import { decodificarRef } from './referencia.ts'
import type { Portal } from './portal.ts'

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
