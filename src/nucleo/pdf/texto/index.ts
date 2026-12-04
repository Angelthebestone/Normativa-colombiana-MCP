/**
 * Texto de un PDF, página a página. La unión imita `extractText(mergePages)`
 * de unpdf —que es lo que veía el usuario— para que el reemplazo no cambie la
 * salida: solo se colapsan espacios y se deja un máximo de una línea en blanco.
 */
import { DocumentoPdf } from '../documento.ts'
import { textoDePagina } from './extraer.ts'

export type PaginaTexto = {
  readonly num: number
  readonly texto: string
  /** La fuente no mapea algún código: hay caracteres que no se pudieron leer. */
  readonly ilegible: boolean
}

export type TextoPdf = {
  readonly paginas: ReadonlyArray<PaginaTexto>
  readonly totalPaginas: number
  readonly texto: string
  /** Páginas con códigos sin mapear; el texto que falta no se inventa. */
  readonly ilegibles: ReadonlyArray<number>
}

export function normalizar(texto: string): string {
  return texto
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
}

export function extraerTexto(doc: DocumentoPdf): TextoPdf {
  const paginas = doc.paginas().map((p) => {
    const r = textoDePagina(doc, p)
    return { num: p.num, texto: r.texto, ilegible: r.ilegible }
  })
  return {
    paginas,
    totalPaginas: paginas.length,
    texto: normalizar(paginas.map((p) => p.texto).join('\n')),
    ilegibles: paginas.filter((p) => p.ilegible).map((p) => p.num),
  }
}

/** El PDF completo: páginas, texto unido y las páginas que quedaron ilegibles. */
export function textoDePdf(bytes: Uint8Array): TextoPdf {
  return extraerTexto(DocumentoPdf.cargar(bytes))
}

export { DocumentoPdf } from '../documento.ts'
