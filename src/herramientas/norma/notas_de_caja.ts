/** Cómo se muestran las notas de las cajas de un normograma (DIAN, CREG…) según `notas`. */
import { cortarNota } from '../../nucleo/parse/avance_juridico.ts'
import type { Notas } from '../../nucleo/respuesta/compacta.ts'

// Solo el título de la norma que reforma («, 'por el cual…'»): una condición «'en el entendido que…'» es vigencia y se queda (2026-12-16).
const TITULO_CITADO = /,\s*'(?=(?:por|mediante)\s)[^']{40,}'/gi
const ANTERIOR = /^Legislaci[oó]n Anterior:/i
const VERSION = /Texto (?:original|modificado|adicionado|sustituido|corregido)[^:;]{0,80}:/gi

/** En resumen la marca queda y sale el título citado; los textos anteriores se cuentan si se pueden contar. */
function resumida(nota: string): string {
  if (!ANTERIOR.test(nota)) return nota.replace(TITULO_CITADO, '')
  const versiones = nota.match(VERSION)?.length ?? 0
  if (!versiones) return nota
  return `Legislación Anterior: ${versiones} texto(s) anterior(es) del artículo, omitidos; pídelos con notas="completas" o léelos en el enlace.`
}

/** Con "completas" la caja sale entera y sin cortar: es lo que se pidió para ver lo que el resumen omite. */
export const notaDeCaja = (nota: string, modo: Notas): string => (modo === 'completas' ? nota : cortarNota(resumida(nota)))
