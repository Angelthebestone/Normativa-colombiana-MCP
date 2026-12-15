/** Lector de PDFs Liferay de la CNDJ (`/documents/d/...`, sin sufijo `.pdf` en la ruta). */
import { cndj } from '../sectorial/tabla/disciplinario.ts'
import { deSectorial } from './actos.ts'
import { lecturaPdf } from './lectura_pdf.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function leer(urlDocumento: string): Promise<Lectura> {
  const dominioPermitido = cndj.dominiosDocumento.find((d) => urlDocumento.startsWith(`${d}/`)) ?? cndj.dominioPermitido
  const origen = { nombre: cndj.nombre, dominioPermitido }
  return lecturaPdf(origen, { titulo: `Acto de la ${cndj.nombre}`, url: urlDocumento })
}

export const CNDJ: FuenteNorma = {
  ...deSectorial(cndj),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
