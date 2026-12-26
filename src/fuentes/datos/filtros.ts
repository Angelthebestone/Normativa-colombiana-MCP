import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import type { ConsultaDatos } from './tipos.ts'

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
