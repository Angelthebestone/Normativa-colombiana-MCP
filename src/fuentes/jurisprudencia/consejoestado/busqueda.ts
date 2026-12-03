import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { limpiarTermino } from '../../../nucleo/parse/texto.ts'
import { pedir } from '../../../nucleo/http.ts'
import { enlaceBusqueda } from './enlaces.ts'
import { parsear, RAIZ } from './listado.ts'
import { contienenTodas, type Providencia } from './providencia.ts'

export async function buscar(
  texto: string,
  limite = 5,
  pagina = 1,
  exacto = true,
  deps: { pedir?: typeof pedir } = {},
): Promise<{
  paginas: number
  pagina: number
  items: Providencia[]
  url: string
  nota?: string | undefined
  omitidos: number
  ampliada?: boolean
}> {
  const q = limpiarTermino(texto)
  if (!q) throw new Error('Indica un término para buscar en el Consejo de Estado.')
  const pedirHttp = deps.pedir ?? pedir

  // El enlace cuenta las páginas desde cero; hacia fuera se numeran desde uno, como las rotula la página.
  const n = Math.max(1, Math.trunc(pagina))
  const url = enlaceBusqueda(q, n - 1, exacto)
  const r = await pedirHttp(url, 120_000)

  // Un 500 de SAMAI es su backend agotando el tiempo ("The wait operation timed out"), no un
  // cambio de marcado: culpar a la estructura del portal manda a actualizar la extensión en vano.
  if (r.status >= 500) {
    throw new Error(
      `SAMAI no respondió a tiempo (error ${r.status}): su buscador agota el tiempo con consultas amplias. ` +
        `Vuelve a intentarlo, o usa un término más específico. No es que no haya providencias.`,
    )
  }
  if (r.status !== 200) throw new Error(`SAMAI respondió ${r.status}.`)

  const res = parsear(r.cuerpo, Math.min(Math.max(limite, 1), 10), url)

  // Un 200 no prueba nada, así que el canario mira el contenido. Con armazón y sin filas es cero
  // resultados (medido con «qwertyzzz»: 200, sin rótulo, con `ResultadoBusqueda1`).
  if (res.paginas < 0) {
    if (/ResultadoBusqueda1/.test(r.cuerpo) && !new RegExp(`${RAIZ}HypRadicado_\\d+"`).test(r.cuerpo)) res.paginas = 0
    else {
      throw new CanarioError(
        'SAMAI respondió sin el rótulo de paginación: el enlace permanente de búsqueda dejó de devolver resultados',
      )
    }
  }
  // Con paginación y sin ninguna fila legible el fallo es del parseo: parece "no hay providencias".
  if (!res.items.length && res.paginas > 0 && n <= res.paginas) {
    throw new CanarioError(
      `SAMAI dice tener ${res.paginas} página(s) de resultados pero no se pudo leer ninguna providencia ` +
        `(los identificadores del repetidor cambiaron)`,
    )
  }

  // Escalera de precisión: la frase exacta primero y, solo si no devuelve nada, OR diciendo que se
  // amplió. Sin esto, "no existe esa frase" se lee como "no hay nada sobre esto", y la segunda es falsa.
  if (!res.items.length && exacto && q.trim().split(/\s+/).length > 1) {
    const urlOr = enlaceBusqueda(q, n - 1, false)
    const r2 = await pedirHttp(urlOr, 120_000)
    if (r2.status >= 500) {
      throw new Error(
        `SAMAI no respondió a tiempo (error ${r2.status}) en la búsqueda ampliada. Vuelve a intentarlo.`,
      )
    }
    if (r2.status === 200) {
      const resOr = parsear(r2.cuerpo, Math.min(Math.max(limite, 1), 10), urlOr)
      if (resOr.items.length) {
        return {
          ...resOr,
          pagina: n,
          url: urlOr,
          omitidos: 0,
          ampliada: true,
          nota:
            `AVISO: la frase exacta "${q}" no apareció en ninguna providencia de esta página. Lo que sigue es una ` +
            `búsqueda AMPLIADA, con las palabras unidas por OR, así que puede incluir providencias que solo ` +
            `comparten alguna palabra suelta y el número de páginas NO mide pertinencia. Verifica la pertinencia ` +
            `de cada una antes de citarla.`,
        }
      }
    }
  }

  // SAMAI une los términos con OR, así que exigir TODOS es un filtro local sobre el texto publicado.
  // En el modo ampliado (OR) no se exigen todos: la ampliación ya es el aviso.
  const { items, exigidos, omitidos } = exacto
    ? contienenTodas(res.items, q)
    : { items: res.items, exigidos: [] as string[], omitidos: 0 }
  const nota =
    exacto && exigidos.length >= 2
      ? `Se exigieron TODOS los términos (${exigidos.join(', ')}) sobre el problema jurídico, la respuesta y la nota ` +
        `de relatoría: esto es un filtro local de pertinencia.`
      : !exacto
        ? `Modo ampliado (OR): el número de páginas NO mide pertinencia, solo cuántas providencias contienen ` +
          `alguna de las palabras. Repite con exacto=true para contar la frase.`
        : undefined

  return { ...res, items, pagina: n, url, ...(nota ? { nota } : {}), omitidos }
}

/**
 * `buscar` no sirve aquí: su canario exige `PaginaActualLabel`, que medido el 2026-09-28 no aparece en una consulta
 * por radicado. Este mira el armazón y las filas. SAMAI tokeniza, así que se filtra por identidad; un vacío con
 * armazón no es un fallo: solo titula una parte de los procesos.
 */
export async function porRadicado(formateado: string): Promise<{ items: Providencia[]; url: string }> {
  // Una sola página y CON guiones, que es como SAMAI lo indexa: el radicado es una frase, no una consulta.
  const url = enlaceBusqueda(formateado, 0, true)
  const r = await pedir(url, 120_000)

  // Un 500 es su consulta agotando el tiempo, no un cambio de marcado.
  if (r.status >= 500) {
    throw new Error(
      `SAMAI no respondió a tiempo (error ${r.status}): su buscador agota el tiempo con consultas amplias. ` +
        `Vuelve a intentarlo. No es que no haya providencias.`,
    )
  }
  if (r.status !== 200) throw new Error(`SAMAI respondió ${r.status}.`)

  const res = parsear(r.cuerpo, 10, url)
  // Las filas se cuentan del HTML crudo, no de `items`: si están pero no se leen, `items` viene vacío.
  const hayFilas = new RegExp(`${RAIZ}HypRadicado_\\d+"`).test(r.cuerpo)
  const hayArmazon = /ResultadoBusqueda1/.test(r.cuerpo)

  // Sin el armazón la respuesta ni siquiera es la página de resultados: es un cambio de marcado.
  if (!res.items.length && !hayArmazon) {
    throw new CanarioError(
      'SAMAI respondió sin el armazón de resultados: el enlace permanente de búsqueda dejó de devolver resultados',
    )
  }
  // Con armazón y filas, pero ninguna legible: el fallo es del parseo y parece "no hay providencias".
  if (!res.items.length && hayFilas) {
    throw new CanarioError(
      `SAMAI devolvió filas de resultados pero no se pudo leer ninguna providencia ` +
        `(los identificadores del repetidor cambiaron)`,
    )
  }

  const pedido = formateado.replace(/\D/g, '')
  const items = res.items.filter((p) => p.radicado.replace(/\D/g, '') === pedido)
  return { items, url }
}
