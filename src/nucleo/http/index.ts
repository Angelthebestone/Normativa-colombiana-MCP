import { isUtf8 } from 'node:buffer'
import { cabecerasCondicionales, type Copia, guardarCopia, obtenerCopia, ttlDe } from '../cache/copias.ts'
import { Memoria } from '../cache/memoria.ts'
import { anotarFallo, enTurno, errorDeCalma, exigirSana, FuenteDegradadaError, pideCalma, PortalEnPausaError, restablecer } from './ritmo.ts'
import { type Cruda, enviar, type Envio, RespuestaNoCompletada, TopeExcedido, VERSION } from './transporte.ts'
import { mensajeDe } from '../registro.ts'
import { diagnosticarRespuesta } from '../respuesta/dominio.ts'
import { leerUrl } from '../url.ts'

const JUEGO = /charset=["']?([\w-]+)/i
const OCCIDENTAL = new TextDecoder('windows-1252')

function decodificadorDe(juego: string): TextDecoder | undefined {
  try {
    return new TextDecoder(juego)
  } catch {
    return undefined // Un juego que Node no conoce: se decide por el contenido.
  }
}

const TRAMO_ALTO = /(?:[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3})+|[\x80-\xff]/g

// La SNR sirve como UTF-8 páginas con trozos en windows-1252 (medido el 2026-12-21): cada tramo se lee en el suyo.
const mezclado = (datos: Buffer): string =>
  datos.toString('latin1').replace(TRAMO_ALTO, (tramo) => {
    const bytes = Buffer.from(tramo, 'latin1')
    return isUtf8(bytes) ? bytes.toString('utf8') : OCCIDENTAL.decode(bytes)
  })

/** El texto de una respuesta, en el juego que declara o, si no cuadra, en UTF-8 o windows-1252. */
export function decodificar(datos: Buffer, contentType = ''): string {
  const juego = (JUEGO.exec(contentType) ?? JUEGO.exec(datos.toString('latin1', 0, 4096)))?.[1]?.toLowerCase()
  if (juego && !/utf-?8/.test(juego)) {
    const declarado = decodificadorDe(juego)
    if (declarado) return declarado.decode(datos)
  }
  if (!isUtf8(datos)) return juego ? mezclado(datos) : OCCIDENTAL.decode(datos)
  const texto = datos.toString('utf8')
  return texto.startsWith('\ufeff') ? texto.slice(1) : texto
}

export { VERSION }

const TOPE_TEXTO = 32 * 1024 * 1024
const TOPE_BINARIO = 64 * 1024 * 1024
const MAXIMO_URLS = 2000
const MAXIMO_SALTOS = 5

export type Respuesta = { readonly status: number; readonly cuerpo: string; readonly cookies: string; readonly cabeceras: Record<string, string> }

export type Opciones = {
  readonly plazo?: number
  readonly accept?: string
  readonly cabeceras?: Record<string, string>
  readonly cuerpo?: string
  // Una página que abre sesión no se guarda ni se comparte: la copia arrastraría los filtros de la consulta anterior.
  readonly abreSesion?: true
  // Una aplicación del portal que puede fallar sola: sus respuestas malas no cortan el resto del host.
  readonly servicio?: string
}

/** El cuerpo y las cabeceras con que se envía un formulario dentro de una sesión. Ejemplo: `pedir(url, { ...formulario({ q: 'x' }, r.cookies), abreSesion: true })`. */
export const formulario = (campos: Readonly<Record<string, string>>, cookie = '', cabeceras: Readonly<Record<string, string>> = {}): Required<Pick<Opciones, 'cuerpo' | 'cabeceras'>> => ({
  cuerpo: new URLSearchParams(campos).toString(),
  cabeceras: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}), ...cabeceras },
})

const red = { peticiones: 0, bytes: 0, repetidas: 0, copias: 0 }
const pedidas = new Memoria<true>({ entradas: MAXIMO_URLS })

export const redResumen = (): Readonly<typeof red> => ({ ...red })

/** Lo gastado desde un resumen anterior. */
export const redDesde = (antes: Readonly<typeof red>): Readonly<typeof red> => ({
  peticiones: red.peticiones - antes.peticiones,
  bytes: red.bytes - antes.bytes,
  repetidas: red.repetidas - antes.repetidas,
  copias: red.copias - antes.copias,
})

const zonaDe = (host: string, servicio?: string): string => (servicio ? `${host} (${servicio})` : host)

function exigirSanas(host: string, zona: string): void {
  exigirSana(host)
  if (zona !== host) exigirSana(zona)
}

async function traer(url: string, envio: Envio, servicio?: string): Promise<Cruda> {
  const { host } = new URL(url)
  const zona = zonaDe(host, servicio)
  exigirSanas(host, zona)
  let r: Cruda
  try {
    // Se vuelve a mirar al llegar el turno: lo encolado tras un fallo repetiría su espera entera.
    r = await enTurno(host, async () => {
      exigirSanas(host, zona)
      return enviar(url, envio)
    })
  } catch (e) {
    if (e instanceof RespuestaNoCompletada) anotarFallo(zona, { tipo: 'respuesta_mala', causa: e.message })
    else if (!(e instanceof TopeExcedido || e instanceof PortalEnPausaError || e instanceof FuenteDegradadaError)) anotarFallo(host, { tipo: 'sin_conexion', causa: mensajeDe(e) })
    throw e
  }
  if (pideCalma(r.status)) throw errorDeCalma(host, r)
  if (r.status >= 500) anotarFallo(zona, { tipo: 'respuesta_mala', causa: `HTTP ${r.status}` })
  return r
}

function anotarExito(zona: string, bytes: number): void {
  restablecer(zona)
  red.peticiones++
  red.bytes += bytes
}

function deCopia({ status, cuerpo, cabeceras }: Copia): Respuesta {
  red.copias++
  return { status, cuerpo, cookies: '', cabeceras }
}

async function pedirUna(url: string, { plazo = 60_000, accept = 'text/html,*/*', cabeceras, cuerpo, abreSesion, servicio }: Opciones): Promise<Respuesta> {
  const { host } = new URL(url)
  const zona = zonaDe(host, servicio)
  if (pedidas.obtener(url)) red.repetidas++
  pedidas.poner(url, true)
  const esGet = cuerpo === undefined
  const clave = esGet ? url : `${url} ${cuerpo}`
  const copia = abreSesion ? undefined : obtenerCopia(clave)
  if (copia && Date.now() < copia.vence) return deCopia(copia)

  const condicionales = copia && esGet ? cabecerasCondicionales(copia) : {}
  const r = await traer(url, { plazo, accept, cuerpo, cabeceras: { ...cabeceras, ...condicionales }, tope: TOPE_TEXTO }, servicio)
  const fecha = Date.now()
  if (r.status === 304 && copia) {
    anotarExito(zona, 0)
    guardarCopia(clave, { ...copia, fecha, vence: fecha + (ttlDe({ url, esGet, contentType: 'text/html', cuerpo: copia.cuerpo }, fecha) ?? 0) })
    return deCopia(copia)
  }
  if (r.status >= 500) throw new Error(`El portal ${host} respondió ${r.status}.`)

  const texto = decodificar(r.datos, r.contentType)
  const rotura = diagnosticarRespuesta(url, { status: r.status, cabeceras: r.cabeceras, cuerpo: texto })
  if (rotura) {
    anotarFallo(zona, { tipo: 'respuesta_mala', causa: rotura })
    throw new Error(`El portal ${host} no está sirviendo el documento (${rotura}); la respuesta no se guardó como documento. Vuelve a intentarlo más tarde.`)
  }
  anotarExito(zona, r.datos.length)
  const ttl = r.status === 200 && !abreSesion ? ttlDe({ url, esGet, contentType: r.contentType, cuerpo: texto }, fecha) : undefined
  if (ttl !== undefined) guardarCopia(clave, { cuerpo: texto, status: r.status, cabeceras: r.cabeceras, fecha, vence: fecha + ttl })
  return { status: r.status, cuerpo: texto, cookies: r.cookies, cabeceras: r.cabeceras }
}

const enVuelo = new Map<string, Promise<Respuesta>>()

/** Pide un texto con caché, ritmo por host y plazo; dos GET iguales a la vez comparten una sola petición. */
export function pedir(url: string, opciones: Opciones = {}): Promise<Respuesta> {
  if (opciones.cuerpo !== undefined || opciones.abreSesion) return pedirUna(url, opciones)
  const clave = JSON.stringify([url, opciones])
  const enCurso = enVuelo.get(clave) ?? pedirUna(url, opciones).finally(() => enVuelo.delete(clave))
  enVuelo.set(clave, enCurso)
  return enCurso
}

const DISPOSICION = /filename\*=UTF-8''([^;\r\n]+)|filename="([^"]+)"|filename=([^;\r\n]+)/i

function nombreDe(cabeceras: Record<string, string>): string | undefined {
  const m = DISPOSICION.exec(cabeceras['content-disposition'] ?? '')
  if (!m) return undefined
  if (m[1]) try { return decodeURIComponent(m[1].trim()) } catch { return m[1].trim() }
  return (m[2] ?? m[3])?.trim() || undefined
}

// Un escaneo se lee por páginas y cada llamada necesita el PDF entero: se guardan los últimos.
const TTL_BINARIO_MS = 10 * 60_000
const binarios = new Memoria<{ readonly datos: Buffer; readonly nombre?: string }>({ entradas: 4, peso: 32 * 1024 * 1024, medir: (b) => b.datos.length })

type OpcionesBytes = Pick<Opciones, 'plazo' | 'accept' | 'cabeceras' | 'cuerpo'> & {
  // Para un fichero que se reduce a un índice: no se retienen sus megas en memoria.
  readonly efimero?: boolean
}

export async function pedirBytes(url: string, { plazo = 120_000, accept = 'application/pdf,*/*', cabeceras, cuerpo, efimero }: OpcionesBytes = {}): Promise<{ status: number; datos: Buffer; nombre?: string }> {
  // Un POST depende de su sesión: ni se guarda ni se sirve de la copia.
  const guardado = cuerpo === undefined && !efimero ? binarios.obtener(url) : undefined
  if (guardado) return { status: 200, ...guardado }
  const { status, datos, cabeceras: resp } = await traer(url, { plazo, accept, cabeceras, cuerpo, tope: TOPE_BINARIO })
  if (status < 500) anotarExito(new URL(url).host, datos.length)
  const nombre = nombreDe(resp)
  if (status === 200 && cuerpo === undefined && !efimero) binarios.poner(url, { datos, nombre }, TTL_BINARIO_MS)
  return { status, datos, nombre }
}

export async function pedirJson<T>(url: string, consulta: unknown, plazo = 40_000): Promise<T> {
  const r = await pedir(url, { plazo, accept: 'application/json', cuerpo: JSON.stringify(consulta) })
  try {
    return JSON.parse(r.cuerpo) as T
  } catch {
    throw new Error(`${new URL(url).host} respondió algo que no es JSON (estado ${r.status}).`)
  }
}

export type Origen = { readonly nombre: string; readonly dominios: ReadonlyArray<string> }

/** La URL normalizada si es https, sin credenciales y de un dominio del origen; si no, lanza. */
export function exigirOrigen({ nombre, dominios }: Origen, url: string): string {
  const u = leerUrl(url)
  if (!u) throw new Error(`Enlace inválido: ${url}.`)
  if (u.protocol !== 'https:' || !dominios.some((d) => new URL(d).origin === u.origin)) {
    throw new Error(`El enlace ${url} no pertenece al dominio permitido de ${nombre} (${dominios.join(', ')}).`)
  }
  if (u.username || u.password) throw new Error(`El enlace ${url} lleva credenciales: los actos de ${nombre} se leen sin ellas.`)
  return u.toString()
}

type OpcionesOk = Opciones & {
  // Un error propio para un estado que en ese portal significa algo.
  readonly rechazo?: (status: number) => Error | undefined
  // Los dominios a los que se admite que redirija.
  readonly seguir?: Origen
}

/** Una respuesta 200, o un error que dice quién respondió qué. */
export async function pedirOk(quien: string, url: string, { rechazo, seguir, ...opciones }: OpcionesOk = {}): Promise<Respuesta> {
  let actual = url
  let r = await pedir(actual, { plazo: 40_000, ...opciones })
  for (let salto = 0; seguir && salto < MAXIMO_SALTOS && r.status >= 300 && r.status < 400 && r.cabeceras['location']; salto++) {
    actual = exigirOrigen(seguir, new URL(r.cabeceras['location'], actual).toString())
    r = await pedir(actual, { plazo: 40_000, ...opciones })
  }
  if (r.status === 200) return r
  throw rechazo?.(r.status) ?? new Error(`${quien} respondió ${r.status} al pedir ${url}.`)
}

/** El cuerpo de una respuesta 200; si no lo es, el error dice qué se hacía sin repetir la dirección, que puede llevar un nombre. */
export function cuerpoOk({ status, cuerpo }: Respuesta, quien: string, haciendo = ''): string {
  if (status !== 200) throw new Error(`${quien} respondió HTTP ${status}${haciendo && ` al ${haciendo}`}.`)
  return cuerpo
}
