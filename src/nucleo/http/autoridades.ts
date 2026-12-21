import { X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { connect, rootCertificates } from 'node:tls'
import { registrar } from '../registro.ts'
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
