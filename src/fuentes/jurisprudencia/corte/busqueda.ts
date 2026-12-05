import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import { limpiarTermino, sinTildes } from '../../../nucleo/parse/texto.ts'
import { BUSCADOR, aProvidencia, pedirJson } from './relatoria.ts'
import { prefijo, type Providencia, type TipoProvidencia } from './providencia.ts'

// El backend rompe «flexible» con varias palabras; reintenta por palabras de menor a mayor frecuencia.
// Una palabra fuera de la tabla se intenta primero (0): lo medido son palabras muy frecuentes (la menor, 495)
// y la más selectiva es la que puede devolver algo. Sin este respaldo el comparador restaba undefined y
// devolvía NaN, así que el orden quedaba en el de entrada.
const frecuencia = (palabra: string): number => FRECUENCIA.get(sinTildes(palabra).toLowerCase()) ?? 0

function nucleosDelTermino(termino: string): string[] {
  const candidatas = [...new Set(sinVacias(termino.split(' ').filter(Boolean)))]
  if (candidatas.length <= 1) return []
  return candidatas.sort((a, b) => frecuencia(a) - frecuencia(b))
}

// Medida el 2026-08-06 en la relatoría.
const FRECUENCIA = new Map<string, number>([
  ['debido', 36954], ['proceso', 47149], ['inspeccion', 6637], ['policia', 7744], ['querella', 987],
  ['amparo', 30025], ['policivo', 1944], ['mora', 6554], ['policiva', 1944], ['plazo', 17553],
  ['razonable', 20177], ['diligencia', 13682], ['lanzamiento', 495], ['irregular', 5264],
  ['incumplimiento', 17211], ['orden', 45443], ['desalojo', 970], ['omision', 23007],
  ['autoridad', 40660], ['hecho', 41577], ['superado', 9721], ['accion', 44222],
  ['cumplimiento', 41045], ['entrega', 10861], ['ficticia', 1395], ['renuencia', 1449],
])

// Medido el 2026-12-04: el orden cambia con maxprov, así que una página se pide entera (100) y `limite` solo recorta.
const BLOQUE = 100

// Con pagina=2 la relatoría echa rangomin:101 y arranca ahí: el documento del índice 100 queda fuera.
function comprobarPagina(json: { parametros?: { rangomin?: number } } | null, pagina: number): void {
  if (pagina <= 1) return
  const eco = json?.parametros?.rangomin
  const esperado = (pagina - 1) * BLOQUE + 1
  if (eco !== esperado) {
    throw new CanarioError(
      `la relatoría cambió su paginación: para la página ${pagina} esperaba rangomin=${esperado} y respondió ` +
        `${eco === undefined ? 'sin rangomin' : `rangomin=${eco}`}`,
    )
  }
}

async function consultar(
  termino: string,
  desde: string | undefined,
  hasta: string | undefined,
  maxprov: number,
  pagina: number,
): Promise<{ total: number; items: Providencia[]; avisoFlexible: boolean; nucleo?: string }> {
  const p = new URLSearchParams({
    searchOption: 'texto',
    fini: desde ?? '1992-01-01',
    ffin: hasta ?? '2100-12-31',
    buscar_por: termino,
    maxprov: String(maxprov),
    slop: '1',
    accion: 'search',
    tipo: 'json',
  })
  // Pagina 1 es la respuesta de siempre: no se manda el parámetro y se reutilizan las grabaciones.
  if (pagina > 1) p.set('pagina', String(pagina))

  const { json, avisoFlexible } = await pedirJson(`${BUSCADOR}?${p}`)
  const hits = Array.isArray(json) ? undefined : json?.data?.hits
  // Sin aviso flexible y sin bloque de resultados el portal cambió: no es un vacío.
  if (!avisoFlexible && !hits) {
    throw new CanarioError(
      json === null
        ? 'la relatoría no devolvió JSON en la búsqueda de providencias'
        : 'la respuesta de la relatoría no trae data.hits, el bloque de resultados',
    )
  }
  if (hits && !avisoFlexible) {
    comprobarPagina(Array.isArray(json) ? null : json, pagina)
    return {
      total: typeof hits.total?.value === 'number' ? hits.total.value : (hits.hits ?? []).length,
      items: (hits.hits ?? []).map(aProvidencia),
      avisoFlexible,
    }
  }

  for (const nucleo of nucleosDelTermino(termino)) {
    const r = await consultar(nucleo, desde, hasta, maxprov, pagina)
    if (r.items.length || r.total > 0) return { ...r, nucleo }
  }
  return { total: 0, items: [], avisoFlexible }
}

export async function buscar(opts: {
  termino: string
  desde?: string | undefined
  hasta?: string | undefined
  limite?: number | undefined
  tipos?: TipoProvidencia[] | undefined
  pagina?: number | undefined
}): Promise<{ total: number; items: Providencia[]; nucleo?: string; pagina: number }> {
  const termino = limpiarTermino(opts.termino)
  if (!termino) throw new Error('Indica un término para buscar jurisprudencia.')

  const limite = Math.min(Math.max(opts.limite ?? 10, 1), 100)
  const pagina = Math.max(Math.trunc(opts.pagina ?? 1), 1)
  const quiere = opts.tipos?.length ? new Set(opts.tipos.map((t) => t.toUpperCase())) : null
  // La API no filtra por tipo, así que se pide de más y se recorta localmente. Al paginar, el bloque es fijo:
  // mezclar tamaños cambia el orden y pierde documentos entre páginas.
  const maxprov = pagina > 1 ? BLOQUE : quiere ? Math.min(limite * 10, 100) : limite

  const r = await consultar(termino, opts.desde, opts.hasta, maxprov, pagina)
  const todas = quiere ? r.items.filter((x) => quiere.has(prefijo(x))) : r.items
  return { total: r.total, items: todas.slice(0, limite), pagina, ...(r.nucleo !== undefined ? { nucleo: r.nucleo } : {}) }
}
