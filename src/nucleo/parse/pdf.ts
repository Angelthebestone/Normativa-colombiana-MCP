/**
 * Por debajo de esto lo que llega es el membrete del documento (encabezado, firma, pie de
 * página), no su contenido: las cuatro fuentes que leen PDF y HTML lo tratan como «sin texto».
 */
export const CARACTERES_MINIMOS_DE_TEXTO = 200

// Sin fuentes incrustadas y con páginas como imágenes es un escaneo que requiere OCR.
export function pdfEsEscaneo(pdf: string): boolean {
  if (!pdf.includes('%PDF')) return false
  return !/\/FontFile\d?\b/.test(pdf) && /\/(DCTDecode|CCITTFaxDecode|JPXDecode|JBIG2Decode)\b/.test(pdf)
}

export function avisoSinTexto(caracteres: number, url: string, escaneo = false): string {
  return escaneo
    ? 'Este documento es un ESCANEO: sus páginas son imágenes, no texto. Esta extensión no hace OCR, así que ' +
        `no se puede leer su contenido aquí — pero eso NO significa que el documento no diga nada. Consúltalo en ${url}`
    : `El documento está registrado pero no trae texto publicado (se recibieron ${caracteres} caracteres). ` +
        `NO significa que no diga nada: consúltalo en ${url}`
}
