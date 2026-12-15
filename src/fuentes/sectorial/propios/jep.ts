/** Adaptador de Acuerdos del Órgano de Gobierno de la Jurisdicción Especial para la Paz (JEP, SharePoint OData). */
import { exigirAnio } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio, porTexto, todosLosCampos } from '../listado.ts'

const BASE = 'https://www.jep.gov.co'
const PORTAL = `${BASE}/`
const API = `${BASE}/_api/web/lists/GetByTitle(%27Organo%20de%20Gobierno%27)/items`
const TOPE_ODATA = 300

type SpItem = {
  readonly Id?: number
  readonly Title?: string
  readonly Resumen?: string
  readonly A_x00f1_o?: number
  readonly No?: string
  readonly Fecha_x0020_de_x0020_expedici_x00f3_n?: string
  readonly Vigente?: boolean
  readonly File?: { readonly ServerRelativeUrl?: string }
}

type SpRespuesta = { readonly d?: { readonly results?: ReadonlyArray<SpItem> } }

function marcaVigencia(vigente: boolean | undefined): string {
  if (vigente === true) return ' [Marca del portal: Vigente]'
  if (vigente === false) return ' [Marca del portal: No vigente]'
  return ''
}

function actoDe(item: SpItem): ActoSectorial | null {
  const ruta = item.File?.ServerRelativeUrl?.trim()
  if (!ruta || !/\.pdf$/i.test(ruta)) return null
  const titulo = colapsarEspacios(item.Title ?? '')
  const resumen = colapsarEspacios(item.Resumen ?? '')
  const anio = item.A_x00f1_o ? String(item.A_x00f1_o) : /\b((?:19|20)\d{2})\b/.exec(titulo)?.[1] ?? ''
  const numeroCrudo = item.No?.trim() || /\b(?:No\.?\s*)(\d+(?:-\d+)?)\b/i.exec(titulo)?.[1] || ''
  const fecha = item.Fecha_x0020_de_x0020_expedici_x00f3_n?.slice(0, 10) ?? anio
  const epigrafeBase = [titulo, resumen].filter(Boolean).join(' — ')
  if (!epigrafeBase) return null

  return {
    tipo: 'Acuerdo',
    numero: numeroCrudo ? normalizarNumero(numeroCrudo) : '',
    anio,
    fecha,
    epigrafe: `${epigrafeBase}${marcaVigencia(item.Vigente)}`,
    url: new URL(encodeURI(ruta), BASE).toString(),
  }
}

export default regulador({
  id: 'jep',
  nombre: 'Jurisdicción Especial para la Paz (JEP)',
  sector: 'derecho de la justicia transicional, acuerdos del Órgano de Gobierno y marco normativo de paz',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Acuerdo'],
  areas: ['Derecho de la Justicia Transicional'],
  cobertura:
    'Consulta los acuerdos del Órgano de Gobierno de la JEP publicados en su biblioteca oficial SharePoint en PDF, ' +
    'trasladando la marca «Vigente / No vigente» declarada por el portal.',
  limitaciones:
    'No consulta la relatoría jurisprudencial (SPA relatoria.jep.gov.co) ni el Normograma externo; sin año ni palabras ' +
    'consulta hasta el límite pedido de los acuerdos más recientes; con palabras revisa hasta los 300 más recientes y ' +
    'varios PDF son escaneados (se entregan como imágenes).',
  advertencia:
    'Cubre acuerdos del Órgano de Gobierno de la JEP (hasta el límite pedido sin año ni palabras; 300 con palabras); traslada la marca del portal sin afirmar vigencia propia.',
  canario: 'institucion="jep", anio="2024", palabras="territoriales", limite=3',
  async buscar(opts) {
    const top = opts.texto?.trim() ? TOPE_ODATA : Math.min(Math.max((opts.limite ?? 10) * 5, 50), TOPE_ODATA)
    const params = new URLSearchParams({
      $top: String(top),
      $select: 'Id,Title,Resumen,A_x00f1_o,No,Fecha_x0020_de_x0020_expedici_x00f3_n,Vigente,File/ServerRelativeUrl',
      $expand: 'File',
      $orderby: 'Id desc',
    })
    if (opts.anio) {
      exigirAnio(opts.anio)
      params.set('$filter', `A_x00f1_o eq ${Number(opts.anio)}`)
    }
    const url = `${API}?${params}`
    const r = await pedir(url, 30_000, 'application/json;odata=verbose')
    if (r.status !== 200) throw new Error(`El portal de la JEP respondió ${r.status}.`)

    const parsed = jsonDe<SpRespuesta>(r.cuerpo, 'la API SharePoint de la JEP')
    const raw = parsed.d?.results
    if (!Array.isArray(raw)) {
      throw new CanarioError('la API SharePoint de la JEP no trae el campo d.results')
    }
    const actos = raw.map(actoDe).filter((a): a is ActoSectorial => a !== null)
    if (raw.length > 0 && actos.length === 0) {
      throw new CanarioError('la API SharePoint de la JEP devolvió filas sin File.ServerRelativeUrl en PDF')
    }
    const filtrados = porAnio(porTexto(actos, opts.texto, todosLosCampos), opts.anio)
    const limite = opts.limite ?? 10
    return {
      items: filtrados.slice(0, limite),
      total: filtrados.length,
      url,
      ...(opts.anio ? {} : { nota: `Sin año se consultaron los ${raw.length} registros más recientes.` }),
    }
  },
})
