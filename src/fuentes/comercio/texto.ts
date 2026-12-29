import type { Linea } from './tipos.ts'

const TRAMO = 4_500

/** Parte un texto legal largo en tramos que acaban en punto, para leerlo por páginas. */
export function tramosDe(texto: string, maximo = TRAMO): ReadonlyArray<string> {
  const tramos: string[] = []
  let resto = texto.trim()
  while (resto.length > maximo) {
    const punto = resto.lastIndexOf('. ', maximo)
    const corte = punto > maximo / 2 ? punto + 1 : maximo
    tramos.push(resto.slice(0, corte).trim())
    resto = resto.slice(corte).trim()
  }
  return resto ? [...tramos, resto] : tramos
}

type Norma = { readonly titulo: string; readonly texto: string; readonly version: string; readonly enlace: string }

export const lineasDeNorma = ({ titulo, texto, version, enlace }: Norma): ReadonlyArray<Linea> => {
  const tramos = tramosDe(texto)
  return tramos.map((t, i) => ({ titulo: `${titulo} (tramo ${i + 1} de ${tramos.length})`, datos: [['Versión', version], ['Texto', t]], enlace }))
}
