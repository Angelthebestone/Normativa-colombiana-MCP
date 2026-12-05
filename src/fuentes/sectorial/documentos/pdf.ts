import type { PaginasSinTexto } from '../../../nucleo/pdf/ilegibles.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { avisoSinTexto, pdfEsEscaneo } from '../../../nucleo/parse/pdf.ts'
import { pedirBytes } from '../../../nucleo/http/index.ts'
import { exigirOrigen, type Origen } from '../adaptador.ts'

type TextoPdf = { texto: string; url: string; ilegibles: PaginasSinTexto } | { escaneo: true; url: string }

export async function textoDePdfSectorial(a: Origen, url: string): Promise<TextoPdf> {
  exigirOrigen(a, url)

  const r = await pedirBytes(url, 120_000)
  if (r.status !== 200) throw new Error(`El PDF respondió ${r.status}.`)
  const bytes = r.datos

  // Un PDF con páginas de imagen no tiene texto: afirmar lo contrario sería inventar contenido.
  if (pdfEsEscaneo(bytes.toString('latin1'))) return { escaneo: true, url }

  const leido = textoDePdf(bytes)
  const texto = leido.texto.trim()
  if (!texto) return { escaneo: true, url }
  return { texto, url, ilegibles: { paginas: leido.ilegibles, total: leido.totalPaginas } }
}

export function avisoEscaneo(url: string): string {
  return avisoSinTexto(0, url, true)
}
