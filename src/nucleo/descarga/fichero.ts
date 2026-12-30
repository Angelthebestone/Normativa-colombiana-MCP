import { randomBytes } from 'node:crypto'
import { constants, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { inflateSync } from 'node:zlib'
import { ArgumentoInvalidoError, SIN_RED } from '../parse/errores.ts'
import { sinTildes } from '../parse/texto.ts'
import { mensajeDe, registrar } from '../registro.ts'

/** Lo que se va a guardar: el nombre aún sin sanear y sin extensión, la extensión y los bytes. */
export type Fichero = { readonly nombre: string; readonly extension: string; readonly datos: Buffer }

export type Guardado = { readonly ruta: string; readonly bytes: number; readonly yaEstaba: boolean }

const APARTE = 'normativa-colombia'
const LARGO_NOMBRE = 100
const LARGO_MINIMO = 24
// Windows corta en 260 caracteres la ruta entera; queda margen para el sufijo, la extensión y el temporal.
const LARGO_RUTA = 230
const SUFIJOS = 999
const RESERVADOS = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i

/** Un nombre válido en Windows, macOS y Linux: minúsculas y guiones, sin separadores ni «..». @example nombreSeguro('../Ley_909: 2004') // 'ley-909-2004' */
function nombreSeguro(texto: string, largo = LARGO_NOMBRE): string {
  const limpio = sinTildes(texto).toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/\.{2,}/g, '.').replace(/-{2,}/g, '-')
  const recortado = limpio.replace(/^[-._]+/, '').slice(0, largo).replace(/[-._]+$/, '') || 'documento'
  return RESERVADOS.test(recortado) ? `_${recortado}` : recortado
}

// En Windows «\carpeta» depende de la unidad en que arrancó el servidor: no vale como absoluta.
const esAbsoluta = (ruta: string): boolean => (process.platform === 'win32' ? /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/])/i.test(ruta) : isAbsolute(ruta))

// Linux traduce el nombre de la carpeta de descargas y lo declara en user-dirs.dirs.
function descargasDelSistema(): string {
  const declarado = join(homedir(), '.config', 'user-dirs.dirs')
  if (process.platform !== 'linux' || !existsSync(declarado)) return join(homedir(), 'Downloads')
  const valor = /^XDG_DOWNLOAD_DIR="(.+)"/m.exec(readFileSync(declarado, 'utf8'))?.[1]
  return valor ? valor.replace('$HOME', homedir()) : join(homedir(), 'Downloads')
}

/** La carpeta de CARPETA_DESCARGAS; nada si no se configuró. Lanza si es relativa. */
export function carpetaConfigurada(): string | undefined {
  const valor = process.env['CARPETA_DESCARGAS']?.trim()
  // Un cliente que no sustituye un campo vacío de la extensión deja su marcador.
  if (!valor || valor.startsWith('${')) return undefined
  if (!esAbsoluta(valor)) throw new ArgumentoInvalidoError(`CARPETA_DESCARGAS="${valor}" es una ruta relativa: pon una ruta absoluta.`)
  return valor
}

/** La carpeta pedida, o la de la instalación; creada y comprobada escribiendo en ella, antes de salir a la red. */
export function prepararCarpeta(pedida: string | undefined): string {
  const escrita = pedida?.trim()
  if (escrita !== undefined && !esAbsoluta(escrita)) {
    throw new ArgumentoInvalidoError(`«carpeta» debe ser una ruta absoluta y llegó "${pedida}": el servidor no conoce la carpeta desde la que trabajas. ${SIN_RED}`)
  }
  const carpeta = resolve(escrita ?? carpetaConfigurada() ?? join(descargasDelSistema(), APARTE))
  const prueba = join(carpeta, `.prueba-${randomBytes(6).toString('hex')}.tmp`)
  try {
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(prueba, '', { flag: 'wx' })
    unlinkSync(prueba)
  } catch (e) {
    throw new ArgumentoInvalidoError(`No se puede escribir en la carpeta "${carpeta}": ${mensajeDe(e)}. ${SIN_RED}`)
  }
  return carpeta
}

const METADATOS_PDF = /\/ID\s*\[[^\]]*\]|\/(?:CreationDate|ModDate|M)\s*\([^)]*\)/g
// El largo de un objeto y las posiciones del índice cambian con el sello, sin que cambie el documento.
const POSICIONES_PDF = /^xref\r?\n\d[\s\S]*?(?=^trailer)|^startxref\s+\d+/gm
// El Gestor genera su PDF en cada petición y sella la hora, en UTF-16, dentro de una página (medido el 2026-12-29: no cambia nada más).
const SELLO_DEL_GESTOR = new RegExp(`${[...'Fecha y hora de creación: '].map((c) => `\\0${c}`).join('')}(?:\\0[\\d: -])+`, 'g')
const FLUJO_PDF = /^([\s\S]*?\/FlateDecode[\s\S]*?)stream\r?\n([\s\S]*?)\r?\nendstream/

const objetosDe = (d: Buffer): ReadonlyArray<string> => d.toString('latin1').replace(METADATOS_PDF, '').replace(POSICIONES_PDF, '').split('endobj')

/** Un objeto del PDF con su contenido descomprimido y sin el sello; los que no están comprimidos quedan igual. */
function sinSello(objeto: string): string {
  const [, dicc = '', datos] = FLUJO_PDF.exec(objeto) ?? []
  if (datos === undefined) return objeto
  return dicc.replace(/\/Length\s+\d+/, '') + inflateSync(Buffer.from(datos, 'latin1')).toString('latin1').replace(SELLO_DEL_GESTOR, '')
}

/** Si dos PDF son iguales objeto a objeto, también en imágenes y dibujos, salvo la hora en que se generaron. O(bytes). */
function esElMismoPdf(previo: Buffer, nuevo: Buffer): boolean {
  const [a, b] = [objetosDe(previo), objetosDe(nuevo)]
  try {
    return a.length === b.length && a.every((objeto, i) => objeto === b[i] || sinSello(objeto) === sinSello(b[i] ?? ''))
  } catch (e) {
    // Un objeto que no se descomprime no se puede dar por igual: como mucho, sale un fichero más.
    registrar({ aviso: 'no se pudo comparar un PDF con el ya guardado', error: mensajeDe(e) })
    return false
  }
}

/** Si los dos son el mismo documento, sin contar la fecha de consulta ni los sellos del generador. */
function esElMismo(previo: Buffer, nuevo: Buffer, extension: string): boolean {
  if (previo.equals(nuevo)) return true
  if (extension === 'md') {
    const sinFecha = (d: Buffer): string => d.toString('utf8').replace(/^Fecha de consulta: .*$/m, '')
    return sinFecha(previo) === sinFecha(nuevo)
  }
  return extension === 'pdf' && esElMismoPdf(previo, nuevo)
}

const existe = (e: unknown): boolean => e instanceof Error && 'code' in e && e.code === 'EEXIST'

/** Deja el temporal en su sitio sin pisar nada; `false` si otro llegó antes. */
function colocar(temporal: string, ruta: string): boolean {
  try {
    linkSync(temporal, ruta)
    return true
  } catch (e) {
    if (existe(e)) return false
  }
  // Hay discos sin enlaces duros (FAT, algunas unidades de red). Renombrar pisaría en Windows; la copia exclusiva no.
  try {
    copyFileSync(temporal, ruta, constants.COPYFILE_EXCL)
    return true
  } catch (e) {
    if (existe(e)) return false
    throw e
  }
}

function escribirNuevo(ruta: string, datos: Buffer, carpeta: string): boolean {
  const temporal = join(carpeta, `.descarga-${randomBytes(6).toString('hex')}.tmp`)
  try {
    writeFileSync(temporal, datos, { flag: 'wx' })
    return colocar(temporal, ruta)
  } finally {
    if (existsSync(temporal)) unlinkSync(temporal)
  }
}

/** Guarda sin sobrescribir: reutiliza el fichero de igual contenido y, si difiere, añade _1, _2… */
export function guardar(carpeta: string, { nombre, extension, datos }: Fichero): Guardado {
  const largo = Math.min(LARGO_NOMBRE, LARGO_RUTA - carpeta.length - extension.length)
  if (largo < LARGO_MINIMO) throw new Error(`La ruta de la carpeta "${carpeta}" es demasiado larga para guardar ficheros en ella: elige una más corta.`)
  const base = nombreSeguro(nombre, largo)
  for (let n = 0; n <= SUFIJOS; n++) {
    const ruta = join(carpeta, `${base}${n ? `_${n}` : ''}.${extension}`)
    if (existsSync(ruta)) {
      const previo = readFileSync(ruta)
      if (esElMismo(previo, datos, extension)) return { ruta, bytes: previo.length, yaEstaba: true }
      continue
    }
    if (escribirNuevo(ruta, datos, carpeta)) return { ruta, bytes: datos.length, yaEstaba: false }
  }
  throw new Error(`Ya hay ${SUFIJOS} ficheros distintos llamados "${base}.${extension}" en "${carpeta}": elige otra carpeta.`)
}
