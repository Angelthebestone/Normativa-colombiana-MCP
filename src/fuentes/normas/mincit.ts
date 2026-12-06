import { CanarioError } from '../../nucleo/parse/errores.ts'
import { pedir } from '../../nucleo/http/index.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import mincit from '../sectorial/propios/mincit.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

const NOMBRE = mincit.nombre

// Medido el 2026-12-06: cada /getattachment/<guid>/<nombre>.aspx responde 301 a /mincit_files/...pdf.
async function resolverPdf(url: string): Promise<string> {
  let actual = url
  for (let salto = 0; salto < 3; salto++) {
    if (/.pdf$/i.test(new URL(actual).pathname)) return actual
    const r = await pedir(actual, 60_000)
    if (r.status === 200) {
      if (/pdf/i.test(r.cabeceras['content-type'] ?? '')) return actual
      break
    }
    if (r.status < 300 || r.status >= 400) throw new Error(`El portal de MinCIT respondió ${r.status} al pedir ${actual}.`)
    const location = r.cabeceras['location']
    if (!location) throw new CanarioError(`el enlace de MinCIT (${actual}) redirige sin decir a dónde`)
    actual = exigirOrigen(mincit, new URL(location, actual).toString()).toString()
  }
  throw new CanarioError(`el enlace de MinCIT (${url}) no lleva a un PDF`)
}

async function leer(urlDocumento: string): Promise<Lectura> {
  const url = exigirOrigen(mincit, urlDocumento).toString()
  const pdf = await resolverPdf(url)
  const leido = await textoDePdfSectorial(mincit, pdf)
  return {
    titulo: `Acto del ${NOMBRE}`,
    url,
    urlPdf: pdf,
    texto: 'escaneo' in leido ? '' : leido.texto,
    ...('escaneo' in leido ? { sinTexto: avisoEscaneo(pdf) } : { ilegibles: leido.ilegibles }),
    ficha: [],
  }
}

const GENERICA = deSectorial(mincit)

export const MINCIT: FuenteNorma = {
  ...GENERICA,
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
