/** Texto de una página: la entrada pública del lector de contenido. */
import type { DocumentoPdf, PaginaPdf } from '../documento.ts'
import { LectorContenido, type ResultadoPagina } from './lector.ts'

export type { ResultadoPagina } from './lector.ts'

export function textoDePagina(doc: DocumentoPdf, pagina: PaginaPdf): ResultadoPagina {
  return new LectorContenido(doc).leer(pagina)
}
