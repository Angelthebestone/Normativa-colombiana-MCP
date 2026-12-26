import { pedirBytes } from '../../nucleo/http/index.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { PdfIlegibleError, PdfProtegidoError } from '../../nucleo/pdf/errores.ts'
import { escaneoDe, type EscaneoPdf } from '../../nucleo/pdf/escaneo.ts'
import type { Contenido } from '../../nucleo/respuesta/contenido.ts'
import { enLineas } from './pedido.ts'

const PAGINAS_POR_LLAMADA = 5

function cabecera({ totalPaginas: total, paginas }: EscaneoPdf, { desde, url, ref }: { readonly desde: number; readonly url: string; readonly ref: string }): string {
  const [primera, ultima] = [paginas[0]?.num, paginas.at(-1)?.num]
  if (!primera || !ultima) return `El documento escaneado tiene ${total} página(s): desde=${desde} está más allá del final. Usa desde=1 para empezar.`
  const enviadas = paginas.filter((p) => p.imagenes.length).length
  const cuales = primera === ultima ? `la página ${primera}` : `las páginas ${primera}–${ultima}`
  const conTexto = paginas.length - enviadas
  const como = !enviadas
    ? `Va el texto que trae ${cuales}, del OCR del portal y con posibles errores; no se envían imágenes.`
    : `Se envía${primera === ultima ? '' : 'n'} ${cuales} de ${total} como ${enviadas === 1 ? 'una imagen' : `${enviadas} imágenes`}${conTexto ? ` y ${conTexto} como texto` : ''}; la imagen la lee el modelo, este servidor no hace OCR.`
  return enLineas(
    `Documento escaneado: ${total} página(s). ${como}`,
    primera === 1 ? `URL: ${url}` : `URL de la página ${primera}: ${url}#page=${primera}`,
    'En un escaneo `desde` es la PÁGINA (desde=6 es la sexta), no el índice de un bloque.',
    ultima < total ? `Para las siguientes: norma con ref="${ref}" y desde=${ultima + 1} (quedan ${total - ultima} páginas).` : 'No quedan páginas por enviar.',
  )
}

/** Las páginas de un PDF escaneado como imágenes; `fallo` si no se pudieron sacar y nada si no hay qué enviar. */
export async function leerEscaneo(url: string, ref: string, { desde, limite }: { readonly desde: number; readonly limite: number }): Promise<Contenido | { readonly fallo: string } | { readonly nada: true }> {
  const { status, datos } = await pedirBytes(url)
  if (status !== 200) return { fallo: `el PDF respondió ${status}` }
  let escaneo: EscaneoPdf
  try {
    escaneo = escaneoDe(datos, desde, { cuantas: PAGINAS_POR_LLAMADA, limite })
  } catch (e) {
    if (!(e instanceof PdfIlegibleError || e instanceof PdfProtegidoError)) throw e
    return { fallo: mensajeDe(e) }
  }
  const { paginas } = escaneo
  const imagenes = paginas.flatMap((p) => p.imagenes.map((i) => ({ mimeType: i.mimeType, datos: i.datos })))
  const avisos = paginas
    .filter((p) => !p.imagenes.length && !p.texto)
    .map((p) =>
      p.noSoportadas.length
        ? `La página ${p.num} usa ${p.noSoportadas.join(', ')}, que este servidor no decodifica: ábrela en ${url}#page=${p.num}.`
        : `La página ${p.num} no trae texto ni una imagen que la cubra: ábrela en ${url}#page=${p.num}.`,
    )
  return { texto: [cabecera(escaneo, { desde, url, ref }), ...paginas.map((p) => p.texto).filter(Boolean), ...avisos].join('\n\n'), imagenes }
}
