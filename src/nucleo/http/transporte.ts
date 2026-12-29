import { X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import * as https from 'node:https'
import { createRequire } from 'node:module'
import { connect, rootCertificates } from 'node:tls'
import { brotliDecompressSync, gunzipSync, inflateRawSync, inflateSync } from 'node:zlib'
import { mensajeDe, registrar } from '../registro.ts'
import { leerUrl } from '../url.ts'

const PLAZO_SONDEO_MS = 8_000
const REINTENTO_POR_HOST_MS = 5 * 60_000
const MAX_ESLABONES = 4

type Descargar = (url: URL) => Promise<Buffer>

const RESPALDO = readFileSync(new URL('./respaldo.pem', import.meta.url), 'utf8').match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g)
if (!RESPALDO?.length) throw new Error('respaldo.pem no trae certificados: el empaquetado lo perdió')
let vigentes: string[] = [...rootCertificates, ...RESPALDO]

/** Las autoridades de confianza: las de Node, las de respaldo y los eslabones ya verificados. */
export const autoridades = (): string[] => vigentes

let raicesDeNode: X509Certificate[] | undefined
const raices = (): X509Certificate[] => (raicesDeNode ??= rootCertificates.map((pem) => new X509Certificate(pem)))

// Lee el certificado sin verificarlo: la sonda no envía ni recibe datos.
function leerHoja(host: string, port: number): Promise<X509Certificate | null> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, servername: host, rejectUnauthorized: false, timeout: PLAZO_SONDEO_MS })
    const terminar = (raw?: Buffer): void => {
      socket.destroy()
      resolve(raw ? new X509Certificate(raw) : null)
    }
    socket.once('secureConnect', () => terminar(socket.getPeerCertificate().raw))
    socket.once('error', () => terminar())
    socket.once('timeout', () => terminar())
  })
}

function firmadoPor(c: X509Certificate, emisor: X509Certificate): boolean {
  const ahora = new Date()
  return c.checkIssued(emisor) && c.verify(emisor.publicKey) && new Date(emisor.validFrom) <= ahora && ahora <= new Date(emisor.validTo)
}

function urlDelEmisor(c: X509Certificate): URL | null {
  const url = leerUrl(/CA Issuers - URI:(\S+)/.exec(c.infoAccess ?? '')?.[1] ?? '')
  const esNombrePublico = url && url.hostname.includes('.') && !url.hostname.includes(':') && !/^[\d.]+$/.test(url.hostname)
  return esNombrePublico && url.protocol === 'http:' ? url : null
}

async function completarCadena(hoja: X509Certificate, descargar: Descargar): Promise<X509Certificate[]> {
  const eslabones: X509Certificate[] = []
  for (let actual = hoja; eslabones.length < MAX_ESLABONES; ) {
    if (raices().some((raiz) => firmadoPor(actual, raiz))) return eslabones
    const url = urlDelEmisor(actual)
    if (!url) return []
    const candidato = new X509Certificate(await descargar(url))
    if (!candidato.ca || !firmadoPor(actual, candidato)) return []
    eslabones.push(candidato)
    actual = candidato
  }
  return []
}

async function aprender(host: string, puerto: number, descargar: Descargar): Promise<boolean> {
  try {
    const hoja = await leerHoja(host, puerto)
    const eslabones = hoja ? await completarCadena(hoja, descargar) : []
    const nuevos = eslabones.map(String).filter((pem) => !vigentes.includes(pem))
    if (!nuevos.length) return false
    vigentes = [...vigentes, ...nuevos]
    registrar({ evento: 'cadena_completada', host, eslabones: nuevos.length })
    return true
  } catch (e) {
    registrar({ evento: 'cadena_no_completada', host, error: String(e) })
    return false
  }
}

const intentos = new Map<string, { readonly resultado: Promise<boolean>; readonly cuando: number }>()

export function aprenderCadena(host: string, puerto: number, descargar: Descargar): Promise<boolean> {
  const previo = intentos.get(host)
  if (previo && Date.now() - previo.cuando < REINTENTO_POR_HOST_MS) return previo.resultado
  const resultado = aprender(host, puerto, descargar)
  intentos.set(host, { resultado, cuando: Date.now() })
  return resultado
}

declare const __VERSION__: string | undefined
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'

// Importar `node:http` evalúa todas sus propiedades y con ellas carga undici, que no se usa: 45 ms de arranque (medido el 2026-12-21).
const http = createRequire(import.meta.url)('node:http') as typeof import('node:http')

const UA = `normativa-colombia-mcp/${VERSION} (+https://github.com/Angelthebestone/Normativa-colombiana-MCP)`
const MB = 1024 * 1024
const AGENTES = { 'https:': new https.Agent({ keepAlive: true, maxSockets: 1 }), 'http:': new http.Agent({ keepAlive: true, maxSockets: 1 }) }
const INTERMEDIO = { plazo: 10_000, accept: '*/*', tope: 16 * 1024 }

export type Envio = { readonly plazo: number; readonly accept: string; readonly tope: number; readonly cabeceras?: Record<string, string>; readonly cuerpo?: string }

export type Cruda = {
  readonly status: number
  readonly datos: Buffer
  readonly contentType: string
  readonly retryAfter: string
  readonly cookies: string
  readonly cabeceras: Record<string, string>
}

export class TopeExcedido extends Error {
  override readonly name = 'TopeExcedido'
  constructor(tope: number, bytes: number) {
    super(`La respuesta supera el tope de ${Math.round(tope / MB)} MB (se cortó al llegar a ${(bytes / MB).toFixed(1)} MB) y no se descargó entera.`)
  }
}

export class ConexionNoAceptada extends Error {}

export class RespuestaNoCompletada extends Error {
  override readonly name = 'RespuestaNoCompletada'
}

/** El portal cerró la conexión con la respuesta a medias: a diferencia de un plazo agotado, repetir suele servir. */
export class RespuestaCortada extends RespuestaNoCompletada {}

// Algunos portales mandan `deflate` sin la cabecera zlib que pide la norma.
function inflar(datos: Buffer, codificacion: string, tope: number): Buffer {
  // Con los 16 KB por defecto, inflar un normograma de megas va en cientos de trozos; 256 KB lo hace un 25 % antes.
  const o = { maxOutputLength: tope, chunkSize: Math.min(Math.max(datos.length * 4, 16 * 1024), 256 * 1024) }
  if (codificacion === 'gzip') return gunzipSync(datos, o)
  if (codificacion === 'br') return brotliDecompressSync(datos, o)
  if (codificacion !== 'deflate' || !datos.length) return datos
  const [cmf = 0, flg = 0] = datos
  return (cmf & 0x0f) === 8 && ((cmf << 8) | flg) % 31 === 0 ? inflateSync(datos, o) : inflateRawSync(datos, o)
}

// Con la respuesta ya empezada, cualquier fallo es del portal y no de la conexión.
function errorDeRespuesta(e: unknown, tope: number): Error {
  if (e instanceof RespuestaNoCompletada || e instanceof TopeExcedido) return e
  if (e instanceof Error && 'code' in e && e.code === 'ERR_BUFFER_TOO_LARGE') return new TopeExcedido(tope, tope)
  return new RespuestaCortada(mensajeDe(e))
}

async function leerCuerpo(res: IncomingMessage, tope: number): Promise<Buffer> {
  const declarado = Number(res.headers['content-length'])
  const trozos: Buffer[] = []
  let leidos = 0
  try {
    if (declarado > tope) throw new TopeExcedido(tope, declarado)
    for await (const trozo of res) {
      leidos += trozo.length
      if (leidos > tope) throw new TopeExcedido(tope, leidos)
      trozos.push(trozo)
    }
    const datos = Buffer.concat(trozos)
    return leidos ? inflar(datos, String(res.headers['content-encoding'] ?? ''), tope) : datos
  } catch (e) {
    res.destroy()
    throw errorDeRespuesta(e, tope)
  }
}

function pedirUnaVez(url: URL, { plazo, accept, tope, cabeceras, cuerpo }: Envio): Promise<Cruda> {
  const cabecerasDeCuerpo = cuerpo === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(cuerpo)) }
  return new Promise((resolve, reject) => {
    let empezada = false
    const [request, agent] = url.protocol === 'http:' ? [http.request, AGENTES['http:']] : [https.request, AGENTES['https:']]
    const req = request(
      url,
      {
        ca: autoridades(),
        agent,
        timeout: plazo,
        method: cuerpo === undefined ? 'GET' : 'POST',
        headers: { 'User-Agent': UA, Accept: accept, 'Accept-Encoding': 'br, gzip, deflate', ...cabecerasDeCuerpo, ...cabeceras },
      } as https.RequestOptions,
      (res) => {
        empezada = true
        const h = res.headers
        const listas = Object.entries(h).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')])
        leerCuerpo(res, tope).then(
          (datos) =>
            resolve({
              status: res.statusCode ?? 0,
              datos,
              contentType: String(h['content-type'] ?? ''),
              retryAfter: String(h['retry-after'] ?? ''),
              cookies: (h['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; '),
              cabeceras: Object.fromEntries(listas),
            }),
          reject,
        )
      },
    )
    req.on('timeout', () =>
      req.destroy(
        req.socket?.connecting ? new ConexionNoAceptada(`no aceptó la conexión en ${plazo} ms`) : new RespuestaNoCompletada(`tiempo de espera agotado tras ${plazo} ms`),
      ),
    )
    req.on('error', (e) => reject(empezada ? errorDeRespuesta(e, tope) : e))
    req.end(cuerpo)
  })
}

async function descargarIntermedio(url: URL): Promise<Buffer> {
  const r = await pedirUnaVez(url, INTERMEDIO)
  if (r.status !== 200) throw new Error(`el emisor declarado respondió ${r.status}`)
  return r.datos
}

const esCadenaIncompleta = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && (e.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || e.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY')

/** Una petición; si el portal sirve la cadena TLS incompleta, la completa y verifica antes de repetirla. */
export async function enviar(direccion: string, envio: Envio): Promise<Cruda> {
  const url = new URL(direccion)
  try {
    return await pedirUnaVez(url, envio)
  } catch (e) {
    if (url.protocol !== 'https:' || !esCadenaIncompleta(e)) throw e
    if (!(await aprenderCadena(url.hostname, Number(url.port) || 443, descargarIntermedio))) throw e
    return pedirUnaVez(url, envio)
  }
}
