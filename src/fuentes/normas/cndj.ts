/** Lector de PDFs Liferay de la CNDJ (`/documents/d/...`, sin sufijo `.pdf` en la ruta). */
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { cndj } from '../sectorial/tabla/disciplinario.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function leer(urlDocumento: string): Promise<Lectura> {
  const dominioPermitido = cndj.dominiosDocumento.find((d) => urlDocumento.startsWith(`${d}/`)) ?? cndj.dominioPermitido
  const origen = { nombre: cndj.nombre, dominioPermitido }
  const url = exigirOrigen(origen, urlDocumento).toString()
  const leido = await textoDePdfSectorial(origen, url)
  return {
    titulo: `Acto de la ${cndj.nombre}`,
    url,
    urlPdf: url,
    ficha: [],
    texto: 'escaneo' in leido ? '' : leido.texto,
    ...('escaneo' in leido ? { sinTexto: avisoEscaneo(url) } : { ilegibles: leido.ilegibles }),
  }
}

export const CNDJ: FuenteNorma = {
  ...deSectorial(cndj),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
