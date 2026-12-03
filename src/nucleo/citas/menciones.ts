/** Las otras normas que un texto nombra, en forma canónica, para encadenar la lectura. */
import type { Identidad } from '../consulta.ts'
import { normalizarNumero } from '../identidad.ts'
import { parsearCita, type Cita } from './cita.ts'

// El trozo se ciñe a tipo+número(+año) para que una sentencia incrustada en la
// misma frase no se trague la cita de la norma. Un número seguido de otro
// («Resolución 101 99 de 2026», numeración CREG) no se recorta a «101»: se omite.
const RE_TIPO =
  /\b(?:acto legislativo|circular conjunta|circular externa|circular unificada|constituci[oó]n pol[ií]tica|concepto marco|criterio unificado|decreto ley|documento conpes|acuerdo|auto|circular|concepto|decreto|directiva|estatutos|ley|reglamento|resoluci[oó]n|sentencia)\b\s*(?:n[ºo°.]?\s*)?\d+(?!\d|\s+\d)(?:\s*(?:de|del|\/)\s*\d{2,4})?/gi
// Las sentencias también se citan en corto, sin la palabra "sentencia".
const RE_SENTENCIA_CORTA = /\b(?:C|T|SU|A)[\s.-]*\d{1,4}(?:\s*(?:[/-]|\s+de\s+)\s*\d{2,4})?/gi

/** Un documento que se nombra a sí mismo no es una remisión. */
const esElMismo = (c: Cita, propia: Identidad): boolean =>
  c.tipo === propia.tipo && normalizarNumero(c.numero) === propia.numero && (!c.anio || c.anio === propia.anio)

/** La lista de normas y sentencias citadas, sin repetir y sin el propio documento. */
export function mencionesDe(texto: string, propia?: Identidad): string[] {
  const vistas = new Set<string>()
  for (const m of [...texto.matchAll(RE_TIPO), ...texto.matchAll(RE_SENTENCIA_CORTA)]) {
    const c = parsearCita(m[0])
    if (!c || (propia && esElMismo(c, propia))) continue
    const tipo = `${c.tipo.charAt(0).toUpperCase()}${c.tipo.slice(1)}`
    vistas.add(c.sentencia ?? `${tipo} ${c.numero}${c.anio ? ` de ${c.anio}` : ''}`)
  }
  return [...vistas]
}
