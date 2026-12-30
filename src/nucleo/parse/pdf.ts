export const CARACTERES_MINIMOS_DE_TEXTO = 200

const FILTROS_DE_IMAGEN = ['/DCTDecode', '/CCITTFaxDecode', '/JPXDecode', '/JBIG2Decode']

const traeImagenes = (pdf: Buffer): boolean => FILTROS_DE_IMAGEN.some((f) => pdf.includes(f))

/** Un PDF sin fuentes a la vista y con imágenes: sus páginas son fotos. `/Font` cuenta: a veces `/FontFile` va comprimido (JEP, 2026-12-29). */
export const pdfEsEscaneo = (pdf: Buffer): boolean => pdf.includes('%PDF') && !pdf.includes('/Font') && traeImagenes(pdf)

/** Un escaneo con un sello encima: el poco texto que trae no es el del documento. */
export const pdfSoloTraeSello = (pdf: Buffer, texto: string): boolean => texto.length < CARACTERES_MINIMOS_DE_TEXTO && traeImagenes(pdf)

export const avisoSinTexto = (caracteres: number, url: string, escaneo = false): string =>
  escaneo
    ? `Este documento es un ESCANEO: sus páginas son imágenes, no texto. Esta extensión no hace OCR, así que no se puede leer su contenido aquí — pero eso NO significa que el documento no diga nada. Consúltalo en ${url}`
    : `El documento está registrado pero no trae texto publicado (se recibieron ${caracteres} caracteres). NO significa que no diga nada: consúltalo en ${url}`
