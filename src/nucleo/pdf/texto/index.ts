import { DocumentoPdf } from '../documento.ts'
import { textoDePagina } from './lector.ts'

/** El texto de un PDF y los números de las páginas con letras que no se pudieron leer. */
export type TextoPdf = { readonly texto: string; readonly totalPaginas: number; readonly ilegibles: ReadonlyArray<number> }

export function textoDePdf(bytes: Uint8Array): TextoPdf {
  const doc = new DocumentoPdf(bytes)
  const paginas = doc.paginas.map((p) => ({ num: p.num, ...textoDePagina(doc, p) }))
  const texto = paginas.map((p) => p.texto).join('\n')
  return {
    texto: texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n'),
    totalPaginas: paginas.length,
    ilegibles: paginas.filter((p) => p.ilegible).map((p) => p.num),
  }
}
