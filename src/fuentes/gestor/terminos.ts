import { limpiarTermino, sinTildes } from '../../nucleo/parse/texto.ts'
import { esStopword } from '../../nucleo/stopwords.ts'

/**
 * El buscador une los términos con OR y no descarta vacías: `auxilio de
 * conectividad` devuelve 176 documentos solo por culpa del `de`, mientras que
 * `auxilio` devuelve 9. Quitarlas es lo que separa una búsqueda útil del ruido.
 */
export function quitarStopwords(frase: string): { usadas: string; descartadas: string[] } {
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  const utiles = palabras.filter((p) => !esStopword(p))
  const descartadas = palabras.filter((p) => esStopword(p))
  return { usadas: (utiles.length ? utiles : palabras).join(' '), descartadas }
}

/**
 * Términos significativos (sin vacías, sin tildes, en minúsculas) de una
 * frase. Cuando todas las palabras son vacías no queda nada que exigir.
 */
export function terminosSignificativos(frase: string): string[] {
  const { usadas, descartadas } = quitarStopwords(frase)
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  if (descartadas.length && descartadas.length === palabras.length) return []
  return [...new Set(usadas.split(' ').filter(Boolean).map((t) => sinTildes(t).toLowerCase()))]
}
