import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Cruda } from './transporte.ts'

/**
 * Las pruebas de salida corren sobre respuestas grabadas de los portales:
 * `MODO_RED=grabar` guarda cada respuesta en `GRABACIONES`, y
 * `MODO_RED=reproducir` las sirve sin salir a la red. Sin la variable, la red es la real.
 */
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

type Grabada = { status: number; datos: string; contentType: string; retryAfter: string; cookies: string; cabeceras: Record<string, string> }

const archivoDe = (dir: string, url: string, cuerpo: string | undefined): string =>
  join(dir, `${createHash('sha256').update(`${cuerpo === undefined ? 'GET' : 'POST'} ${url}\n${cuerpo ?? ''}`).digest('hex').slice(0, 24)}.json`)

export async function conGrabacion(url: string, cuerpo: string | undefined, vivo: () => Promise<Cruda>): Promise<Cruda> {
  if (MODO_RED.tipo === 'vivo') return vivo()
  const archivo = archivoDe(MODO_RED.dir, url, cuerpo)
  if (MODO_RED.tipo === 'reproducir') {
    if (!existsSync(archivo)) throw new Error(`sin grabación para ${cuerpo === undefined ? 'GET' : 'POST'} ${url}: corre npm run grabar`)
    const g = JSON.parse(readFileSync(archivo, 'utf8')) as Grabada
    return { ...g, datos: Buffer.from(g.datos, 'base64') }
  }
  const r = await vivo()
  mkdirSync(MODO_RED.dir, { recursive: true })
  writeFileSync(archivo, JSON.stringify({ url, ...r, datos: r.datos.toString('base64') }))
  return r
}
