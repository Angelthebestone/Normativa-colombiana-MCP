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

/** El texto de una respuesta, en el juego que declara o, si no cuadra, en UTF-8 o windows-1252. */
export function decodificar(datos: Buffer, contentType = ''): string {
  const juego = (JUEGO.exec(contentType) ?? JUEGO.exec(datos.toString('latin1', 0, 4096)))?.[1]?.toLowerCase()
  if (juego && !/utf-?8/.test(juego)) {
    const declarado = decodificadorDe(juego)
    if (declarado) return declarado.decode(datos)
  }
  if (!isUtf8(datos)) return OCCIDENTAL.decode(datos)
  const texto = datos.toString('utf8')
  return texto.startsWith('\ufeff') ? texto.slice(1) : texto
}
