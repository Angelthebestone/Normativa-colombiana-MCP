import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { literal } from '../../nucleo/parse/soql.ts'
import { paraComparar, sinTildes } from '../../nucleo/parse/texto.ts'

type Nivel = 'municipio' | 'departamento'

/** Un nombre de territorio tal como una fila de la fuente lo publica. */
export type Candidato = { readonly nivel: Nivel; readonly nombre: string; readonly departamento?: string; readonly codigo?: string }

/** El territorio elegido, con todas las grafías con que la fuente lo escribe. */
type Territorio = {
  readonly nivel: Nivel
  readonly codigo?: string
  readonly nombres: ReadonlyArray<string>
  readonly departamentos: ReadonlyArray<string>
  readonly nota: string
}

type Pedido = { readonly nombre: string; readonly departamento?: string; readonly nivel?: Nivel }

const DIGITOS: Readonly<Record<Nivel, number>> = { municipio: 5, departamento: 2 }
// Nombres oficiales con coma: no separan municipio de departamento.
const COLA_DE_NOMBRE = /^(d\.?\s?c\.?|providencia.*)$/i

/** «Rionegro, Santander», «departamento Arauca» o el nombre a secas. */
function leerPedido(texto: string): Pedido {
  const conNivel = /^(departamento|municipio)\s+(?:de\s+|del\s+)?(.+)$/i.exec(texto.trim())
  const resto = conNivel?.[2] ?? texto.trim()
  const partes = /^([^,]+),\s*(.+)$/.exec(resto)
  if (partes && !COLA_DE_NOMBRE.test(partes[2]!)) return { nombre: partes[1]!.trim(), departamento: partes[2]!.trim(), nivel: 'municipio' }
  return { nombre: resto, nivel: conNivel?.[1]?.toLowerCase() as Nivel | undefined }
}

// `_` casa la letra con o sin tilde (y la Ñ): las fuentes distinguen tildes y luego se compara exacto en local.
// «Bogotá» se publica también como «BOGOTÁ, D.C.».
const patronTerritorio = (nombre: string): string =>
  sinTildes(esBogota(nombre) ? 'Bogota%' : nombre).toUpperCase().replace(/[AEIOUN]/g, '_')

const esBogota = (nombre: string): boolean => /^bogota(,?\s*d\.?\s?c\.?)?$/.test(paraComparar(nombre))

const comparable = (nombre: string): string => (esBogota(nombre) ? 'bogota' : paraComparar(nombre))

const igual = (a: string | undefined, b: string): boolean => comparable(a ?? '') === comparable(b)

const rotulo = (c: Candidato): string =>
  `${c.nivel} ${c.nombre}${c.departamento ? ` (${c.departamento})` : ''}${c.codigo ? `, código ${c.codigo.padStart(DIGITOS[c.nivel], '0')}` : ''}`

/** Un grupo por territorio distinto: por código y, si la fila no lo trae, por nombre y departamento. */
function agrupar(candidatos: ReadonlyArray<Candidato>): ReadonlyArray<ReadonlyArray<Candidato>> {
  const nombreDe = (c: Candidato): string => paraComparar(`${c.nivel}|${c.nombre}|${c.departamento ?? ''}`)
  const conCodigo = new Set(candidatos.filter((c) => c.codigo).map(nombreDe))
  const grupos = new Map<string, Candidato[]>()
  for (const c of candidatos) {
    if (!c.codigo && conCodigo.has(nombreDe(c))) continue
    const clave = c.codigo ? `${c.nivel}|${c.codigo.padStart(DIGITOS[c.nivel], '0')}` : nombreDe(c)
    grupos.set(clave, [...(grupos.get(clave) ?? []), c])
  }
  return [...grupos.values()]
}

const unicos = (valores: ReadonlyArray<string | undefined>): ReadonlyArray<string> => [...new Set(valores.filter((v): v is string => Boolean(v)))]

/** El único territorio que casa con lo pedido; si son varios o ninguno, lanza con las alternativas. */
export function elegirTerritorio(candidatos: ReadonlyArray<Candidato>, texto: string, columnas: ReadonlyArray<string>): Territorio {
  const p = leerPedido(texto)
  let validos = candidatos.filter((c) => igual(c.nombre, p.nombre) && (!p.nivel || c.nivel === p.nivel) && (!p.departamento || igual(c.departamento, p.departamento)))
  // Bogotá es municipio y distrito a la vez: no hay nada que desambiguar.
  if (esBogota(p.nombre) && validos.some((c) => c.nivel === 'municipio')) validos = validos.filter((c) => c.nivel === 'municipio')
  const grupos = agrupar(validos)
  if (!grupos.length) {
    throw new ArgumentoInvalidoError(`«${texto}» no coincide con ningún territorio en ${columnas.join(', ')}. Usa el nombre oficial publicado o el código DANE. No se consultaron filas.`)
  }
  if (grupos.length > 1) {
    const lista = grupos.map((g) => rotulo(g[0]!)).sort((a, b) => a.localeCompare(b, 'es')).slice(0, 10).join('; ')
    const conCodigo = grupos.some((g) => g[0]!.codigo) ? 'con el código DANE, ' : ''
    throw new ArgumentoInvalidoError(`«${texto}» nombra varios territorios: ${lista}. Repite territorio ${conCodigo}como «municipio, departamento» o como «departamento <nombre>». No se consultaron filas.`)
  }
  const [c, ...resto] = grupos[0]! as [Candidato, ...Candidato[]]
  const homonimos = c.nivel === 'municipio' && !c.codigo && !c.departamento ? ' La fuente no trae departamento ni código: puede reunir municipios homónimos.' : ''
  return { nivel: c.nivel, codigo: c.codigo, nombres: unicos([c, ...resto].map((x) => x.nombre)), departamentos: unicos([c, ...resto].map((x) => x.departamento)), nota: `Territorio filtrado: ${rotulo(c)}.${homonimos}` }
}

/** El rechazo de un código de departamento donde la fuente solo publica el de municipio: filtrarlo daría un falso vacío. */
function exigirCodigoAplicable(codigo: string, hayCodigoDeDepartamento: boolean): void {
  if (codigo.length > 2 || hayCodigoDeDepartamento) return
  throw new ArgumentoInvalidoError(`La fuente solo publica el código de municipio: indica sus 5 dígitos (con «${codigo}» no saldría ninguna fila). No se consultaron filas.`)
}

export type RolTerritorio = 'codMpio' | 'nomMpio' | 'codDpto' | 'nomDpto'

type ColumnaTerritorial = { readonly campo: string; readonly numerica: boolean }

export type ColumnasTerritorio = Readonly<Partial<Record<RolTerritorio, ColumnaTerritorial>>>

type Fila = Readonly<Record<string, unknown>>

type ConsultaDeNivel = { readonly campos: ReadonlyArray<string>; readonly donde: string }

/** Lo que una fuente pone para filtrar por territorio. */
export type FuenteTerritorio = {
  readonly columnas: ColumnasTerritorio
  /** Por cada consulta, las combinaciones distintas de sus campos en las filas que la casan; pueden venir de más. */
  readonly distintas: (consultas: ReadonlyArray<ConsultaDeNivel>) => Promise<ReadonlyArray<ReadonlyArray<Fila>>>
  /** El rechazo cuando no hay columna con que filtrar lo pedido. */
  readonly sinColumna: (pedido: string, clase: 'código' | 'nombre') => ArgumentoInvalidoError
}

type ColumnasDeNivel = { readonly nivel: Nivel; readonly nombre: ColumnaTerritorial; readonly codigo?: ColumnaTerritorial; readonly departamento?: ColumnaTerritorial }

/** Los niveles que la fuente publica con nombre, cada uno con su código y, en municipios, su departamento. */
export const nivelesDe = (c: ColumnasTerritorio): ReadonlyArray<ColumnasDeNivel> => [
  ...(c.nomMpio ? [{ nivel: 'municipio' as const, nombre: c.nomMpio, codigo: c.codMpio, departamento: c.nomDpto }] : []),
  ...(c.nomDpto ? [{ nivel: 'departamento' as const, nombre: c.nomDpto, codigo: c.codDpto }] : []),
]

function porCodigoDe({ campo, numerica }: ColumnaTerritorial, codigo: string): string {
  if (numerica) return `${campo} = ${Number(codigo)}`
  // Los códigos de Antioquia y Atlántico se publican con el cero inicial o sin él («5847» en el IDEAM): buscar solo uno daba un falso vacío (medido el 2026-12-26).
  const formas = new Set([codigo.replace(/^0+(?=\d)/, ''), codigo.padStart(codigo.length <= 2 ? 2 : 5, '0')])
  return formas.size > 1 ? `${campo} IN (${[...formas].map(literal).join(', ')})` : `${campo} = ${literal(codigo)}`
}

const escaparLike = (texto: string): string => texto.replace(/[\\%_]/g, '\\$&')

const porNombreDe = ({ campo }: ColumnaTerritorial, nombre: string): string =>
  /[A-Za-zÀ-ÿ]/.test(nombre) ? `UPPER(${campo}) LIKE ${literal(patronTerritorio(escaparLike(nombre)))}` : `UPPER(${campo}) = ${literal(nombre.toUpperCase())}`

const consultaDe = (c: ColumnasDeNivel, nombre: string): ConsultaDeNivel => ({
  campos: [c.nombre, c.codigo, c.departamento].flatMap((x) => (x ? [x.campo] : [])),
  donde: porNombreDe(c.nombre, nombre),
})

function candidatosDe(c: ColumnasDeNivel, filas: ReadonlyArray<Fila>): ReadonlyArray<Candidato> {
  const valor = (fila: Fila, col: ColumnaTerritorial | undefined): string | undefined => String((col && fila[col.campo]) ?? '').trim() || undefined
  return filas.map((fila) => ({ nivel: c.nivel, nombre: valor(fila, c.nombre) ?? '', departamento: valor(fila, c.departamento), codigo: valor(fila, c.codigo) }))
}

function clausulaDe(niveles: ReadonlyArray<ColumnasDeNivel>, t: Territorio): string {
  const c = niveles.find((x) => x.nivel === t.nivel)!
  if (c.codigo && t.codigo) return porCodigoDe(c.codigo, t.codigo)
  const en = ({ campo }: ColumnaTerritorial, valores: ReadonlyArray<string>): string => `${campo} IN (${valores.map(literal).join(', ')})`
  return [en(c.nombre, t.nombres), ...(c.departamento && t.departamentos.length ? [en(c.departamento, t.departamentos)] : [])].join(' AND ')
}

function porCodigo(f: FuenteTerritorio, codigo: string): string {
  const { codDpto, codMpio } = f.columnas
  // Un código de municipio sobre la columna de departamento daba 0 filas (homicidios de MinDefensa, medido el 2026-12-25).
  const columna = codigo.length <= 2 ? (codDpto ?? codMpio) : codMpio
  if (!columna) throw f.sinColumna(codigo, 'código')
  exigirCodigoAplicable(codigo, Boolean(codDpto))
  return porCodigoDe(columna, codigo)
}

/** La cláusula del territorio pedido, por código DANE o por nombre sin ambigüedad. */
export async function filtrarTerritorio(f: FuenteTerritorio, pedido: string): Promise<{ readonly clausula: string; readonly nota?: string }> {
  const limpio = pedido.trim()
  if (/^\d{1,5}$/.test(limpio)) return { clausula: porCodigo(f, limpio) }
  const niveles = nivelesDe(f.columnas)
  if (!niveles.length) throw f.sinColumna(limpio, 'nombre')
  const { nombre, nivel } = leerPedido(limpio)
  const pedidos = niveles.filter((c) => !nivel || c.nivel === nivel)
  const filas = pedidos.length ? await f.distintas(pedidos.map((c) => consultaDe(c, nombre))) : []
  const elegido = elegirTerritorio(pedidos.flatMap((c, i) => candidatosDe(c, filas[i]!)), limpio, niveles.map((c) => c.nombre.campo))
  return { clausula: clausulaDe(niveles, elegido), nota: elegido.nota }
}
