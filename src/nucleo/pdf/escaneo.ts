/** Páginas escaneadas entregadas como imagen: el texto que no existe no se transcribe. */
import { DocumentoPdf } from './documento.ts'
import { imagenesDePagina, type ImagenPagina } from './imagenes.ts'
import { textoDePagina } from './texto/extraer.ts'

export type PaginaEscaneada = {
  readonly num: number
  readonly imagenes: ReadonlyArray<ImagenPagina>
  readonly noSoportadas: ReadonlyArray<string>
  readonly texto: string
}

export type EscaneoPdf = {
  readonly totalPaginas: number
  readonly paginas: ReadonlyArray<PaginaEscaneada>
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
