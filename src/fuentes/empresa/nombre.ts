import { sinTildes } from '../../nucleo/parse/texto.ts'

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
