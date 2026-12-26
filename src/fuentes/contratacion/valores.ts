import { sinDatosPersonales } from '../../nucleo/parse/cedulas.ts'
import { recortado, textoONada } from '../../nucleo/parse/texto.ts'
import { leerUrl } from '../../nucleo/url.ts'

const SIN_DATO = /^no\s+definid[oa]$/i

/** El texto de un campo de SECOP; «No definido» cuenta como ausente. */
export function texto(v: unknown): string | undefined {
  const limpio = textoONada(v)
  return limpio && !SIN_DATO.test(limpio) ? limpio : undefined
}

/** @example valorLegible('1234567.50') // '1.234.567,50' */
export function valorLegible(valor: string): string {
  const [entero = '', decimales] = valor.split('.')
  const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimales && /[1-9]/.test(decimales) ? `${agrupado},${decimales}` : agrupado
}

/** Una cifra de SECOP con separador de miles, o nada si no la publica. */
export const cifra = (v: unknown): string | undefined => {
  const t = texto(v)
  return t && valorLegible(t)
}

export const ubicacionDe = (municipio: unknown, departamento: unknown): string | undefined => [texto(municipio), texto(departamento)].filter(Boolean).join(', ') || undefined

/** El enlace a un proceso de SECOP I; datos.gov.co lo publica como texto o como objeto. */
export function enlaceDeProceso(v: unknown): string | undefined {
  const url = leerUrl(String(typeof v === 'object' && v !== null && 'url' in v ? v.url : (v ?? '')))
  return url?.protocol === 'https:' && url.hostname === 'www.contratos.gov.co' ? url.toString() : undefined
}

// Celular (3XX) y fijo (60X) de diez cifras, o el número que sigue a un rótulo de teléfono.
const TELEFONO = /(?<![\w$.,-])(?:\+?57[ -]?)?(?:3\d{2}|60[1-8])[ -]?\d{3}[ -]?\d{4}(?![\w-]|[.,]\d)/g
const TELEFONO_ROTULADO = /((?:tel[eé]fonos?|celular|\btel\.|\bfax)[^\d\n]{0,15})\d{7}/gi
const LARGO_DE_TEXTO_LIBRE = 240

/** Un texto escrito por la entidad, entero y sin cédulas, correos ni teléfonos. */
export const textoEntero = (v: unknown): string | undefined => {
  const limpio = texto(v)
  return limpio && sinDatosPersonales(limpio).replace(TELEFONO_ROTULADO, '$1[teléfono omitido]').replace(TELEFONO, '[teléfono omitido]')
}

/** Un texto escrito por la entidad: sin cédulas, correos ni teléfonos, y recortado. */
export function textoLibre(v: unknown): string | undefined {
  const tapado = textoEntero(v)
  if (!tapado) return undefined
  return recortado(tapado, LARGO_DE_TEXTO_LIBRE)
}
