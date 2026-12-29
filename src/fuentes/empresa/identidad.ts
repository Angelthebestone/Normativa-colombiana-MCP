import type { Registro } from '../../nucleo/dominios/portal.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'

export type FiltroEmpresa = { readonly nombre: string; readonly anio?: number }

/** Lo que admite una ficha además del NIT: el año, en las fuentes que publican por año. */
export type ExtraEmpresa = { readonly anio?: number } | undefined

/** Lo que responde una fuente ante un número que podría ser una cédula: no se consulta. */
export const sinConsultarCedula = (id: string, enlace: string): Registro => ({
  id,
  titulo: 'No se consultó: esta fuente solo recibe el NIT de una persona jurídica (nueve cifras que empiezan por 8 o 9); otro número podría ser una cédula.',
  datos: [],
  enlace,
})

export const SOLO_POR_NIT = 'solo se consulta por NIT: busca el nombre sin fuente y usa el nit del resultado.'

const TILDE: Readonly<Record<string, string>> = { A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' }
const VOCAL = /[AEIOUÁÉÍÓÚ]/

/** Variantes en mayúsculas de una palabra: sin tildes, con una vocal tildada y con Ñ antes de vocal (p. ej. COMPANIA -> COMPAÑÍA). */
export function formasDe(palabra: string): ReadonlyArray<string> {
  const base = sinTildes(palabra).toUpperCase()
  const conVocal = [base, ...[...base].flatMap((c, i) => (TILDE[c] ? [`${base.slice(0, i)}${TILDE[c]}${base.slice(i + 1)}`] : []))]
  const conEnie = conVocal.flatMap((v) =>
    [...v].flatMap((c, i) => (c === 'N' && VOCAL.test(v[i + 1] ?? '') ? [`${v.slice(0, i)}Ñ${v.slice(i + 1)}`] : [])),
  )
  return [...new Set([...conVocal, ...conEnie])]
}

/** Las cifras de un balance, con dos decimales como mucho. */
let formato: Intl.NumberFormat | undefined
// Se crea al primer uso: cargar los datos de es-CO costaba ~4 ms de arranque (medido el 2026-12-29).
export const formatearCifra = (n: number): string => (formato ??= new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })).format(n)
