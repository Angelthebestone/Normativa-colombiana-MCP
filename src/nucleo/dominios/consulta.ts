import { Memoria } from '../cache/memoria.ts'
import { ArgumentoInvalidoError, exigir } from '../parse/errores.ts'
import { mensajeDe } from '../registro.ts'
import { activa, avisoApagada } from '../respuesta/alcance.ts'
import { escribirListadoDeDominio, escribirSecciones, type Elemento, type ResultadoFuente, type Seccion } from '../respuesta/dominio.ts'
import { paraComparar } from '../parse/texto.ts'
import { type Paginacion, codificarRef } from './pedido.ts'
import type { Pagina, Portal, Registro, Tramo } from './portal.ts'

type Busqueda<F, E> = Paginacion & {
  readonly portales: ReadonlyArray<Portal<F, E>>
  readonly filtro: F
  readonly filtros: string
  readonly sobreVacio: string
  readonly advertencia: string
}

// Con varias fuentes cada página se compone desde la primera fila de todas; más allá se pide una sola.
const FILAS_COMPUESTAS = 50

// Lo ya filtrado de cada portal, solo en memoria: un registro de persona no puede quedar en disco.
const TTL_LECTURA_MS = 10 * 60_000
const LECTURAS_EN_MEMORIA = 256
const paginas = new Memoria<Pagina>({ entradas: LECTURAS_EN_MEMORIA })
const registros = new Memoria<{ readonly valor: Registro | undefined }>({ entradas: LECTURAS_EN_MEMORIA })

/** Lo recordado bajo esa clave o lo que dé `pedir`; un fallo no se guarda. */
async function recordar<T extends object>(memoria: Memoria<T>, partes: ReadonlyArray<unknown>, pedir: () => Promise<T>): Promise<T> {
  const clave = JSON.stringify(partes)
  return memoria.obtener(clave) ?? memoria.poner(clave, await pedir(), TTL_LECTURA_MS)
}

type Leida = { readonly clave: string; readonly nombre: string } & (Pagina | { readonly fallo: string } | { readonly omitida: string })

const elementoDe = (clave: string, r: Registro): Elemento => ({
  titulo: r.titulo,
  lineas: [...r.datos.flatMap(([k, v]) => (v === undefined ? [] : [`${k}: ${v}`])), ...(r.notas ?? []), `Fuente: ${clave}`, `Enlace: ${r.enlace}`],
  ...(r.sinFicha ? {} : { ref: codificarRef(clave, r.id) }),
})

const omisionDe = <F, E>(p: Portal<F, E>, filtro: F): string | undefined =>
  activa(p.descriptor.clave) ? p.noAplica?.(filtro) : avisoApagada(p.descriptor.clave, p.descriptor.nombre)

async function buscarEn<F, E>(p: Portal<F, E>, filtro: F, { tramo, unica }: { readonly tramo: Tramo; readonly unica: boolean }): Promise<Leida> {
  const { clave, nombre } = p.descriptor
  const omitida = omisionDe(p, filtro)
  if (omitida !== undefined) return { clave, nombre, omitida }
  try {
    return { clave, nombre, ...(await recordar(paginas, [clave, filtro, tramo], () => p.buscar(filtro, tramo))) }
  } catch (e) {
    // Un argumento que falta no es un fallo de la fuente: si era la única, sube como error.
    if (unica && e instanceof ArgumentoInvalidoError) throw e
    return { clave, nombre, fallo: mensajeDe(e) }
  }
}

/** Cuántos registros de cada fuente caben en las primeras `filas`, tomando uno de cada una por turnos. O(filas). */
function turnos(largos: ReadonlyArray<number>, filas: number): ReadonlyArray<number> {
  const tomados = largos.map(() => 0)
  let quedan = Math.min(filas, largos.reduce((a, b) => a + b, 0))
  for (let i = 0; quedan > 0; i = (i + 1) % largos.length) {
    if (tomados[i]! >= largos[i]!) continue
    tomados[i]! += 1
    quedan -= 1
  }
  return tomados
}

/** Las primeras filas de cada portal; al que cobra una petición por fila se le pide una y, si los turnos le dan más, el resto. */
async function buscarEnVarias<F, E>({ portales, filtro }: Busqueda<F, E>, filas: number): Promise<ReadonlyArray<Leida>> {
  const primeras = await Promise.all(portales.map((p) => buscarEn(p, filtro, { tramo: { desde: 0, cuantos: p.unaPeticionPorFila ? 1 : filas }, unica: false })))
  const faltan = primeras.map((l, i) => portales[i]!.unaPeticionPorFila === true && 'registros' in l && l.hayMas)
  const turnosDe = turnos(primeras.map((l, i) => (faltan[i] ? filas : 'registros' in l ? l.registros.length : 0)), filas)
  return Promise.all(primeras.map((l, i) => (faltan[i] && turnosDe[i]! > 1 ? buscarEn(portales[i]!, filtro, { tramo: { desde: 0, cuantos: turnosDe[i]! }, unica: false }) : l)))
}

/** Busca en todos los portales a la vez y mezcla sus registros por turnos: ninguna fuente se queda fuera ni gasta el cupo de otra. */
export async function buscarEnDominio<F, E>(b: Busqueda<F, E>): Promise<string> {
  const varias = b.portales.filter((p) => omisionDe(p, b.filtro) === undefined).length > 1
  const [antes, hasta] = [(b.pagina - 1) * b.limite, b.pagina * b.limite]
  exigir(!varias || hasta <= FILAS_COMPUESTAS, `Con varias fuentes se llega hasta el resultado ${FILAS_COMPUESTAS} y pediste hasta el ${hasta}: sigue con una sola en "fuente" (${b.portales.map((p) => p.descriptor.clave).join(', ')}). No se consultó ningún portal.`)
  const leidas = varias ? await buscarEnVarias(b, hasta) : await Promise.all(b.portales.map((p) => buscarEn(p, b.filtro, { tramo: { desde: antes, cuantos: b.limite }, unica: b.portales.length === 1 })))
  const largos = leidas.map((l) => ('registros' in l ? l.registros.length : 0))
  const [vistos, tomados] = [turnos(largos, varias ? antes : 0), turnos(largos, varias ? hasta : b.limite)]
  const fuentes = leidas.map((l, i): ResultadoFuente => {
    if (!('registros' in l)) return l
    const elementos = l.registros.slice(vistos[i], tomados[i]).map((r) => elementoDe(l.clave, r))
    return { clave: l.clave, nombre: l.nombre, elementos, hallados: l.registros.length, hayMas: l.hayMas || tomados[i]! < l.registros.length, nota: l.nota }
  })
  return escribirListadoDeDominio({ filtros: b.filtros, fuentes, pagina: b.pagina, sobreVacio: b.sobreVacio, advertencia: b.advertencia })
}

export type SiFalta = 'avisar' | 'fallar'

type Lectura<F, E> = {
  readonly modo?: string
  readonly portales: ReadonlyArray<Portal<F, E>>
  readonly id: string
  readonly extra: E
  readonly titulo: string
  readonly sobreVacio: string
  readonly advertencia: string
  /** Etiquetas que, si difieren entre fuentes, se señalan sin elegir una. */
  readonly comparables?: ReadonlyArray<string>
  /** Con «fallar», una ficha que ninguna fuente llenó es un error y no una respuesta. */
  readonly siFalta?: SiFalta
}

async function leerDe<F, E>({ descriptor: d, leer }: Portal<F, E>, l: Lectura<F, E>): Promise<Seccion> {
  const { id, extra, sobreVacio } = l
  const { clave, nombre } = d
  if (!activa(clave)) return { clave, nombre, aviso: avisoApagada(clave, nombre) }
  try {
    const { valor: r } = await recordar(registros, [clave, id, extra], async () => ({ valor: await leer(id, extra) }))
    if (!r) return { clave, nombre, aviso: `${nombre} respondió vacío. ${sobreVacio}` }
    const ausentes = r.datos.filter(([, v]) => v === undefined).map(([k]) => k.toLowerCase())
    return {
      clave,
      nombre,
      titulo: r.titulo,
      campos: [...r.datos.flatMap(([k, v]) => (v === undefined ? [] : [[k, v] as const])), ['Enlace oficial', r.enlace], ['ref', codificarRef(clave, r.id)]],
      pie: [...(r.notas ?? []), ...(ausentes.length ? [`La fuente no publica: ${ausentes.join(', ')}.`] : []), `Limitaciones: ${d.limitaciones}`],
    }
  } catch (e) {
    if (l.portales.length === 1 && e instanceof ArgumentoInvalidoError) throw e
    return { clave, nombre, fallo: true, aviso: `${nombre} FALLÓ: ${mensajeDe(e).replace(/\.?$/, '.')} No es un vacío: no se sabe qué publica; reintenta más tarde.` }
  }
}

// Solo la puntuación («S.A.S.» y «SAS») no es una diferencia.
function discrepancias(secciones: ReadonlyArray<Seccion>, etiquetas: ReadonlyArray<string>): ReadonlyArray<string> {
  return etiquetas.flatMap((etiqueta) => {
    const valores = secciones.flatMap((s) => ('campos' in s ? s.campos.filter(([k]) => k === etiqueta).map(([, v]) => ({ nombre: s.nombre, v })) : []))
    if (new Set(valores.map(({ v }) => paraComparar(v).replace(/[^\p{L}\p{N}]/gu, ''))).size < 2) return []
    return [`Las fuentes difieren en «${etiqueta}»: ${valores.map(({ nombre, v }) => `${nombre} publica «${v}»`).join('; ')}. No se resuelve cuál es el correcto.`]
  })
}

/** Lee el mismo identificador en cada portal: una sección por fuente, también para la vacía, la caída y la apagada. */
export async function leerDeDominio<F, E>(l: Lectura<F, E>): Promise<string> {
  const secciones = await Promise.all(l.portales.map((p) => leerDe(p, l)))
  if (l.siFalta === 'fallar' && !secciones.some((s) => 'campos' in s)) throw new Error(secciones.flatMap((s) => ('aviso' in s ? s.aviso : [])).join(' '))
  const consultadas = secciones.filter((s) => activa(s.clave))
  const todasCaidas = consultadas.length > 0 && consultadas.every((s) => 'fallo' in s)
  const titulo = todasCaidas ? `${l.titulo}\nFallaron todas las fuentes consultadas: no se sabe qué publican; no es un vacío.` : l.titulo
  return escribirSecciones({ modo: l.modo, titulo, secciones, pie: [...discrepancias(secciones, l.comparables ?? []), l.advertencia] })
}
