import { pedirJson } from '../../../nucleo/http/index.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { quitarStopwords } from '../../../nucleo/parse/stopwords.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'

const API = 'https://consultaprovidenciasbk.cortesuprema.gov.co/api'
const BUSQUEDA = 'query($q:SearchQuery!){getSearchResult(searchQuery:$q){numOfResults searchResults{title id onlinePath doctor fechaCreacion ano autoSentencia leyesOArticulos}}}'
const CONTENIDO = 'query($p:SearchPreviewDocument!){getContentSearch(previewDocument:$p){title id contentText}}'

export const SALAS = ['Tutelas', 'Civil', 'Laboral', 'Penal'] as const
export type Sala = (typeof SALAS)[number]

export type Providencia = Readonly<Record<'titulo' | 'clase' | 'magistrado' | 'fecha' | 'ruta', string>> & { readonly normasCitadas: ReadonlyArray<string> }

type Cruda = { title?: string; onlinePath?: string; doctor?: string; fechaCreacion?: string; autoSentencia?: string; leyesOArticulos?: string[] }

async function preguntar<T>(query: string, variables: object): Promise<T | undefined> {
  const { data, errors } = await pedirJson<{ data?: T; errors?: { message?: string }[] }>(API, { query, variables })
  if (errors?.length) throw new CanarioError(`el buscador de la Corte Suprema rechazó la consulta: ${errors[0]?.message}`)
  return data
}

/** Entradas por página del buscador. */
export const POR_PAGINA = 10

export type Filtros = { readonly palabras: string; readonly sala: Sala; readonly anio?: string; readonly magistrado?: string; readonly exacto: boolean; readonly pagina: number; readonly limite: number }

export type Resultado = { readonly total: number; readonly items: ReadonlyArray<Providencia>; readonly exacto: boolean; readonly distintas: number }

export async function buscar(f: Filtros): Promise<Resultado> {
  const { usadas } = quitarStopwords(f.palabras)
  exigir(usadas, 'El término solo contiene palabras vacías; indica una palabra distintiva.')
  const q = {
    // La frase exacta va entera: sin «sin» ni «de», «despido sin justa causa» pasaba de 20.233 a 46 (medido el 2026-12-26).
    query: f.exacto ? f.palabras : usadas,
    typeOfQuery: f.sala,
    roomTutelas: f.sala,
    start: (f.pagina - 1) * POR_PAGINA,
    isExact: f.exacto,
    magistrate: f.magistrado ?? '',
    year: f.anio ?? '',
    autoSentencia: '',
    order: '',
    addedQueries: [],
  }
  const r = (await preguntar<{ getSearchResult?: { numOfResults?: number; searchResults?: Cruda[] } }>(BUSQUEDA, { q }))?.getSearchResult
  if (!r) throw new CanarioError('la Corte Suprema devolvió una respuesta vacía (suele faltar la sala)')
  if (!Array.isArray(r.searchResults)) throw new CanarioError('la respuesta de la Corte Suprema no trae la lista de providencias')
  // El índice guarda una entrada por archivo: queda la que nombra más completo al ponente.
  const porTitulo = new Map<string, Providencia>()
  for (const p of r.searchResults) {
    const titulo = colapsarEspacios((p.title ?? '').replace(/\.(docx?|pdf|html?)$/i, '')).toUpperCase()
    const magistrado = (p.doctor ?? '').replace(/^Dr[a]?\.\s*/i, '')
    const previa = porTitulo.get(titulo)
    if (previa && magistrado.length <= previa.magistrado.length) continue
    porTitulo.set(titulo, { titulo, magistrado, clase: p.autoSentencia ?? '', fecha: (p.fechaCreacion ?? '').slice(0, 10), ruta: p.onlinePath ?? '', normasCitadas: p.leyesOArticulos ?? [] })
  }
  const distintas = [...porTitulo.values()]
  return { total: r.numOfResults ?? distintas.length, items: distintas.slice(0, f.limite), exacto: f.exacto, distintas: distintas.length }
}

// Los .doc antiguos traen los campos de número de página de Word y sus marcas sin convertir.
const sinCamposDeWord = (texto: string): string => texto.replace(/\uFFFD?\s*P(?:ÁGINA|AGE)\s+\\\*[^\uFFFD\n]*\uFFFD?\d*\uFFFD?/g, '').replace(/^[ \t]*PAGE[ \t]*\d*[ \t]*$/gm, '').replaceAll('\uFFFD', '').trim()

/** El texto de una providencia, o `undefined` si la sala no la tiene en esa ruta. */
export async function leer(ruta: string, sala: Sala): Promise<string | undefined> {
  const r = await preguntar<{ getContentSearch?: { id?: string; contentText?: string } }>(CONTENIDO, { p: { id: ruta, room: sala, text: '.' } })
  const d = r?.getContentSearch
  if (!d) throw new CanarioError('la respuesta de texto de la Corte Suprema no trae el documento')
  if (!d.id || d.id === '-1' || d.contentText === 'No se encontraron resultados') return undefined
  return sinCamposDeWord(textoDe(cargar((d.contentText ?? '').replace(/<\/?mark\b[^>]*>/gi, '')))) || undefined
}
