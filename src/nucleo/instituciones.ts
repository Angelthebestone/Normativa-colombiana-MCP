/**
 * Las instituciones que se pueden pedir por nombre, con las formas en que se
 * citan (sin tildes, en minúsculas). El `id` es el que viaja en `institucion` y
 * el que elige el normograma al que se pregunta.
 */
import { sinTildes } from './parse/texto.ts'

export type Institucion = { readonly id: string; readonly alias: ReadonlyArray<string> }

export const INSTITUCIONES: ReadonlyArray<Institucion> = [
  { id: 'creg', alias: ['creg', 'comision de regulacion de energia y gas'] },
  { id: 'upme', alias: ['upme', 'unidad de planeacion minero energetica'] },
  { id: 'anh', alias: ['anh', 'agencia nacional de hidrocarburos'] },
  { id: 'anla', alias: ['anla', 'autoridad nacional de licencias ambientales'] },
  { id: 'dian', alias: ['dian', 'direccion de impuestos y aduanas nacionales'] },
  { id: 'minagricultura', alias: ['minagricultura', 'ministerio de agricultura'] },
  { id: 'ica', alias: ['ica', 'instituto colombiano agropecuario'] },
  { id: 'anm', alias: ['anm', 'agencia nacional de mineria'] },
  { id: 'ant', alias: ['ant', 'agencia nacional de tierras'] },
  { id: 'supersociedades', alias: ['supersociedades', 'superintendencia de sociedades'] },
  { id: 'sic', alias: ['sic', 'superintendencia de industria y comercio'] },
  { id: 'invima', alias: ['invima'] },
  { id: 'superfinanciera', alias: ['superfinanciera', 'superintendencia financiera'] },
  { id: 'supersalud', alias: ['supersalud', 'superintendencia nacional de salud'] },
  { id: 'mintrabajo', alias: ['mintrabajo', 'ministerio del trabajo'] },
  { id: 'mineducacion', alias: ['mineducacion', 'ministerio de educacion'] },
  { id: 'supertransporte', alias: ['supertransporte', 'superintendencia de transporte'] },
  { id: 'mintransporte', alias: ['mintransporte', 'ministerio de transporte'] },
  { id: 'unidadvictimas', alias: ['unidadvictimas', 'unidad para las victimas'] },
  { id: 'parques', alias: ['parques', 'parques nacionales'] },
]

const plano = (s: string): string => sinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim()

/** La alternativa de expresión regular con todos los alias, el más largo primero. */
export const PATRON_INSTITUCION = INSTITUCIONES.flatMap((i) => i.alias)
  .sort((a, b) => b.length - a.length)
  .join('|')

/** La institución que se llama exactamente así (id o alias). */
export const institucionDe = (nombre: string): Institucion | undefined =>
  INSTITUCIONES.find((i) => i.id === plano(nombre) || i.alias.includes(plano(nombre)))

/** ¿El texto nombra a la institución, como palabra completa? */
export const nombraInstitucion = (texto: string, i: Institucion): boolean => {
  const heno = plano(texto)
  return i.alias.some((a) => new RegExp(String.raw`\b${a}\b`).test(heno))
}
