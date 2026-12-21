import type { Ref } from '../../nucleo/norma/consulta.ts'
import type { FuenteNorma, Lectura } from '../../nucleo/norma/fuente.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { CREG } from '../creg/index.ts'
import { DIAN } from '../dian/index.ts'
import { GESTOR } from '../gestor/index.ts'
import { ADAPTADORES } from '../sectorial/registro.ts'
import { SENADO } from '../senado/index.ts'
import { SUIN } from '../suin/index.ts'
import { deSectorial } from './sectorial.ts'

export const GENERALES: ReadonlyArray<FuenteNorma> = [GESTOR, SUIN]
export const RESPALDOS: ReadonlyArray<FuenteNorma> = [DIAN]

export const POR_INSTITUCION: ReadonlyMap<string, FuenteNorma> = new Map([
  ['creg', CREG],
  ['dian', DIAN],
  ...ADAPTADORES.map((a) => [a.id, deSectorial(a)] as const),
  ['senado', SENADO],
])

const POR_REF: Readonly<Record<Exclude<Ref['fuente'], 'sectorial'>, FuenteNorma>> = { gestor: GESTOR, gestor_anexo: GESTOR, suin: SUIN, creg: CREG, dian: DIAN, senado: SENADO }

function fuenteDeRef(ref: Ref): FuenteNorma {
  if (ref.fuente !== 'sectorial') return POR_REF[ref.fuente]
  const f = POR_INSTITUCION.get(ref.entidad)
  if (!f) throw new Error(`No hay una fuente "${ref.entidad}". Instituciones: ${[...POR_INSTITUCION.keys()].join(', ')}.`)
  return f
}

export const claveDeRef = (ref: Ref): string => fuenteDeRef(ref).clave

export async function leerRef(ref: Ref): Promise<{ lectura: Lectura; fuente: FuenteNorma }> {
  const fuente = fuenteDeRef(ref)
  if (!activa(fuente.clave)) throw new Error(avisoApagada(fuente.clave))
  return { lectura: await fuente.leer(ref), fuente }
}
