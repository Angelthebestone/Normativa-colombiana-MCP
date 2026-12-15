/** Lector de fichas del Normograma ICBF: sigue el enlace al archivo Word/PDF y traslada el texto. */
import { pedir } from '../../nucleo/http/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { extraerTextoWord } from '../sectorial/documentos/word.ts'
import icbf from '../sectorial/propios/icbf.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function leer(urlFicha: string): Promise<Lectura> {
  const url = exigirOrigen(icbf, urlFicha).toString()
  if (/\.docx?$/i.test(url.split('?')[0] ?? '')) {
    const w = await extraerTextoWord(icbf, url)
    return {
      titulo: `Acto del ${icbf.nombre}`,
      url,
      ficha: [],
      texto: 'sinTexto' in w ? '' : w.texto,
      ...('sinTexto' in w ? { sinTexto: 'El archivo Word no contiene texto extraíble.' } : {}),
    }
  }
  const r = await pedir(url, 30_000)
  if (r.status !== 200) throw new Error(`El portal del ICBF respondió ${r.status} al leer ${url}.`)

  const $ = cargar(r.cuerpo)
  const titulo = colapsarEspacios($('h1').first().text()) || `Acto del ${icbf.nombre}`
  const descarga = $('main a[href*="/sites/default/files/"], main a[href$=".docx"], main a[href$=".pdf"]')
    .first()
    .attr('href')
    ?.trim()
  if (!descarga) {
    const fallback = textoDe($, 'main')
    if (!fallback) throw new CanarioError(`la ficha del ICBF (${url}) ya no trae enlace de descarga ni texto`)
    return { titulo, url, ficha: [], texto: fallback }
  }

  const docUrl = exigirOrigen(icbf, new URL(descarga, url).toString()).toString()
  const path = (docUrl.split('?')[0] ?? '').toLowerCase()
  if (path.endsWith('.pdf')) {
    const p = await textoDePdfSectorial(icbf, docUrl)
    return {
      titulo,
      url,
      urlPdf: docUrl,
      ficha: [],
      texto: 'escaneo' in p ? '' : p.texto,
      ...('escaneo' in p ? { sinTexto: avisoEscaneo(docUrl) } : { ilegibles: p.ilegibles }),
    }
  }
  if (/\.docx?$/i.test(path)) {
    const w = await extraerTextoWord(icbf, docUrl)
    return {
      titulo,
      url,
      ficha: [`Archivo: ${docUrl}`],
      texto: 'sinTexto' in w ? '' : w.texto,
      ...('sinTexto' in w ? { sinTexto: `Archivo Word sin texto legible en ${docUrl}.` } : {}),
    }
  }
  throw new CanarioError(`formato de archivo inesperado en ICBF: ${docUrl}`)
}

export const ICBF: FuenteNorma = {
  ...deSectorial(icbf),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
