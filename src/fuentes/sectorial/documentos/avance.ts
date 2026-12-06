import { pedir } from '../../../nucleo/http/index.ts'
import { leerAvanceJuridico, traeCajas, type DocumentoAvance } from '../../../nucleo/parse/avance_juridico.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'

const PLAZO_MS = 90_000

// El fichero de datos de `docs/x.htm` es `docs/js/x.js` (medido el 2026-12-06 en DIAN, CREG y Supersalud).
const ficheroDeDatos = (url: string): string => url.replace(/\/([^/?#]+)\.html?(?:[?#].*)?$/i, '/js/$1.js')

/**
 * El documento de un normograma con sus notas, o null si la página no es de este visor. Pide un fichero más solo si la
 * página tiene cajas de notas.
 *
 * @example await leerDocumentoAvance('https://normograma.dian.gov.co/dian/compilacion/docs/decreto_1165_2019.htm', html)
 */
export async function leerDocumentoAvance(url: string, html: string): Promise<DocumentoAvance | null> {
  if (!traeCajas(html)) return leerAvanceJuridico(html, null)
  const datos = ficheroDeDatos(url)
  const r = await pedir(datos, PLAZO_MS)
  if (r.status !== 200) throw new CanarioError(`el fichero de notas ${datos} respondió ${r.status}; la página trae cajas de notas`)
  return leerAvanceJuridico(html, r.cuerpo)
}
