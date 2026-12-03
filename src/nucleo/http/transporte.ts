import { Agent as AgenteHttps, request as pedirHttps } from 'node:https'
import { pipeline, type Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { aprenderCadena, autoridades } from './autoridades.ts'
import { conGrabacion } from './grabacion.ts'

/** esbuild la sustituye desde package.json; sin empaquetar no existe. */
declare const __VERSION__: string | undefined
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'

const UA = `normativa-colombia-mcp/${VERSION} (+https://github.com/Angelthebestone/Normativa-colombiana-MCP)`

// Seams de diagnóstico, nadie los define en producción: `FUENTE_CAIDA=host` hace
// fallar ese host (los portales públicos no se caen cuando una prueba los necesita)
// y `TTL_COPIA_MS=n` fuerza el TTL de las copias para no esperar horas a que venzan.
const caidaForzada = (host: string): boolean => (process.env['FUENTE_CAIDA'] ?? '').split(',').includes(host)

export type Cruda = {
  status: number
  datos: Buffer
  contentType: string
  retryAfter: string
  cookies: string
  cabeceras: Record<string, string>
}

// `pipeline` y no `pipe`: `pipe` no propaga el error del origen (medido con un
// servidor que corta a mitad del gzip: el 'error' sin escucha tumbaba el servidor
// y dejaba la promesa colgada). Separada de `crudo` para probarla sin TLS propio.
// `tope` cuenta los bytes YA descomprimidos: un gzip de 100 KB da gigas.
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
          ? createInflate()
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

// Lo más grande medido: 10,7 MB de HTML (`conceptosfp.php` del Gestor) y 15 MB de
// PDF (el Diario Oficial del 23/09); el triple de margen.
export const TOPE_TEXTO = 32 * 1024 * 1024
export const TOPE_BINARIO = 64 * 1024 * 1024

/** No es un fallo del host: no cuenta para el breaker. */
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

// Sin el corte de 5 s que Node le pone al socket ocioso: el saludo TLS (0,5–1,9 s
// medidos el 2026-12-03 contra funcionpublica.gov.co) se paga una vez por sitio.
// `maxSockets: 1` mantiene una conexión en vuelo por dominio; los sockets libres
// van desref, así que una conexión ociosa no impide que el proceso termine.
const agenteSeguro = new AgenteHttps({ keepAlive: true, maxSockets: 1 })

/** Se crea al primer uso para no cargar `node:http` al arrancar. */
let agentePlano: InstanceType<typeof import('node:http').Agent> | null = null

async function transporteDe(url: string): Promise<{
  request: typeof pedirHttps | typeof import('node:http').request
  agent: InstanceType<typeof import('node:http').Agent>
}> {
  if (!url.startsWith('http:')) return { request: pedirHttps, agent: agenteSeguro }
  // Import dinámico: uno estático haría que Node cargue `undici` entero al arrancar,
  // que solo hace falta para el Senado.
  const { Agent, request } = await import('node:http')
  agentePlano ??= new Agent({ keepAlive: true, maxSockets: 1 })
  return { request, agent: agentePlano }
}

// La conexión TCP más lenta medida fue 0,74 s (curl a funcionpublica.gov.co, 2026-12-03);
// lexis.minjusticia.gov.co no la acepta nunca desde esta red y antes costaba los 8 s enteros.
const PLAZO_CONEXION_MS = 3_000

const TOPE_INTERMEDIO = 16 * 1024
const PLAZO_INTERMEDIO_MS = 10_000

async function descargarIntermedio(url: URL): Promise<Buffer> {
  const r = await pedirUnaVez(url.href, PLAZO_INTERMEDIO_MS, '*/*', {}, TOPE_INTERMEDIO)
  if (r.status !== 200) throw new Error(`el emisor declarado respondió ${r.status}`)
  return r.datos
}

const esCadenaIncompleta = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && (e.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || e.code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY')

export function crudo(
  url: string,
  timeout: number,
  accept: string,
  extra: Record<string, string>,
  tope: number,
  cuerpo?: string,
): Promise<Cruda> {
  return conGrabacion(url, cuerpo, () => crudoVivo(url, timeout, accept, extra, tope, cuerpo))
}

async function crudoVivo(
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

async function pedirUnaVez(
  url: string,
  timeout: number,
  accept: string,
  extra: Record<string, string>,
  tope: number,
  cuerpo?: string,
): Promise<Cruda> {
  if (caidaForzada(new URL(url).host)) {
    return Promise.reject(new Error('FUENTE_CAIDA: host marcado como caído por el seam de diagnóstico'))
  }
  // El Senado solo habla HTTP plano (su puerto 443 no abre, comprobado el 2026-09-28).
  const { request, agent } = await transporteDe(url)
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        // Se lee en cada petición: tras aprender un intermedio por AIA, el reintento
        // necesita la lista nueva o la cadena sigue sin cerrar.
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
          reject,
        )
      },
    )
    req.on('timeout', () => req.destroy(new Error(`tiempo de espera agotado tras ${timeout} ms`)))
    req.on('socket', (socket) => {
      if (!socket.connecting) return
      const reloj = setTimeout(() => req.destroy(new Error(`no aceptó la conexión en ${PLAZO_CONEXION_MS} ms`)), PLAZO_CONEXION_MS)
      socket.once('connect', () => clearTimeout(reloj))
      socket.once('close', () => clearTimeout(reloj))
    })
    req.on('error', reject)
    if (cuerpo !== undefined) req.write(cuerpo)
    req.end()
  })
}
