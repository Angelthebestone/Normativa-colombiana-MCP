import { Memoria } from '../../../nucleo/cache/memoria.ts'
import { paginaDe, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { leerHtml } from '../../../nucleo/html/index.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { notaPorNombre, palabrasDeNombre, sinNombre, textoNodo } from '../seleccion.ts'
import type { FiltroPersona } from '../tipos.ts'

const ORIGEN = 'https://sgr.jcc.gov.co:8181'
const INICIO = `${ORIGEN}/apex/f?p=119:1`
const SANCIONES = 'https://www.jcc.gov.co/mis-consultas/sanciones'
const ENLACE = `${SANCIONES}/contadores-sancionados`
const REGION = '26322714624841788'
const QUE = 'JCC Sanciones (sgr.jcc.gov.co:8181)'
// El portal admite pedir más que sus 15 filas: la tabla entera (91 sanciones, medido el 2026-12-24) cabe en una petición.
const FILAS_POR_PETICION = 500
const MAX_PAGINAS = 20
const TTL_INDICE_MS = 30 * 60_000
// Las sociedades salen de otra tabla, que numera aparte: su id lleva una «s».
const ID_SANCION = /^s?\d{1,8}$/
const SIN_DETALLE = /^\(?\s*mes(?:es)?\s*\)?$/i
const AVISO = 'La sanción puede estar cumplida: la tabla publica cuándo quedó en firme y cuánto dura, no si sigue surtiendo efectos. Confírmalo ante la JCC.'

// El portal escribe día/mes/año; así se lee como 1 de diciembre y no como 12 de enero.
const fecha = (v: string): string => v.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1')

// No se lee ni se almacena la columna CC/CE: solo estos encabezados.
const COLUMNAS: ReadonlyArray<readonly [string, string, (v: string) => string | undefined]> = [
  ['Cargo', 'CARGO', (v) => v],
  ['Sanción', 'SANCION', (v) => v],
  ['Duración', 'DETALLE', (v) => (SIN_DETALLE.test(v) ? undefined : v.replace(/\((mes(?:es)?)\)/i, '$1'))],
  ['Fecha de resolución', 'FECHA_RESOLUCION', fecha],
  ['Fecha de ejecutoria', 'FECHA_EJECUTORIA', fecha],
]

type Sesion = { readonly cookie: string; readonly pInst: string }

const cacheIndice = new Memoria<ReadonlyArray<Registro>>({ entradas: 1 })
const CLAVE_INDICE = 'jcc:sanciones'
let cargando: Promise<ReadonlyArray<Registro>> | undefined

type Tabla = { readonly prefijo: string; readonly enlace: string }
const CONTADORES: Tabla = { prefijo: '', enlace: ENLACE }
const SOCIEDADES: Tabla = { prefijo: 's', enlace: `${SANCIONES}/empresas-sancionadas` }

function parsearTabla(html: string, { prefijo, enlace }: Tabla): ReadonlyArray<Registro> {
  const filas = leerHtml(html).find('tr').filter((tr) => tr.find('td[headers="IMPLICADO"]').length > 0)
  if (!filas.length || !/headers="SANCION"/i.test(html)) {
    throw new CanarioError(`${QUE}: la tabla ya no trae las columnas IMPLICADO/SANCION`)
  }
  return filas.mapa((tr) => {
    const id = tr.find('[onclick]').mapa((n) => /showdetail\(this,(\d+)\)/i.exec(n.attr('onclick') ?? '')?.[1])[0]
    const titulo = textoNodo(tr.find('td[headers="IMPLICADO"]'))
    if (!id || !ID_SANCION.test(id)) throw new CanarioError(`${QUE}: una fila no trae el identificador interno showdetail(this,<id>)`)
    if (!titulo) throw new CanarioError(`${QUE}: una fila no trae el campo IMPLICADO`)
    const datos = COLUMNAS.map(([etiqueta, header, fmt]) => {
      const v = textoNodo(tr.find(`td[headers="${header}"]`))
      return [etiqueta, v && fmt(v)] as const
    })
    return { id: `${prefijo}${id}`, titulo, datos, enlace }
  })
}

async function abrirSesion(): Promise<Sesion> {
  const r1 = await pedir(INICIO, { abreSesion: true, plazo: 20_000 })
  const cookie = r1.cookies.split(';')[0] ?? ''
  const destino = r1.cabeceras['location']
  if (!cookie || !destino) throw new CanarioError(`${QUE}: el inicio no entregó cookie de sesión ni redirección`)
  // La redirección ya trae p_instance (0 en la página pública, medido el 2026-12-25) y ahorra el GET intermedio.
  const pInst = /p=119:1:(\d+)/.exec(destino)?.[1]
  if (!pInst) throw new CanarioError(`${QUE}: la redirección no trae el parámetro p_instance`)
  return { cookie, pInst }
}

async function cargarIndice(): Promise<ReadonlyArray<Registro>> {
  const sesion = await abrirSesion()
  const vistos = new Map<string, Registro>()
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const url = `${ORIGEN}/apex/f?p=119:1:${sesion.pInst}:pg_R_${REGION}:NO&pg_min_row=${vistos.size + 1}&pg_max_rows=${FILAS_POR_PETICION}&pg_rows_fetched=${FILAS_POR_PETICION}`
    const r = await pedir(url, { abreSesion: true, plazo: 20_000, cabeceras: { cookie: sesion.cookie } })
    for (const s of parsearTabla(cuerpoOk(r, QUE, `paginar la tabla (fila ${vistos.size + 1})`), CONTADORES)) vistos.set(s.id, s)
    // El enlace «Siguiente» solo sale si quedan filas, aunque el portal sirva menos de las pedidas.
    if (!/uPaginationNext/i.test(r.cuerpo)) break
  }
  const r = await pedir(`${ORIGEN}/apex/f?p=119:2:${sesion.pInst}:`, { abreSesion: true, plazo: 20_000, cabeceras: { cookie: sesion.cookie } })
  // El portal repite filas de una misma sanción: cuenta una por número.
  for (const s of parsearTabla(cuerpoOk(r, QUE, 'leer las sociedades sancionadas'), SOCIEDADES)) vistos.set(s.id, s)
  if (/uPaginationNext/i.test(r.cuerpo)) throw new CanarioError(`${QUE}: las sociedades sancionadas ya no caben en una página`)
  return cacheIndice.poner(CLAVE_INDICE, [...vistos.values()], TTL_INDICE_MS)
}

/** Las llamadas simultáneas comparten una sola carga de la tabla. */
async function indiceDeSanciones(): Promise<ReadonlyArray<Registro>> {
  return cacheIndice.obtener(CLAVE_INDICE) ?? (cargando ??= cargarIndice().finally(() => (cargando = undefined)))
}

function noAplica(filtro: FiltroPersona): string | undefined {
  const { profesion } = filtro
  if (profesion !== undefined && !/contad|contab/.test(paraComparar(profesion))) return `JCC Sanciones solo cubre contadores públicos, no «${profesion}»: no se consultó.`
  return sinNombre('JCC Sanciones', filtro)
}

async function buscar(filtro: FiltroPersona, tramo: Tramo): Promise<Pagina> {
  const palabras = palabrasDeNombre(filtro.nombre ?? '')
  const indice = await indiceDeSanciones()
  const coincidencias = indice.filter((s) => {
    const implicado = new Set(palabrasDeNombre(s.titulo))
    return palabras.every((p) => implicado.has(p))
  })
  return paginaDe(coincidencias.slice(tramo.desde), tramo.cuantos, (s) => s, notaPorNombre({ registro: filtro.registro }))
}

// Sin el relato de la conducta: es texto libre del portal, con cédulas y nombres de terceros, y ni se pide.
async function leer(id: string): Promise<Registro | undefined> {
  const sancion = (await indiceDeSanciones()).find((s) => s.id === id)
  return sancion && { ...sancion, notas: [AVISO] }
}

export const JCC: Portal<FiltroPersona> = {
  descriptor: {
    clave: 'jcc',
    dominio: 'persona',
    nombre: 'Junta Central de Contadores — Sanciones',
    portal: ENLACE,
    cobertura: 'Sanciones disciplinarias públicas de contadores y de sociedades de contadores publicadas por el Tribunal Disciplinario de la JCC (aplicativo SGR, tabla vigente desde 2021): cargo, tipo, duración y fechas de resolución y ejecutoria.',
    limitaciones: 'Un vacío no prueba ausencia de sanciones ni antecedentes disciplinarios: la tabla solo lista las sanciones publicadas en el aplicativo actual y no busca por tarjeta profesional. No se expone ni almacena la columna de cédula, ni se traslada el relato de la conducta.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '7693',
  esId: (id: string): boolean => ID_SANCION.test(id),
  noAplica,
  buscar,
  leer,
}
