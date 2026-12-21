export const CARACTERES_MINIMOS_DE_TEXTO = 200

const FILTROS_DE_IMAGEN = ['/DCTDecode', '/CCITTFaxDecode', '/JPXDecode', '/JBIG2Decode']

/** Un PDF sin fuentes incrustadas y con imágenes: sus páginas son fotos. */
export const pdfEsEscaneo = (pdf: Buffer): boolean => pdf.includes('%PDF') && !pdf.includes('/FontFile') && FILTROS_DE_IMAGEN.some((f) => pdf.includes(f))

export const avisoSinTexto = (caracteres: number, url: string, escaneo = false): string =>
  escaneo
    ? `Este documento es un ESCANEO: sus páginas son imágenes, no texto. Esta extensión no hace OCR, así que no se puede leer su contenido aquí — pero eso NO significa que el documento no diga nada. Consúltalo en ${url}`
    : `El documento está registrado pero no trae texto publicado (se recibieron ${caracteres} caracteres). NO significa que no diga nada: consúltalo en ${url}`
