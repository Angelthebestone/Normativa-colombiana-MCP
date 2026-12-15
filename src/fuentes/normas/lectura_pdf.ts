import type { Origen } from '../sectorial/adaptador.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import type { Lectura } from './tipos.ts'

type OpcionesPdf = {
  readonly titulo: string
  readonly url: string
  readonly urlPdf?: string
  readonly ficha?: ReadonlyArray<string>
}

export async function lecturaPdf(origen: Origen, o: OpcionesPdf): Promise<Lectura> {
  const url = exigirOrigen(origen, o.url).toString()
  const urlPdf = exigirOrigen(origen, o.urlPdf ?? o.url).toString()
  const leido = await textoDePdfSectorial(origen, urlPdf)
  return {
    titulo: o.titulo,
    url,
    urlPdf,
    ficha: o.ficha ?? [],
    texto: 'escaneo' in leido ? '' : leido.texto,
    ...('escaneo' in leido ? { sinTexto: avisoEscaneo(urlPdf) } : { ilegibles: leido.ilegibles }),
  }
}
