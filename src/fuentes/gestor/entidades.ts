import { institucionDe } from '../../nucleo/instituciones.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { catalogos } from './catalogos.ts'

// El alias de INSTITUCIONES no basta: medido el 2026-12-04 sobre el <select name="entidad1"> de
// consulta_avanzada.php (89 opciones), el catálogo rotula al mismo ministerio de dos formas
// («Ministerio de Trabajo» = 57 y «Ministerio del Trabajo» = 2560) y a Agricultura con un nombre más largo.
const ROTULOS: Readonly<Record<string, ReadonlyArray<string>>> = {
  mintrabajo: ['Ministerio de Trabajo', 'Ministerio del Trabajo'],
  minagricultura: ['Ministerio de Agricultura y Desarrollo Rural'],
}

const plano = (s: string): string => sinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim()

/** Ids de `entidad1` que el catálogo vivo del Gestor asigna a una institución; vacío si no figura. */
export async function entidadesDe(institucion: string): Promise<string[]> {
  const i = institucionDe(institucion)
  if (!i) return []
  const nombres = new Set((ROTULOS[i.id] ?? i.alias).map(plano))
  const { entidades } = await catalogos()
  return entidades.filter((e) => nombres.has(plano(e.nombre))).map((e) => e.id)
}
