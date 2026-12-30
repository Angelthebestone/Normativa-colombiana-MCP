import { Memoria, TTL_BUSQUEDA_MS } from '../../nucleo/cache/memoria.ts'
import { primerAnio } from '../../nucleo/fecha.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { pedirOk } from '../../nucleo/http/index.ts'
import type { Lectura } from '../../nucleo/norma/fuente.ts'
import { filtrarPorTipo, identidadDeTitulo } from '../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, paraComparar, sinTildes } from '../../nucleo/parse/texto.ts'
import { leerUrl } from '../../nucleo/url.ts'

export type ActoSectorial = {
  readonly tipo: string
  readonly numero: string
  readonly anio: string
  readonly fecha: string
  readonly epigrafe: string
  readonly url: string
  readonly titulo?: string
  readonly emisor?: string
}

export type ResultadoSectorial = { readonly items: ReadonlyArray<ActoSectorial>; readonly total?: number; readonly nota?: string }

export type OpcionesSectorial = { readonly texto?: string; readonly numero?: string; readonly anio?: string; readonly tipo?: string; readonly limite: number }

type Bloqueo = { readonly razon: string; readonly sugerencia: string }

type Textos = { readonly cobertura: string; readonly limitaciones: string } | { readonly cobertura: string; readonly advertencia: string }

export type Metadatos = Textos & {
  readonly id: string
  readonly nombre: string
  readonly emisor?: string
  readonly notaDeBusqueda?: string
  readonly portal: string
  readonly dominiosDocumento?: ReadonlyArray<string>
  readonly bloqueada?: Bloqueo
  readonly limiteExacto?: true
  // No es una versión de la norma (ficha, gaceta, aviso): se consulta sin el Gestor ni SUIN.
  readonly sola?: true
  leer?(url: string): Promise<Lectura>
}

export type Adaptador = Metadatos & {
  readonly dominios: ReadonlyArray<string>
  buscar(o: OpcionesSectorial): Promise<ResultadoSectorial>
}

export function regulador(f: Metadatos & Pick<Adaptador, 'buscar'>): Adaptador {
  const u = leerUrl(f.portal)
  if (u?.protocol !== 'https:') throw new Error(`El adaptador "${f.id}" declara un portal que no es una URL https: "${f.portal}".`)
  return { ...f, dominios: f.dominiosDocumento ?? [u.origin] }
}

export const esActoDePersonal = (texto: string): boolean =>
  /\b(nombramiento|encargo|provisionalidad|periodo de prueba|licencia no remunerada|vacaciones|comision de servicios|insubsistente|renuncia)\b/i.test(sinTildes(texto))

export type Pedido = {
  readonly url: string
  readonly tipo?: string
  // El año de la carpeta del portal, si la página es de uno solo.
  readonly anio?: string
  readonly plazo?: number
  readonly cabeceras?: Record<string, string>
  readonly cuerpo?: string
  // Las palabras buscadas, si la página se lee distinto cuando es un resultado de búsqueda.
  readonly texto?: string
  readonly rechazo?: (status: number) => Error | undefined
}

export type Pagina = Pedido & { readonly raiz: Nodo; readonly html: string; readonly tipo: string }

type Recuento = { readonly leidos: number; readonly fusionadas: number; readonly descartados: number; readonly total: number; readonly declarado: ReadonlyArray<number | undefined> }

type Listado = Metadatos & {
  paginas(o: OpcionesSectorial): ReadonlyArray<Pedido> | Promise<ReadonlyArray<Pedido>>
  extraer(p: Pagina): ActoSectorial[]
  // Un recuento que la página trae escrito y que usan `total` o `nota`.
  declara?(p: Pagina): number | undefined
  readonly campos?: (a: ActoSectorial) => string
  readonly filtrar?: (xs: ActoSectorial[], o: OpcionesSectorial) => ActoSectorial[]
  readonly descartar?: (a: ActoSectorial) => boolean
  readonly fusionar?: true
  readonly enOrdenDelPortal?: true
  total?(r: Recuento, o: OpcionesSectorial): number | undefined
  nota?(r: Recuento, o: OpcionesSectorial): string | undefined
}

export const limpio = (n: { text(): string }): string => colapsarEspacios(n.text())

/** El texto de cada celda de una fila. */
export const celdasDe = (fila: Nodo): string[] => fila.find('td').mapa(limpio)

export const conTexto = (url: string, params: Readonly<Record<string, string | undefined>>): string => {
  const p = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])))
  return p.size ? `${url}?${p}` : url
}

/** El primer valor cuyo prefijo abre el tipo pedido, sin tildes ni mayúsculas. @example segunTipo('Resoluciones', [['resolucion', 1]], 0) // 1 */
export const segunTipo = <T>(tipo: string | undefined, casos: ReadonlyArray<readonly [string, T]>, defecto: T): T => {
  const t = paraComparar(tipo ?? '')
  return t ? (casos.find(([prefijo]) => t.startsWith(prefijo))?.[1] ?? defecto) : defecto
}

/** Las secciones del tipo pedido; sin tipo, o con uno que ninguna lleva, todas. */
export const seccionesDelTipo = <S extends { readonly tipo: string }>(tipo: string | undefined, secciones: ReadonlyArray<S>): ReadonlyArray<S> =>
  segunTipo(tipo, secciones.map((s) => [paraComparar(s.tipo), [s]] as const), secciones)

/** El código del portal para ese tipo; uno que no publica es un error y no una búsqueda sin filtro que luego queda vacía. */
export function tipoAdmitido(quien: string, tipo: string | undefined, casos: ReadonlyArray<readonly [string, string]>): string {
  const codigo = segunTipo(tipo, casos, '')
  if (tipo?.trim() && !codigo) throw new ArgumentoInvalidoError(`${quien} no tiene el tipo "${tipo}": usa ${casos.map(([t]) => t).join(', ')}, o quita tipo.`)
  return codigo
}

const todosLosCampos = (a: ActoSectorial): string => `${a.tipo} ${a.numero} ${a.anio} ${a.fecha} ${a.epigrafe}`

export const porTexto = (xs: ReadonlyArray<ActoSectorial>, texto = '', campos = todosLosCampos): ActoSectorial[] => {
  const aguja = paraComparar(texto)
  return xs.filter((a) => paraComparar(campos(a)).includes(aguja))
}

export const porAnio = (xs: ReadonlyArray<ActoSectorial>, anio: string | undefined): ActoSectorial[] => xs.filter((a) => !anio || a.anio === anio)

/** El criterio de año de la cascada: un acto sin año legible se conserva. Toda fuente lo aplica antes de recortar a `limite`. */
export const delAnio = (xs: ReadonlyArray<ActoSectorial>, anio: string | undefined): ActoSectorial[] => xs.filter((a) => !anio || !a.anio || a.anio === anio)

export const porAnioDesc = (xs: ReadonlyArray<ActoSectorial>): ActoSectorial[] => [...xs].sort((a, b) => (a.anio === b.anio ? 0 : a.anio < b.anio ? 1 : -1))

function similitud(a: string, b: string): number {
  const palabras = (s: string): string[] => paraComparar(s).split(' ').filter(Boolean)
  const [xs, ys] = [palabras(a), palabras(b)]
  if (!xs.length || !ys.length) return xs.length === ys.length ? 1 : 0
  const cuenta = new Map<string, number>()
  for (const y of ys) cuenta.set(y, (cuenta.get(y) ?? 0) + 1)
  const comunes = xs.filter((x) => {
    const n = cuenta.get(x) ?? 0
    cuenta.set(x, n - 1)
    return n > 0
  })
  return (2 * comunes.length) / (xs.length + ys.length)
}

export function fusionar(items: ReadonlyArray<ActoSectorial>): { items: ActoSectorial[]; fusionadas: number } {
  const vistos = new Map<string, string>()
  const unicos = items.filter((a) => {
    const clave = `${a.tipo}|${a.numero}|${a.anio}`
    const previo = vistos.get(clave)
    if (previo !== undefined && similitud(previo, a.epigrafe) >= 0.6) return false
    vistos.set(clave, a.epigrafe)
    return true
  })
  return { items: unicos, fusionadas: items.length - unicos.length }
}

type Datos = Partial<ActoSectorial> & { readonly epigrafe: string }

export const acto = (d: Datos & { readonly url: string }): ActoSectorial => ({ ...d, tipo: d.tipo || 'Norma', numero: d.numero ?? '', anio: d.anio ?? '', fecha: d.fecha || d.anio || '' })

/** Un acto por fila con enlace; sin `repetidos`, cada URL sale una vez. */
export function actosDe(
  p: Pick<Pagina, 'raiz'>,
  o: {
    readonly filas: string | Nodo
    readonly base: string
    readonly falta?: string
    readonly ninguna?: string
    readonly enlace?: string | ((fila: Nodo) => string | undefined)
    readonly url?: (href: string) => string
    readonly saltar?: (texto: string) => boolean
    readonly repetidos?: true
    leer(fila: Nodo, url: string): Datos | null
  },
): ActoSectorial[] {
  const filas = typeof o.filas === 'string' ? p.raiz.find(o.filas) : o.filas
  if (!filas.length && o.falta) throw new CanarioError(o.falta)
  const { enlace } = o
  const hrefDe = typeof enlace === 'function' ? enlace : (f: Nodo) => (enlace ? f.find(enlace).first() : f).attr('href')
  const vistos = new Set<string>()
  const actos: ActoSectorial[] = []
  filas.cada((fila) => {
    const href = hrefDe(fila)?.trim()
    if (!href || o.saltar?.(limpio(fila))) return
    const url = o.url ? o.url(href) : new URL(href, o.base).toString()
    if (vistos.has(url)) return
    if (!o.repetidos) vistos.add(url)
    const datos = o.leer(fila, url)
    if (datos) actos.push(acto({ url, ...datos }))
  })
  if (filas.length && !actos.length && o.ninguna) throw new CanarioError(o.ninguna)
  return actos
}

const NUMERADO = (tipos: string): RegExp => new RegExp(String.raw`^(${tipos})\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b`, 'i')

/** Número y año de un título; `tipos` admite además «Tipo No. 12», que `identidadDeTitulo` no lee. */
export function identificar(titulo: string, tipos = ''): { tipo?: string; crudo?: string; numero: string; anio: string } {
  const id = identidadDeTitulo(titulo)
  const m = tipos ? NUMERADO(tipos).exec(titulo) : null
  return { tipo: id?.tipo, crudo: m?.[1], numero: id?.numero ?? m?.[2] ?? '', anio: id?.anio || primerAnio(m ? titulo.slice(m[0].length) : titulo) }
}

const PAGINAS_LEIDAS = 40

/** Un lector que pide e interpreta cada página una sola vez por hora: lo que devuelve depende solo de la clave. */
export function leerUnaVez<A extends ReadonlyArray<unknown>, T extends object>(leer: (...claves: A) => Promise<T>): (...claves: A) => Promise<T> {
  const leidas = new Memoria<T>({ entradas: PAGINAS_LEIDAS })
  return (...claves) => leidas.recordar(claves, TTL_BUSQUEDA_MS, () => leer(...claves))
}

type PaginaAnual = { readonly anio: string; readonly url: string }

/** Las páginas que un portal separa por año, leídas de su propio índice. */
export const indiceAnual = leerUnaVez(async (quien: string, indice: string, enlaces: string): Promise<PaginaAnual[]> => {
  const { cuerpo } = await pedirOk(`El portal de ${quien}`, indice)
  const paginas = cargar(cuerpo).find(enlaces).mapa((a): PaginaAnual | null => {
    const url = new URL(a.attr('href') ?? '', indice).toString()
    const anio = (/\b\d{4}$/.exec(limpio(a)) ?? /\b\d{4}$/.exec(url))?.[0]
    return anio ? { anio, url } : null
  })
  if (!paginas.length) throw new CanarioError(`el índice de ${quien} (${indice}) ya no enlaza sus páginas por año`)
  return [...new Map(paginas.map((p) => [p.url, p])).values()]
})

/** Las páginas del año pedido: lo elige quien consulta y, si falta o no existe, el error dice cuáles hay. */
export function delAnioPedido<P extends { readonly anio: string }>(quien: string, paginas: ReadonlyArray<P>, anio: string | undefined): readonly [P, ...P[]] {
  const [primera, ...otras] = paginas.filter((p) => p.anio === anio)
  if (primera) return [primera, ...otras]
  const publicados = [...new Set(paginas.map((p) => p.anio))].sort().reverse().join(', ')
  throw new ArgumentoInvalidoError(`${anio ? `${quien} no publica el año ${anio}` : `${quien} publica por año: indica anio`}. Años publicados: ${publicados}.`)
}

type Leida = { readonly actos: ReadonlyArray<ActoSectorial>; readonly declarado?: number }

const lectorDe = (f: Listado) =>
  leerUnaVez(async (p: Pedido): Promise<Leida> => {
    const { url, tipo = '', anio, texto, ...opciones } = p
    const { cuerpo } = await pedirOk(`El portal de ${f.emisor ?? f.nombre}`, url, opciones)
    const pagina: Pagina = { url, tipo, anio, texto, raiz: cargar(cuerpo), html: cuerpo }
    return { actos: f.extraer(pagina), declarado: f.declara?.(pagina) }
  })

async function buscarListado(f: Listado, leer: ReturnType<typeof lectorDe>, o: OpcionesSectorial): ReturnType<Adaptador['buscar']> {
  const paginas = await Promise.all((await f.paginas(o)).map((p) => leer(p)))
  const leidos = paginas.flatMap((p) => p.actos)
  const utiles = f.descartar ? leidos.filter((a) => !f.descartar?.(a)) : leidos
  const { items: unicos, fusionadas } = f.fusionar ? fusionar(utiles) : { items: utiles, fusionadas: 0 }
  const filtrados = delAnio(f.filtrar ? f.filtrar(unicos, o) : porAnio(porTexto(unicos, o.texto, f.campos), o.anio), o.anio)
  const delTipo = f.enOrdenDelPortal ? filtrados : filtrarPorTipo(filtrados, o.tipo)
  const ordenados = f.enOrdenDelPortal || o.texto ? delTipo : porAnioDesc(delTipo)
  const r: Recuento = { leidos: leidos.length, fusionadas, descartados: leidos.length - utiles.length, total: ordenados.length, declarado: paginas.map((p) => p.declarado) }
  return { items: ordenados.slice(0, o.limite), total: f.total ? f.total(r, o) : r.total, nota: f.nota?.(r, o) }
}

export function deListado(f: Listado): Adaptador {
  const leer = lectorDe(f)
  return regulador({ ...f, buscar: (o) => buscarListado(f, leer, o) })
}
