import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { paraComparar, textoONada } from '../../../nucleo/parse/texto.ts'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { recortar } from '../celdas.ts'
import { exigirSinFiltros } from '../filtros.ts'
import type { Campos, ConsultaDatos, FiltroDatos } from '../tipos.ts'

const API = 'https://microdatos.dane.gov.co/index.php/api/catalog'
const CATALOGO = 'https://microdatos.dane.gov.co/index.php/catalog'
// El número de catálogo: el portal no halla por «idno» los 31 de sus 587 estudios que lo llevan con tildes o espacios (medido el 2026-12-26).
const ID_DANE = /^\d{1,6}$/
const QUE = 'DANE Microdatos (NADA)'
const MAX_RESUMEN = 500
const MAX_CAMPO = 300

type FilaBusqueda = Campos<'id' | 'title' | 'authoring_entity' | 'repo_title' | 'year_start' | 'year_end' | 'changed' | 'url'>
type RespuestaBusqueda = { readonly result?: Campos<'rows' | 'found'> }
type StudyInfo = Campos<'abstract' | 'geog_coverage' | 'geog_unit' | 'analysis_unit' | 'universe' | 'data_kind'>
type Dataset = Campos<'id' | 'title' | 'authoring_entity' | 'year_start' | 'year_end' | 'varcount' | 'data_access_type' | 'changed'> & {
  readonly metadata?: { readonly study_desc?: { readonly study_info?: StudyInfo; readonly data_access?: { readonly dataset_use?: Campos<'conditions'> } } }
}
type RespuestaDetalle = Campos<'status'> & { readonly dataset?: Dataset }

// «0» es como NADA dice que no registra el año.
const anio = (v: unknown): string | undefined => (textoONada(v) === '0' ? undefined : textoONada(v))
// Comas y puntos sueltos al final («…Sectoriales,», «Construcción.»); el de «D.C.» se queda.
const sinCola = (s: string | undefined): string | undefined => s?.replace(/(?<![A-Z])\.$|[\s,;]+$/, '')
// El portal repite la etiqueta como encabezado: «COBERTURA GEOGRÁFICA El censo…».
const sinEncabezado = (etiqueta: string, v: unknown): string | undefined => {
  const t = textoONada(v)
  return t && paraComparar(t).startsWith(`${paraComparar(etiqueta)} `) ? t.slice(etiqueta.length).trim() : t
}
const periodo = (inicio: unknown, fin: unknown): string | undefined => {
  const [a, b] = [anio(inicio), anio(fin)]
  return a && b && a !== b ? `${a}–${b}` : (a ?? b)
}
const urlCatalogo = (id: unknown): string => `${CATALOGO}/${encodeURIComponent(textoONada(id) ?? '')}`
const enlaceSeguro = (url: unknown, id: unknown): string => {
  const u = textoONada(url)
  return u?.startsWith('https://microdatos.dane.gov.co/') ? u : urlCatalogo(id)
}

function registroBusqueda(f: FilaBusqueda): Registro {
  const id = textoONada(f.id)
  const titulo = textoONada(f.title)
  if (!id || !titulo) throw new CanarioError(`${QUE}: una fila de búsqueda llegó sin "id" o "title"`)
  const datos: Dato[] = [
    ['Entidad', sinCola(textoONada(f.authoring_entity))],
    ['Colección', sinCola(textoONada(f.repo_title))],
    ['Período', periodo(f.year_start, f.year_end)],
    ['Actualización', textoONada(f.changed)?.slice(0, 10)],
  ]
  return { id, titulo, datos, enlace: enlaceSeguro(f.url, id) }
}

async function buscar(filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const consulta = [filtro.palabras, filtro.tema].filter((v): v is string => Boolean(v?.trim())).join(' ')
  const page = Math.floor(tramo.desde / tramo.cuantos) + 1
  const params = new URLSearchParams({ ps: String(tramo.cuantos), page: String(page) })
  if (consulta) params.set('sk', consulta)
  const r = await pedir(`${API}/search?${params.toString()}`, { accept: 'application/json', plazo: 30_000 })
  const data = jsonDe<RespuestaBusqueda>(cuerpoOk(r, QUE), QUE)
  const rows = data.result?.rows
  const found = Number(data.result?.found)
  if (!Array.isArray(rows) || !Number.isFinite(found)) throw new CanarioError(`${QUE}: la búsqueda ya no trae "result.rows" y "result.found"`)
  const registros = (rows as ReadonlyArray<FilaBusqueda>).map(registroBusqueda)
  const sinTema = filtro.tema ? 'No hay temas en este catálogo: «tema» se buscó como palabras. ' : ''
  const soloFichas = registros.length ? 'Solo fichas de catálogo, sin filas consultables.' : ''
  return { registros, hayMas: tramo.desde + registros.length < found, nota: `${sinTema}${soloFichas}`.trim() || undefined }
}

const ACCESO: Readonly<Record<string, string>> = {
  direct: 'descarga directa', public: 'uso público con registro', licensed: 'con licencia', remote: 'en otro repositorio', enclave: 'en sala de procesamiento', open: 'abierto', data_na: 'microdatos no disponibles',
}

// Lista blanca estricta: descarta doc_desc.producers y contactos que contienen nombres y correos.
function datosDetalle(ds: Dataset): ReadonlyArray<Dato> {
  const info = ds.metadata?.study_desc?.study_info
  const acceso = textoONada(ds.data_access_type)
  const de = (etiqueta: string, v: unknown, tope = MAX_CAMPO): Dato => [etiqueta, recortar(sinEncabezado(etiqueta, v), tope)]
  return [
    ['Entidad / productor', sinCola(textoONada(ds.authoring_entity))],
    ['Período', periodo(ds.year_start, ds.year_end)],
    ['Variables declaradas', textoONada(ds.varcount)],
    ['Acceso a microdatos', acceso && (ACCESO[acceso] ?? acceso)],
    de('Cobertura geográfica', info?.geog_coverage, MAX_RESUMEN),
    de('Unidad geográfica', info?.geog_unit),
    de('Unidad de análisis', info?.analysis_unit),
    de('Universo', info?.universe),
    ['Tipo de dato', textoONada(info?.data_kind)?.replace(/\s*\([a-z]{2,4}\)$/, '')],
    de('Resumen', info?.abstract, MAX_RESUMEN),
    de('Condiciones de acceso', ds.metadata?.study_desc?.data_access?.dataset_use?.conditions),
    ['Actualización', textoONada(ds.changed)?.slice(0, 10)],
  ]
}

function leerDetalle(ds: Dataset): Registro {
  const id = textoONada(ds.id)
  const titulo = textoONada(ds.title)
  if (!id || !titulo) throw new CanarioError(`${QUE}: el detalle del estudio ya no trae "id" o "title"`)
  return { id, titulo, datos: datosDetalle(ds), enlace: urlCatalogo(ds.id) }
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  exigirSinFiltros(extra, (puestos) => `El catálogo NADA del DANE solo publica la ficha de cada operación estadística y no filas consultables: no admite ${puestos}. Quita esos filtros para leer la ficha y su enlace oficial. No se consultó ningún portal.`)
  const r = await pedir(`${API}/${id}?id_format=id`, { accept: 'application/json', plazo: 30_000 })
  if (r.status === 404 || (r.status === 400 && r.cuerpo.includes('NOT_FOUND'))) return undefined
  const data = jsonDe<RespuestaDetalle>(cuerpoOk(r, QUE), QUE)
  if (data.status !== 'success' || !data.dataset || typeof data.dataset !== 'object') {
    throw new CanarioError(`${QUE}: el detalle ya no trae status="success" y "dataset"`)
  }
  return leerDetalle(data.dataset)
}

export const DANE: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'dane',
    dominio: 'datos',
    nombre: 'DANE — Archivo Nacional de Datos (NADA)',
    portal: CATALOGO,
    cobertura: 'Fichas de 587 operaciones estadísticas del DANE y del Sistema Estadístico Nacional (medido el 2026-12-25).',
    limitaciones: 'Sin filas ni microdatos (se descargan en el enlace oficial) y sin filtros «desde», «hasta» ni «territorio».',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '669',
  esId: (id) => ID_DANE.test(id),
  buscar,
  leer,
}
