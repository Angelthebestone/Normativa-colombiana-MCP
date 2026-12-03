/**
 * Motor de los listados HTML sectoriales: pide las páginas que declara el
 * regulador, lee cada acto con su `leer`, filtra en local lo que el portal no
 * filtró, fusiona la misma norma listada dos veces y recorta. Lo único que
 * cambia de un portal a otro —URLs, selectores, de dónde salen número y año—
 * vive en la fila de su regulador, no aquí.
 */
import type * as cheerio from 'cheerio/slim'

import { cargar } from '../../nucleo/parse/limpieza.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { claveActo, similitudEpigrafes } from '../../nucleo/deduplicar.ts'
import { pedir } from '../../nucleo/http.ts'
import type { ActoSectorial, Adaptador, Metadatos, OpcionesSectorial, ResultadoSectorial } from '../sectorial.ts'
import { regulador } from '../sectorial.ts'

const POR_DEFECTO = 20
const TOPE = 100

/** Una página que hay que pedir y, si la ruta la dedica a un tipo, cuál es. */
export type Pedido = { readonly url: string; readonly tipo?: string | undefined; readonly timeout?: number | undefined }

/** La página ya cargada: el cuerpo crudo va aparte porque algunos canarios miran el HTML tal cual. */
export type Pagina = Pedido & { readonly $: cheerio.CheerioAPI; readonly cuerpo: string; readonly tipo: string }

/** Lo que la respuesta debe poder contar cuando ya se filtró y se recortó. */
export type Recuento = {
  readonly coinciden: number
  readonly mostrados: number
  readonly fusionadas: number
  readonly paginas: readonly Pagina[]
}

/**
 * Una fila de la tabla: los metadatos del regulador y cómo se lee su listado.
 * Todo lo que la fila no declara tiene un valor por defecto razonable, así que
 * añadir un regulador de esta familia es añadir el objeto, sin tocar el motor.
 */
export type Listado = {
  /** Páginas de esta consulta, en orden de lectura. */
  paginas(opts: OpcionesSectorial): ReadonlyArray<Pedido>
  /** Los actos de una página. Lanza `CanarioError` si la página ya no es la de siempre. */
  leer(pagina: Pagina, opts: OpcionesSectorial): ActoSectorial[]
  /** Filtro local de lo que el portal no filtró; por defecto, `texto` sobre todos los campos. */
  filtrar?(xs: ActoSectorial[], opts: OpcionesSectorial): ActoSectorial[]
  /** Marca las filas que el portal lista dos veces con enlaces distintos. */
  fusionar?: true
  /** 'local' cuando el portal no pagina y el recorte por `pagina` lo hace este motor. */
  recorte?: 'local'
  /** Consejo del aviso de recorte: el que de verdad sirve para ver más en este portal. */
  aviso?: 'pagina' | 'limite'
  /** Separador de varias URLs en `url`; por defecto, ' , '. */
  unir?: string
  /** Total declarado por el portal; por defecto, los que coinciden. `undefined` lo omite. */
  total?(r: Recuento, opts: OpcionesSectorial): number | undefined
  /** Nota propia del portal, antes del aviso de recorte. */
  nota?(r: Recuento, opts: OpcionesSectorial): string | undefined
}

export type Recorte = { readonly pagina: number; readonly limite: number }

/** Página y tope ya saneados: los que la respuesta debe devolver. */
export const recorteDe = (o: OpcionesSectorial): Recorte => ({
  pagina: Math.max(1, Math.trunc(o.pagina ?? 1)),
  limite: Math.min(Math.max(o.limite ?? POR_DEFECTO, 1), TOPE),
})

/** Recorta un listado que llega entero, porque el portal no pagina por sí mismo. */
export const enPaginas = (xs: readonly ActoSectorial[], { pagina, limite }: Recorte): ActoSectorial[] =>
  xs.slice((pagina - 1) * limite, pagina * limite)

/** Recorta la página que el portal ya sirvió. */
export const enPaginaServida = (xs: readonly ActoSectorial[], limite: number): ActoSectorial[] => xs.slice(0, limite)

/** Filtra por texto sin tildes en los campos que declara cada regulador. */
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

/** Los campos donde mira `texto` cuando el regulador no dice otra cosa. */
export const todosLosCampos = (a: ActoSectorial): string => `${a.tipo} ${a.numero} ${a.anio} ${a.fecha} ${a.epigrafe}`

/**
 * Fusiona la misma norma listada dos veces con enlaces distintos, salvo que los
 * epígrafes difieran materialmente: dos actos con el mismo tipo, número y año
 * pero asuntos distintos no son el mismo.
 */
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

/** «Coinciden N; se muestran M» con el consejo que corresponda a cada fuente. */
export function avisoDeRecorte(total: number, mostrados: number, consejo: 'pagina' | 'limite'): string | undefined {
  if (total <= mostrados) return undefined
  return consejo === 'pagina'
    ? `Coinciden ${total}; se muestran ${mostrados}. Usa pagina para ver más.`
    : `Coinciden ${total}; se muestran ${mostrados}. Sube limite para ver más.`
}

/** La página pedida, cargada y con el cuerpo crudo para los canarios de texto. */
async function cargarPagina({ url, tipo, timeout = 40_000 }: Pedido, fuente: string): Promise<Pagina> {
  const r = await pedir(url, timeout)
  if (r.status !== 200) throw new Error(`El portal de ${fuente} respondió ${r.status} al pedir ${url}.`)
  return { url, tipo: tipo ?? '', $: cargar(r.cuerpo), cuerpo: r.cuerpo }
}

/** Corre la fila de un regulador y arma la respuesta con lo que ella declara. */
async function buscarListado(fila: Listado & Metadatos, opts: OpcionesSectorial): Promise<ResultadoSectorial> {
  const pedidos = fila.paginas(opts)
  const paginas = await Promise.all(pedidos.map((p) => cargarPagina(p, fila.nombre)))
  const leidos = paginas.flatMap((p) => fila.leer(p, opts))
  // La fusión va antes del filtro: las filas repetidas las repite el portal, no
  // la consulta, y fusionar después haría que el mismo listado contara distinto
  // según lo que se buscara.
  const { items: unicos, fusionadas } = fila.fusionar === true ? fusionar(leidos) : { items: leidos, fusionadas: 0 }
  const items = fila.filtrar ? fila.filtrar(unicos, opts) : porTexto(unicos, opts.texto, todosLosCampos)

  const recorte = recorteDe(opts)
  const mostrados = fila.recorte === 'local' ? enPaginas(items, recorte) : enPaginaServida(items, recorte.limite)
  const r: Recuento = { coinciden: items.length, mostrados: mostrados.length, fusionadas, paginas }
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

/** Monta el adaptador de un listado a partir de su fila y sus metadatos. */
export const deListado = (fila: Listado & Metadatos): Adaptador =>
  regulador({
    id: fila.id,
    nombre: fila.nombre,
    sector: fila.sector,
    portal: fila.portal,
    tiposDocumento: fila.tiposDocumento,
    advertencia: fila.advertencia,
    buscar: (opts) => buscarListado(fila, opts),
  })
