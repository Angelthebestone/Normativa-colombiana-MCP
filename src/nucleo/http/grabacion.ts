import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Cruda } from './transporte.ts'

// `MODO_RED=grabar` guarda cada respuesta en `GRABACIONES`; `reproducir` las sirve
// sin salir a la red. Sin la variable, la red es la real.
export type ModoRed = { readonly tipo: 'vivo' } | { readonly tipo: 'grabar' | 'reproducir'; readonly dir: string }

export function leerModoRed(entorno: NodeJS.ProcessEnv = process.env): ModoRed {
  const modo = entorno['MODO_RED']
  if (!modo) return { tipo: 'vivo' }
  const dir = entorno['GRABACIONES']
  if ((modo !== 'grabar' && modo !== 'reproducir') || !dir) {
    throw new Error(`MODO_RED="${modo}" exige "grabar" o "reproducir" y la carpeta en GRABACIONES`)
  }
  return { tipo: modo, dir }
}

export const MODO_RED = leerModoRed()

// Un fallo de red también se graba: reproducirlo debe dar el mismo error que dio el portal.
type Grabada =
  | { tipo: 'respuesta'; status: number; datos: string; contentType: string; retryAfter: string; cookies: string; cabeceras: Record<string, string> }
  | { tipo: 'fallo'; mensaje: string }

const archivoDe = (dir: string, url: string, cuerpo: string | undefined): string =>
  join(dir, `${createHash('sha256').update(`${cuerpo === undefined ? 'GET' : 'POST'} ${url}\n${cuerpo ?? ''}`).digest('hex').slice(0, 24)}.json`)

export async function conGrabacion(url: string, cuerpo: string | undefined, vivo: () => Promise<Cruda>): Promise<Cruda> {
  if (MODO_RED.tipo === 'vivo') return vivo()
  const archivo = archivoDe(MODO_RED.dir, url, cuerpo)
  if (MODO_RED.tipo === 'reproducir') {
    if (!existsSync(archivo)) throw new Error(`sin grabación para ${cuerpo === undefined ? 'GET' : 'POST'} ${url}: corre npm run grabar`)
    const g = JSON.parse(readFileSync(archivo, 'utf8')) as Grabada
    if (g.tipo === 'fallo') throw new Error(g.mensaje)
    const { tipo: _, ...cruda } = g
    return { ...cruda, datos: Buffer.from(g.datos, 'base64') }
  }
  mkdirSync(MODO_RED.dir, { recursive: true })
  try {
    const r = await vivo()
    writeFileSync(archivo, JSON.stringify({ url, tipo: 'respuesta', ...r, datos: r.datos.toString('base64') }))
    return r
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e)
    writeFileSync(archivo, JSON.stringify({ url, tipo: 'fallo', mensaje }))
    throw e
  }
}
