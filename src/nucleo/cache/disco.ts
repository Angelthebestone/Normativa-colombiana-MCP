import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { Copia } from './tipos.ts'

// Vive en el mismo directorio que las copias y no es una: la poda por antigüedad no debe borrarlo.
export const ARCHIVO_DE_VEREDICTOS = 'sin-conexion.json'

const NOMBRE = 'normativa-colombia'
const APAGADA = /^(?:off|0|false|no)$/i

const errorDe = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))

function avisar(accion: string, detalle: Record<string, string>): void {
  process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), evento: 'cache_disco', accion, ...detalle })}\n`)
}

const noEsta = (e: unknown): boolean => e instanceof Error && 'code' in e && e.code === 'ENOENT'

export function directorio(): string | null {
  const configurado = process.env['CACHE_DIR']?.trim()
  if (configurado) return APAGADA.test(configurado) ? null : configurado
  return delSistema()
}

let raizDelSistema: string | null | undefined

function delSistema(): string | null {
  if (raizDelSistema !== undefined) return raizDelSistema
  let resuelto: string | null = null
  let error = ''
  try {
    resuelto = rutaDelSistema()
  } catch (e) {
    error = errorDe(e)
  }
  if (!resuelto) {
    avisar('directorio', { motivo: 'sin directorio de caché del sistema: la caché queda solo en memoria', ...(error ? { error } : {}) })
  }
  raizDelSistema = resuelto
  return resuelto
}

function rutaDelSistema(): string | null {
  if (process.platform === 'win32') {
    const base = process.env['LOCALAPPDATA']?.trim()
    return base ? join(base, NOMBRE) : null
  }
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Caches', NOMBRE)
  const xdg = process.env['XDG_CACHE_HOME']?.trim()
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.cache'), NOMBRE)
}

const archivoDe = (clave: string): string => createHash('sha256').update(clave).digest('hex') + '.json'

function esCopia(x: unknown): x is Copia {
  if (!x || typeof x !== 'object') return false
  const c = x as Record<string, unknown>
  const cabeceras = c['cabeceras']
  return (
    typeof c['cuerpo'] === 'string' &&
    typeof c['status'] === 'number' &&
    Number.isFinite(c['fecha']) &&
    Number.isFinite(c['vence']) &&
    !!cabeceras &&
    typeof cabeceras === 'object' &&
    Object.values(cabeceras).every((v) => typeof v === 'string')
  )
}

function olvidar(ruta: string): boolean {
  try {
    unlinkSync(ruta)
    return true
  } catch {
    return false
  }
}

// Medido el 2026-09-28 (500 ficheros: readdir 1 ms, stat 36 ms cada 32): hasta 32 copias de más entre barridos.
const MAX_FICHEROS_EN_DISCO = 500
const MAX_BYTES_EN_DISCO = 256 * 1024 * 1024

export function crearDisco() {
  let escrituras = 0

  function leerDeDisco(clave: string): Copia | null {
    const dir = directorio()
    if (!dir) return null
    const ruta = join(dir, archivoDe(clave))
    let crudo: string
    try {
      crudo = readFileSync(ruta, 'utf8')
    } catch (e) {
      if (!noEsta(e)) avisar('leer', { ruta, error: errorDe(e) })
      return null
    }
    let copia: Copia | null = null
    try {
      const x: unknown = JSON.parse(crudo)
      if (esCopia(x)) copia = x
      else avisar('descartar', { ruta, motivo: 'no tiene forma de copia' })
    } catch {
      avisar('descartar', { ruta, motivo: 'JSON ilegible' })
    }
    if (!copia) olvidar(ruta)
    return copia
  }

  function podar(): void {
    const dir = directorio()
    if (!dir) return
    escrituras++
    try {
      const nombres = readdirSync(dir)
      for (const n of nombres) if (n.endsWith('.tmp')) olvidar(join(dir, n))

      const ficheros = nombres.filter((n) => n.endsWith('.json') && n !== ARCHIVO_DE_VEREDICTOS)
      if (ficheros.length <= MAX_FICHEROS_EN_DISCO && escrituras % 32 !== 0) return

      const conTamano = ficheros
        .map((n) => {
          const ruta = join(dir, n)
          const info = statSync(ruta)
          return { ruta, bytes: info.size, mtime: info.mtimeMs }
        })
        .sort((a, b) => a.mtime - b.mtime)

      let quedan = conTamano.length
      let bytes = conTamano.reduce((suma, f) => suma + f.bytes, 0)
      for (const f of conTamano) {
        if (quedan <= MAX_FICHEROS_EN_DISCO && bytes <= MAX_BYTES_EN_DISCO) break
        if (olvidar(f.ruta)) {
          quedan -= 1
          bytes -= f.bytes
        }
      }
    } catch (e) {
      avisar('podar', { ruta: dir, error: errorDe(e) })
    }
  }

  function escribirEnDisco(clave: string, copia: Copia): void {
    const dir = directorio()
    if (!dir) return
    const ruta = join(dir, archivoDe(clave))
    const temporal = `${ruta}.${process.pid}.tmp`
    try {
      mkdirSync(dir, { recursive: true })
      writeFileSync(temporal, JSON.stringify(copia), 'utf8')
      // renameSync es atómico: un cierre a mitad no corrompe el JSON.
      renameSync(temporal, ruta)
    } catch (e) {
      avisar('escribir', { ruta, error: errorDe(e) })
      olvidar(temporal)
    }
    podar()
  }

  return { leerDeDisco, escribirEnDisco }
}

export type Disco = ReturnType<typeof crearDisco>
