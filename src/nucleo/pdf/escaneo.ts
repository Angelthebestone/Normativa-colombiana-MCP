import { DocumentoPdf } from './documento.ts'
import { imagenesDePagina, type ImagenPagina } from './imagenes.ts'
import { textoDePagina } from './texto/lector.ts'

type PaginaEscaneada = {
  readonly num: number
  readonly imagenes: ReadonlyArray<ImagenPagina>
  readonly noSoportadas: ReadonlyArray<string>
  readonly texto: string
}

export type EscaneoPdf = { readonly totalPaginas: number; readonly paginas: ReadonlyArray<PaginaEscaneada>; readonly fueraDeRango: boolean }

// Un sello de radicación o la fecha sobre la imagen no son el texto de la página.
const TEXTO_DE_SELLO = 300

/** El texto de unas páginas o, donde no lo hay o es solo un sello, sus imágenes; tras pasar `limite` caracteres no añade más. */
export function escaneoDe(bytes: Uint8Array, desde: number, { cuantas, limite }: { readonly cuantas: number; readonly limite: number }): EscaneoPdf {
  const doc = new DocumentoPdf(bytes)
  const primera = Math.max(desde, 1) - 1
  const elegidas = doc.paginas.slice(primera, primera + cuantas)
  const paginas: PaginaEscaneada[] = []
  for (let i = 0, usados = 0; i < elegidas.length && usados <= limite; i++) {
    const pagina = elegidas[i]!
    const texto = textoDePagina(doc, pagina).texto.trim()
    usados += texto.length
    paginas.push({ num: pagina.num, texto, ...(texto.length > TEXTO_DE_SELLO ? { imagenes: [], noSoportadas: [] } : imagenesDePagina(doc, pagina)) })
  }
  return { totalPaginas: doc.paginas.length, paginas, fueraDeRango: !elegidas.length }
}
