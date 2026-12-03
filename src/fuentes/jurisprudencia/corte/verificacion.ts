import { poner, obtener, TTL_BUSQUEDA_MS } from '../../../nucleo/cache.ts'
import { parsearCita } from '../../../nucleo/citas/index.ts'
import { buscar } from './busqueda.ts'
import type { Providencia } from './providencia.ts'

/** Sin separadores y en mayúsculas: la relatoría guarda `SU.371/21` y quien cita escribe `SU-371/21`. */
const identidad = (s: string): string => s.replace(/[\s.\-/]/g, '').toUpperCase()

/**
 * La relatoría indexa cada forma distinto: la literal falla en las SU y «C-331 de 2023» encuentra lo que las
 * otras no (medido el 2026-09-28: 20 aciertos contra «no existe»).
 */
function formasDeSondeo(sentencia: string): string[] {
  const literal = sentencia.trim()
  const sinGuion = literal.replace(/-/g, '')
  const c = parsearCita(literal)
  const deAnio = c?.sentencia && c.anio ? `${c.sentencia.split('/')[0]} de ${c.anio}` : ''
  return [...new Set([literal, sinGuion, deAnio].filter(Boolean))]
}

/**
 * El año de la cita y no el buscador entero: es de TEXTO COMPLETO y sin acotar busca el número dentro de las demás
 * (medido el 2026-10-15: «T-406/92» 51 aciertos y la providencia no está). Con el año exacto aciertan 16 de 16; el
 * peor ruido baja a 12, bajo el tope de 20.
 */
function ventanaDe(anio: string | undefined): { desde?: string; hasta?: string } {
  return anio ? { desde: `${anio}-01-01`, hasta: `${Number(anio) + 1}-01-01` } : {}
}

/**
 * Sin guardarlo, preguntar dos veces por la misma sentencia repite todos los sondeos (medido el 2026-09-29: +2
 * peticiones para C-337/11, +5 para una inexistente). Nunca se guarda `no-medido`: un fallo de red no es un dato.
 */
const recordar = (clave: string, v: VerificacionSentencia): VerificacionSentencia => {
  poner(clave, v, TTL_BUSQUEDA_MS)
  return v
}

export type VerificacionSentencia = {
  estado: 'existe' | 'no-existe' | 'no-medido'
  providencia?: Providencia
  /** Los términos sondeados, en orden: la respuesta declara qué se probó. */
  sondeos: string[]
  /** Obligatorio cuando `estado` es `no-medido`. */
  motivo?: string
}

/**
 * `no-existe` solo dice que ninguna forma sondeada trajo coincidencia exacta: puede estar sin indexar o transcrita
 * de otra forma. `no-medido` es otra cosa (la fuente falló). Se sondean varias formas porque la relatoría las indexa
 * distinto (medido el 2026-09-16: las C y las T casan con guion, las SU solo sin él).
 */
export async function verificar(
  sentencia: string,
  deps: { buscar?: typeof buscar } = {},
): Promise<VerificacionSentencia> {
  const sondeos: string[] = []
  const objetivo = identidad(sentencia)
  const clave = `corte:verificar:${objetivo}`
  const guardado = obtener(clave) as VerificacionSentencia | null
  if (guardado) return guardado
  const ventana = ventanaDe(parsearCita(sentencia)?.anio)
  try {
    for (const forma of formasDeSondeo(sentencia)) {
      sondeos.push(forma)
      const { items } = await (deps.buscar ?? buscar)({ termino: forma, limite: 20, ...ventana })
      const p = items.find((x) => identidad(x.sentencia) === objetivo)
      if (p) return recordar(clave, { estado: 'existe', providencia: p, sondeos })
    }
    return recordar(clave, { estado: 'no-existe', sondeos })
  } catch (e) {
    // Fallo de fuente, no negativa: se declara para que nadie lo lea como "no existe".
    return { estado: 'no-medido', sondeos, motivo: (e as Error).message }
  }
}

/** Un fallo de fuente sigue siendo error: solo `verificar` lo convierte en estado. */
export async function porSentencia(sentencia: string): Promise<Providencia | null> {
  const r = await verificar(sentencia)
  if (r.estado === 'no-medido') throw new Error(r.motivo)
  return r.providencia ?? null
}
