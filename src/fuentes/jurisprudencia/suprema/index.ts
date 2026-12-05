// Dos trampas medidas: ruta inventada da 200 con mantenimiento, y sin typeOfQuery devuelve null.
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { quitarStopwords } from '../../../nucleo/parse/stopwords.ts'
import { pedirJson } from '../../../nucleo/http/index.ts'

const API = 'https://consultaprovidenciasbk.cortesuprema.gov.co/api'

export const SALAS = ['Tutelas', 'Civil', 'Laboral', 'Penal'] as const
export type Sala = (typeof SALAS)[number]

export type Providencia = {
  titulo: string
  sala: string
  clase: string
  magistrado: string
  fecha: string
  anio: number
  ruta: string
  normasCitadas: string[]
}

const CONSULTA =
  'query($q:SearchQuery!){getSearchResult(searchQuery:$q){numOfResults searchResults{' +
  'title id onlinePath doctor fechaCreacion ano autoSentencia leyesOArticulos}}}'

type Cruda = {
  title?: string
  onlinePath?: string
  doctor?: string
  fechaCreacion?: string
  ano?: number
  autoSentencia?: string
  leyesOArticulos?: string[]
}

const numeroProvidencia = (titulo: string): string =>
  titulo
    .replace(/\.(docx?|pdf|html?)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

function deduplicar(items: Providencia[]): Providencia[] {
  const porNumero = new Map<string, Providencia>()
  for (const p of items) {
    const clave = numeroProvidencia(p.titulo)
    const previa = porNumero.get(clave)
    if (!previa || p.magistrado.length > previa.magistrado.length) {
      porNumero.set(clave, { ...p, titulo: clave })
    }
  }
  return [...porNumero.values()]
}

export async function buscar(opts: {
  texto: string
  sala?: Sala | undefined
  anio?: string | undefined
  magistrado?: string | undefined
  exacto?: boolean | undefined
  desde?: number | undefined
  limite?: number | undefined
}): Promise<{
  total: number
  items: Providencia[]
  exacto: boolean
  brutos: number
  distintas: number
  descartadas?: string[]
}> {
  // Sin quitar stopwords, "de" sola devuelve 69.454 providencias.
  const { usadas, descartadas } = quitarStopwords(opts.texto)
  if (!usadas) throw new Error('El término solo contiene palabras vacías; indica una palabra distintiva.')
  const texto = usadas.trim()
  const sala = opts.sala ?? 'Tutelas'

  const j = await pedirJson<{
    data?: { getSearchResult?: { numOfResults?: number; searchResults?: Cruda[] } | null }
    errors?: { message?: string }[]
  }>(API, {
    query: CONSULTA,
    variables: {
      q: {
        query: texto,
        // La sala viaja en los dos campos: así la pide su propio front.
        typeOfQuery: sala,
        roomTutelas: sala,
        start: Math.max(0, opts.desde ?? 0),
        isExact: opts.exacto ?? false,
        magistrate: opts.magistrado ?? '',
        year: opts.anio ?? '',
        autoSentencia: '',
        order: '',
        addedQueries: [],
      },
    },
  })

  if (j.errors?.length) throw new CanarioError(`el buscador de la Corte Suprema rechazó la consulta: ${j.errors[0]?.message}`)
  const r = j.data?.getSearchResult
  // `null` sin error es su forma de decir "faltan filtros"; no es "sin resultados".
  if (r === null || r === undefined) {
    throw new CanarioError('la Corte Suprema devolvió una respuesta vacía (suele faltar la sala)')
  }
  if (!Array.isArray(r.searchResults)) throw new CanarioError('la respuesta de la Corte Suprema no trae la lista de providencias')

  const distintas = deduplicar(
    r.searchResults.map((p) => ({
      titulo: p.title ?? '',
      sala,
      clase: p.autoSentencia ?? '',
      magistrado: (p.doctor ?? '').replace(/^Dr[a]?\.\s*/i, ''),
      fecha: (p.fechaCreacion ?? '').slice(0, 10),
      anio: p.ano ?? 0,
      ruta: p.onlinePath ?? '',
      normasCitadas: Array.isArray(p.leyesOArticulos) ? p.leyesOArticulos : [],
    })),
  )

  const limite = opts.limite ?? distintas.length
  return {
    total: typeof r.numOfResults === 'number' ? r.numOfResults : distintas.length,
    items: distintas.slice(0, Math.max(1, limite)),
    exacto: opts.exacto ?? false,
    brutos: r.searchResults.length,
    distintas: distintas.length,
    ...(descartadas.length ? { descartadas } : {}),
  }
}

const CONTENIDO =
  'query($p:SearchPreviewDocument!){getContentSearch(previewDocument:$p){title id contentText}}'

// Medido: con `.` getContentSearch devuelve todos los pasajes (659.513 chars HTML).
const TODO = '.'

export type TextoProvidencia = { texto: string; ruta: string }

export async function obtenerTexto(ruta: string, sala: Sala): Promise<TextoProvidencia | null> {
  const j = await pedirJson<{
    data?: { getContentSearch?: { title?: string; id?: string; contentText?: string } | null }
    errors?: { message?: string }[]
  }>(API, { query: CONTENIDO, variables: { p: { id: ruta, room: sala, text: TODO } } })

  if (j.errors?.length) throw new CanarioError(`la Corte Suprema rechazó la petición de texto: ${j.errors[0]?.message}`)
  const d = j.data?.getContentSearch
  if (!d) throw new CanarioError('la respuesta de texto de la Corte Suprema no trae el documento')
  // Su "no existe" es 200 con id "-1".
  if (!d.id || d.id === '-1' || d.contentText === 'No se encontraron resultados') return null

  // Quita <mark> de `text: "."` porque parte números ("46498") en varios tags.
  const html = (d.contentText ?? '').replace(/<\/?mark\b[^>]*>/gi, '')
  const texto = textoDe(cargar(`<body>${html}</body>`), 'body')
  if (!texto) return null
  // `title` no se devuelve: su backend guarda ahí basura ("sdñlfmñksdaf" en la SL3772-2018).
  return { texto, ruta }
}
