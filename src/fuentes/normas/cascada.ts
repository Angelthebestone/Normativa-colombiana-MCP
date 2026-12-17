// En secuencia, no en paralelo, para no gastar peticiones innecesarias.
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { esDeLaConsulta, esDelAnio } from '../../nucleo/norma/identidad.ts'
import { institucionDe, INSTITUCIONES } from '../../nucleo/norma/instituciones.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { GENERALES, POR_INSTITUCION, RESPALDOS } from './registro.ts'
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
  if (!propia) return c.numero ? [...GENERALES, ...RESPALDOS] : [...GENERALES]
  // Un listado manda el normograma de la institución; el Gestor tiene al Mintrabajo duplicado y su circular más reciente es de 2018 (medido el 2026-12-04).
  if (!c.numero && !c.palabras) return [propia, ...GENERALES]
  return [...GENERALES, propia]
}

// Con normograma propio, que el Gestor no tenga la entidad es lo esperado y no se dice; sin él, sí.
const avisoDeOmitida = (c: ConsultaNorma, fuente: FuenteNorma, razon: string): string[] =>
  c.institucion && POR_INSTITUCION.has(c.institucion) ? [] : [`${fuente.nombre}: ${razon}`]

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
      // Un argumento inválido no se reintenta en otra fuente sin ese filtro: devolvería normas de otra consulta.
      if (error instanceof ArgumentoInvalidoError) throw error
      errores.push(error)
      fallos.push(`${fuente.nombre} (${error.message})`)
      continue
    }
    if (r.omitida) {
      notas.push(...avisoDeOmitida(c, fuente, r.omitida))
      continue
    }
    const hallazgos = r.hallazgos.filter((h) => esDeLaConsulta(h, c))
    // Varios portales ignoran `anio`: se descarta lo de otro año y se dice cuánto, para que una lista corta no se lea como «no hay más».
    const deOtroAnio = c.numero ? 0 : r.hallazgos.filter((h) => !esDelAnio(h.identidad, c)).length
    const sinAnio = c.numero || !c.anio ? 0 : hallazgos.filter((h) => !h.identidad).length
    if (deOtroAnio) notas.push(`${fuente.nombre}: no filtra por año; se descartaron ${deOtroAnio} resultado(s) que no son de ${c.anio}.`)
    if (sinAnio) notas.push(`${fuente.nombre}: ${sinAnio} resultado(s) no traen año legible y se muestran sin filtrar por ${c.anio}.`)
    if (r.nota) notas.push(`${fuente.nombre}: ${r.nota}`)
    if (r.limitaciones) {
      if (r.cobertura) notas.push(`Cobertura de ${fuente.nombre}: ${r.cobertura}`)
      notas.push(`Limitaciones de ${fuente.nombre}: ${r.limitaciones}`)
    }
    if (hallazgos.length) return { fuente, hallazgos: hallazgos.slice(0, limite), sinResultado, fallos, notas }
    sinResultado.push(fuente.nombre)
    if (r.cobertura && !r.limitaciones && c.institucion) notas.push(`Qué no cubre ${fuente.nombre}: ${r.cobertura}`)
  }
  const roto = errores.find((e) => e instanceof CanarioError)
  if (roto) throw roto
  if (errores.length && !sinResultado.length) throw new Error(`No se pudo consultar ninguna fuente: ${fallos.join('; ')}`)
  return { fuente: null, hallazgos: [], sinResultado, fallos, notas }
}
