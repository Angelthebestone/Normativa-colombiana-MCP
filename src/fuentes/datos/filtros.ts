import type { Tramo } from '../../nucleo/dominios/portal.ts'
import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import { paraComparar } from '../../nucleo/parse/texto.ts'

/** Un objeto JSON de un portal: esos campos pueden venir y ninguno trae tipo hasta que se comprueba. */
export type Campos<K extends string> = Readonly<Partial<Record<K, unknown>>>

/** `fuente` es la pedida; sin ella se busca en todas y una fuente de índice lento puede no aplicar. */
export type FiltroDatos = { readonly palabras?: string; readonly tema?: string; readonly fuente?: string }

/** Lo que admite la consulta de un dataset además de su id. */
export type ConsultaDatos = { readonly desde?: string; readonly hasta?: string; readonly territorio?: string; readonly palabras?: string; readonly tramo: Tramo }

const FILTROS = ['palabras', 'desde', 'hasta', 'territorio'] as const

/** Rechaza un código DANE donde la fuente solo busca por nombre: daba un falso vacío. */
export function exigirNombreDeTerritorio(territorio: string | undefined, fuente: string): void {
  exigir(!/^\s*\d{1,5}\s*$/.test(territorio ?? ''), `${fuente} no publica códigos DANE: escribe el nombre del territorio en vez de «${territorio?.trim()}». No se consultaron filas.`)
}

/** Rechaza los filtros de una ref que no tiene filas que filtrar; el mensaje puede nombrar los que llegaron. */
export function exigirSinFiltros(consulta: ConsultaDatos, mensaje: (puestos: string) => string): void {
  const puestos = FILTROS.filter((k) => consulta[k])
  if (puestos.length) throw new ArgumentoInvalidoError(mensaje(`«${puestos.join('», «')}»`))
}

/** Cómo se piden los catálogos JSON, que tardan más que una página. */
export const JSON_ACEPTADO = { accept: 'application/json', plazo: 30_000 }

/** Lo que se busca donde el portal no distingue tema de palabras. */
export const textoBuscado = ({ palabras, tema }: FiltroDatos): string => [palabras, tema].filter((v) => v?.trim()).join(' ')

const VACIAS = new Set(['a', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'por', 'y'])

export const palabrasDe = (s: string): ReadonlyArray<string> =>
  paraComparar(s.replace(/([a-záéíóúñ])([A-Z])/g, '$1 $2')).split(/[^a-z0-9ñ]+/).filter(Boolean)

// Los nombres van en singular o en plural: «precipitaciones» tiene que hallar «Clima_Precipitacion».
/** La palabra sin su plural. */
export const raiz = (termino: string): string => (termino.length > 4 ? termino.replace(/(es|s)$/, '') : termino)

/** Los términos que tienen que aparecer, para las fuentes que se buscan en local. */
export const terminosDe = ({ palabras, tema }: FiltroDatos): ReadonlyArray<string> => palabrasDe(`${palabras ?? ''} ${tema ?? ''}`).filter((t) => !VACIAS.has(t))

/** Si un texto trae todos los términos pedidos, sin importar tildes ni plural; sin términos, casan todos. */
export function casaCon(filtro: FiltroDatos): (texto: string) => boolean {
  const terminos = terminosDe(filtro).map(raiz)
  return (texto) => terminos.every((t) => paraComparar(texto).includes(t))
}

/** Primero los que nombran todos los términos y luego los que los describen. O(elementos × términos). */
export function candidatasDe<T>(todas: ReadonlyArray<T>, filtro: FiltroDatos, textos: { readonly nombre: (x: T) => string; readonly descripcion: (x: T) => string | null | undefined }): ReadonlyArray<T> {
  const casa = casaCon(filtro)
  const porNombre = new Set(todas.filter((x) => casa(textos.nombre(x))))
  return [...porNombre, ...todas.filter((x) => !porNombre.has(x) && casa(`${textos.nombre(x)} ${textos.descripcion(x) ?? ''}`))]
}
