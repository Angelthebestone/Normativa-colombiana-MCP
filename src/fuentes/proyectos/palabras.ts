import { sinVacias } from '../../nucleo/parse/stopwords.ts'
import { paraComparar } from '../../nucleo/parse/texto.ts'
import type { FiltroDeProyectos, Hallados } from './tipos.ts'

type Buscar = (filtro: FiltroDeProyectos) => Promise<Hallados>

const palabrasDe = (texto: string): ReadonlyArray<string> => sinVacias(paraComparar(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean))
const esNumeroDeNorma = (p: string): boolean => /^\d{3,}$/.test(p) && !/^(?:19|20)\d{2}$/.test(p)

// La que menos títulos comparten: el número de una norma o, si no hay, la más larga.
const masRara = (palabras: ReadonlyArray<string>): string =>
  palabras.reduce((a, b) => (esNumeroDeNorma(a) !== esNumeroDeNorma(b) ? (esNumeroDeNorma(a) ? a : b) : b.length > a.length ? b : a))

/** Cámara y Senado solo casan la frase literal («modifica ley» no halla «modifica la ley»; medido el 2026-12-30): si no está, se busca su palabra más rara y se exigen las demás en el título. */
export const porPalabrasSueltas = (buscar: Buscar): Buscar => async (filtro) => {
  const literal = await buscar(filtro)
  if (!filtro.palabras || 'omitida' in literal || literal.proyectos.length) return literal
  const palabras = palabrasDe(filtro.palabras)
  if (palabras.length < 2) return literal
  const rara = masRara(palabras)
  const amplia = await buscar({ ...filtro, palabras: rara })
  if ('omitida' in amplia) return literal
  const proyectos = amplia.proyectos.filter((p) => {
    const titulo = new Set(palabrasDe(p.titulo))
    return palabras.every((x) => titulo.has(x))
  })
  const nota = [`Ningún título trae la frase «${filtro.palabras}»: se buscó «${rara}» y quedan los que tienen todas las palabras.`, amplia.nota].filter(Boolean).join(' ')
  return { proyectos, nota }
}
