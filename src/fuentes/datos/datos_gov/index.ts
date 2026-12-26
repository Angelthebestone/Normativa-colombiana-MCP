import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { cuerpoSocrata, filasDe } from '../../../nucleo/socrata.ts'
import { notaDeOmitidas } from '../personales.ts'
import { escribirFilas, notaDeFilas } from '../celdas.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'
import { analizarEsquema, describirFiltros, tieneTerritorio, type EsquemaDataset } from './columnas.ts'
import { PORTAL_DATOS_GOV, consultaDeFilas, ID_SOCRATA, urlCatalogo, URL_CATEGORIAS, VENTANA_CATALOGO, masReciente } from './consulta.ts'
import { CatalogoSchema, CategoriasSchema, registroDeCatalogo } from './esquema.ts'
import { abrirConjunto, type Conjunto } from './conjunto.ts'
import { resolverTerritorio } from './territorio.ts'

const QUE = 'datos.gov.co'
const EJEMPLO_ID = 'gdxc-w37w'

const DESCRIPTOR: DescriptorFuente = {
  clave: 'datos_gov',
  nombre: 'datos.gov.co',
  dominio: 'datos',
  portal: PORTAL_DATOS_GOV,
  cobertura: 'Datasets tabulares públicos de datos.gov.co: estadísticas, territorio, ambiente, economía y más. Cada dataset es de su proveedor.',
  limitaciones: 'Sin mapas, historias, enlaces ni SoQL libre. Filtra fechas solo por columnas de tipo fecha (no texto ni año numérico) y territorio por columnas conocidas. Omite columnas con datos personales.',
  capacidades: ['buscar', 'leer', 'ficha'],
}

async function resolverCategoria(tema: string): Promise<string | undefined> {
  const r = await pedir(URL_CATEGORIAS, { accept: 'application/json' })
  const datos = jsonConForma(CategoriasSchema, cuerpoSocrata(r, `${QUE} (categorías)`), `${QUE} (categorías)`)
  const delTema = datos.results.filter((c) => paraComparar(c.domain_category) === paraComparar(tema))
  return delTema.sort((a, b) => b.count - a.count)[0]?.domain_category
}

async function buscar(filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const categoria = filtro.tema ? await resolverCategoria(filtro.tema) : undefined
  const inicio = tramo.desde - (tramo.desde % VENTANA_CATALOGO)
  const r = await pedir(urlCatalogo(filtro, inicio, categoria), { accept: 'application/json' })
  const datos = jsonConForma(CatalogoSchema, cuerpoSocrata(r, `${QUE} (catálogo)`), `${QUE} (catálogo)`)
  const tabulares = datos.results.filter((item) => item.resource.type === 'dataset').slice(tramo.desde - inicio)
  const sinCategoria = filtro.tema && !categoria ? `No hay categoría oficial «${filtro.tema}»; se buscó como palabras. ` : ''
  const atribucion = tabulares.length ? 'datos.gov.co solo aloja: cada cifra es del proveedor de su dataset.' : ''
  return paginaDe(tabulares, tramo.cuantos, registroDeCatalogo, `${sinCategoria}${atribucion}`.trim() || undefined)
}

function exigirFiltrosAdmitidos(id: string, esquema: EsquemaDataset, c: ConsultaDatos): void {
  const faltan = [(c.desde || c.hasta) && !esquema.fecha && 'desde/hasta', c.territorio && !tieneTerritorio(esquema) && 'territorio'].filter(Boolean)
  if (faltan.length) throw new ArgumentoInvalidoError(`El dataset ${id} no admite ${faltan.join(' ni ')}. Este dataset ${describirFiltros(esquema)}.`)
}

function datosFicha(c: Conjunto, esquema: EsquemaDataset, conFilas: boolean): ReadonlyArray<Dato> {
  const unidades = esquema.unidad ? `ver columna «${esquema.unidad.name}»` : undefined
  // Las columnas ya se leen en cada fila y el total no siempre consta: ninguno se declara como dato que falta.
  const opcionales: ReadonlyArray<Dato> = [
    ...(c.total ? [['Total de filas', `${c.total} (según metadatos del portal)`] as const] : []),
    ...(conFilas ? [] : [['Columnas', esquema.columnas.map((x) => `${x.name} (${x.dataTypeName})`).join(', ')] as const]),
  ]
  return [...c.datos, ['Unidades', unidades], ['Actualización', c.actualizado], ['Filtros admitidos', describirFiltros(esquema)], ...opcionales]
}

function filtroTexto(id: string, esquema: EsquemaDataset, omitidas: ReadonlyArray<string>, palabras: string | undefined): { readonly q?: string; readonly clausula?: string; readonly nota?: string } {
  const limpio = palabras?.trim()
  if (!limpio) return {}
  // Sin columnas personales omitidas el índice nativo `$q` responde en < 1 s; con ellas no se usa para no cotejar valores ocultos.
  if (!omitidas.length) return { q: limpio, nota: `Filtro de texto: «${limpio}».` }
  const textos = esquema.columnas.filter((c) => c.dataTypeName === 'text').map((c) => `coalesce(${c.fieldName}, '')`)
  if (!textos.length) throw new ArgumentoInvalidoError(`El dataset ${id} no publica columnas de texto no personales para filtrar «${limpio}».`)
  const expresion = textos.join(" || ' ' || ")
  const terminos = limpio.split(/\s+/).map((t) => t.replace(/[\\%_]/g, '\\$&').toUpperCase())
  const clausula = terminos.map((t) => `upper(${expresion}) like ${literal(`%${t}%`)}`).join(' AND ')
  return { clausula, nota: `Filtro de texto: «${limpio}» (solo sobre columnas de texto no personales).` }
}

async function leer(id: string, consulta: ConsultaDatos): Promise<Registro | undefined> {
  const conjunto = await abrirConjunto(id)
  if (!conjunto) return undefined
  const { columnas, omitidas } = conjunto
  const esquema = analizarEsquema(columnas)
  exigirFiltrosAdmitidos(id, esquema, consulta)
  const terr = consulta.territorio ? await resolverTerritorio(id, esquema, consulta.territorio) : undefined
  const texto = filtroTexto(id, esquema, omitidas, consulta.palabras)
  const where = [terr?.clausula, texto.clausula].filter(Boolean).join(' AND ') || undefined
  const select = omitidas.length ? columnas : undefined
  const crudas = await filasDe(id, consultaDeFilas(esquema, { consulta, where, q: texto.q, select }), `${QUE} (filas ${id})`)
  const filas = crudas.slice(0, consulta.tramo.cuantos)
  const orden = masReciente(esquema, consulta) ? `Orden: ${esquema.fecha?.name}, de la más reciente a la más antigua; las filas sin esa fecha salen primero.` : undefined
  const celdas = (f: Readonly<Record<string, unknown>>) => esquema.columnas.map((c) => [c.name, f[c.fieldName]] as const)
  return {
    id: conjunto.id,
    titulo: conjunto.titulo,
    datos: [...datosFicha(conjunto, esquema, filas.length > 0), ...escribirFilas(filas, consulta.tramo, celdas)],
    enlace: `${PORTAL_DATOS_GOV}/d/${conjunto.id}`,
    notas: [notaDeFilas(filas.length, consulta.tramo, crudas.length > filas.length), terr?.nota, texto.nota, orden, notaDeOmitidas(omitidas)].filter((n): n is string => Boolean(n)),
  }
}

export const DATOS_GOV: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: DESCRIPTOR,
  ejemploId: EJEMPLO_ID,
  esId: (id) => ID_SOCRATA.test(id),
  buscar,
  leer,
}
