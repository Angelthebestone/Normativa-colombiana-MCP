// Medido el 2026-09-16: SUIN contesta 301 con Location igual a la misma URL.
import { sinTildes } from '../parse/texto.ts'
import { fechaBogota } from '../fecha.ts'

function numeroDelEpigrafe(epigrafe: string): string[] {
  const normal = sinTildes(epigrafe).toLowerCase()
  const m = normal.match(
    /\b(?:ley|decreto|resolucion|circular|acuerdo|acto|auto|sentencia)\s+(?:n[ºo°.]*\s*)?(\d{1,6})\b/,
  )
  return m ? [m[1]!] : []
}

// Se compara decodificado porque `%20` («DECRETO%201227») leía «201227» como un solo número.
function numeroDelArchivo(url: string): string[] {
  const crudo = url.split(/[?#]/)[0]!.split('/').pop() ?? ''
  let nombre = crudo
  try {
    nombre = decodeURIComponent(crudo)
  } catch {
  }
  return [...nombre.matchAll(/\b(\d{3,6})\b/g)]
    .map((m) => m[1]!)
    .filter((n) => !/^(19|20)\d{2}$/.test(n))
}

export function advertenciaPortalRoto(epigrafe: string, url: string): string | null {
  const delEpigrafe = numeroDelEpigrafe(epigrafe)
  if (!delEpigrafe.length) return null
  const delArchivo = numeroDelArchivo(url)
  if (!delArchivo.length) return null // archivo genérico: no se puede afirmar nada

  const coincide = delArchivo.some((n) => delEpigrafe.includes(n) || n.includes(delEpigrafe[0]!))
  if (coincide) return null
  return `Advertencia: el número del epígrafe (${delEpigrafe[0]}) no coincide con el del archivo enlazado (${delArchivo[0]}): ${url}. Verifica antes de citar.`
}

type Diagnostico = { roto: boolean; motivo?: string }

const MANTENIMIENTO =
  /en mantenimiento|bajo mantenimiento|en construcci[oó]n|fuera de servicio|service unavailable|under maintenance|temporalmente no disponible|sitio no disponible/i

// Un 404 no entra: el documento puede no existir sin que el portal esté roto.
export function diagnosticarRespuesta(
  pedida: string,
  status: number,
  cabeceras: Record<string, string>,
  cuerpo: string,
): Diagnostico {
  if (status >= 300 && status < 400) {
    const destino = cabeceras['location']
    if (!destino) return { roto: true, motivo: `redirige con ${status} sin decir a dónde` }
    let resuelto: string
    try {
      resuelto = new URL(destino, pedida).toString()
    } catch {
      return { roto: false } // un Location que no es URL es del portal, no de su disponibilidad
    }
    // La barra final es redirección canónica (Superfinanciera `/10115974` → `/10115974/`), no bucle.
    if (resuelto === new URL(pedida).toString()) return { roto: true, motivo: `${status} que apunta a la misma URL (bucle)` }
    return { roto: false }
  }
  if (status === 503 || MANTENIMIENTO.test(cuerpo.slice(0, 2000))) {
    return { roto: true, motivo: status === 503 ? '503 del portal' : 'página de mantenimiento' }
  }
  return { roto: false }
}

export function rotuloCopia(fuente: string, fechaMs: number): string {
  return `AVISO: la fuente ${fuente} no respondió; este texto viene de una copia consultada el ${fechaBogota(new Date(fechaMs))} y puede no reflejar cambios posteriores.`
}
