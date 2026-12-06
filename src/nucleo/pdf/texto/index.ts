/** La unión imita extractText(mergePages) de unpdf para no cambiar la salida. */
import { DocumentoPdf } from '../documento.ts'
import { textoDePagina } from './extraer.ts'

type PaginaTexto = {
  readonly num: number
  readonly texto: string
  readonly ilegible: boolean
}

export type TextoPdf = {
  readonly paginas: ReadonlyArray<PaginaTexto>
  readonly totalPaginas: number
  readonly texto: string
  readonly ilegibles: ReadonlyArray<number>
}

export function normalizar(texto: string): string {
  return texto
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
}

function extraerTexto(doc: DocumentoPdf): TextoPdf {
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

export function textoDePdf(bytes: Uint8Array): TextoPdf {
  return extraerTexto(DocumentoPdf.cargar(bytes))
}

export { DocumentoPdf } from '../documento.ts'
