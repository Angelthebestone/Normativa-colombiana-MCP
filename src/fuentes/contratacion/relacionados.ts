import { CanarioError } from '../../nucleo/parse/errores.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { conjuntoDe, filasDe, type Fila } from '../../nucleo/socrata.ts'
import type { Campo, Relacionados } from './tipos.ts'

const TOPE_RELACIONADOS = 15

export type Seccion = {
  readonly etiqueta: string
  readonly recurso: string
  readonly renglones: () => Promise<ReadonlyArray<string>>
}

/** Las filas de un conjunto de datos.gov.co que nombran a un contrato; pide una de más para saber si hay más. */
export const filasDelContrato = (recurso: string, consulta: Readonly<Record<string, string>>): Promise<ReadonlyArray<Fila>> =>
  filasDe(recurso, { $limit: String(TOPE_RELACIONADOS + 1), ...consulta }, `datos.gov.co (recurso ${recurso})`)

// Las tablas repiten filas que difieren solo en la hora: el renglón escrito es el mismo.
const valorDe = ({ recurso }: Seccion, todos: ReadonlyArray<string>): string => {
  const renglones = [...new Set(todos)]
  if (!renglones.length) return 'sin registros en datos.gov.co (no prueba que no existan)'
  const mas = renglones.length > TOPE_RELACIONADOS ? [`… y más: ${conjuntoDe(recurso)}`] : []
  return [...renglones.slice(0, TOPE_RELACIONADOS), ...mas].join('\n')
}

async function leer(s: Seccion): Promise<{ readonly campo?: Campo; readonly aviso?: string }> {
  try {
    return { campo: [s.etiqueta, valorDe(s, await s.renglones())] }
  } catch (e) {
    if (e instanceof CanarioError) throw e
    return { aviso: `No se pudo leer «${s.etiqueta}»: ${mensajeDe(e)} No es un vacío.` }
  }
}

/** Cada sección falla sola: la que no responde queda como aviso, sin tumbar la ficha. */
export async function relacionadosDe(secciones: ReadonlyArray<Seccion>): Promise<Relacionados> {
  const leidas = await Promise.all(secciones.map(leer))
  return { campos: leidas.flatMap((l) => (l.campo ? [l.campo] : [])), avisos: leidas.flatMap((l) => l.aviso ?? []) }
}
