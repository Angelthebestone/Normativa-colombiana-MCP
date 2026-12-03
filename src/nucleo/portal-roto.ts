// Dos escalas con el mismo criterio: marcar solo lo que se puede afirmar. Enlace:
// discordancia entre el número del epígrafe y el del archivo. Dominio: medido el
// 2026-09-16, SUIN contesta 301 cuyo `Location` es la misma URL y contarlo como
// «respuesta» esconde que la fuente está caída.
import { sinTildes } from './parse/texto.ts'
import { fechaBogota } from './fecha.ts'

export function numeroDelEpigrafe(epigrafe: string): string[] {
  const normal = sinTildes(epigrafe).toLowerCase()
  const m = normal.match(
    /\b(?:ley|decreto|resolucion|circular|acuerdo|acto|auto|sentencia)\s+(?:n[ºo°.]*\s*)?(\d{1,6})\b/,
  )
  return m ? [m[1]!] : []
}

// Excluye los años: "ley-2101-2021.pdf" → ["2101"]. Se compara decodificado porque
// con `%20` el nombre («DECRETO%201227%20DEL…») leía «201227» como un solo número.
export function numeroDelArchivo(url: string): string[] {
  const crudo = url.split(/[?#]/)[0]!.split('/').pop() ?? ''
  let nombre = crudo
  try {
    nombre = decodeURIComponent(crudo)
  } catch {
    /* un «%» que no es un escape válido: se compara el nombre tal cual */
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

export type Diagnostico = { roto: boolean; motivo?: string }

/** Páginas que un portal sirve cuando está de mantenimiento o fuera de línea. */
const MANTENIMIENTO =
  /en mantenimiento|bajo mantenimiento|en construcci[oó]n|fuera de servicio|service unavailable|under maintenance|temporalmente no disponible|sitio no disponible/i

// Un 404 no entra: el documento puede no existir sin que el portal esté roto, y
// confundir las dos cosas es peor que no detectar nada.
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
    // La barra final NO es bucle: es la redirección canónica de cualquier portal
    // (Superfinanciera, `/10115974` → `/10115974/`), y contarla armaba la pausa con
    // tres consultas en paralelo.
    if (resuelto === new URL(pedida).toString()) return { roto: true, motivo: `${status} que apunta a la misma URL (bucle)` }
    return { roto: false }
  }
  if (status === 503 || MANTENIMIENTO.test(cuerpo.slice(0, 2000))) {
    return { roto: true, motivo: status === 503 ? '503 del portal' : 'página de mantenimiento' }
  }
  return { roto: false }
}

// Sin esto no se sirve la copia: una degradada sin rotular se lee como si viniera
// de la fuente en vivo.
export function rotuloCopia(fuente: string, fechaMs: number): string {
  return `AVISO: la fuente ${fuente} no respondió; este texto viene de una copia consultada el ${fechaBogota(new Date(fechaMs))} y puede no reflejar cambios posteriores.`
}
