import { limpiarTermino, sinTildes } from '../../nucleo/parse/texto.ts'
import { esStopword } from '../../nucleo/parse/stopwords.ts'

// El buscador une con OR y no descarta vacías; quitarlas evita resultados de relleno.
export function quitarStopwords(frase: string): { usadas: string; descartadas: string[] } {
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  const utiles = palabras.filter((p) => !esStopword(p))
  const descartadas = palabras.filter((p) => esStopword(p))
  return { usadas: (utiles.length ? utiles : palabras).join(' '), descartadas }
}

export function terminosSignificativos(frase: string): string[] {
  const { usadas, descartadas } = quitarStopwords(frase)
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  if (descartadas.length && descartadas.length === palabras.length) return []
  return [...new Set(usadas.split(' ').filter(Boolean).map((t) => sinTildes(t).toLowerCase()))]
}
