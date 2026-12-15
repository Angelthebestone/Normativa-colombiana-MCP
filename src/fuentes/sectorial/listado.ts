import type * as cheerio from 'cheerio/slim'

import { cargar } from '../../nucleo/parse/limpieza.ts'
import { filtrarPorTipo } from '../../nucleo/norma/identidad.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { claveActo, similitudEpigrafes } from './deduplicar.ts'
import { pedir } from '../../nucleo/http/index.ts'
import type { ActoSectorial, Adaptador, Metadatos, OpcionesSectorial, ResultadoSectorial } from './adaptador.ts'
import { regulador } from './adaptador.ts'

const POR_DEFECTO = 20
const TOPE = 100

export type Pedido = { readonly url: string; readonly tipo?: string | undefined; readonly timeout?: number | undefined }

export type Pagina = Pedido & { readonly $: cheerio.CheerioAPI; readonly cuerpo: string; readonly tipo: string }

type Recuento = {
  readonly coinciden: number
  readonly mostrados: number
  readonly fusionadas: number
  readonly descartados: number
  readonly paginas: readonly Pagina[]
}

export type Listado = {
  paginas(opts: OpcionesSectorial): ReadonlyArray<Pedido>
  leer(pagina: Pagina, opts: OpcionesSectorial): ActoSectorial[]
  filtrar?(xs: ActoSectorial[], opts: OpcionesSectorial): ActoSectorial[]
  descartar?(a: ActoSectorial): boolean
  fusionar?: true
  recorte?: 'local'
  aviso?: 'pagina' | 'limite'
  unir?: string
  total?(r: Recuento, opts: OpcionesSectorial): number | undefined
  nota?(r: Recuento, opts: OpcionesSectorial): string | undefined
}

type Recorte = { readonly pagina: number; readonly limite: number }

export const recorteDe = (o: OpcionesSectorial): Recorte => ({
  pagina: Math.max(1, Math.trunc(o.pagina ?? 1)),
  limite: Math.min(Math.max(o.limite ?? POR_DEFECTO, 1), TOPE),
})

export const enPaginas = (xs: readonly ActoSectorial[], { pagina, limite }: Recorte): ActoSectorial[] =>
  xs.slice((pagina - 1) * limite, pagina * limite)

export const enPaginaServida = (xs: readonly ActoSectorial[], limite: number): ActoSectorial[] => xs.slice(0, limite)

export const porTexto = (
  xs: readonly ActoSectorial[],
  texto: string | undefined,
  campos: (a: ActoSectorial) => string,
): ActoSectorial[] => {
  const aguja = sinTildes(texto?.trim() ?? '').toLowerCase()
  return aguja ? xs.filter((a) => sinTildes(campos(a)).toLowerCase().includes(aguja)) : [...xs]
}

export const porAnio = (xs: readonly ActoSectorial[], anio: string | undefined): ActoSectorial[] =>
  anio ? xs.filter((a) => a.anio === anio) : [...xs]

// Los portales agrupan por tipo; un listado sin palabras se ordena por año para que lo más reciente vaya primero.
export const porAnioDesc = (xs: readonly ActoSectorial[]): ActoSectorial[] =>
  [...xs].sort((a, b) => (a.anio === b.anio ? 0 : a.anio < b.anio ? 1 : -1))

export const todosLosCampos = (a: ActoSectorial): string => `${a.tipo} ${a.numero} ${a.anio} ${a.fecha} ${a.epigrafe}`

export const filtrarPorTextoYAnio = (xs: readonly ActoSectorial[], o: OpcionesSectorial): ActoSectorial[] =>
  porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio)

export function fusionar(items: readonly ActoSectorial[]): { items: ActoSectorial[]; fusionadas: number } {
  const unicos: ActoSectorial[] = []
  const vistos = new Map<string, string>()
  let fusionadas = 0
  for (const a of items) {
    const clave = claveActo(a)
    const previo = vistos.get(clave)
    if (previo !== undefined && similitudEpigrafes(previo, a.epigrafe) >= 0.6) {
      fusionadas++
      continue
    }
    vistos.set(clave, a.epigrafe)
    unicos.push(a)
  }
  return { items: unicos, fusionadas }
}

export function avisoDeRecorte(total: number, mostrados: number, consejo: 'pagina' | 'limite'): string | undefined {
  if (total <= mostrados) return undefined
  return consejo === 'pagina'
    ? `Coinciden ${total}; se muestran ${mostrados}. Usa pagina para ver más.`
    : `Coinciden ${total}; se muestran ${mostrados}. Sube limite para ver más.`
}

async function cargarPagina({ url, tipo, timeout = 40_000 }: Pedido, fuente: string): Promise<Pagina> {
  const r = await pedir(url, timeout)
  if (r.status !== 200) throw new Error(`El portal de ${fuente} respondió ${r.status} al pedir ${url}.`)
  return { url, tipo: tipo ?? '', $: cargar(r.cuerpo), cuerpo: r.cuerpo }
}

async function buscarListado(fila: Listado & Metadatos, opts: OpcionesSectorial): Promise<ResultadoSectorial> {
  const pedidos = fila.paginas(opts)
  const paginas = await Promise.all(pedidos.map((p) => cargarPagina(p, fila.nombre)))
  const leidos = paginas.flatMap((p) => fila.leer(p, opts))
  const descartar = fila.descartar
  const utiles = descartar ? leidos.filter((a) => !descartar(a)) : leidos
  const { items: unicos, fusionadas } = fila.fusionar === true ? fusionar(utiles) : { items: utiles, fusionadas: 0 }
  const items = fila.filtrar ? fila.filtrar(unicos, opts) : porTexto(unicos, opts.texto, todosLosCampos)
  const delTipo = filtrarPorTipo(items, opts.tipo)
  const ordenados = opts.texto ? delTipo : porAnioDesc(delTipo)

  const recorte = recorteDe(opts)
  const mostrados = fila.recorte === 'local' ? enPaginas(ordenados, recorte) : enPaginaServida(ordenados, recorte.limite)
  const r: Recuento = {
    coinciden: ordenados.length,
    mostrados: mostrados.length,
    fusionadas,
    descartados: leidos.length - utiles.length,
    paginas,
  }
  const total = fila.total ? fila.total(r, opts) : r.coinciden
  const notas = [fila.nota?.(r, opts), fila.aviso ? avisoDeRecorte(r.coinciden, r.mostrados, fila.aviso) : undefined].filter(
    (n): n is string => Boolean(n),
  )

  return {
    items: mostrados,
    ...(total === undefined ? {} : { total }),
    url: pedidos.map((p) => p.url).join(fila.unir ?? ' , '),
    ...(notas.length ? { nota: notas.join(' ') } : {}),
  }
}

export const deListado = (fila: Listado & Metadatos): Adaptador =>
  regulador({
    id: fila.id,
    nombre: fila.nombre,
    sector: fila.sector,
    portal: fila.portal,
    ...(fila.acceso ? { acceso: fila.acceso } : {}),
    tiposDocumento: fila.tiposDocumento,
    advertencia: fila.advertencia,
    ...(fila.dominiosDocumento ? { dominiosDocumento: fila.dominiosDocumento } : {}),
    ...(fila.lectura ? { lectura: fila.lectura } : {}),
    ...(fila.cobertura ? { cobertura: fila.cobertura } : {}),
    ...(fila.limitaciones ? { limitaciones: fila.limitaciones } : {}),
    ...(fila.areas ? { areas: fila.areas } : {}),
    ...(fila.canario ? { canario: fila.canario } : {}),
    buscar: (opts) => buscarListado(fila, opts),
  })
