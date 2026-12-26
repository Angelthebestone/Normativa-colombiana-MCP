import { guardarVeredictos, leerVeredictos } from '../cache/disco.ts'

const DEGRADADO_MS = 60_000
const UMBRAL_FALLOS = 3
const SIN_CONEXION_MS = 5 * 60_000

type Fallo = { readonly tipo: 'sin_conexion' | 'respuesta_mala'; readonly causa: string }

type Corte = { fallos: number; pausaMs: number; hasta: number; ultimo: string }

const cortes = new Map<string, Corte>()
for (const [host, { hasta, causa }] of Object.entries(leerVeredictos())) {
  if (hasta > Date.now()) cortes.set(host, { fallos: 0, pausaMs: SIN_CONEXION_MS, hasta, ultimo: causa })
}

const abierto = (c: Corte | undefined): c is Corte => c !== undefined && c.hasta > Date.now()

function persistir(): void {
  const vigentes = [...cortes].filter(([, c]) => c.pausaMs === SIN_CONEXION_MS && abierto(c))
  guardarVeredictos(Object.fromEntries(vigentes.map(([host, c]) => [host, { hasta: c.hasta, causa: c.ultimo }])))
}

export class FuenteDegradadaError extends Error {
  override readonly name = 'FuenteDegradadaError'
}

/** Lanza si la fuente acaba de fallar: su llamada no sale a la red hasta que pase el plazo. */
export function exigirSana(host: string): void {
  const c = cortes.get(host)
  if (!abierto(c)) return
  throw new FuenteDegradadaError(
    `La fuente ${host} está degradada: no respondió (${c.ultimo}). Sus llamadas se cortan ${c.pausaMs / 1000} s desde ese fallo y esta no salió a la red; pasado el plazo se vuelve a llamar a la fuente.`,
  )
}

export function anotarFallo(host: string, { tipo, causa }: Fallo): void {
  const previo = cortes.get(host)
  const sinConexion = tipo === 'sin_conexion'
  if (!sinConexion && abierto(previo) && previo.pausaMs === SIN_CONEXION_MS) return
  const c = previo && (previo.hasta === 0 || abierto(previo)) ? previo : { fallos: 0, pausaMs: 0, hasta: 0, ultimo: '' }
  cortes.set(host, c)
  c.ultimo = causa
  c.fallos++
  if (!sinConexion && c.fallos < UMBRAL_FALLOS) return
  c.fallos = 0
  c.pausaMs = sinConexion ? SIN_CONEXION_MS : DEGRADADO_MS
  c.hasta = Date.now() + c.pausaMs
  if (sinConexion) persistir()
}

export function restablecer(host: string): void {
  const estaba = cortes.get(host)?.hasta
  cortes.delete(host)
  if (estaba) persistir()
}
