import { X509Certificate } from 'node:crypto'

const MAX_ESLABONES = 4
const EMISORES_AIA = /CA Issuers - URI:(\S+)/

export type DescargarIntermedio = (url: URL) => Promise<Buffer>

type OpcionesCadena = {
  raices: readonly X509Certificate[]
  descargar: DescargarIntermedio
  ahora: Date
}

const estaVigente = (c: X509Certificate, ahora: Date): boolean =>
  new Date(c.validFrom) <= ahora && ahora <= new Date(c.validTo)

function firmadoPor(c: X509Certificate, emisor: X509Certificate, ahora: Date): boolean {
  return c.checkIssued(emisor) && c.verify(emisor.publicKey) && estaVigente(emisor, ahora)
}

// Solo HTTP a nombre público: evita sondear IP/localhost de la red del usuario.
function urlDelEmisor(c: X509Certificate): URL | null {
  const declarada = EMISORES_AIA.exec(c.infoAccess ?? '')?.[1]
  if (!declarada) return null
  if (!URL.canParse(declarada)) return null
  const url = new URL(declarada)
  const { hostname } = url
  const esNombreDePublico = hostname.includes('.') && !hostname.includes(':') && !/^[\d.]+$/.test(hostname)
  return url.protocol === 'http:' && esNombreDePublico ? url : null
}

export function leerCertificado(bytes: Buffer): X509Certificate | null {
  try {
    return new X509Certificate(bytes)
  } catch {
    return null
  }
}

// Cada eslabón se añade a ca de TLS: se verifica firma hasta raíz de Node antes de aceptarlo.
export async function completarCadena(hoja: X509Certificate, opciones: OpcionesCadena): Promise<X509Certificate[] | null> {
  const { raices, descargar, ahora } = opciones
  const eslabones: X509Certificate[] = []
  let actual = hoja
  for (let i = 0; i < MAX_ESLABONES; i++) {
    if (raices.some((raiz) => firmadoPor(actual, raiz, ahora))) return eslabones
    const url = urlDelEmisor(actual)
    if (!url) return null
    const candidato = leerCertificado(await descargar(url))
    if (!candidato || !candidato.ca || !firmadoPor(actual, candidato, ahora)) return null
    eslabones.push(candidato)
    actual = candidato
  }
  return null
}
