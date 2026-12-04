// En secuencia, no en paralelo, para no gastar peticiones innecesarias.
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { esDeLaConsulta } from '../../nucleo/norma/identidad.ts'
import { institucionDe, INSTITUCIONES } from '../../nucleo/norma/instituciones.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { GENERALES, POR_INSTITUCION } from './registro.ts'
import type { Busqueda, FuenteNorma } from './tipos.ts'

export type Cascada = {
  readonly fuente: FuenteNorma | null
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly sinResultado: ReadonlyArray<string>
  readonly fallos: ReadonlyArray<string>
  readonly notas: ReadonlyArray<string>
}

function normalizarConsulta(c: ConsultaNorma): ConsultaNorma {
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
  if (!propia) return [...GENERALES]
  // Un listado (sin palabras ni número) es lo que publica la institución: manda su normograma.
  // Medido el 2026-12-04: el Gestor tiene al Ministerio de Trabajo en dos entidades y su circular
  // más reciente allí es de 2018, mientras el portal del Ministerio publica la de 2026.
  if (!c.numero && !c.palabras) return [propia, ...GENERALES]
  return [...GENERALES, propia]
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
      // Un argumento inválido de una fuente no es un fallo suyo: reintentarlo en otra sin ese filtro
      // devolvería normas de otra consulta (el caso medido: SUIN abierto tras un normograma que exige texto).
      if (error instanceof ArgumentoInvalidoError) throw error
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
  const roto = errores.find((e) => e instanceof CanarioError)
  if (roto) throw roto
  if (errores.length && !sinResultado.length) throw new Error(`No se pudo consultar ninguna fuente: ${fallos.join('; ')}`)
  return { fuente: null, hallazgos: [], sinResultado, fallos, notas }
}
