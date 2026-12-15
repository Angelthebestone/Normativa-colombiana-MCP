import type { ConsultaNorma, Hallazgo, Identidad } from './consulta.ts'
import { institucionDe, nombraInstitucion } from './instituciones.ts'
import { sinTildes } from '../parse/texto.ts'

export const normalizarTipo = (t: string): string => sinTildes(t).toLowerCase().replace(/\s+/g, ' ').trim()

const ACRONIMOS = new Set(['RAC', 'CONPES', 'IA', 'CREG', 'DIAN', 'CGP', 'CPACA'])
const TIPOS_CON_TILDE: Readonly<Record<string, string>> = {
  resolucion: 'Resolución',
  constitucion: 'Constitución',
  decision: 'Decisión',
  instruccion: 'Instrucción',
  notificacion: 'Notificación',
  declaracion: 'Declaración',
  citacion: 'Citación',
}

export const presentarTipo = (tipo: string): string => {
  const t = tipo.trim()
  if (!t) return ''
  if (t === t.toUpperCase()) return ACRONIMOS.has(t) ? t : `${t.charAt(0).toUpperCase()}${t.slice(1).toLowerCase()}`
  if (t === t.toLowerCase()) return TIPOS_CON_TILDE[t] ?? `${t.charAt(0).toUpperCase()}${t.slice(1)}`
  return t
}

export const normalizarNumero = (n: string): string =>
  n
    .trim()
    .split(/[-\s_]+/)
    .map((parte) => parte.replace(/^0+(?=\d)/, ''))
    .join('-')

// El plural es -s tras vocal y -es tras d, l, n, r, y, z; «informes» no pierde la -e porque la letra antes de «es» es m.
const CONSONANTES_DE_PLURAL_EN_ES = new Set(['d', 'l', 'n', 'r', 'y', 'z'])
const enSingular = (palabra: string): string => {
  if (!palabra.endsWith('s') || palabra.length < 4) return palabra
  const antesDeEs = palabra.at(-3) ?? ''
  return palabra.endsWith('es') && CONSONANTES_DE_PLURAL_EN_ES.has(antesDeEs) ? palabra.slice(0, -2) : palabra.slice(0, -1)
}

const tipoEnSingular = (tipo: string): string =>
  normalizarTipo(tipo)
    .split(' ')
    .map(enSingular)
    .join(' ')

// «Decreto» casa con «Decreto Ley» (comparten numeración); «Ley» no.
export const tipoCompatible = (pedido: string, hallado: string): boolean => {
  const p = tipoEnSingular(pedido)
  const h = tipoEnSingular(hallado)
  return h === p || h.startsWith(`${p} `)
}

/** Los actos que el portal rotula con el tipo pedido; sin `tipo`, todos. */
export const filtrarPorTipo = <T extends { readonly tipo: string }>(
  xs: ReadonlyArray<T>,
  tipo: string | undefined,
): T[] => (tipo ? xs.filter((x) => tipoCompatible(tipo, x.tipo)) : [...xs])

export const esNumeracionNacional = (tipo: string): boolean =>
  /^(ley|decreto|acto legislativo|constitucion)\b/.test(normalizarTipo(tipo))

const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?: [A-Za-zÁÉÍÓÚÑáéíóúñ]+){0,2}?)\s+(?:CREG\s+)?(\d+(?:[-_]\d+)?)\s+de\s+(\d{4})\b/i

export function identidadDeTitulo(titulo: string): Identidad | undefined {
  const m = RE_TITULO.exec(titulo)
  if (!m) return undefined
  return { tipo: normalizarTipo(m[1]!), numero: normalizarNumero(m[2]!), anio: m[3]! }
}

// Un hallazgo sin identidad no dice su año: se conserva y no se afirma que sea de otro.
export const esDelAnio = (i: Identidad | undefined, c: ConsultaNorma): boolean => !c.anio || !i || i.anio === c.anio

function esLaNumerada(i: Identidad | undefined, c: ConsultaNorma): boolean {
  if (!c.numero) return esDelAnio(i, c) && (!c.tipo || !i || tipoCompatible(c.tipo, i.tipo))
  if (!i || normalizarNumero(i.numero) !== normalizarNumero(c.numero)) return false
  if (c.anio && i.anio !== c.anio) return false
  return !c.tipo || tipoCompatible(c.tipo, i.tipo)
}

function esDeLaInstitucion(h: Hallazgo, c: ConsultaNorma): boolean {
  const pedida = c.institucion ? institucionDe(c.institucion) : undefined
  if (!pedida) return true
  if (h.ref.fuente === 'creg' || h.ref.fuente === 'dian' || h.ref.fuente === 'sectorial' || h.ref.fuente === 'senado') return true
  if (h.identidad && esNumeracionNacional(h.identidad.tipo)) return true
  return nombraInstitucion(h.emisor ?? h.titulo, pedida)
}

export const esDeLaConsulta = (h: Hallazgo, c: ConsultaNorma): boolean =>
  esLaNumerada(h.identidad, c) && esDeLaInstitucion(h, c)
