/**
 * Pregunta a las fuentes una detrás de otra y para en la primera que tiene la
 * norma: Gestor, SUIN y, si se pidió institución, su normograma. En secuencia y
 * no en paralelo para no gastar peticiones que casi siempre sobran.
 */
import { activa, avisoApagada } from '../../nucleo/alcance.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/consulta.ts'
import { esDeLaConsulta } from '../../nucleo/identidad.ts'
import { institucionDe, INSTITUCIONES } from '../../nucleo/instituciones.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { GENERALES, POR_INSTITUCION } from './registro.ts'
import type { Busqueda, FuenteNorma } from './tipos.ts'

export type Cascada = {
  /** La fuente que respondió con resultados; `null` si ninguna los tuvo. */
  readonly fuente: FuenteNorma | null
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly sinResultado: ReadonlyArray<string>
  readonly fallos: ReadonlyArray<string>
  readonly notas: ReadonlyArray<string>
}

/** La consulta con la institución reducida a su id; una desconocida se rechaza con la lista. */
export function normalizarConsulta(c: ConsultaNorma): ConsultaNorma {
  if (!c.institucion) return c
  const i = institucionDe(c.institucion)
  if (!i) {
    throw new ArgumentoInvalidoError(
      `No conozco la institución "${c.institucion}". Usa una de: ${INSTITUCIONES.map((x) => x.id).join(', ')}.`,
    )
  }
  return { ...c, institucion: i.id }
}

function pasos(c: ConsultaNorma): FuenteNorma[] {
  const propia = c.institucion ? POR_INSTITUCION.get(c.institucion) : undefined
  return propia ? [...GENERALES, propia] : [...GENERALES]
}

export async function enCascada(consulta: ConsultaNorma, limite: number): Promise<Cascada> {
  const c = normalizarConsulta(consulta)
  const sinResultado: string[] = []
  const fallos: string[] = []
  const notas: string[] = []
  const errores: Error[] = []

  for (const fuente of pasos(c)) {
    if (!activa(fuente.clave)) {
      notas.push(avisoApagada(fuente.clave))
      continue
    }
    let r: Busqueda
    try {
      r = await fuente.buscar(c, limite)
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e))
      errores.push(error)
      fallos.push(`${fuente.nombre} (${error.message})`)
      continue
    }
    const hallazgos = r.hallazgos.filter((h) => esDeLaConsulta(h, c))
    if (r.nota) notas.push(`${fuente.nombre}: ${r.nota}`)
    if (hallazgos.length) return { fuente, hallazgos: hallazgos.slice(0, limite), sinResultado, fallos, notas }
    sinResultado.push(fuente.nombre)
    if (r.cobertura && c.institucion) notas.push(`Qué no cubre ${fuente.nombre}: ${r.cobertura}`)
  }
  // Sin resultados, un parser roto o una caída total no pueden salir como «no encontré».
  const roto = errores.find((e) => e instanceof CanarioError)
  if (roto) throw roto
  if (errores.length && !sinResultado.length) throw new Error(`No se pudo consultar ninguna fuente: ${fallos.join('; ')}`)
  return { fuente: null, hallazgos: [], sinResultado, fallos, notas }
}
