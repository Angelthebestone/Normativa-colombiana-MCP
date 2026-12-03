/**
 * La tabla de fuentes de normas: las dos generales, en orden de cascada, y una
 * por institución. El orden de las generales es el de la búsqueda.
 */
import type { Ref } from '../../nucleo/consulta.ts'
import '../sectorial/registro.ts'
import * as sectorial from '../sectorial.ts'
import { ANH, ANLA, deSectorial, UPME } from './actos.ts'
import { GESTOR } from './gestor.ts'
import { CREG, DIAN } from './normogramas.ts'
import { SUIN } from './suin.ts'
import type { FuenteNorma, Lectura } from './tipos.ts'

export const GENERALES: ReadonlyArray<FuenteNorma> = [GESTOR, SUIN]

export const POR_INSTITUCION: ReadonlyMap<string, FuenteNorma> = new Map<string, FuenteNorma>([
  ['creg', CREG],
  ['dian', DIAN],
  ['upme', UPME],
  ['anh', ANH],
  ['anla', ANLA],
  ...sectorial.adaptadores().map((a): [string, FuenteNorma] => [a.id, deSectorial(a)]),
])

/** La fuente que sabe leer una ref. */
export function fuenteDeRef(ref: Ref): FuenteNorma {
  switch (ref.fuente) {
    case 'gestor':
      return GESTOR
    case 'suin':
      return SUIN
    case 'creg':
      return CREG
    case 'dian':
      return DIAN
    case 'sectorial': {
      const f = POR_INSTITUCION.get(ref.entidad)
      if (!f) throw new Error(`No hay una fuente "${ref.entidad}". Instituciones: ${[...POR_INSTITUCION.keys()].join(', ')}.`)
      return f
    }
    default: {
      const imposible: never = ref
      return imposible
    }
  }
}

export async function leerRef(ref: Ref): Promise<{ lectura: Lectura; fuente: FuenteNorma }> {
  const fuente = fuenteDeRef(ref)
  if (!fuente.leer) throw new Error(`${fuente.nombre} no publica texto legible.`)
  return { lectura: await fuente.leer(ref), fuente }
}
