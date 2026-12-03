/**
 * Identidad de una norma (tipo, número, año) y la pregunta de si un hallazgo es
 * el que se pidió. Es lo que separa «hay un resultado» de «es esa norma».
 */
import type { ConsultaNorma, Hallazgo, Identidad } from './consulta.ts'
import { institucionDe, nombraInstitucion } from './instituciones.ts'
import { sinTildes } from './parse/texto.ts'

export const normalizarTipo = (t: string): string => sinTildes(t).toLowerCase().replace(/\s+/g, ' ').trim()

/** "0174" → "174"; la CREG escribe "101 072" y "101_072" → "101-72". */
export const normalizarNumero = (n: string): string =>
  n
    .trim()
    .split(/[-\s_]+/)
    .map((parte) => parte.replace(/^0+(?=\d)/, ''))
    .join('-')

/**
 * «Decreto» casa con «Decreto Ley» (comparten numeración), al revés no: «Ley»
 * no casa con «Decreto Ley».
 */
export const tipoCompatible = (pedido: string, hallado: string): boolean => {
  const p = normalizarTipo(pedido)
  const h = normalizarTipo(hallado)
  return h === p || h.startsWith(`${p} `)
}

/** Las normas con numeración única en el país: la institución no cambia cuál es. */
export const esNumeracionNacional = (tipo: string): boolean =>
  /^(ley|decreto|acto legislativo|constitucion)\b/.test(normalizarTipo(tipo))

const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?: [A-Za-zÁÉÍÓÚÑáéíóúñ]+){0,2}?)\s+(?:CREG\s+)?(\d+(?:[-_]\d+)?)\s+de\s+(\d{4})\b/i

/** "Decreto 1625 de 2016 Materia Tributaria" → decreto, 1625, 2016. */
export function identidadDeTitulo(titulo: string): Identidad | undefined {
  const m = RE_TITULO.exec(titulo)
  if (!m) return undefined
  return { tipo: normalizarTipo(m[1]!), numero: normalizarNumero(m[2]!), anio: m[3]! }
}

function esLaNumerada(i: Identidad | undefined, c: ConsultaNorma): boolean {
  if (!c.numero) return true
  if (!i || normalizarNumero(i.numero) !== normalizarNumero(c.numero)) return false
  if (c.anio && i.anio !== c.anio) return false
  return !c.tipo || tipoCompatible(c.tipo, i.tipo)
}

/**
 * Resoluciones, circulares y conceptos se numeran por entidad: si se pidió una
 * institución, el hallazgo tiene que venir de su normograma o nombrarla.
 */
function esDeLaInstitucion(h: Hallazgo, c: ConsultaNorma): boolean {
  const pedida = c.institucion ? institucionDe(c.institucion) : undefined
  if (!pedida) return true
  if (h.ref.fuente === 'creg' || h.ref.fuente === 'dian' || h.ref.fuente === 'sectorial') return true
  if (h.identidad && esNumeracionNacional(h.identidad.tipo)) return true
  return nombraInstitucion(h.emisor ?? h.titulo, pedida)
}

export const esDeLaConsulta = (h: Hallazgo, c: ConsultaNorma): boolean =>
  esLaNumerada(h.identidad, c) && esDeLaInstitucion(h, c)
