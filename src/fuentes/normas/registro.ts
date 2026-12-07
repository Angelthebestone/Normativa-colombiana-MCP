import type { Ref } from '../../nucleo/norma/consulta.ts'
import '../sectorial/registro.ts'
import * as sectorial from '../sectorial/adaptador.ts'
import { ANH, ANLA, deSectorial, UPME } from './actos.ts'
import { GESTOR } from './gestor.ts'
import { MINCIT } from './mincit.ts'
import { MINENERGIA } from './minenergia.ts'
import { CREG, DIAN } from './normogramas.ts'
import { SUIN } from './suin.ts'
import type { FuenteNorma, Lectura } from './tipos.ts'

export const GENERALES: ReadonlyArray<FuenteNorma> = [GESTOR, SUIN]

// Última parada de una norma con número y sin institución: el Gestor no tiene el Decreto 1165/2019, el 2147/2016 ni la Ley 915/2004 y la
// DIAN sí (medido el 2026-12-06). Solo se pide si las generales no la dieron, y con la consulta por número y año, que pesa 449 B.
export const RESPALDOS: ReadonlyArray<FuenteNorma> = [DIAN]

// Las fuentes con lector propio no pueden salir del registro sectorial, que solo conoce el adaptador genérico.
const PROPIAS: ReadonlyMap<string, FuenteNorma> = new Map<string, FuenteNorma>([
  ['creg', CREG],
  ['dian', DIAN],
  ['upme', UPME],
  ['anh', ANH],
  ['anla', ANLA],
])

const delRegistro = (): Array<[string, FuenteNorma]> =>
  // Un adaptador no puede pisar una fuente con lector propio: la precedencia es de la tabla, no del orden.
  sectorial
    .adaptadores()
    .filter((a) => !PROPIAS.has(a.id))
    .map((a): [string, FuenteNorma] => [a.id, deSectorial(a)])

export const POR_INSTITUCION: ReadonlyMap<string, FuenteNorma> = new Map<string, FuenteNorma>([
  ...PROPIAS,
  ...delRegistro(),
  // La ficha del portal es la única que trae el Estado y el PDF: el lector genérico no los alcanza.
  ['minenergia', MINENERGIA],
  // El enlace de descarga redirige a /mincit_files: el lector genérico no sigue esa redirección.
  ['mincit', MINCIT],
])

function fuenteDeRef(ref: Ref): FuenteNorma {
  switch (ref.fuente) {
    case 'gestor':
    case 'gestor_anexo':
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
