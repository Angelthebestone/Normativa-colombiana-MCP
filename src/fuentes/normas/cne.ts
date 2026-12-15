/** Lector de PDFs PhocaDownload del CNE (`?download=...`, sin sufijo `.pdf` en la ruta). */
import { cne } from '../sectorial/tabla/electoral.ts'
import { deSectorial } from './actos.ts'
import { lecturaPdf } from './lectura_pdf.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function leer(urlDocumento: string): Promise<Lectura> {
  return lecturaPdf(cne, { titulo: `Acto del ${cne.nombre}`, url: urlDocumento })
}

export const CNE: FuenteNorma = {
  ...deSectorial(cne),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
