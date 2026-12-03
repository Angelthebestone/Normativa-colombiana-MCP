import { BASE_GESTOR, parseResultados, type Resultado } from '../../nucleo/parse/gestor.ts'
import { sinTildes, tieneTildes } from '../../nucleo/parse/texto.ts'
import { obtener, poner, TTL_BUSQUEDA_MS } from '../../nucleo/cache.ts'
import { entero, traer } from './portal.ts'
import { resolver } from './catalogos.ts'
import { quitarStopwords } from './terminos.ts'

export type Filtros = {
  palabras?: string | undefined
  tipo?: string | number | undefined
  numero?: string | number | undefined
  anio?: string | number | undefined
}

/**
 * La búsqueda avanzada del portal, con su respuesta recordada `TTL_BUSQUEDA_MS`: la cascada repite
 * la misma búsqueda cada vez que se cita la misma norma. Solo se recuerda lo que devolvió resultados: un vacío puede ser un
 * fallo pasajero del portal y se vuelve a preguntar. Se guardan y devuelven copias del arreglo, porque los
 * llamadores lo ordenan y recortan.
 */
async function consultar(
  p: URLSearchParams,
  termino = '',
  leer: (url: string) => Promise<string> = traer,
): Promise<{ total: number; items: Resultado[] }> {
  p.set('t', 'ejecuta_busqueda_avanzada2')
  const clave = `gestor:buscar:${p}|${termino}`
  const guardado = obtener(clave) as { total: number; items: Resultado[] } | null
  if (guardado) return { total: guardado.total, items: [...guardado.items] }
  const r = parseResultados(await leer(`${BASE_GESTOR}/gestion/funphp/funajax.php?${p}`), termino)
  if (r.items.length) poner(clave, { total: r.total, items: [...r.items] }, TTL_BUSQUEDA_MS)
  return r
}

/** Los filtros de la llamada en los campos del portal, con lo que no se pudo aplicar. */
async function parametros(f: Filtros): Promise<{ p: URLSearchParams; notas: string[] }> {
  const p = new URLSearchParams()
  const notas: string[] = []
  if (f.palabras) {
    const { usadas, descartadas } = quitarStopwords(f.palabras)
    p.set('palabras', usadas)
    if (descartadas.length) notas.push(`Se ignoraron palabras vacías (${descartadas.join(', ')}): el buscador del portal las une con OR e inundan el resultado.`)
  }
  if (f.tipo !== undefined && f.tipo !== '') {
    const id = await resolver(f.tipo, 'tipos')
    if (id) p.set('tipdoc', id)
    else notas.push(`El Gestor no tiene el tipo "${f.tipo}"; se buscó sin filtrar por tipo.`)
  }
  const num = entero(f.numero)
  const anio = entero(f.anio)
  if (num) p.set('nrodoc', num)
  if (anio) p.set('ano', anio)
  return { p, notas }
}

export async function buscar(
  f: Filtros,
  deps: { leer?: (url: string) => Promise<string> } = {},
): Promise<{ total: number; items: Resultado[]; nota?: string | undefined }> {
  const { p, notas } = await parametros(f)
  if (![...p.keys()].length) throw new Error('Indica al menos un filtro o unas palabras para buscar.')

  let { total, items } = await consultar(p, f.palabras ?? '', deps.leer)

  // `gestión` (18 resultados) y `gestion` (3) son conjuntos distintos: el portal
  // no normaliza tildes, así que se consultan ambas y se unen.
  if (f.palabras && tieneTildes(p.get('palabras') ?? '')) {
    const p2 = new URLSearchParams(p)
    p2.set('palabras', sinTildes(p.get('palabras')!))
    try {
      const otra = await consultar(p2, f.palabras ?? '', deps.leer)
      const vistos = new Set(items.map((i) => i.id))
      const extra = otra.items.filter((i) => !vistos.has(i.id))
      if (extra.length) {
        items = [...items, ...extra]
        total += extra.length
        notas.push('Se unieron los resultados con y sin tildes: el portal los trata como búsquedas distintas.')
      }
    } catch {
      /* la variante sin tildes es un extra; si falla, seguimos con lo que hay */
    }
  }

  // El buscador une los términos con OR: conviene saber cuáles aparecieron de
  // verdad, o "zopilote interconectado" parece haber encontrado zopilotes.
  if (f.palabras && items.length) {
    const heno = sinTildes(items.map((i) => `${i.titulo} ${i.resumen}`).join(' ')).toLowerCase()
    const ausentes = (p.get('palabras') ?? '')
      .split(' ')
      .filter((t) => t && !heno.includes(sinTildes(t).toLowerCase()))
    if (ausentes.length) {
      notas.push(
        `Atención: ${ausentes.map((t) => `"${t}"`).join(' y ')} no aparece en ningún resultado — ` +
          `el portal une los términos con OR, así que coincidió solo el resto.`,
      )
    }
  }

  return { total, items, nota: notas.join(' ') || undefined }
}
