/**
 * Texto de un PDF sectorial: casi todos estos reguladores publican PDF y
 * declaran `soportaTexto=false`, pero ~40% de esos PDF son textuales.
 */
import { avisoSinTexto, pdfEsEscaneo } from '../../nucleo/parse/pdf.ts'
import { pedirBytes } from '../../nucleo/http.ts'
import { exigirOrigen, type Origen } from '../sectorial.ts'

type TextoPdf = { texto: string; url: string } | { escaneo: true; url: string }

/** Lanza si el dominio no es el permitido o si la descarga falla; un PDF sin texto devuelve `escaneo`. */
export async function textoDePdfSectorial(
  a: Origen,
  url: string,
  deps: {
    pedirBytes?: typeof pedirBytes
    extraer?: (bytes: Uint8Array) => Promise<string>
  } = {},
): Promise<TextoPdf> {
  const descargar = deps.pedirBytes ?? pedirBytes
  const extraerTexto = deps.extraer

  exigirOrigen(a, url)

  const r = await descargar(url, 120_000)
  if (r.status !== 200) throw new Error(`El PDF respondió ${r.status}.`)
  const bytes = r.datos

  // Un PDF con páginas de imagen no tiene texto: afirmar lo contrario sería inventar contenido.
  if (pdfEsEscaneo(bytes.toString('latin1'))) return { escaneo: true, url }

  // Diferido: unpdf pesa ~200 KB y solo lo necesita esta ruta.
  let texto: string
  if (extraerTexto) {
    texto = await extraerTexto(new Uint8Array(bytes))
  } else {
    const { extractText, getDocumentProxy } = await import('unpdf')
    const doc = await getDocumentProxy(new Uint8Array(bytes))
    const r2 = await extractText(doc, { mergePages: true })
    texto = r2.text
  }
  texto = texto.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  if (!texto) return { escaneo: true, url }
  return { texto, url }
}

export function avisoEscaneo(url: string): string {
  return avisoSinTexto(0, url, true)
}
