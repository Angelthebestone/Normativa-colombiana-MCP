// La comparación ignora tildes y mayúsculas: las consultas llegan sin ellas y los
// portales indexan sin ellas.
import { sinTildes } from './parse/texto.ts'

export const STOPWORDS_ES: ReadonlySet<string> = new Set([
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
])

export const esStopword = (t: string): boolean => STOPWORDS_ES.has(sinTildes(t).toLowerCase())
