/**
 * Las copias se escriben además en disco y se releen cuando la memoria no las
 * tiene: es lo que evita volver a bajar entera una providencia al reiniciar el
 * cliente. Medido el 2026-09-28 contra la relatoría con la C-355/06 (3.398.037
 * caracteres, 3,4 MB de texto): primera descarga 627 ms y 1 petición; segunda en
 * un proceso nuevo, 22 ms, servida de la copia y sin salir a la red (0
 * peticiones).
 *
 * El directorio lo elige `CACHE_DIR`; sin ella se usa el de caché del sistema
 * del usuario, porque si el espejo se apaga al cerrar el cliente cada reinicio
 * vuelve a bajar lo mismo. `CACHE_DIR=off` lo apaga.
 */

import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { Copia } from './tipos.ts'

/**
 * Cada copia se escribe como `<sha256-de-la-URL>.json` en el directorio del
 * espejo y se relee cuando la memoria no la tiene. Un fallo de disco no puede
 * tumbar el servidor, pero sí se dice en stderr: una caché que dejó de escribir
 * en silencio se lee como "esto siempre tarda", no como un disco lleno.
 *
 * El nombre del fichero sale del hash, nunca de la URL: nada de rutas armadas
 * con datos que vengan de la fuente.
 */
const NOMBRE = 'normativa-colombia'
const APAGADA = /^(?:off|0|false|no)$/i

const errorDe = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))

function avisar(accion: string, detalle: Record<string, string>): void {
  process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), evento: 'cache_disco', accion, ...detalle })}\n`)
}

/** `ENOENT` es una consulta nueva, no un fallo: no se registra. */
const noEsta = (e: unknown): boolean => e instanceof Error && 'code' in e && e.code === 'ENOENT'

/**
 * Directorio del espejo: `CACHE_DIR` si viene con algo distinto de `off`, o el
 * de caché del sistema. En Windows `%LOCALAPPDATA%`, en macOS
 * `~/Library/Caches` y en Linux `$XDG_CACHE_HOME` o `~/.cache`.
 */
function directorio(): string | null {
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
  // El estándar XDG solo admite rutas absolutas: una relativa se ignora.
  const xdg = process.env['XDG_CACHE_HOME']?.trim()
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.cache'), NOMBRE)
}

const archivoDe = (clave: string): string => createHash('sha256').update(clave).digest('hex') + '.json'

/** ¿`x` tiene la forma de una `Copia`? Cualquier otra cosa es un fichero corrupto. */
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

/** Borra `ruta` sin lanzar; devuelve si lo consiguió. */
function olvidar(ruta: string): boolean {
  try {
    unlinkSync(ruta)
    return true
  } catch {
    return false
  }
}

/**
 * Tope del directorio: 500 ficheros y 256 MB. Una providencia grande ronda
 * 1,8 MB y una norma corriente 200 KB, así que 256 MB dan para un centenar de
 * las grandes y el recuento de 500 corta antes con las corrientes: el caché no
 * puede crecer sin límite en el disco de quien lo use.
 *
 * ponytail: el recuento se revisa en cada escritura —un `readdir`, 1 ms medido
 * el 2026-09-28 con 500 ficheros— y el tamaño cada 32, que exige un `stat` por
 * fichero (36 ms con 500): entre revisión y revisión caben a lo sumo 32 copias
 * de más. El salto siguiente, si el tope se quedara corto, es un índice en
 * memoria de tamaños y fechas.
 */
const MAX_FICHEROS_EN_DISCO = 500
const MAX_BYTES_EN_DISCO = 256 * 1024 * 1024

/**
 * El espejo en disco de las copias. El contador de escrituras es de cada
 * instancia: decide cuándo toca revisar el tamaño del directorio.
 */
export function crearDisco() {
  // Escrituras desde el arranque; cada 32 se revisa además el tamaño.
  let escrituras = 0

  /**
   * La copia que hay en disco para `clave`, o null. Un fichero ilegible, truncado
   * (cierre a mitad) o con otra forma se ignora y se borra, para que la próxima
   * descarga lo reemplace limpio.
   */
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

  /** Purga lo más antiguo por fecha de modificación hasta volver bajo el tope. */
  function podar(): void {
    const dir = directorio()
    if (!dir) return
    escrituras++
    try {
      const nombres = readdirSync(dir)
      // Un `.tmp` solo queda de una escritura muerta a medias. Si otro proceso
      // estuviera escribiendo justo ahora perdería ese guardado —no la copia que
      // tiene en memoria—, mal menor frente a irlos acumulando para siempre.
      for (const n of nombres) if (n.endsWith('.tmp')) olvidar(join(dir, n))

      const ficheros = nombres.filter((n) => n.endsWith('.json'))
      if (ficheros.length <= MAX_FICHEROS_EN_DISCO && escrituras % 32 !== 0) return

      const conTamano = ficheros
        .map((n) => {
          const ruta = join(dir, n)
          const info = statSync(ruta)
          return { ruta, bytes: info.size, mtime: info.mtimeMs }
        })
        .sort((a, b) => a.mtime - b.mtime) // el más antiguo, primero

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

  /** Escribe la copia en disco —temporal + rename, atómico— y poda si toca. */
  function escribirEnDisco(clave: string, copia: Copia): void {
    const dir = directorio()
    if (!dir) return
    const ruta = join(dir, archivoDe(clave))
    const temporal = `${ruta}.${process.pid}.tmp`
    try {
      mkdirSync(dir, { recursive: true })
      writeFileSync(temporal, JSON.stringify(copia), 'utf8')
      // El rename es atómico en el mismo sistema de ficheros: un cierre a mitad
      // deja el temporal a medias, nunca el JSON bueno truncado.
      renameSync(temporal, ruta)
    } catch (e) {
      avisar('escribir', { ruta, error: errorDe(e) })
      olvidar(temporal) // el temporal a medias no se queda
    }
    podar()
  }

  return { leerDeDisco, escribirEnDisco }
}

export type Disco = ReturnType<typeof crearDisco>
