import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { filtrarTerritorio, nivelesDe, type ColumnasTerritorio, type FuenteTerritorio } from '../territorio.ts'
import { texto, traerJson, type Campo, type ConsultaJson } from './rest.ts'

const NOMBRES: Readonly<Record<keyof ColumnasTerritorio, ReadonlyArray<string>>> = {
  codMpio: ['cod_dane_mpio', 'cod_mpio', 'mpio_cdpmp', 'codigo_municipio', 'divipola', 'cod_dane'],
  nomMpio: ['municipio', 'municipios', 'nom_mpio', 'nombre_mpio', 'mpio_cnmbr'],
  codDpto: ['cod_depart', 'cod_depto', 'dpto_ccdgo', 'cod_dpto', 'codigo_dpto'],
  nomDpto: ['departamen', 'departamento', 'departamentos', 'nom_depto', 'dpto_cnmbr', 'nombre_depto'],
}
const ENTEROS = new Set(['esriFieldTypeInteger', 'esriFieldTypeSmallInteger', 'esriFieldTypeDouble'])

type ClausulaTerritorio = { readonly clausula?: string; readonly nota?: string }

export type Capa = { readonly url: string; readonly que: string; readonly campos: ReadonlyArray<Campo> }

function columnasDe(campos: ReadonlyArray<Campo>): ColumnasTerritorio {
  return Object.fromEntries(
    Object.entries(NOMBRES).flatMap(([rol, nombres]) => {
      const c = campos.find((x) => nombres.includes(x.nombre.toLowerCase()))
      return c ? [[rol, { campo: c.nombre, numerica: ENTEROS.has(c.tipo) }]] : []
    }),
  )
}

/** Las columnas por las que se puede filtrar territorio en una capa. */
export function columnasTerritoriales(campos: ReadonlyArray<Campo>): ReadonlyArray<string> {
  const columnas = columnasDe(campos)
  const usadas = [...nivelesDe(columnas).flatMap((n) => [n.nombre, n.codigo]), columnas.codMpio]
  return [...new Set(usadas.flatMap((c) => (c ? [c.campo] : [])))]
}

function sinDimension(limpio: string, campos: ReadonlyArray<Campo>): ArgumentoInvalidoError {
  const admitidos = columnasTerritoriales(campos)
  const ayuda = admitidos.length ? `Dimensiones territoriales de esta capa: ${admitidos.join(', ')}.` : `Esta capa no publica dimensión territorial. Campos disponibles: ${campos.map((c) => c.nombre).join(', ')}.`
  return new ArgumentoInvalidoError(`No puedo aplicar territorio=«${limpio}» en esta capa. ${ayuda}`)
}

// Una sola consulta con OR para municipio y departamento: cada petición de más es un segundo de cola.
const distintasDe = ({ url, que }: Capa): FuenteTerritorio['distintas'] => async (consultas) => {
  const campos = [...new Set(consultas.flatMap((c) => c.campos))]
  const where = consultas.map((c) => c.donde).join(' OR ')
  const params = new URLSearchParams({ where, outFields: campos.join(','), returnDistinctValues: 'true', returnGeometry: 'false', f: 'json' })
  const res = await traerJson<ConsultaJson>(`${url}/query?${params.toString()}`, que)
  if (res.error) throw new Error(`${que} no permitió buscar el nombre (${texto(res.error.message) ?? 'error del servidor'}). Usa el código DANE en territorio.`)
  if (!Array.isArray(res.features)) throw new CanarioError(`${que}: la consulta de nombres ya no trae "features"`)
  const features = res.features as ReadonlyArray<{ readonly attributes?: Record<string, unknown> }>
  const filas = features.map(({ attributes = {} }) => Object.fromEntries(campos.map((c) => [c, texto(attributes[c])])))
  return consultas.map(() => filas)
}

/** La cláusula del territorio pedido en una capa. */
export async function filtroTerritorio(capa: Capa, territorio: string | undefined): Promise<ClausulaTerritorio> {
  const limpio = territorio?.trim()
  if (!limpio) return {}
  return filtrarTerritorio({ columnas: columnasDe(capa.campos), distintas: distintasDe(capa), sinColumna: (pedido) => sinDimension(pedido, capa.campos) }, limpio)
}
