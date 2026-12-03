/**
 * Corte Suprema: backend GraphQL aparte (`consultaprovidenciasbk`), con introspección abierta, así que el esquema
 * es verificado. Dos trampas medidas: una ruta inventada responde 200 con página de mantenimiento (el canario
 * valida la forma del JSON, no el código) y sin `typeOfQuery` la consulta devuelve `null` sin error.
 */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { quitarStopwords } from '../gestor/index.ts'
import { pedirJson } from '../../nucleo/http.ts'

const API = 'https://consultaprovidenciasbk.cortesuprema.gov.co/api'

/** Salas que expone el buscador; sin una de estas la consulta devuelve null. */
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

/** "STP9317-2025.docx" y "STP9317-2025.pdf" son el mismo fallo en dos formatos. */
const numeroProvidencia = (titulo: string): string =>
  titulo
    .replace(/\.(docx?|pdf|html?)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

/**
 * El índice tiene una entrada por ARCHIVO (el mismo auto en .docx y .pdf, el ponente escrito de dos formas). Se
 * queda la variante con el nombre más completo, que es la que sirve para citar.
 */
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
}): Promise<{ total: number; items: Providencia[]; exacto: boolean; brutos: number; descartadas?: string[] }> {
  // Busca sobre texto completo sin descartar palabras vacías: "de" sola devuelve 69.454
  // providencias. Un término que queda vacío no se consulta.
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

  const items = deduplicar(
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

  const limite = opts.limite ?? items.length
  return {
    total: typeof r.numOfResults === 'number' ? r.numOfResults : items.length,
    items: items.slice(0, Math.max(1, limite)),
    exacto: opts.exacto ?? false,
    // Entradas de la página antes de deduplicar: una página de diez puede quedar en dos,
    // y "quedan N resultados" prometería documentos que no existen.
    brutos: r.searchResults.length,
    // Se declara lo descartado: se pidió "despido sin justa causa" y se buscó "despido justa causa".
    ...(descartadas.length ? { descartadas } : {}),
  }
}

const CONTENIDO =
  'query($p:SearchPreviewDocument!){getContentSearch(previewDocument:$p){title id contentText}}'

/**
 * `getContentSearch` devuelve los pasajes que casan con `text`, no el documento: con `.` llegan todos (medido:
 * 659.513 caracteres de HTML, 47.104 de texto). Techo: una providencia sin un solo punto volvería corta.
 */
const TODO = '.'

export type TextoProvidencia = { texto: string; ruta: string }

/** `null` cuando el backend no la encuentra: una ruta caducada es respuesta sobre el documento. */
export async function obtenerTexto(ruta: string, sala: Sala): Promise<TextoProvidencia | null> {
  const j = await pedirJson<{
    data?: { getContentSearch?: { title?: string; id?: string; contentText?: string } | null }
    errors?: { message?: string }[]
  }>(API, { query: CONTENIDO, variables: { p: { id: ruta, room: sala, text: TODO } } })

  if (j.errors?.length) throw new CanarioError(`la Corte Suprema rechazó la petición de texto: ${j.errors[0]?.message}`)
  const d = j.data?.getContentSearch
  if (!d) throw new CanarioError('la respuesta de texto de la Corte Suprema no trae el documento')
  // Su "no existe" es 200 con id "-1" y los campos rellenos con el mismo rótulo; tratarlo
  // como texto lo devolvería como si fuera la providencia.
  if (!d.id || d.id === '-1' || d.contentText === 'No se encontraron resultados') return null

  // Resalta en <mark> lo que casa con `text`, y con `.` casa todo: "46498" viaja partido en cinco <mark> y
  // deja de existir como cadena. Quitar el resaltado no pierde nada: con este `text` no señala nada.
  const html = (d.contentText ?? '').replace(/<\/?mark\b[^>]*>/gi, '')
  // Sin <body> el selector de textoDe no encuentra nada y devuelve "".
  const texto = textoDe(cargar(`<body>${html}</body>`), 'body')
  if (!texto) return null
  // `title` no se devuelve: su backend guarda ahí basura ("sdñlfmñksdaf" en la SL3772-2018).
  return { texto, ruta }
}
