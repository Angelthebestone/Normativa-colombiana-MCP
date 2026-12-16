import { Agent as AgenteHttps, request as pedirHttps } from 'node:https'
import { pipeline, type Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip } from 'node:zlib'
import { aprenderCadena, autoridades } from './autoridades.ts'
import { descompresorDeflate } from './deflate.ts'

// esbuild la sustituye desde package.json; sin empaquetar no existe.
declare const __VERSION__: string | undefined
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'

const UA = `normativa-colombia-mcp/${VERSION} (+https://github.com/Angelthebestone/Normativa-colombiana-MCP)`


export type Cruda = {
  status: number
  datos: Buffer
  contentType: string
  retryAfter: string
  cookies: string
  cabeceras: Record<string, string>
}

// pipeline propaga error del origen (pipe dejaba promesa colgada en gzip cortado); tope mide bytes descomprimidos.
export function cuerpoDe(res: Readable & { headers: Record<string, unknown> }, tope: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declarado = Number(res.headers['content-length'])
    if (declarado > tope) {
      res.destroy()
      reject(new TopeExcedido(tope, declarado))
      return
    }
    const enc = String(res.headers['content-encoding'] ?? '')
    const descompresor =
      enc === 'gzip'
        ? createGunzip()
        : enc === 'deflate'
          ? descompresorDeflate()
          : enc === 'br'
            ? createBrotliDecompress()
            : null
    const flujo: Readable = descompresor ? pipeline(res, descompresor, (e) => e && reject(e)) : res
    const trozos: Buffer[] = []
    let leidos = 0
    flujo.on('data', (c: Buffer) => {
      leidos += c.length
      if (leidos > tope) {
        flujo.destroy()
        res.destroy()
        reject(new TopeExcedido(tope, leidos))
        return
      }
      trozos.push(c)
    })
    flujo.on('end', () => resolve(Buffer.concat(trozos)))
    flujo.on('error', reject)
  })
}

// Medido: hasta 10,7 MB HTML (conceptosfp) y 15 MB PDF (Diario Oficial); triple de margen.
export const TOPE_TEXTO = 32 * 1024 * 1024
export const TOPE_BINARIO = 64 * 1024 * 1024

export class TopeExcedido extends Error {
  readonly tope: number
  readonly bytes: number
  constructor(tope: number, bytes: number) {
    super(
      `La respuesta supera el tope de ${Math.round(tope / 1024 / 1024)} MB (se cortó al llegar a ` +
        `${(bytes / 1024 / 1024).toFixed(1)} MB) y no se descargó entera.`,
    )
    this.name = 'TopeExcedido'
    this.tope = tope
    this.bytes = bytes
  }
}

// Keep-alive sin corte 5 s para amortizar saludo TLS (0,5-1,9 s medido 2026-12-03); unref evita colgar salida.
const agenteSeguro = new AgenteHttps({ keepAlive: true, maxSockets: 1 })

let agentePlano: InstanceType<typeof import('node:http').Agent> | null = null

async function transporteDe(url: string): Promise<{
  request: typeof pedirHttps | typeof import('node:http').request
  agent: InstanceType<typeof import('node:http').Agent>
}> {
  if (!url.startsWith('http:')) return { request: pedirHttps, agent: agenteSeguro }
  // Import dinámico para no cargar undici al arrancar (solo Senado lo usa).
  const { Agent, request } = await import('node:http')
  agentePlano ??= new Agent({ keepAlive: true, maxSockets: 1 })
  return { request, agent: agentePlano }
}

/**
 * La conexión TCP no llegó a abrirse dentro del plazo de la petición: es el fallo que se reintenta una vez antes
 * de pausar el host. La conexión tiene todo el plazo de la petición porque SUIN tarda en aceptarla: 4 s para la
 * ficha con un plazo de 8 s, medido el 2026-12-15.
 */
export class ConexionNoAceptada extends Error {}

/**
 * La conexión se estableció y la petición se envió, pero la respuesta no se completó: el portal tardó más del
 * plazo en mandarla (timeout de lectura con el socket ya conectado) o cortó a mitad con cabeceras o bytes ya
 * recibidos (ECONNRESET/aborto). A diferencia de `ConexionNoAceptada`, el host sí fue alcanzado: no se reintenta
 * (repetiría una petición lenta que ya llegó al portal, p. ej. una búsqueda de SECOP con plazo de 60 s) ni abre
 * la pausa persistida de 300 s. El mensaje conserva el detalle original porque el reintento propio del buscador
 * del Diario Oficial (`src/fuentes/diario_oficial/busqueda.ts`) decide por el texto del error.
 */
export class RespuestaNoCompletada extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'RespuestaNoCompletada'
  }
}

const TOPE_INTERMEDIO = 16 * 1024
const PLAZO_INTERMEDIO_MS = 10_000

async function descargarIntermedio(url: URL): Promise<Buffer> {
  const r = await pedirUnaVez(url.href, PLAZO_INTERMEDIO_MS, '*/*', {}, TOPE_INTERMEDIO)
  if (r.status !== 200) throw new Error(`el emisor declarado respondió ${r.status}`)
  return r.datos
}

const esCadenaIncompleta = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && (e.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || e.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY')

export async function crudo(
  url: string,
  timeout: number,
  accept: string,
  extra: Record<string, string>,
  tope: number,
  cuerpo?: string,
): Promise<Cruda> {
  try {
    return await pedirUnaVez(url, timeout, accept, extra, tope, cuerpo)
  } catch (e) {
    const { protocol, hostname, port } = new URL(url)
    if (protocol !== 'https:' || !esCadenaIncompleta(e)) throw e
    if (!(await aprenderCadena(hostname, Number(port) || 443, descargarIntermedio))) throw e
    return pedirUnaVez(url, timeout, accept, extra, tope, cuerpo)
  }
}

// Con cabeceras recibidas el host ya respondió: el resto de fallos del intercambio son una respuesta incompleta,
// no un fallo de establecimiento. TopeExcedido es una decisión de tamaño (respondió y mandó demasiado), no un
// corte de red, y se conserva tal cual para que quien llama lo trate como tope y no como conexión.
function paraFaseDeRespuesta(e: unknown): unknown {
  if (e instanceof RespuestaNoCompletada || e instanceof TopeExcedido) return e
  return new RespuestaNoCompletada(e instanceof Error ? e.message : String(e))
}

async function pedirUnaVez(
  url: string,
  timeout: number,
  accept: string,
  extra: Record<string, string>,
  tope: number,
  cuerpo?: string,
): Promise<Cruda> {
  // El Senado solo habla HTTP plano (su puerto 443 no abre, comprobado el 2026-09-28).
  const { request, agent } = await transporteDe(url)
  return new Promise((resolve, reject) => {
    // Pasa a true cuando llegan cabeceras: desde ahí el fallo es del intercambio y no de abrir la conexión.
    let respuestaRecibida = false
    const req = request(
      url,
      {
        // Se lee en cada petición por si aprenderCadena añadió un intermedio por AIA.
        ca: autoridades(),
        agent,
        timeout,
        method: cuerpo === undefined ? 'GET' : 'POST',
        headers: {
          'User-Agent': UA,
          Accept: accept,
          'Accept-Encoding': 'br, gzip, deflate',
          // `extra` puede sobrescribirlo: SAMAI exige un formulario, no JSON.
          ...(cuerpo === undefined
            ? {}
            : { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(cuerpo)) }),
          ...extra,
        },
      },
      (res) => {
        respuestaRecibida = true
        cuerpoDe(res, tope).then(
          (datos) =>
            resolve({
              status: res.statusCode ?? 0,
              datos,
              contentType: String(res.headers['content-type'] ?? ''),
              retryAfter: String(res.headers['retry-after'] ?? ''),
              cookies: (res.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; '),
              cabeceras: Object.fromEntries(
                Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')]),
              ),
            }),
          (e) => reject(paraFaseDeRespuesta(e)),
        )
      },
    )
    req.on('timeout', () =>
      req.destroy(
        req.socket?.connecting
          ? new ConexionNoAceptada(`no aceptó la conexión en ${timeout} ms`)
          : new RespuestaNoCompletada(`tiempo de espera agotado tras ${timeout} ms`),
      ),
    )
    // Sin cabeceras recibidas es un fallo de establecimiento (se reintenta y abre 300 s si persiste); con la
    // respuesta ya iniciada es un corte o una espera del intercambio: se marca incompleto para no duplicar.
    req.on('error', (e) => reject(respuestaRecibida ? paraFaseDeRespuesta(e) : e))
    if (cuerpo !== undefined) req.write(cuerpo)
    req.end()
  })
}
