/** Piezas de salida de las providencias: troceo, pasajes, origen y menciones. */
import { mencionesDe } from '../../nucleo/citas/menciones.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import { avisoSinTexto } from '../../nucleo/parse/pdf.ts'
import { fragmentos, type Trozo } from '../../nucleo/parse/fragmentos.ts'
import type { Resueltas } from './esquema.ts'

/** Detalle de la línea de alcance: el identificador con el que se pidió el documento. */
export function pedidoDe(r: Resueltas): string {
  return r.fuente === 'consejo' ? 'por token' : `ruta ${r.ruta}`
}

/** Avisa del escaneo o del texto ausente, con el enlace. */
export function sinTexto(caracteres: number, url: string, escaneo = false): string {
  return avisoSinTexto(caracteres, url, escaneo)
}

/** La llamada literal que trae el trozo siguiente, con el `desde` ya calculado. */
export function reanudar(p: Resueltas, desde: number): string {
  const a = [`fuente="${p.fuente}"`]
  for (const k of ['ruta', 'sala', 'token', 'seccion'] as const) {
    if (p[k] !== undefined) a.push(`${k}="${String(p[k])}"`)
  }
  return `Trozo siguiente: obtener_documento con ${a.join(', ')}, desde=${desde}`
}

/**
 * Pega el origen en CADA bloque de texto: un párrafo citable sin su URL en el
 * mismo bloque se cita como si fuera de otro documento.
 */
export const conOrigen = (texto: string, url: string): string =>
  texto
    .split(/\n{2,}/)
    .map((bloque) => `${bloque}\nURL: ${url}`)
    .join('\n\n')

function lineaDeMenciones(texto: string): string {
  const m = mencionesDe(texto)
  return m.length ? `\n\nEste documento menciona: ${m.join('; ')} (las normas se leen con leer_norma).` : ''
}

/** Texto troceado con sus avisos. */
export function cuerpo(t: Trozo, url: string, p: Resueltas): string {
  const avisos = advertenciasVigencia(t.texto).join('\n')
  return (
    `Texto total: ${t.total} caracteres; se muestran ${t.texto.length} desde ${t.desde}` +
    (t.omitido > 0 ? `; quedan ${t.omitido} sin mostrar.\n${reanudar(p, t.desde + t.texto.length)}.` : '.') +
    (avisos ? `\n${avisos}` : '') +
    `\n\n${conOrigen(t.texto, url)}${lineaDeMenciones(t.texto)}`
  )
}

export type Busqueda = {
  readonly termino: string
  readonly maxPasajes: number | undefined
  readonly tope: number
  readonly url: string
  readonly cabecera: string
  /** Rotula cada pasaje con la parte de la providencia: un voto particular no es doctrina de la Sala. */
  etiquetar(pos: number): string
}

/** Busca dentro del texto con los pasajes agrupados y rotulados. */
export function pasajes(texto: string, b: Busqueda): string {
  const f = fragmentos(texto, b.termino, 400, b.maxPasajes ?? 10, b.tope)
  if (!f.total) {
    return `${b.cabecera}El término "${b.termino}" no aparece en el documento (${texto.length} caracteres revisados).\nURL: ${b.url}`
  }
  const etiquetas = f.inicios.map((pos) => b.etiquetar(pos))
  const mostrado = f.trozos.map((t, i) => (etiquetas[i] ? `[${etiquetas[i]}]\n${t}` : t)).join('\n\n---\n\n')
  // Que los pasajes salgan de partes distintas es donde se atribuye a la mayoría un voto suelto.
  const distintas = [...new Set(etiquetas)]
  const aviso =
    distintas.length > 1
      ? `\nATENCIÓN: los pasajes salen de partes distintas de la providencia (${distintas.join('; ')}). ` +
        'Cada uno va rotulado con la suya. Solo las consideraciones de la mayoría son doctrina de la Sala.'
      : ''
  return (
    `${b.cabecera}${f.total} aparición(es) de "${b.termino}", agrupadas en ${f.pasajes} pasaje(s); se muestran ${f.mostrados}` +
    (f.mostrados < f.pasajes ? ` (los demás no caben en ${b.tope} caracteres: sube limite_caracteres o afina el término).` : '.') +
    `${aviso}\n${advertenciasVigencia(mostrado).join('\n')}\n\n${conOrigen(mostrado, b.url)}${lineaDeMenciones(mostrado)}`
  )
}
