import { institucionDe, normalizarNombre } from '../../nucleo/norma/instituciones.ts'
import { catalogos } from './catalogos.ts'

// Medido el 2026-12-04: el catálogo rotula al mismo ministerio («Ministerio de Trabajo» 57 / «Ministerio del Trabajo» 2560); el alias no basta.
const ROTULOS: Readonly<Record<string, ReadonlyArray<string>>> = {
  mintrabajo: ['Ministerio de Trabajo', 'Ministerio del Trabajo'],
  minagricultura: ['Ministerio de Agricultura y Desarrollo Rural'],
}

/** Ids de `entidad1` que el catálogo vivo del Gestor asigna a una institución; vacío si no figura. */
export async function entidadesDe(institucion: string): Promise<string[]> {
  const i = institucionDe(institucion)
  if (!i) return []
  const nombres = new Set((ROTULOS[i.id] ?? i.alias).map(normalizarNombre))
  const { entidades } = await catalogos()
  return entidades.filter((e) => nombres.has(normalizarNombre(e.nombre))).map((e) => e.id)
}
