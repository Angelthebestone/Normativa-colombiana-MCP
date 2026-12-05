/**
 * Lectura de un PDF escaneado: las páginas se entregan como imágenes MCP para que
 * las lea el modelo. Aquí no hay OCR; este servidor no transcribe la imagen y no
 * afirma nada sobre su contenido.
 *
 * La fuente ya pidió el PDF una vez para saber que no tenía texto (y lo dice en
 * `sinTexto`); esta ruta lo vuelve a pedir para las imágenes. Son dos peticiones
 * al mismo portal por una lectura de escaneo, medidas el 2026-12-04 sobre el
 * Acuerdo 1 de 1992 de Minciencias (100.596 B, 5 páginas).
 */
import { pedirBytes } from '../../nucleo/http/index.ts'
import { escaneoDe, type EscaneoPdf, type PaginaEscaneada } from '../../nucleo/pdf/escaneo.ts'
import { PdfIlegibleError, PdfProtegidoError } from '../../nucleo/pdf/errores.ts'
import type { BloqueImagen, Contenido } from '../../nucleo/respuesta/contenido.ts'

/**
 * Medido el 2026-12-04 con los PNG de pdf.js 5 sobre el Acuerdo 1 de 1992: 5
 * páginas son 153 KB y ~7.800 tokens en un cliente estándar; 10, el doble. Se
 * queda en 5 y nunca se mandan más de las que quepan en una respuesta.
 */
const PAGINAS_POR_LLAMADA = 5

type ResultadoEscaneo =
  | { readonly clase: 'paginas'; readonly contenido: Contenido }
  /** El PDF no trae ni texto ni imagen que cubra la página: vale el aviso de siempre. */
  | { readonly clase: 'sin_texto' }
  | { readonly clase: 'fallo'; readonly motivo: string }

const esFalloDeLectura = (e: unknown): e is Error => e instanceof PdfIlegibleError || e instanceof PdfProtegidoError

function imagenDe(pagina: PaginaEscaneada): BloqueImagen[] {
  return pagina.imagenes.map((i) => ({ mimeType: i.mimeType, datos: i.datos, pagina: pagina.num }))
}

function avisoPagina(url: string, pagina: PaginaEscaneada): string {
  const enlace = `${url}#page=${pagina.num}`
  if (pagina.noSoportadas.length) {
    return `La página ${pagina.num} usa ${pagina.noSoportadas.join(', ')}, que este servidor no decodifica: ábrela en ${enlace}.`
  }
  return `La página ${pagina.num} no trae texto ni una imagen que la cubra: ábrela en ${enlace}.`
}

const rango = (paginas: ReadonlyArray<PaginaEscaneada>): string => {
  const primera = paginas[0]?.num ?? 0
  const ultima = paginas.at(-1)?.num ?? 0
  return primera === ultima ? `la página ${primera}` : `las páginas ${primera}–${ultima}`
}

/**
 * Cabecera de la respuesta: qué páginas van, con qué enlace, con qué llamada se
 * siguen y que `desde` aquí es una página. Nada de esto se deduce: se mide sobre
 * el PDF abierto.
 */
function cabecera(escaneo: EscaneoPdf, desde: number, url: string, ref: string): string {
  const total = escaneo.totalPaginas
  if (escaneo.fueraDeRango) {
    return `El documento escaneado tiene ${total} página(s): desde=${desde} está más allá del final. Usa desde=1 para empezar.`
  }
  const primera = escaneo.paginas[0]?.num ?? 1
  const ultima = escaneo.paginas.at(-1)?.num ?? 0
  const enviadas = escaneo.paginas.filter((p) => p.imagenes.length).length
  const siguen = ultima < total
  const llamada = siguen ? `norma con ref="${ref}" y desde=${ultima + 1} (quedan ${total - ultima} páginas).` : ''
  return [
    `Documento escaneado: ${total} página(s). Se envían ${rango(escaneo.paginas)} de ${total}` +
      `${enviadas ? ` como ${enviadas === 1 ? 'una imagen' : `${enviadas} imágenes`}` : ''}; la imagen la lee el modelo, este servidor no hace OCR.`,
    primera === 1 ? `URL: ${url}` : `URL de la página ${primera}: ${url}#page=${primera}`,
    // El `desde` de `norma` avanza bloques de texto; en un escaneo no hay bloques.
    'En un escaneo `desde` es la PÁGINA (desde=6 es la sexta), no el índice de un bloque.',
    ...(siguen ? [`Para las siguientes: ${llamada}`] : ['No quedan páginas por enviar.']),
  ].join('\n')
}

export async function leerEscaneo(url: string, desde: number, ref: string): Promise<ResultadoEscaneo> {
  const r = await pedirBytes(url, 120_000)
  if (r.status !== 200) return { clase: 'fallo', motivo: `el PDF respondió ${r.status}` }
  let escaneo: EscaneoPdf
  try {
    escaneo = escaneoDe(r.datos, desde, PAGINAS_POR_LLAMADA)
  } catch (e) {
    if (!esFalloDeLectura(e)) throw e
    return { clase: 'fallo', motivo: e.message }
  }
  const imagenes = escaneo.paginas.flatMap(imagenDe)
  const textos = escaneo.paginas.filter((p) => p.texto).map((p) => p.texto)
  const avisos = escaneo.paginas.filter((p) => !p.imagenes.length && !p.texto).map((p) => avisoPagina(url, p))
  const cuerpo = [...textos, ...avisos].join('\n\n')
  // Sin páginas por leer no hay aviso que valga: si el desde se pasó del final, eso es lo que hay que decir.
  if (!imagenes.length && !cuerpo && !escaneo.fueraDeRango) return { clase: 'sin_texto' }
  return {
    clase: 'paginas',
    contenido: { texto: `${cabecera(escaneo, desde, url, ref)}${cuerpo ? `\n\n${cuerpo}` : ''}`, imagenes },
  }
}
