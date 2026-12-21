import { DocumentoPdf } from './documento.ts'
import { imagenesDePagina, type ImagenPagina } from './imagenes.ts'
import { textoDePagina } from './texto/lector.ts'

export type PaginaEscaneada = {
  readonly num: number
  readonly imagenes: ReadonlyArray<ImagenPagina>
  readonly noSoportadas: ReadonlyArray<string>
  readonly texto: string
}

export type EscaneoPdf = { readonly totalPaginas: number; readonly paginas: ReadonlyArray<PaginaEscaneada>; readonly fueraDeRango: boolean }

/** El texto o, si no lo tienen, las imágenes de unas páginas. */
export function escaneoDe(bytes: Uint8Array, desde: number, cuantas: number): EscaneoPdf {
  const doc = new DocumentoPdf(bytes)
  const primera = Math.max(desde, 1) - 1
  const elegidas = doc.paginas.slice(primera, primera + cuantas)
  const paginas = elegidas.map((pagina) => {
    const texto = textoDePagina(doc, pagina).texto.trim()
    return { num: pagina.num, texto, ...(texto ? { imagenes: [], noSoportadas: [] } : imagenesDePagina(doc, pagina)) }
  })
  return { totalPaginas: doc.paginas.length, paginas, fueraDeRango: !elegidas.length }
}
