import { institucionDe, normalizarNombre } from '../../nucleo/norma/instituciones.ts'
import { catalogos } from './catalogos.ts'

const ROTULOS: Readonly<Record<string, ReadonlyArray<string>>> = {
  mintrabajo: ['Ministerio de Trabajo', 'Ministerio del Trabajo'],
  minagricultura: ['Ministerio de Agricultura y Desarrollo Rural'],
}

export async function entidadesDe(institucion: string): Promise<string[]> {
  const i = institucionDe(institucion)
  if (!i) return []
  const nombres = new Set((ROTULOS[i.id] ?? i.alias).map(normalizarNombre))
  const { entidades } = await catalogos()
  return entidades.filter((e) => nombres.has(normalizarNombre(e.nombre))).map((e) => e.id)
}
