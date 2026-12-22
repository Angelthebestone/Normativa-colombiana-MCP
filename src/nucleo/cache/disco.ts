import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { mensajeDe, registrar } from '../registro.ts'

const NOMBRE = 'normativa-colombia'
const VEREDICTOS = 'sin-conexion'
const MAX_FICHEROS = 500
const MAX_BYTES = 256 * 1024 * 1024
const PODAR_CADA = 32

const avisar = (accion: string, detalle: Record<string, string>): void => registrar({ evento: 'cache_disco', accion, ...detalle })

function rutaDelSistema(): string | null {
  const { LOCALAPPDATA, XDG_CACHE_HOME } = process.env
  if (process.platform === 'win32') return LOCALAPPDATA?.trim() ? join(LOCALAPPDATA.trim(), NOMBRE) : null
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Caches', NOMBRE)
  const xdg = XDG_CACHE_HOME?.trim()
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.cache'), NOMBRE)
}

function resolverDirectorio(): string | null {
  const configurado = process.env['CACHE_DIR']?.trim()
  if (configurado) return /^(?:off|0|false|no)$/i.test(configurado) ? null : configurado
  const ruta = rutaDelSistema()
  if (!ruta) avisar('directorio', { motivo: 'sin directorio de caché del sistema: la caché queda solo en memoria' })
  return ruta
}

let resuelto: string | null | undefined
/** La carpeta de caché del equipo; `null` si está apagada con CACHE_DIR. */
export const directorioDeCache = (): string | null => (resuelto === undefined ? (resuelto = resolverDirectorio()) : resuelto)

const archivoDe = (clave: string): string => `${clave === VEREDICTOS ? clave : createHash('sha256').update(clave).digest('hex')}.json`

function olvidar(ruta: string): boolean {
  try {
    unlinkSync(ruta)
    return true
  } catch {
    // Otro proceso ya lo borró o lo tiene abierto: no cuenta como espacio liberado.
    return false
  }
}

/** Lo guardado con esa clave si pasa `esValido`; lo ilegible se borra y se registra. */
export function leerDeDisco<T>(clave: string, esValido: (x: unknown) => x is T): T | undefined {
  const dir = directorioDeCache()
  if (!dir) return undefined
  const ruta = join(dir, archivoDe(clave))
  try {
    const x: unknown = JSON.parse(readFileSync(ruta, 'utf8'))
    if (esValido(x)) return x
    avisar('descartar', { ruta, motivo: 'no tiene la forma esperada' })
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return undefined
    avisar('leer', { ruta, error: mensajeDe(e) })
  }
  olvidar(ruta)
  return undefined
}

let escrituras = 0

function podar(dir: string): void {
  if (escrituras++ % PODAR_CADA) return
  const nombres = readdirSync(dir)
  for (const n of nombres) if (n.endsWith('.tmp')) olvidar(join(dir, n))
  const ficheros = nombres
    .filter((n) => n.endsWith('.json') && n !== archivoDe(VEREDICTOS))
    .map((n) => ({ ruta: join(dir, n), info: statSync(join(dir, n)) }))
    .sort((a, b) => a.info.mtimeMs - b.info.mtimeMs)
  let quedan = ficheros.length
  let bytes = ficheros.reduce((suma, f) => suma + f.info.size, 0)
  for (const { ruta, info } of ficheros) {
    if (quedan <= MAX_FICHEROS && bytes <= MAX_BYTES) return
    if (!olvidar(ruta)) continue
    quedan--
    bytes -= info.size
  }
}

export function escribirEnDisco(clave: string, valor: unknown): void {
  const dir = directorioDeCache()
  if (!dir) return
  const ruta = join(dir, archivoDe(clave))
  const temporal = `${ruta}.${process.pid}.tmp`
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(temporal, JSON.stringify(valor), 'utf8')
    renameSync(temporal, ruta)
    podar(dir)
  } catch (e) {
    avisar('escribir', { ruta, error: mensajeDe(e) })
    olvidar(temporal)
  }
}

export type Veredictos = Record<string, { readonly hasta: number; readonly causa: string }>

const sonVeredictos = (x: unknown): x is Veredictos =>
  typeof x === 'object' && x !== null && Object.values(x).every((v) => typeof v?.hasta === 'number' && typeof v.causa === 'string')

export const leerVeredictos = (): Veredictos => leerDeDisco(VEREDICTOS, sonVeredictos) ?? {}
export const guardarVeredictos = (v: Veredictos): void => escribirEnDisco(VEREDICTOS, v)
