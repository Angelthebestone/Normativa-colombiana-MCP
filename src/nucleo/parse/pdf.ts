import { inflateSync } from 'node:zlib'
import { mensajeDe, registrar } from '../registro.ts'

export const CARACTERES_MINIMOS_DE_TEXTO = 200

const FILTROS_DE_IMAGEN = ['/DCTDecode', '/CCITTFaxDecode', '/JPXDecode', '/JBIG2Decode']

const traeImagenes = (pdf: Buffer): boolean => FILTROS_DE_IMAGEN.some((f) => pdf.includes(f))

const OBJETOS_COMPRIMIDOS = /\/ObjStm\b[^]{0,400}?stream\r?\n/g

// Acrobat y Tesseract incrustan una fuente invisible con el OCR: no quita que la página sea una foto (Gestor, ANEXO-4, medido el 2026-12-30).
const FUENTE_QUE_SE_VE = /\/FontName\s*\/(?!HiddenHorzOCR|GlyphLessFont)/

/** Si un PDF declara fuentes incrustadas dentro de sus objetos comprimidos. O(bytes). */
function fuentesComprimidas(pdf: Buffer): boolean {
  if (!pdf.includes('/ObjStm')) return false
  for (const m of pdf.toString('latin1').matchAll(OBJETOS_COMPRIMIDOS)) {
    const desde = m.index + m[0].length
    try {
      const grupo = inflateSync(pdf.subarray(desde, pdf.indexOf('endstream', desde))).toString('latin1')
      if (grupo.includes('/FontFile') && FUENTE_QUE_SE_VE.test(grupo)) return true
    } catch (e) {
      // Un grupo con otro filtro no dice nada de las fuentes: se mira el siguiente.
      registrar({ aviso: 'no se pudo abrir un grupo de objetos de un PDF', error: mensajeDe(e) })
    }
  }
  return false
}

/** Un PDF con imágenes y sin fuentes incrustadas: sus páginas son fotos, con OCR del portal o sin él. Las fuentes pueden ir comprimidas (JEP, medido el 2026-12-29). */
export const pdfEsEscaneo = (pdf: Buffer): boolean => pdf.includes('%PDF') && !pdf.includes('/FontFile') && traeImagenes(pdf) && !fuentesComprimidas(pdf)

/** Un escaneo con un sello encima: el poco texto que trae no es el del documento. */
export const pdfSoloTraeSello = (pdf: Buffer, texto: string): boolean => texto.length < CARACTERES_MINIMOS_DE_TEXTO && traeImagenes(pdf)

export const avisoSinTexto = (caracteres: number, url: string, escaneo = false): string =>
  escaneo
    ? `Este documento es un ESCANEO: sus páginas son imágenes, no texto. Esta extensión no hace OCR, así que no se puede leer su contenido aquí — pero eso NO significa que el documento no diga nada. Consúltalo en ${url}`
    : `El documento está registrado pero no trae texto publicado (se recibieron ${caracteres} caracteres). NO significa que no diga nada: consúltalo en ${url}`
