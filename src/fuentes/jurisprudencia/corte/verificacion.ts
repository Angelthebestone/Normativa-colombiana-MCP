import { poner, obtener, TTL_BUSQUEDA_MS } from '../../../nucleo/cache.ts'
import { parsearCita } from '../../../nucleo/citas/index.ts'
import { buscar } from './busqueda.ts'
import type { Providencia } from './providencia.ts'

const identidad = (s: string): string => s.replace(/[\s.\-/]/g, '').toUpperCase()

// Medido el 2026-09-28: la relatoría indexa cada forma distinto (20 aciertos extra al sondear variantes).
function formasDeSondeo(sentencia: string): string[] {
  const literal = sentencia.trim()
  const sinGuion = literal.replace(/-/g, '')
  const c = parsearCita(literal)
  const deAnio = c?.sentencia && c.anio ? `${c.sentencia.split('/')[0]} de ${c.anio}` : ''
  return [...new Set([literal, sinGuion, deAnio].filter(Boolean))]
}

// Medido el 2026-10-15: acotar al año sube aciertos de 51 ruidos a 16/16.
function ventanaDe(anio: string | undefined): { desde?: string; hasta?: string } {
  return anio ? { desde: `${anio}-01-01`, hasta: `${Number(anio) + 1}-01-01` } : {}
}

// Medido el 2026-09-29: evita repetir sondeos (+2..+5 peticiones); no guarda no-medido.
const recordar = (clave: string, v: VerificacionSentencia): VerificacionSentencia => {
  poner(clave, v, TTL_BUSQUEDA_MS)
  return v
}

export type VerificacionSentencia = {
  estado: 'existe' | 'no-existe' | 'no-medido'
  providencia?: Providencia
  sondeos: string[]
  motivo?: string
}

// Medido el 2026-09-16: C y T casan con guion, SU solo sin él.
export async function verificar(sentencia: string): Promise<VerificacionSentencia> {
  const sondeos: string[] = []
  const objetivo = identidad(sentencia)
  const clave = `corte:verificar:${objetivo}`
  const guardado = obtener(clave) as VerificacionSentencia | null
  if (guardado) return guardado
  const ventana = ventanaDe(parsearCita(sentencia)?.anio)
  try {
    for (const forma of formasDeSondeo(sentencia)) {
      sondeos.push(forma)
      const { items } = await buscar({ termino: forma, limite: 20, ...ventana })
      const p = items.find((x) => identidad(x.sentencia) === objetivo)
      if (p) return recordar(clave, { estado: 'existe', providencia: p, sondeos })
    }
    return recordar(clave, { estado: 'no-existe', sondeos })
  } catch (e) {
    // Fallo de fuente, no negativa: se declara para que nadie lo lea como "no existe".
    return { estado: 'no-medido', sondeos, motivo: (e as Error).message }
  }
}

export async function porSentencia(sentencia: string): Promise<Providencia | null> {
  const r = await verificar(sentencia)
  if (r.estado === 'no-medido') throw new Error(r.motivo)
  return r.providencia ?? null
}
