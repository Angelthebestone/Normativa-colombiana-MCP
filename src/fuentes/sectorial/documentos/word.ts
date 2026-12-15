import { decodificarEntidades } from '../../../nucleo/parse/texto.ts'
import { pedirBytes } from '../../../nucleo/http/index.ts'
import { exigirOrigen, type Origen } from '../adaptador.ts'
import { entradasZip, esZip, leerEntradaZip } from './zip.ts'

type TextoWord = { texto: string; url: string } | { sinTexto: true; url: string }

const esOle2 = (b: Uint8Array): boolean =>
  b.length >= 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0

async function documentoXml(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const entrada = entradasZip(bytes).get('word/document.xml')
    return entrada ? await leerEntradaZip(bytes, entrada) : null
  } catch {
    return null // ZIP roto o sin word/document.xml: no hay texto que extraer
  }
}


function xmlATexto(xml: string): string {
  const conSaltos = xml
    // Los códigos de campo (TOC, HYPERLINK…) duplican el resultado visible.
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/gi, ' ')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/>/gi, ' ')
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<[^<>]+>/g, '')
  return decodificarEntidades(conSaltos)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function extraerTextoWord(a: Origen, url: string): Promise<TextoWord> {
  exigirOrigen(a, url)

  const r = await pedirBytes(
    url,
    120_000,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,*/*',
  )
  if (r.status !== 200) throw new Error(`El documento Word respondió ${r.status}.`)
  const bytes = r.datos

  if (esZip(bytes)) {
    const xml = await documentoXml(bytes)
    if (!xml) return { sinTexto: true, url }
    const texto = xmlATexto(new TextDecoder('utf-8').decode(xml))
    if (!texto) return { sinTexto: true, url }
    return { texto, url }
  }
  if (esOle2(bytes)) return { sinTexto: true, url }
  throw new Error(`El documento en ${url} no es un .docx (ZIP) ni un .doc binario (OLE2): no se puede extraer su texto.`)
}
