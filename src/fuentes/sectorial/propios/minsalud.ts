/** Adaptador de Normatividad_Nuevo del Ministerio de Salud y Protección Social (SharePoint OData). */
import { exigirAnio } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porTexto, todosLosCampos } from '../listado.ts'

const BASE = 'https://www.minsalud.gov.co'
const PORTAL = `${BASE}/Normativa/Paginas/actos-administrativos.aspx`
const API = `${BASE}/_api/web/lists/GetByTitle(%27Normatividad_Nuevo%27)/items`
const TOPE_ODATA = 300

type SpItem = {
  readonly Id?: number
  readonly Title?: string
  readonly Descripci_x00f3_n?: string
  readonly Tipo_x0020_de_x0020_Norma?: string
  readonly A_x00f1_o?: string
  readonly Publicaci_x00f3_n?: string
  readonly File?: { readonly ServerRelativeUrl?: string }
}

type SpRespuesta = { readonly d?: { readonly results?: ReadonlyArray<SpItem> } }

function actoDe(item: SpItem): ActoSectorial | null {
  const ruta = item.File?.ServerRelativeUrl?.trim()
  if (!ruta) return null
  const titulo = colapsarEspacios(item.Title ?? '')
  const descripcion = colapsarEspacios(item.Descripci_x00f3_n ?? '')
  const id = identidadDeTitulo(titulo)
  const tipo = item.Tipo_x0020_de_x0020_Norma?.trim() || id?.tipo || 'Norma'
  const anio = item.A_x00f1_o?.trim() || id?.anio || ''
  return {
    tipo,
    numero: id?.numero ?? '',
    anio,
    fecha: item.Publicaci_x00f3_n?.slice(0, 10) ?? anio,
    epigrafe: descripcion ? `${titulo} — ${descripcion}` : titulo,
    url: new URL(encodeURI(ruta), BASE).toString(),
  }
}

function filtroOData(anio?: string, tipo?: string): string {
  const clausulas: string[] = []
  if (anio) {
    exigirAnio(anio)
    clausulas.push(`A_x00f1_o eq '${anio}'`)
  }
  if (tipo) {
    const t = sinTildes(tipo).trim().toLowerCase()
    const mapa: Record<string, string> = {
      resolucion: 'Resolución',
      decreto: 'Decreto',
      circular: 'Circular',
      acuerdo: 'Acuerdo',
      concepto: 'Conceptos',
    }
    const valor = mapa[t]
    if (valor) clausulas.push(`Tipo_x0020_de_x0020_Norma eq '${valor}'`)
  }
  return clausulas.join(' and ')
}

export default regulador({
  id: 'minsalud',
  nombre: 'Ministerio de Salud y Protección Social',
  sector: 'salud pública, aseguramiento, prestación de servicios y bioderecho',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Decreto', 'Circular', 'Acuerdo', 'Concepto', 'Boletines Jurídicos'],
  areas: ['Derecho Médico y Sanitario', 'Bioderecho y Bioética'],
  cobertura:
    'Consulta la biblioteca pública Normatividad_Nuevo del Ministerio de Salud y Protección Social ' +
    '(resoluciones, decretos, circulares, acuerdos, conceptos y boletines jurídicos en PDF).',
  limitaciones:
    'Sin año consulta los 300 actos más recientes del repositorio; con año consulta hasta 300 actos de ese año ' +
    '(OData no permite buscar texto libre dentro de descripciones en servidor). Algunos PDF son escaneados y se ' +
    'entregan como imágenes; no publica estado de vigencia.',
  advertencia:
    'Sin año consulta solo los 300 actos más recientes de Normatividad_Nuevo de MinSalud; no afirma vigencia.',
  canario: 'institucion="minsalud", anio="2024", palabras="salud"',
  async buscar(opts) {
    const filtro = filtroOData(opts.anio, opts.tipo)
    const params = new URLSearchParams({
      $top: String(TOPE_ODATA),
      $select: 'Id,Title,Tipo_x0020_de_x0020_Norma,A_x00f1_o,Descripci_x00f3_n,Publicaci_x00f3_n,File/ServerRelativeUrl',
      $expand: 'File',
      $orderby: 'Id desc',
    })
    if (filtro) params.set('$filter', filtro)
    const url = `${API}?${params}`
    const r = await pedir(url, 30_000, 'application/json;odata=verbose')
    if (r.status !== 200) throw new Error(`El portal de MinSalud respondió ${r.status}.`)

    let parsed: SpRespuesta
    try {
      parsed = JSON.parse(r.cuerpo) as SpRespuesta
    } catch {
      throw new CanarioError('la API de Normatividad_Nuevo de MinSalud no devolvió JSON válido')
    }
    const raw = parsed.d?.results
    if (!Array.isArray(raw)) {
      throw new CanarioError('la API de Normatividad_Nuevo de MinSalud no trae el campo d.results')
    }

    const actos = raw.map(actoDe).filter((a): a is ActoSectorial => a !== null)
    if (raw.length > 0 && actos.length === 0) {
      throw new CanarioError('la API de Normatividad_Nuevo de MinSalud devolvió filas sin File.ServerRelativeUrl')
    }
    const filtrados = porTexto(actos, opts.texto, todosLosCampos)
    const limite = opts.limite ?? 10
    return {
      items: filtrados.slice(0, limite),
      total: filtrados.length,
      url,
      ...(opts.anio ? {} : { nota: `Sin año se consultaron los ${raw.length} actos más recientes.` }),
    }
  },
})
