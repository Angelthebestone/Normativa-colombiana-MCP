import { fechaBogota } from '../../nucleo/fecha.ts'
import { type Origen, pedir } from '../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { paraComparar } from '../../nucleo/parse/texto.ts'
import { type Documento, type FiltroDeProyectos, type Hallados, type ProyectoDeNorma, sinCeros } from './tipos.ts'

const BASE = 'https://www.sucop.gov.co'
export const ORIGEN_SUCOP: Origen = { nombre: 'SUCOP', dominios: [BASE] }
const LISTA = `${BASE}/formulacion_/_api/web/lists/getbytitle('Procesos SUCOP')`
// La lista guarda entidad y tipo como códigos; sus nombres están en la tabla de términos del sitio raíz (medido el 2026-12-29).
const TERMINOS = `${BASE}/_api/web/lists/getbytitle('TaxonomyHiddenList')/items?$select=Id,Term&$top=5000`
// Sin «$select» el portal responde 500 por el umbral de columnas de búsqueda.
const CAMPOS = 'Id,Title,nombreProyecto,estadoView,FechaInicioComentarios,FechaFinComentarios,Entidad,TipoNormativa,MostrarLink'
const FILAS = 5000

// Lista blanca: en la carpeta hay comentarios y suscripciones de ciudadanos que nunca se leen ni se nombran.
const BORRADOR_VERSION = /^pdf_v(\d+)\.pdf$/i
const BORRADOR_CONSULTA = /^Documento de consulta - [0-9a-f]+\.pdf$/i
// Nombre estable del borrador antiguo, medido el 2026-12-29 en 12 procesos de 2021-2022.
const BORRADOR_ANTIGUO = /^pdf\.pdf$/i
const MEMORIA = /^Memoria justificativa del proyecto PN-\d{4}-\d+\.pdf$/i
// El mismo recorte se pide al portal para que los demás nombres ni siquiera lleguen.
const SOLO_PERMITIDOS = "startswith(Name,'pdf_v') or startswith(Name,'Documento de consulta') or startswith(Name,'Memoria justificativa') or Name eq 'pdf.pdf'"

type Fila = {
  readonly Id?: number
  readonly Title?: string | null
  readonly nombreProyecto?: string | null
  readonly estadoView?: string | null
  readonly FechaInicioComentarios?: string | null
  readonly FechaFinComentarios?: string | null
  readonly Entidad?: { readonly Label?: string } | null
  readonly TipoNormativa?: { readonly Label?: string } | null
  readonly MostrarLink?: { readonly Url?: string } | null
}

async function pedirDeSharePoint(url: string): Promise<{ readonly status: number; readonly d: unknown }> {
  const r = await pedir(encodeURI(url), { plazo: 60_000, accept: 'application/json;odata=verbose' })
  if (r.status === 404) return { status: 404, d: undefined }
  if (r.status !== 200) throw new Error(`SUCOP respondió HTTP ${r.status}: no es un vacío.`)
  try {
    const json: unknown = JSON.parse(r.cuerpo)
    if (json && typeof json === 'object' && 'd' in json) return { status: 200, d: json.d }
  } catch {
    throw new CanarioError('SUCOP no devolvió JSON')
  }
  throw new CanarioError('la respuesta de SUCOP ya no trae el campo «d»')
}

async function filasDe<F>(url: string): Promise<{ readonly filas: ReadonlyArray<F>; readonly hayMas: boolean }> {
  const { d } = await pedirDeSharePoint(url)
  if (d && typeof d === 'object' && 'results' in d && Array.isArray(d.results)) return { filas: d.results, hayMas: '__next' in d }
  throw new CanarioError('la lista de SUCOP ya no trae results')
}

async function terminos(): Promise<ReadonlyMap<string, string>> {
  const { filas } = await filasDe<{ readonly Id?: number; readonly Term?: string }>(TERMINOS)
  const mapa = new Map(filas.flatMap((f) => (f.Id && f.Term ? [[String(f.Id), f.Term] as const] : [])))
  if (!mapa.size) throw new CanarioError('la tabla de términos de SUCOP llegó sin nombres')
  return mapa
}

const diaDe = (iso: string | null | undefined): string => (iso ? fechaBogota(new Date(iso)) : '')

const CLASES: ReadonlyMap<string, ProyectoDeNorma['clase']> = new Map([['resolucion', 'resolucion'], ['decreto', 'decreto']])

/** Un proceso de decreto o resolución; los demás (agendas, circulares…) no son proyectos de esta herramienta. */
function proyectoDe(f: Fila, nombres: ReadonlyMap<string, string>): ProyectoDeNorma | undefined {
  const codigoTipo = f.TipoNormativa?.Label
  if (!codigoTipo) return undefined
  const tipo = nombres.get(codigoTipo)
  if (!tipo) throw new CanarioError(`SUCOP usa el tipo de documento ${codigoTipo}, que no está en su tabla de términos`)
  const clase = CLASES.get(paraComparar(tipo))
  if (!clase) return undefined
  const { Id, Title, nombreProyecto } = f
  if (!Id || !Title || !nombreProyecto) throw new CanarioError('las filas de SUCOP ya no traen Id, Title y nombreProyecto')
  return {
    clase,
    fuente: 'sucop',
    id: String(Id),
    // Algunos procesos publican por título un sello numérico («Norma 1761765578626»), no su consecutivo PN.
    codigo: /^PN-/i.test(Title) ? Title : `sin consecutivo PN (id SUCOP ${Id})`,
    titulo: nombreProyecto.trim(),
    entidad: nombres.get(f.Entidad?.Label ?? '') ?? '',
    estadoPublicado: f.estadoView?.trim() ?? '',
    apertura: diaDe(f.FechaInicioComentarios),
    cierre: diaDe(f.FechaFinComentarios),
    url: f.MostrarLink?.Url ?? `${BASE}/formulacion_/`,
    documentos: [],
  }
}

const filtroDeLista = (anio: string | undefined): string =>
  anio ? `FechaCierreConsulta ge datetime'${anio}-01-01T00:00:00Z' and FechaCierreConsulta lt datetime'${Number(anio) + 1}-01-01T00:00:00Z'` : "estadoView eq 'En consulta pública'"

const contiene = (texto: string, palabras: string): boolean => paraComparar(palabras).split(/\s+/).every((p) => paraComparar(texto).includes(p))

/** En qué no coincide un proceso con lo pedido; el año vale si es el del cierre o el de su consecutivo PN. */
function diferencias(p: ProyectoDeNorma, { clase, anio, palabras, entidad }: FiltroDeProyectos): ReadonlyArray<string> {
  const anios = [p.cierre.slice(0, 4), /^PN-(\d{4})/i.exec(p.codigo)?.[1]]
  return [
    clase && p.clase !== clase && `es de ${p.clase === 'resolucion' ? 'resolución' : p.clase}`,
    entidad && !contiene(p.entidad, entidad) && `es de la entidad «${p.entidad || 'no consta'}»`,
    anio && !anios.includes(anio) && `el cierre de su consulta es ${p.cierre || '(no consta)'}`,
    palabras && !contiene(`${p.titulo} ${p.codigo}`, palabras) && 'su título no trae esas palabras',
  ].filter((x): x is string => Boolean(x))
}

async function porNumero(filtro: FiltroDeProyectos): Promise<Hallados> {
  try {
    const p = await leerProceso(sinCeros(filtro.numero ?? ''))
    const no = diferencias(p, filtro)
    return no.length ? { proyectos: [], nota: `El número ${p.id} existe, pero ${no.join(', ')}. Para verlo, pídelo solo con numero o con ref="proyecto:sucop:${p.id}".` } : { proyectos: [p] }
  } catch (e) {
    if (e instanceof ArgumentoInvalidoError) return { proyectos: [] }
    throw e
  }
}

/** Los procesos en consulta (o los que cerraron en `anio`); texto y entidad se filtran en local. */
export async function buscarEnSucop(filtro: FiltroDeProyectos): Promise<Hallados> {
  const { clase, numero, anio, palabras, entidad } = filtro
  if (numero) return porNumero(filtro)
  const [lista, nombres] = await Promise.all([filasDe<Fila>(`${LISTA}/items?$select=${CAMPOS}&$filter=${filtroDeLista(anio)}&$orderby=Id desc&$top=${FILAS}`), terminos()])
  const proyectos = lista.filas
    .flatMap((f) => proyectoDe(f, nombres) ?? [])
    .filter((p) => (!clase || p.clase === clase) && (!entidad || contiene(p.entidad, entidad)) && (!palabras || contiene(`${p.titulo} ${p.codigo}`, palabras)))
  const notas = [anio ? `SUCOP se miró por año de cierre de la consulta (${anio}).` : 'SUCOP se miró solo entre las consultas abiertas; con anio se ven las que cerraron ese año.']
  if (lista.hayMas) notas.push(`Hay más de ${FILAS} procesos y solo se miraron los ${FILAS} más recientes.`)
  return { proyectos, nota: notas.join(' ') }
}

const sinProceso = (id: string): ArgumentoInvalidoError => new ArgumentoInvalidoError(`SUCOP no tiene un proyecto de decreto o resolución con el número ${id}.`)

async function leerProceso(id: string): Promise<ProyectoDeNorma> {
  const [{ status, d }, nombres] = await Promise.all([pedirDeSharePoint(`${LISTA}/items(${id})?$select=${CAMPOS}`), terminos()])
  if (status === 404 || !d || typeof d !== 'object') throw sinProceso(id)
  const proyecto = proyectoDe(d, nombres)
  if (!proyecto) throw sinProceso(id)
  return proyecto
}

type Fichero = { readonly Name?: string; readonly ServerRelativeUrl?: string }

const versionDe = (nombre: string): number => Number(BORRADOR_VERSION.exec(nombre)?.[1] ?? -1)

/** Borrador (la versión más alta, o el documento de consulta) y memoria justificativa; nada más. */
function documentosPermitidos(ficheros: ReadonlyArray<Fichero>): ReadonlyArray<Documento> {
  const conNombre = ficheros.flatMap((f) => (f.Name && f.ServerRelativeUrl ? [{ nombre: f.Name, url: new URL(f.ServerRelativeUrl, BASE).toString() }] : []))
  const versiones = conNombre.filter((f) => BORRADOR_VERSION.test(f.nombre)).sort((a, b) => versionDe(b.nombre) - versionDe(a.nombre))
  const borrador = versiones[0] ?? conNombre.find((f) => BORRADOR_CONSULTA.test(f.nombre)) ?? conNombre.find((f) => BORRADOR_ANTIGUO.test(f.nombre))
  const memoria = conNombre.find((f) => MEMORIA.test(f.nombre))
  return [...(borrador ? [{ etapa: 'Borrador del proyecto', url: borrador.url }] : []), ...(memoria ? [{ etapa: 'Memoria justificativa', url: memoria.url }] : [])]
}

/** El proceso con su borrador y su memoria. */
export async function leerDeSucop(id: string): Promise<ProyectoDeNorma> {
  const proyecto = await leerProceso(id)
  const { filas } = await filasDe<Fichero>(`${LISTA}/items(${id})/Folder/Files?$select=Name,ServerRelativeUrl&$filter=${SOLO_PERMITIDOS}`)
  return { ...proyecto, documentos: documentosPermitidos(filas) }
}
