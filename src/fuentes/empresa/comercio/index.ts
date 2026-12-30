import { sinConsultarCedula, type ExtraEmpresa, type FiltroEmpresa } from '../identidad.ts'
import { Memoria } from '../../../nucleo/cache/memoria.ts'
import { type Hoja, hojasXlsx, entradasZip, leerEntradaZip } from '../../../nucleo/documento/xlsx.ts'
import { tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { exigirOrigen, pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios, paraComparar } from '../../../nucleo/parse/texto.ts'

const PAGINA_DIAN = 'https://www.dian.gov.co/dian/cifras/Paginas/EstadisticasComEx.aspx'
export const TIPOS = ['Importadores', 'Exportadores'] as const
export type Tipo = (typeof TIPOS)[number]

const ORIGEN = { nombre: 'DIAN (directorios de comercio exterior)', dominios: ['https://www.dian.gov.co'] }
const QUE = 'Directorio de importadores y exportadores de la DIAN'
const SUBPARTIDAS = 5
const TTL_MS = 10 * 60_000
// La columna se rotula «NIT **» o «N.I.T.*» según el año y el fichero (medido el 2026-12-25 en 2017, 2022, 2025 y 2026).
const COLUMNA_NIT = /^N\.?I\.?T\b/

type Operador = { readonly nit: string; readonly razon: string; readonly valorUsd: number; readonly pesoKg: number; readonly registros: number; readonly subpartidas: ReadonlyArray<string> }

export type Directorio = { readonly url: string; readonly corte: string; readonly porNit: ReadonlyMap<string, Operador> }

const leidos = new Memoria<Directorio>({ entradas: 4 })

/** La URL de cada directorio publicado, por «Importadores-2025»; la lista es la de la página de la DIAN. */
export async function publicados(): Promise<ReadonlyMap<string, string>> {
  const { cuerpo } = await pedirOk('DIAN', PAGINA_DIAN)
  const enlaces = [...cuerpo.matchAll(/href="([^"]*Directorio-(Importadores|Exportadores)-(\d{4})\.zip)"/gi)]
  if (!enlaces.length) throw new CanarioError(`${QUE}: la página de estadísticas ya no enlaza los ficheros Directorio-…-AAAA.zip`)
  return new Map(enlaces.map(([, ruta, tipo, anio]) => [`${tipo}-${anio}`, exigirOrigen(ORIGEN, new URL(ruta!, PAGINA_DIAN).toString())]))
}

function columnasDe(hoja: Hoja): { readonly desde: number; readonly indices: Readonly<Record<'nit' | 'razon' | 'valor' | 'peso' | 'registros' | 'subpartidas', number>> } {
  const desde = hoja.findIndex((fila) => fila.some((c) => COLUMNA_NIT.test(c)))
  const cabecera = hoja[desde] ?? []
  const de = (prefijo: string): number => cabecera.findIndex((c) => c.startsWith(prefijo))
  const indices = { nit: cabecera.findIndex((c) => COLUMNA_NIT.test(c)), razon: de('Razón social'), valor: de('Valor'), peso: de('Peso'), registros: de('Número'), subpartidas: de('Principales') }
  if (Object.values(indices).includes(-1)) throw new CanarioError(`${QUE}: el fichero ya no trae las columnas N.I.T., razón social, valor, peso, número y subpartidas`)
  return { desde, indices }
}

/** Solo las personas jurídicas: la DIAN ya rotula a las naturales y su NIT sería la cédula. */
function operadoresDe(hoja: Hoja): ReadonlyMap<string, Operador> {
  const { desde, indices: i } = columnasDe(hoja)
  const porNit = new Map<string, Operador>()
  for (const fila of hoja.slice(desde + 1)) {
    const nit = fila[i.nit] ?? ''
    if (!tieneFormaDeSociedad(nit)) continue
    const subpartidas = fila.slice(i.subpartidas, i.subpartidas + SUBPARTIDAS).filter(Boolean)
    porNit.set(nit, { nit, razon: fila[i.razon] ?? '', valorUsd: Number(fila[i.valor]), pesoKg: Number(fila[i.peso]), registros: Number(fila[i.registros]), subpartidas })
  }
  if (!porNit.size) throw new CanarioError(`${QUE}: el fichero no trae ninguna fila con NIT de persona jurídica`)
  return porNit
}

// El título dice hasta qué mes acumula y el pie cuándo se actualizó: sin eso un año en curso se leería como completo.
function corteDe(hoja: Hoja): string {
  const celdas = hoja.flat()
  const acumulado = celdas.map((c) => /acumulado al mes de \p{L}+/u.exec(c)?.[0]).find(Boolean)
  const actualizado = celdas.find((c) => c.startsWith('Fecha actualizaci'))?.replace(/^[^:]*:\s*/, '')
  return [acumulado, actualizado && `actualizado ${actualizado}`].filter(Boolean).join(', ')
}

async function descargar(url: string): Promise<Directorio> {
  const { status, datos } = await pedirBytes(url, { plazo: 90_000, accept: 'application/zip,*/*' })
  if (status !== 200) throw new Error(`${QUE}: la DIAN respondió ${status} al descargar ${url}.`)
  const entradas = entradasZip(datos)
  const libro = [...entradas].find(([nombre]) => nombre.toLowerCase().endsWith('.xlsx'))
  if (!libro) throw new CanarioError(`${QUE}: ${url} ya no contiene un .xlsx`)
  const [hoja] = await hojasXlsx(await leerEntradaZip(datos, libro[1]), `el .xlsx de ${url}`)
  if (!hoja) throw new CanarioError(`${QUE}: el .xlsx de ${url} no tiene hojas`)
  return { url, corte: corteDe(hoja), porNit: operadoresDe(hoja) }
}

export async function directorio(url: string): Promise<Directorio> {
  return leidos.obtener(url) ?? leidos.poner(url, await descargar(url), TTL_MS)
}

let entero: Intl.NumberFormat | undefined
const numero = (n: number): string => (entero ??= new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })).format(n)

type DelAnio = { readonly anio: number; readonly tipo: Tipo; readonly libro: Directorio }

/** Los dos directorios del año que pidió el agente; sin año, o con uno que no hay, el error dice cuáles publica la DIAN. */
async function delAnio(anio: number | undefined): Promise<ReadonlyArray<DelAnio>> {
  const urls = await publicados()
  const hay = [...new Set([...urls.keys()].map((k) => k.split('-')[1]!))].sort()
  const pedidos = TIPOS.flatMap((tipo) => {
    const url = anio === undefined ? undefined : urls.get(`${tipo}-${anio}`)
    return url ? [{ tipo, url }] : []
  })
  if (!pedidos.length || anio === undefined) {
    throw new ArgumentoInvalidoError(`El directorio de la DIAN se consulta por año: indica anio${anio === undefined ? '' : ` (${anio} no está)`}. Publica: ${hay.join(', ')}.`)
  }
  return Promise.all(pedidos.map(async ({ tipo, url }) => ({ anio, tipo, libro: await directorio(url) })))
}

const datoDe = ({ anio, tipo, libro }: DelAnio, o: Operador | undefined): Dato => {
  const rotulo = `${tipo === 'Importadores' ? 'Importaciones' : 'Exportaciones'} ${anio}${libro.corte ? ` (${libro.corte})` : ''}`
  if (!o) return [rotulo, 'no figura en el directorio de ese año']
  const [valor, unidad] = tipo === 'Importadores' ? ['CIF', o.registros === 1 ? 'declaración' : 'declaraciones'] : ['FOB', o.registros === 1 ? 'registro' : 'registros']
  return [rotulo, `${valor} USD ${numero(o.valorUsd)}; peso neto ${numero(o.pesoKg)} kg; ${numero(o.registros)} ${unidad}; principales subpartidas ${o.subpartidas.join(', ')}`]
}

function registroDe(nit: string, libros: ReadonlyArray<DelAnio>): Registro | undefined {
  const hallados = libros.map((l) => l.libro.porNit.get(nit))
  const primero = hallados.find(Boolean)
  if (!primero) return undefined
  return {
    id: nit,
    titulo: colapsarEspacios(primero.razon),
    datos: [['NIT', nit], ...libros.map((l, i) => datoDe(l, hallados[i]))],
    enlace: PAGINA_DIAN,
    notas: [`Ficheros: ${libros.map((l) => l.libro.url).join(' y ')}.`],
  }
}

async function buscar({ nombre, anio }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  const libros = await delAnio(anio)
  const palabras = palabrasDeNombre(nombre).map(paraComparar)
  const casan = new Map<string, string>()
  for (const { libro } of libros) {
    for (const o of libro.porNit.values()) {
      const razon = paraComparar(o.razon)
      if (palabras.every((p) => razon.includes(p))) casan.set(o.nit, razon)
    }
  }
  const orden = [...casan].sort(([a, x], [b, y]) => x.localeCompare(y) || a.localeCompare(b))
  const registros = orden.slice(desde, desde + cuantos).flatMap(([nit]) => registroDe(nit, libros) ?? [])
  return { registros, hayMas: orden.length > desde + cuantos, nota: `Año ${anio}: ${orden.length} personas jurídicas casan el nombre.` }
}

async function leer(id: string, extra: ExtraEmpresa): Promise<Registro | undefined> {
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, PAGINA_DIAN)
  return registroDe(id, await delAnio(extra?.anio))
}

export const DIAN_COMERCIO: Portal<FiltroEmpresa, ExtraEmpresa> = {
  descriptor: {
    clave: 'dian_comercio',
    dominio: 'empresa',
    nombre: 'DIAN — directorio de importadores y exportadores',
    portal: PAGINA_DIAN,
    cobertura: 'Personas jurídicas que importaron o exportaron en el año pedido: valor CIF o FOB en dólares, peso neto, número de declaraciones o registros y principales subpartidas arancelarias.',
    limitaciones: 'Se consulta con fuente="dian_comercio" y anio. Acumulado anual (el año en curso es parcial), sin personas naturales; no dice proveedores, clientes ni productos.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '899999068',
  esId: tieneFormaDeSociedad,
  buscar,
  leer,
}
