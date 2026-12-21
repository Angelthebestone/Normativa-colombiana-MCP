import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import { limpiarTermino, sinTildes } from '../../../nucleo/parse/texto.ts'
import { BUSCADOR, aProvidencia, pedirJson } from './relatoria.ts'
import { prefijo, type Providencia, type TipoProvidencia } from './providencia.ts'

const frecuencia = (palabra: string): number => FRECUENCIA.get(sinTildes(palabra).toLowerCase()) ?? 0

function nucleosDelTermino(termino: string): string[] {
  const minusculas = termino.split(' ').filter(Boolean).map((p) => p.toLowerCase())
  const candidatas = [...new Set(sinVacias(minusculas))]
  if (candidatas.length <= 1) return []
  return candidatas.sort((a, b) => frecuencia(a) - frecuencia(b) || b.length - a.length)
}

const MAXIMO_NUCLEOS = 3

const FRECUENCIA = new Map<string, number>([
  ['debido', 36954], ['proceso', 47149], ['inspeccion', 6637], ['policia', 7744], ['querella', 987],
  ['amparo', 30025], ['policivo', 1944], ['mora', 6554], ['policiva', 1944], ['plazo', 17553],
  ['razonable', 20177], ['diligencia', 13682], ['lanzamiento', 495], ['irregular', 5264],
  ['incumplimiento', 17211], ['orden', 45443], ['desalojo', 970], ['omision', 23007],
  ['autoridad', 40660], ['hecho', 41577], ['superado', 9721], ['accion', 44222],
  ['cumplimiento', 41045], ['entrega', 10861], ['ficticia', 1395], ['renuencia', 1449],
])

const BLOQUE = 100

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
): Promise<Consulta> {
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
  if (pagina > 1) p.set('pagina', String(pagina))

  const { json, avisoFlexible } = await pedirJson(`${BUSCADOR}?${p}`)
  const hits = Array.isArray(json) ? undefined : json?.data?.hits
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

  return combinarNucleos(nucleosDelTermino(termino), { desde, hasta, pagina, avisoFlexible })
}

type Consulta = {
  total: number
  items: Providencia[]
  avisoFlexible: boolean
  nucleos?: string[]
  enTodos?: number
}

async function combinarNucleos(
  candidatos: ReadonlyArray<string>,
  o: { desde: string | undefined; hasta: string | undefined; pagina: number; avisoFlexible: boolean },
): Promise<Consulta> {
  const usados: string[] = []
  const cuentas = new Map<string, { p: Providencia; n: number; orden: number }>()
  let total = 0
  for (const nucleo of candidatos.slice(0, MAXIMO_NUCLEOS)) {
    const r = await consultar(nucleo, o.desde, o.hasta, BLOQUE, o.pagina)
    if (!r.items.length) continue
    usados.push(nucleo)
    total = Math.max(total, r.total)
    for (const p of r.items) {
      const previa = cuentas.get(p.ruta)
      cuentas.set(p.ruta, { p, n: (previa?.n ?? 0) + 1, orden: previa?.orden ?? cuentas.size })
    }
  }
  if (!usados.length) return { total: 0, items: [], avisoFlexible: o.avisoFlexible }
  const ordenadas = [...cuentas.values()].sort((a, b) => b.n - a.n || a.orden - b.orden)
  const enTodos = ordenadas.filter((c) => c.n === usados.length).length
  return { total: Math.max(total, cuentas.size), items: ordenadas.map((c) => c.p), avisoFlexible: o.avisoFlexible, nucleos: usados, enTodos }
}

export async function buscar(opts: {
  termino: string
  desde?: string | undefined
  hasta?: string | undefined
  limite?: number | undefined
  tipos?: TipoProvidencia[] | undefined
  pagina?: number | undefined
}): Promise<{ total: number; items: Providencia[]; nucleos?: string[]; enTodos?: number; pagina: number; delTipo?: { revisadas: number; halladas: number } }> {
  const termino = limpiarTermino(opts.termino)
  if (!termino) throw new Error('Indica un término para buscar jurisprudencia.')

  const limite = Math.min(Math.max(opts.limite ?? 10, 1), 100)
  const pagina = Math.max(Math.trunc(opts.pagina ?? 1), 1)
  const quiere = opts.tipos?.length ? new Set(opts.tipos.map((t) => t.toUpperCase())) : null
  const maxprov = pagina > 1 || quiere ? BLOQUE : limite

  const r = await consultar(termino, opts.desde, opts.hasta, maxprov, pagina)
  const todas = quiere ? r.items.filter((x) => quiere.has(prefijo(x))) : r.items
  const combinada = r.nucleos ? { nucleos: r.nucleos, enTodos: r.enTodos ?? 0 } : {}
  const delTipo = quiere ? { delTipo: { revisadas: r.items.length, halladas: todas.length } } : {}
  return { total: r.total, items: todas.slice(0, limite), pagina, ...combinada, ...delTipo }
}
