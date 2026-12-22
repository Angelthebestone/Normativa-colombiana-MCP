import { isUtf8 } from 'node:buffer'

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
