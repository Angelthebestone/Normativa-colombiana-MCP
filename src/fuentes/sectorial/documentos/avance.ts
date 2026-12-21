import { pedir } from '../../../nucleo/http/index.ts'
import { leerAvanceJuridico, traeCajas, type DocumentoAvance } from '../../../nucleo/parse/avance_juridico.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'

const PLAZO_MS = 90_000

const ficheroDeDatos = (url: string): string => url.replace(/\/([^/?#]+)\.html?(?:[?#].*)?$/i, '/js/$1.js')

export async function leerDocumentoAvance(url: string, html: string): Promise<DocumentoAvance | null> {
  if (!traeCajas(html)) return leerAvanceJuridico(html, null)
  const datos = ficheroDeDatos(url)
  const r = await pedir(datos, PLAZO_MS)
  if (r.status !== 200) throw new CanarioError(`el fichero de notas ${datos} respondió ${r.status}; la página trae cajas de notas`)
  return leerAvanceJuridico(html, r.cuerpo)
}
