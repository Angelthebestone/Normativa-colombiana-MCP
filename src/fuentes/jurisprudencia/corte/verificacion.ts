import { poner, obtener, TTL_BUSQUEDA_MS } from '../../../nucleo/cache/index.ts'
import { parsearCita } from '../../../nucleo/citas/index.ts'
import { buscar } from './busqueda.ts'
import type { Providencia } from './providencia.ts'

const identidad = (s: string): string => s.replace(/[\s.\-/]/g, '').toUpperCase()

function formasDeSondeo(sentencia: string): string[] {
  const literal = sentencia.trim()
  const sinGuion = literal.replace(/-/g, '')
  const c = parsearCita(literal)
  const deAnio = c?.sentencia && c.anio ? `${c.sentencia.split('/')[0]} de ${c.anio}` : ''
  return [...new Set([literal, sinGuion, deAnio].filter(Boolean))]
}

function ventanaDe(anio: string | undefined): { desde?: string; hasta?: string } {
  return anio ? { desde: `${anio}-01-01`, hasta: `${Number(anio) + 1}-01-01` } : {}
}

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

export async function verificar(sentencia: string): Promise<VerificacionSentencia> {
  const sondeos: string[] = []
  const objetivo = identidad(parsearCita(sentencia.trim())?.sentencia ?? sentencia)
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
    return { estado: 'no-medido', sondeos, motivo: (e as Error).message }
  }
}
