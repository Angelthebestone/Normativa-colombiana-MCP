import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { pedir, pedirBytes, VERSION } from '../nucleo/http/index.ts'
import { mensajeDe, registrar } from '../nucleo/registro.ts'
import { carpetaDeVersiones, descargadas, esPosterior, esVersion, seActualizaSola } from './versiones.ts'

const PAQUETES = 'https://registry.npmjs.org/normativa-colombia-mcp/-/normativa-colombia-mcp-'
const PLAZO_MS_ACTUALIZACION = 60_000
// El paquete 2.1.1 pesa 1,2 MB descomprimido (medido el 2026-12-21).
const TOPE_DESCOMPRIMIDO = 32 * 1024 * 1024
const BLOQUE = 512

// package.json viaja porque su «type: module» es lo que hace cargable al servidor.
const NECESARIOS: ReadonlyMap<string, string> = new Map([
  ['package/server/servidor.js', 'servidor.js'],
  ['package/server/respaldo.pem', 'respaldo.pem'],
  ['package/package.json', 'package.json'],
])

const campo = (b: Buffer, desde: number, largo: number): string => b.toString('latin1', desde, desde + largo).split('\0')[0]!.trim()

/** Los ficheros necesarios de un tar; cualquier otra ruta se ignora, así que nada se escribe fuera de su carpeta. O(n). */
function extraer(tar: Buffer): ReadonlyMap<string, Buffer> {
  const ficheros = new Map<string, Buffer>()
  for (let i = 0; i + BLOQUE <= tar.length && tar[i] !== 0; ) {
    const largo = Number.parseInt(campo(tar, i + 124, 12), 8)
    if (!Number.isSafeInteger(largo) || largo < 0) throw new Error('el paquete de npm no es un tar legible')
    const destino = NECESARIOS.get(campo(tar, i, 100))
    if (destino) ficheros.set(destino, tar.subarray(i + BLOQUE, i + BLOQUE + largo))
    i += BLOQUE + Math.ceil(largo / BLOQUE) * BLOQUE
  }
  const faltan = [...NECESARIOS.values()].filter((n) => !ficheros.get(n)?.length)
  if (faltan.length) throw new Error(`el paquete de npm no trae ${faltan.join(', ')}`)
  return ficheros
}

function guardar(raiz: string, version: string, ficheros: ReadonlyMap<string, Buffer>): void {
  const temporal = join(raiz, `${version}.${process.pid}.tmp`)
  try {
    mkdirSync(temporal, { recursive: true })
    for (const [nombre, datos] of ficheros) writeFileSync(join(temporal, nombre), datos)
    renameSync(temporal, join(raiz, version))
  } finally {
    rmSync(temporal, { recursive: true, force: true })
  }
}

function borrarViejas(raiz: string, conservar: ReadonlyArray<string>): void {
  for (const v of readdirSync(raiz).filter((n) => esVersion(n) && !conservar.includes(n))) {
    try {
      rmSync(join(raiz, v), { recursive: true, force: true })
    } catch (e) {
      registrar({ aviso: 'no se pudo borrar una versión vieja', version: v, error: mensajeDe(e) })
    }
  }
}

/** Deja descargada y comprobada una versión para el próximo inicio; `false` si no se puede usar. */
export async function descargarVersion(version: string, integridad: string, actual: string): Promise<boolean> {
  const raiz = carpetaDeVersiones()
  if (!raiz || !esVersion(version)) return false
  const previa = descargadas().find((d) => d.version === version)
  if (previa) return !previa.rota
  const { status, datos } = await pedirBytes(`${PAQUETES}${version}.tgz`, { plazo: PLAZO_MS_ACTUALIZACION, accept: 'application/octet-stream' })
  if (status !== 200) throw new Error(`npm respondió ${status} al pedir la versión ${version}`)
  const huella = `sha512-${createHash('sha512').update(datos).digest('base64')}`
  if (huella !== integridad) throw new Error(`la huella de la versión ${version} no coincide con la que publica npm`)
  guardar(raiz, version, extraer(gunzipSync(datos, { maxOutputLength: TOPE_DESCOMPRIMIDO })))
  borrarViejas(raiz, [version, actual])
  registrar({ evento: 'version_descargada', version })
  return true
}

const REGISTRO = 'https://registry.npmjs.org/normativa-colombia-mcp/latest'
const RELEASES = 'https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases/latest'
const PLAZO_MS = 3000

let pendiente = ''

type Publicada = { readonly version?: string; readonly dist?: { readonly integrity?: string } }

const manual = (version: string): string =>
  `Hay una versión nueva de esta extensión: ${VERSION} → ${version}. Con npx, reinicia el cliente (si no se actualiza, usa el argumento normativa-colombia-mcp@latest); con el .mcpb, descarga el nuevo de ${RELEASES}.`

async function descargada(version: string, integridad: string): Promise<boolean> {
  if (!seActualizaSola()) return false
  try {
    return await descargarVersion(version, integridad, VERSION)
  } catch (e) {
    registrar({ aviso: 'no se pudo descargar la versión nueva', version, error: mensajeDe(e) })
    return false
  }
}

/** Pregunta a npm si hay una versión posterior y, si la instalación lo permite, la descarga para el próximo inicio. */
export async function buscarVersionNueva(): Promise<void> {
  if (VERSION === 'dev') return
  try {
    const r = await pedir(REGISTRO, { plazo: PLAZO_MS, accept: 'application/json' })
    const { version = '', dist }: Publicada = r.status === 200 ? (JSON.parse(r.cuerpo) as Publicada) : {}
    if (!esPosterior(version, VERSION)) return
    const texto = (await descargada(version, dist?.integrity ?? '')) ? `La versión ${version} de esta extensión ya está descargada y se usará al reiniciar el cliente (ahora: ${VERSION}).` : manual(version)
    pendiente = `\n\n${texto} Este aviso no se repite.`
  } catch (e) {
    registrar({ aviso: 'no se pudo consultar la última versión en npm', error: mensajeDe(e) })
  }
}

/** El aviso de versión nueva, una sola vez por proceso. */
export function tomarAvisoVersion(): string {
  const aviso = pendiente
  pendiente = ''
  return aviso
}
