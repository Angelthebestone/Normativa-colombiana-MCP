import type { Cascada } from '../../fuentes/normas/cascada.ts'

export function recorrido(r: Cascada): string {
  return [
    r.fuente ? `Fuente: ${r.fuente.nombre}` : '',
    r.sinResultado.length ? `Consultadas sin resultado: ${r.sinResultado.join(', ')}` : '',
    r.fallos.length ? `No se pudo consultar: ${r.fallos.join('; ')}` : '',
    ...r.notas,
  ]
    .filter(Boolean)
    .join('\n')
}
