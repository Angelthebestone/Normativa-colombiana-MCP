/** Adaptador de directivas, circulares y resoluciones de la Procuraduría General de la Nación (SharePoint OData). */
import { exigirAnio } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio, porTexto, todosLosCampos } from '../listado.ts'

const BASE = 'https://www.procuraduria.gov.co'
const PORTAL = `${BASE}/`
const API = `${BASE}/_api/web/lists/GetByTitle(%27Documents%27)/items`
const TOPE_ODATA = 300

type SpItem = {
  readonly Id?: number
  readonly Created?: string
  readonly File?: { readonly Name?: string; readonly ServerRelativeUrl?: string }
}

type SpRespuesta = { readonly d?: { readonly results?: ReadonlyArray<SpItem> } }

const FILTRO_TIPO: Record<string, string> = {
  directiva: "(substringof('DIRECTIVA',FileRef) or substringof('Directiva',FileRef))",
  circular: "(substringof('CIRCULAR',FileRef) or substringof('Circular',FileRef))",
  resolucion: "(substringof('RESOLUCION',FileRef) or substringof('Resolucion',FileRef))",
}

const TODOS_TIPOS = `(${Object.values(FILTRO_TIPO).join(' or ')})`

function filtroOData(anio?: string, tipo?: string): string {
  const clausulas = [TODOS_TIPOS]
  if (tipo) {
    const clave = sinTildes(tipo).trim().toLowerCase()
    const especifico = Object.entries(FILTRO_TIPO).find(([k]) => clave.startsWith(k))?.[1]
    if (especifico) clausulas[0] = especifico
  }
  if (anio) {
    exigirAnio(anio)
    clausulas.push(`substringof('${anio}',FileRef)`)
  }
  return clausulas.join(' and ')
}

const RE_ACTO_PGN = /^(directiva|circular|resoluci[oó]n)\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b/i

function tipoCanonico(crudo: string): string {
  const s = sinTildes(crudo).toLowerCase()
  if (s.startsWith('directiva')) return 'Directiva'
  if (s.startsWith('circular')) return 'Circular'
  return 'Resolución'
}

function actoDe(item: SpItem): ActoSectorial | null {
  const ruta = item.File?.ServerRelativeUrl?.trim()
  const nombre = item.File?.Name?.trim() ?? ''
  if (!ruta) return null
  if (!/\.pdf$/i.test(nombre) || !/^(directiva|circular|resoluci[oó]n)/i.test(nombre)) return null

  const titulo = colapsarEspacios(nombre.replace(/\.pdf$/i, '').replace(/_/g, ' '))
  const id = identidadDeTitulo(titulo)
  const m = RE_ACTO_PGN.exec(titulo)
  const tipo = m ? tipoCanonico(m[1]!) : (id?.tipo ?? 'Norma')
  const numero = id?.numero ?? m?.[2] ?? ''
  const anio = id?.anio ?? /\b((?:19|20)\d{2})\b/.exec(titulo)?.[1] ?? item.Created?.slice(0, 4) ?? ''
  return {
    tipo,
    numero,
    anio,
    fecha: item.Created?.slice(0, 10) ?? anio,
    epigrafe: titulo,
    url: new URL(encodeURI(ruta), BASE).toString(),
  }
}

export default regulador({
  id: 'procuraduria',
  nombre: 'Procuraduría General de la Nación',
  sector: 'derecho disciplinario, control preventivo, intervención judicial y función pública',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Directiva', 'Circular', 'Resolución'],
  areas: ['Derecho Disciplinario'],
  cobertura:
    'Consulta las directivas, circulares y resoluciones publicadas en el repositorio oficial Documents de la ' +
    'Procuraduría General de la Nación vía SharePoint OData.',
  limitaciones:
    'El portal de Relatoría de la PGN exige Google reCAPTCHA; este adaptador cubre los actos publicados en la ' +
    'biblioteca SharePoint (hasta el límite pedido sin palabras; hasta 300 registros recientes con palabras) y los PDF ' +
    'suelen ser escaneados (se devuelven como imágenes). No afirma estado de vigencia.',
  advertencia:
    'Cubre directivas, circulares y resoluciones del repositorio SharePoint de la PGN (PDF frecuentemente escaneados); no afirma vigencia.',
  canario: 'institucion="procuraduria", tipo="directiva", anio="2026", limite=3',
  async buscar(opts) {
    const filtro = filtroOData(opts.anio, opts.tipo)
    const top = opts.texto?.trim() ? TOPE_ODATA : Math.min(Math.max((opts.limite ?? 10) * 5, 50), TOPE_ODATA)
    const params = new URLSearchParams({
      $top: String(top),
      $select: 'Id,Created,File/Name,File/ServerRelativeUrl',
      $expand: 'File',
      $orderby: 'Id desc',
      $filter: filtro,
    })
    const url = `${API}?${params}`
    const r = await pedir(url, 30_000, 'application/json;odata=verbose')
    if (r.status !== 200) throw new Error(`El portal de la Procuraduría respondió ${r.status}.`)

    const parsed = jsonDe<SpRespuesta>(r.cuerpo, 'la API SharePoint de la Procuraduría')
    const raw = parsed.d?.results
    if (!Array.isArray(raw)) {
      throw new CanarioError('la API SharePoint de la Procuraduría no trae el campo d.results')
    }
    const actos = raw.map(actoDe).filter((a): a is ActoSectorial => a !== null)
    if (raw.length > 0 && actos.length === 0) {
      throw new CanarioError('la API SharePoint de la Procuraduría devolvió filas sin PDF de directiva, circular o resolución')
    }
    const filtrados = porAnio(porTexto(actos, opts.texto, todosLosCampos), opts.anio)
    const limite = opts.limite ?? 10
    return {
      items: filtrados.slice(0, limite),
      total: filtrados.length,
      url,
      ...(opts.anio ? {} : { nota: `Sin año se consultaron los ${raw.length} registros más recientes de Documents.` }),
    }
  },
})
