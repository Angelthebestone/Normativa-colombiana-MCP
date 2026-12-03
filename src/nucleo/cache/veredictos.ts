import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Memoria } from '../http/disyuntor.ts'
import { directorio } from './disco.ts'

type Veredicto = { readonly hasta: number; readonly causa: string }

const esVeredicto = (v: unknown): v is Veredicto =>
  typeof v === 'object' && v !== null && 'hasta' in v && 'causa' in v && typeof v.hasta === 'number' && typeof v.causa === 'string'

function avisar(accion: string, e: unknown): void {
  const detalle = e instanceof Error ? e.message : String(e)
  process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), evento: 'veredictos', accion, detalle })}\n`)
}

/** Los hosts sin conexión, en `sin-conexion.json` junto a la caché; sin caché, nada se guarda. */
export function memoriaDeVeredictos(): Memoria {
  const dir = directorio()
  if (!dir) return { leer: () => new Map(), guardar: () => {} }
  const archivo = join(dir, 'sin-conexion.json')
  return {
    leer() {
      try {
        const crudo: unknown = JSON.parse(readFileSync(archivo, 'utf8'))
        if (typeof crudo !== 'object' || crudo === null) return new Map()
        return new Map(Object.entries(crudo).filter((e): e is [string, Veredicto] => esVeredicto(e[1])))
      } catch (e) {
        if (!(e instanceof Error && 'code' in e && e.code === 'ENOENT')) avisar('leer', e)
        return new Map()
      }
    },
    guardar(vigentes) {
      try {
        mkdirSync(dir, { recursive: true })
        writeFileSync(archivo, JSON.stringify(Object.fromEntries(vigentes)))
      } catch (e) {
        avisar('guardar', e)
      }
    },
  }
}
