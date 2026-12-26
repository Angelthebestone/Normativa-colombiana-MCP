/** Lo que comparten las sondas que leen portales: casos, la guarda `--red` y la carga del servidor sin caché. */
import type { Ref } from '../src/nucleo/norma/consulta.ts'

export type Caso = { readonly id: string; readonly texto: string }

export const NORMOGRAMAS = {
  mintic: { id: 'mintic', texto: 'resolución 227' },
  cancilleria: { id: 'cancilleria', texto: 'pasaporte' },
  minciencias: { id: 'minciencias', texto: 'resolución 0698' },
  ansv: { id: 'ansv', texto: 'resolución 912' },
} as const satisfies Record<string, Caso>

/** Sin `--red` termina sin tocar la red; la caché se apaga antes de cargar nada del servidor. */
export async function abrirPortales(nombre: string) {
  process.env['CACHE_DIR'] = 'off'
  if (!process.argv.includes('--red')) {
    process.stdout.write(`${nombre}: ejecútala con --red para hacer las peticiones reales.\n`)
    process.exit(0)
  }
  const { ADAPTADORES } = await import('../src/fuentes/sectorial/registro.ts')
  const { leerRef } = await import('../src/fuentes/normas/registro.ts')
  return { ADAPTADORES, leerRef }
}

export const refSectorial = (entidad: string, url: string): Ref => ({ fuente: 'sectorial', entidad, url })
