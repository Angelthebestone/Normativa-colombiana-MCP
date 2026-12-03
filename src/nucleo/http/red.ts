import type { Copias } from '../cache/copias.ts'
import { memoriaDeVeredictos } from '../cache/veredictos.ts'
import { crearPedirBytes } from './bytes.ts'
import { crearDisyuntor } from './disyuntor.ts'
import { crearMetricas } from './metricas.ts'
import { crearPedir } from './pedir.ts'
import { crearReintento } from './reintento.ts'
import { crearRitmo } from './ritmo.ts'

// Ritmo, interruptores, contadores y peticiones en vuelo; dos instancias no se ven.
export function crearRed({ copias }: { copias: Copias }) {
  const ritmo = crearRitmo()
  const disyuntor = crearDisyuntor(memoriaDeVeredictos())
  const metricas = crearMetricas()
  const reintento = crearReintento({ ritmo, disyuntor })
  const { pedir, pedirJson } = crearPedir({ copias, disyuntor, metricas, reintento })
  const pedirBytes = crearPedirBytes({ disyuntor, metricas, reintento })
  return { pedir, pedirJson, pedirBytes, ...ritmo, ...disyuntor, ...metricas }
}

export type Red = ReturnType<typeof crearRed>
