import { sinTildes } from '../parse/texto.ts'
import { leerUrl } from '../url.ts'

function archivoDe(url: string): string {
  const crudo = url.split(/[?#]/)[0]!.split('/').pop() ?? ''
  try {
    return decodeURIComponent(crudo)
  } catch {
    return crudo // Un «%» suelto en el nombre no es un código: se lee tal cual.
  }
}

/** Avisa cuando el número de un epígrafe no es el del archivo que enlaza. */
export function advertenciaPortalRoto(epigrafe: string, url: string): string | null {
  const numero = /\b(?:ley|decreto|resolucion|circular|acuerdo|acto|auto|sentencia)\s+(?:n[ºo°.]*\s*)?(\d{1,6})\b/.exec(sinTildes(epigrafe).toLowerCase())?.[1]
  const delArchivo = [...archivoDe(url).matchAll(/\b\d{3,6}\b/g)].map(([n]) => n).filter((n) => !/^(19|20)\d{2}$/.test(n))
  if (!numero || !delArchivo.length || delArchivo.some((n) => n.includes(numero))) return null
  return `Advertencia: el número del epígrafe (${numero}) no coincide con el del archivo enlazado (${delArchivo[0]}): ${url}. Verifica antes de citar.`
}

const MANTENIMIENTO =
  /en mantenimiento|bajo mantenimiento|en construcci[oó]n|fuera de servicio|service unavailable|under maintenance|temporalmente no disponible|sitio no disponible/i

/** Por qué una respuesta no es el documento pedido, o `undefined` si puede serlo. */
export function diagnosticarRespuesta(pedida: string, { status, cabeceras, cuerpo }: { readonly status: number; readonly cabeceras: Record<string, string>; readonly cuerpo: string }): string | undefined {
  if (status >= 300 && status < 400) {
    const { location } = cabeceras
    if (!location) return `redirige con ${status} sin decir a dónde`
    return leerUrl(location, pedida)?.toString() === new URL(pedida).toString() ? `${status} que apunta a la misma URL (bucle)` : undefined
  }
  return MANTENIMIENTO.test(cuerpo.slice(0, 2000)) ? 'página de mantenimiento' : undefined
}
