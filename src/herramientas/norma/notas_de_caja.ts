import { cortarNota } from '../../nucleo/parse/avance_juridico.ts'
import type { Notas } from '../../nucleo/respuesta/compacta.ts'

const TITULO_CITADO = /,\s*'(?=(?:por|mediante)\s)[^']{40,}'/gi
const ANTERIOR = /^Legislaci[oó]n Anterior:/i
const VERSION = /Texto (?:original|modificado|adicionado|sustituido|corregido)[^:;]{0,80}:/gi

function resumida(nota: string): string {
  if (!ANTERIOR.test(nota)) return nota.replace(TITULO_CITADO, '')
  const versiones = nota.match(VERSION)?.length ?? 0
  if (!versiones) return nota
  return `Legislación Anterior: ${versiones} texto(s) anterior(es) del artículo, omitidos; pídelos con notas="completas" o léelos en el enlace.`
}

export const notaDeCaja = (nota: string, modo: Notas): string => (modo === 'completas' ? nota : cortarNota(resumida(nota)))
