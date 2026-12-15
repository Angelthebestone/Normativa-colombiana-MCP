/** Lector directo de actos administrativos y sanciones desde el índice Elasticsearch de la SIC. */
import { pedir } from '../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../nucleo/norma/documento.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { jsonDe } from '../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import sicActos from '../sectorial/propios/sic_actos.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

type DocEs = {
  readonly found?: boolean
  readonly _source?: {
    readonly acto?: {
      readonly informacion_acto?: ReadonlyArray<{
        readonly tipo?: string
        readonly numero?: string
        readonly fecha?: string
        readonly dependencia?: string
        readonly ano_radicacion?: string
        readonly numero_radicacion?: string
      }>
      readonly contenido_archivo?: string
    }
  }
}

async function leer(urlDoc: string): Promise<Lectura> {
  const url = exigirOrigen(sicActos, urlDoc).toString()
  const r = await pedir(url, 30_000, 'application/json')
  if (r.status !== 200) throw new Error(`El buscador de actos de la SIC respondió ${r.status} al leer ${url}.`)
  const datos = jsonDe<DocEs>(r.cuerpo, 'documento de buscadoractos.sic.gov.co')
  const acto = datos._source?.acto
  const texto = acto?.contenido_archivo?.trim()
  if (!datos.found || !acto || !texto) {
    throw new CanarioError(`el documento de SIC Actos (${url}) ya no incluye acto.contenido_archivo`)
  }
  const info = acto.informacion_acto?.[0]
  const rotulo = info?.tipo === 'SE-SENTENCIA' ? 'Sentencia' : 'Resolución'
  const titulo = colapsarEspacios(`${rotulo} ${info?.numero ?? ''} ${info?.fecha ? `(${info.fecha})` : ''} — ${sicActos.nombre}`)
  const ficha = [
    info?.dependencia ? `Dependencia: ${info.dependencia}` : '',
    info?.ano_radicacion && info?.numero_radicacion ? `Radicación: ${info.ano_radicacion}-${info.numero_radicacion}` : '',
    info?.fecha ? `Fecha: ${info.fecha}` : '',
  ].filter(Boolean)
  return { titulo, url, ficha, texto: enBloquesDeLineas(texto.split(/\r?\n/)) }
}

export const SIC_ACTOS: FuenteNorma = {
  ...deSectorial(sicActos),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
