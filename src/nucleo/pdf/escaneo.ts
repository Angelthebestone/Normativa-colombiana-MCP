/**
 * Páginas de un PDF escaneado tal como se le entregan al modelo: la imagen que
 * cubre cada página, ya en PNG o JPEG, y los datos que la respuesta necesita para
 * decir qué página es y qué no se pudo decodificar.
 *
 * No es reconocimiento de texto: si la página no trae glifos, el único contenido
 * fiable que existe es la imagen, y transcribirla aquí sería inventarla.
 */
import { DocumentoPdf } from './documento.ts'
import { imagenesDePagina, type ImagenPagina } from './imagenes.ts'
import { textoDePagina } from './texto/extraer.ts'

export type PaginaEscaneada = {
  readonly num: number
  readonly imagenes: ReadonlyArray<ImagenPagina>
  /** Filtros de imagen que este lector no decodifica (JBIG2, JPX). */
  readonly noSoportadas: ReadonlyArray<string>
  /** La página tiene glifos: no es un escaneo y su texto se lee como siempre. */
  readonly texto: string
}

export type EscaneoPdf = {
  readonly totalPaginas: number
  readonly paginas: ReadonlyArray<PaginaEscaneada>
  /** La página pedida no existe (el `desde` se pasó del final). */
  readonly fueraDeRango: boolean
}

/** Páginas 1-based desde `desde` (0 = la primera), como mucho `cuantas`. */
export function escaneoDe(bytes: Uint8Array, desde: number, cuantas: number): EscaneoPdf {
  const doc = DocumentoPdf.cargar(bytes)
  const todas = doc.paginas()
  const primera = desde > 0 ? desde : 1
  const elegidas = todas.slice(primera - 1, primera - 1 + cuantas)
  return {
    totalPaginas: todas.length,
    paginas: elegidas.map((pagina) => {
      const texto = textoDePagina(doc, pagina).texto.trim()
      if (texto) return { num: pagina.num, imagenes: [], noSoportadas: [], texto }
      const { imagenes, cubierta, noSoportadas } = imagenesDePagina(doc, pagina)
      return { num: pagina.num, imagenes: cubierta ? imagenes : [], noSoportadas, texto: '' }
    }),
    fueraDeRango: elegidas.length === 0,
  }
}
