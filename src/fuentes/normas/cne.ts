/** Lector de PDFs PhocaDownload del CNE (`?download=...`, sin sufijo `.pdf` en la ruta). */
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { cne } from '../sectorial/tabla/electoral.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function leer(urlDocumento: string): Promise<Lectura> {
  const url = exigirOrigen(cne, urlDocumento).toString()
  const leido = await textoDePdfSectorial(cne, url)
  return {
    titulo: `Acto del ${cne.nombre}`,
    url,
    urlPdf: url,
    ficha: [],
    texto: 'escaneo' in leido ? '' : leido.texto,
    ...('escaneo' in leido ? { sinTexto: avisoEscaneo(url) } : { ilegibles: leido.ilegibles }),
  }
}

export const CNE: FuenteNorma = {
  ...deSectorial(cne),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
