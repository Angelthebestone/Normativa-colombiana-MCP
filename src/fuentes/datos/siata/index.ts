import { z } from 'zod'
import { paginaDe, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, jsonDe } from '../../../nucleo/parse/json.ts'
import { paraComparar, textoONada } from '../../../nucleo/parse/texto.ts'
import { escribirFilas, ventanaDe } from '../celdas.ts'
import { exigirNombreDeTerritorio } from '../filtros.ts'
import { casaCon } from '../palabras.ts'
import { esPersonal, notaDeOmitidas } from '../personales.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'

const PORTAL = 'https://geoportal.siata.gov.co'
const API = `${PORTAL}/fastgeoapi/geodata`
const QUE = 'SIATA (Valle de Aburrá)'
const JSON_ACEPTADO = { accept: 'application/json', plazo: 30_000 }
const ID_SIATA = /^\d{1,3}\/[A-Za-z0-9_.-]{1,60}$/
const VISUALES = new Set(['color', 'color_icono', 'icono', 'figura_24h', 'figura_48h', 'figura_72h'])
const COLUMNAS_TERRITORIO = ['municipio', 'ubicacion', 'nombremunicipio']

const CAPA = z.object({
  variable: z.string(),
  path: z.string(),
  is_active: z.boolean(),
  description: z.string().nullish(),
  team_id: z.number(),
})
type Capa = z.output<typeof CAPA>
const EQUIPO = z.object({ id_team: z.number(), name: z.string() })

const esTabular = (c: Capa): boolean => c.is_active && /\.(geo)?json$/i.test(c.path) && c.variable !== 'test'
const idDe = (c: Capa): string => `${c.team_id}/${c.variable}`
const enlaceDe = (c: Capa): string => `${API}/geodataJson/${c.team_id}/${encodeURIComponent(c.variable)}`

async function catalogo(): Promise<{ readonly capas: ReadonlyArray<Capa>; readonly equipos: ReadonlyMap<number, string> }> {
  const [rc, rt] = await Promise.all([pedir(`${API}/geodataJson/`, JSON_ACEPTADO), pedir(`${API}/teams/`, JSON_ACEPTADO)])
  const capas = jsonConForma(z.array(CAPA), cuerpoOk(rc, QUE, 'listar las capas'), QUE).filter(esTabular)
  if (!capas.length) throw new CanarioError(`${QUE}: el catálogo de capas llegó vacío`)
  const equipos = new Map(jsonConForma(z.array(EQUIPO), cuerpoOk(rt, QUE, 'listar los equipos'), QUE).map((e) => [e.id_team, e.name]))
  return { capas, equipos }
}

function registroDeCapa(c: Capa, equipos: ReadonlyMap<number, string>): Registro {
  const equipo = equipos.get(c.team_id)?.replaceAll('_', ' ')
  return {
    id: idDe(c),
    titulo: textoONada(c.description) ?? c.variable,
    datos: [
      ['Equipo', equipo],
      ['Variable', c.variable],
      ['Archivo', c.path],
    ],
    enlace: enlaceDe(c),
  }
}

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const { capas, equipos } = await catalogo()
  const casa = casaCon(filtro)
  const halladas = capas.filter((c) => casa(`${c.variable} ${c.description ?? ''} ${c.path} ${(equipos.get(c.team_id) ?? '').replaceAll('_', ' ')}`))
  return paginaDe(halladas.slice(desde), cuantos, (c) => registroDeCapa(c, equipos), 'SIATA publica lecturas actuales del Valle de Aburrá (sin filtro histórico por fechas).')
}

function filasDeCapa(crudo: unknown, que: string): ReadonlyArray<Readonly<Record<string, unknown>>> {
  if (Array.isArray(crudo)) {
    const objetos = crudo.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x))
    if (objetos.length || !crudo.length) return objetos
    throw new CanarioError(`${que}: el listado no contiene objetos tabulares`)
  }
  if (typeof crudo === 'object' && crudo !== null && 'type' in crudo && crudo.type === 'FeatureCollection' && 'features' in crudo && Array.isArray(crudo.features)) {
    return crudo.features.flatMap((f) => {
      const props = typeof f === 'object' && f !== null && 'properties' in f ? f.properties : undefined
      return typeof props === 'object' && props !== null && !Array.isArray(props) ? [props as Record<string, unknown>] : []
    })
  }
  throw new CanarioError(`${que}: la capa no llegó como GeoJSON FeatureCollection ni como lista de objetos`)
}

function aplicarTerritorio(filas: ReadonlyArray<Readonly<Record<string, unknown>>>, columnas: ReadonlyArray<string>, territorio: string | undefined): { readonly filtradas: ReadonlyArray<Readonly<Record<string, unknown>>>; readonly nota?: string } {
  const pedido = territorio?.trim()
  if (!pedido) return { filtradas: filas }
  exigirNombreDeTerritorio(pedido, 'El SIATA')
  const col = columnas.find((c) => COLUMNAS_TERRITORIO.includes(c.toLowerCase()))
  if (!col) {
    throw new ArgumentoInvalidoError(`Esta capa del SIATA no publica columna de municipio o ubicación para filtrar «${pedido}». Columnas disponibles: ${columnas.join(', ')}.`)
  }
  const buscado = paraComparar(pedido)
  return {
    filtradas: filas.filter((f) => paraComparar(String(f[col] ?? '')).includes(buscado)),
    nota: `Filtrado aproximado por texto «${pedido}» en la columna ${col}.`,
  }
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  if (extra.palabras) throw new ArgumentoInvalidoError('SIATA no admite «palabras» junto con ref: busca la capa por palabras sin ref y filtra sus filas con territorio.')
  if (extra.desde || extra.hasta) {
    throw new ArgumentoInvalidoError('SIATA publica las lecturas más recientes de cada red, sin filtro histórico por «desde» ni «hasta». Quita las fechas para ver la foto actual.')
  }
  const { capas, equipos } = await catalogo()
  const capa = capas.find((c) => idDe(c) === id)
  if (!capa) return undefined
  const r = await pedir(enlaceDe(capa), JSON_ACEPTADO)
  if (r.status === 404) return undefined
  const que = `${QUE} (${id})`
  const todas = filasDeCapa(jsonDe<unknown>(cuerpoOk(r, que, 'leer la capa'), que), que)
  const claves = [...new Set(todas.flatMap((f) => Object.keys(f)))]
  const visibles = claves.filter((c) => !VISUALES.has(c.toLowerCase()) && !esPersonal(c))
  const omitidas = claves.filter((c) => !VISUALES.has(c.toLowerCase()) && esPersonal(c))
  const { filtradas, nota: notaTerr } = aplicarTerritorio(todas, visibles, extra.territorio)
  const { vistas, nota } = ventanaDe(filtradas, extra.tramo)
  const base = registroDeCapa(capa, equipos)
  const notas = [
    nota,
    notaTerr,
    notaDeOmitidas(omitidas),
    'Lecturas publicadas por SIATA (última actualización en cada fila); sin geometría ni valores agregados.',
  ].filter((n): n is string => Boolean(n))
  return {
    ...base,
    datos: [
      ...base.datos,
      ['Filtros admitidos', visibles.some((c) => COLUMNAS_TERRITORIO.includes(c.toLowerCase())) ? 'territorio por texto en municipio/ubicación; no admite desde/hasta' : 'no admite filtros de fecha ni territorio'],
      ...escribirFilas(vistas, extra.tramo, (f) => visibles.map((c) => [c, f[c]] as const)),
    ],
    notas,
  }
}

export const SIATA: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'siata',
    dominio: 'datos',
    nombre: 'SIATA (Valle de Aburrá)',
    portal: PORTAL,
    cobertura: '122 capas JSON y GeoJSON en vivo del Valle de Aburrá (medido el 2026-12-25): niveles de quebradas, pluviómetros, PM2.5, calidad del aire, meteorología, movimientos en masa e ingeniería sísmica.',
    limitaciones: 'Solo cubre el Área Metropolitana del Valle de Aburrá y devuelve la lectura más reciente (sin series históricas ni filtro desde/hasta).',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '2/niveles',
  esId: (id) => ID_SIATA.test(id),
  buscar,
  leer,
}
