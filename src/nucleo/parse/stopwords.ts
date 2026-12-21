import { limpiarTermino, sinTildes } from './texto.ts'

const PALABRAS_VACIAS = [
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'al', 'del',
  'a', 'ante', 'bajo', 'con', 'contra', 'de', 'desde', 'durante', 'en', 'entre',
  'hacia', 'hasta', 'mediante', 'para', 'por', 'según', 'sin', 'sobre', 'tras',
  'e', 'o', 'u', 'y', 'ni', 'que', 'como', 'cuando', 'donde', 'mientras', 'aunque', 'pero', 'sino',
  'me', 'te', 'se', 'nos', 'os', 'lo', 'le', 'les', 'cual', 'cuales', 'quien', 'quienes',
  'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas', 'aquel', 'aquella', 'aquellos',
  'aquellas',
  'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'nuestro', 'nuestra', 'vuestro',
  'otro', 'otra', 'otros', 'otras', 'mismo', 'misma', 'mismos', 'mismas', 'cada', 'todo', 'toda',
  'todos', 'todas',
  'no', 'si', 'ya', 'mas', 'menos', 'muy', 'también', 'solo', 'aun', 'así',
  'es', 'son', 'fue', 'era', 'ser', 'será', 'estar', 'está', 'están', 'han', 'ha', 'he', 'haber',
  'había', 'habrá', 'hay', 'hubo',
]

const STOPWORDS_ES: ReadonlySet<string> = new Set(PALABRAS_VACIAS.map(sinTildes))

const esStopword = (t: string): boolean => STOPWORDS_ES.has(sinTildes(t).toLowerCase())

export const sinVacias = (palabras: ReadonlyArray<string>): string[] => {
  const utiles = palabras.filter((p) => !esStopword(p))
  return utiles.length ? utiles : [...palabras]
}

export const quitarStopwords = (frase: string): { usadas: string; descartadas: string[] } => {
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  return { usadas: sinVacias(palabras).join(' '), descartadas: palabras.filter((p) => esStopword(p)) }
}

export function terminosSignificativos(frase: string): string[] {
  const { usadas, descartadas } = quitarStopwords(frase)
  const palabras = limpiarTermino(frase).split(' ').filter(Boolean)
  if (descartadas.length && descartadas.length === palabras.length) return []
  return [...new Set(usadas.split(' ').filter(Boolean).map((t) => sinTildes(t).toLowerCase()))]
}
