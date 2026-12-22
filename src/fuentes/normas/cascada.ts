import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { esDeLaConsulta, esDelAnio, tipoEnSingular } from '../../nucleo/norma/identidad.ts'
import { institucionDe, INSTITUCIONES } from '../../nucleo/norma/instituciones.ts'
import { ArgumentoInvalidoError, CanarioError, exigir } from '../../nucleo/parse/errores.ts'
import { GENERALES, POR_INSTITUCION, RESPALDOS } from './registro.ts'
import type { Busqueda, FuenteNorma } from '../../nucleo/norma/fuente.ts'

export type Cascada = {
  readonly fuente?: string
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly sinResultado: ReadonlyArray<string>
  readonly fallos: ReadonlyArray<string>
  readonly notas: ReadonlyArray<string>
}

function normalizarConsulta(c: ConsultaNorma): ConsultaNorma {
  if (!c.institucion) return c
  const i = institucionDe(c.institucion)
  exigir(i, `No conozco la institución "${c.institucion}". Usa una de: ${INSTITUCIONES.map((x) => x.id).join(', ')}.`)
  return { ...c, institucion: i.id }
}

function pasos(c: ConsultaNorma): FuenteNorma[] {
  const propia = c.institucion ? POR_INSTITUCION.get(c.institucion) : undefined
  if (!propia) return c.numero ? [...GENERALES, ...RESPALDOS] : [...GENERALES]
  if (!c.numero && !c.palabras) return [propia, ...GENERALES]
  return [...GENERALES, propia]
}

const avisoDeOmitida = (c: ConsultaNorma, fuente: FuenteNorma, razon: string): string[] =>
  c.institucion && POR_INSTITUCION.has(c.institucion) ? [] : [`${fuente.nombre}: ${razon}`]

type Marcha = { readonly sinResultado: string[]; readonly fallos: string[]; readonly notas: string[]; readonly errores: Error[] }

function anotar(fuente: FuenteNorma, r: Busqueda, hallazgos: ReadonlyArray<Hallazgo>, c: ConsultaNorma, { notas }: Marcha): void {
  const deOtroAnio = c.numero ? 0 : r.hallazgos.filter((h) => !esDelAnio(h.identidad, c)).length
  const sinAnio = c.numero || !c.anio ? 0 : hallazgos.filter((h) => !h.identidad).length
  if (deOtroAnio) notas.push(`${fuente.nombre}: no filtra por año; se descartaron ${deOtroAnio} resultado(s) que no son de ${c.anio}.`)
  if (sinAnio) notas.push(`${fuente.nombre}: ${sinAnio} resultado(s) no traen año legible y se muestran sin filtrar por ${c.anio}.`)
  if (r.nota) notas.push(`${fuente.nombre}: ${r.nota}`)
  if (r.limitaciones) {
    if (r.cobertura) notas.push(`Cobertura de ${fuente.nombre}: ${r.cobertura}`)
    notas.push(`Limitaciones de ${fuente.nombre}: ${r.limitaciones}`)
  }
}

/** Lo que una fuente tiene para la consulta; deja en la marcha sus avisos y fallos. */
async function consultar(fuente: FuenteNorma, c: ConsultaNorma, limite: number, m: Marcha): Promise<ReadonlyArray<Hallazgo>> {
  if (!activa(fuente.clave)) {
    m.notas.push(avisoApagada(fuente.clave, fuente.nombre))
    return []
  }
  let r: Busqueda
  try {
    r = await fuente.buscar(c, limite)
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e))
    if (error instanceof ArgumentoInvalidoError) throw error
    m.errores.push(error)
    m.fallos.push(`${fuente.nombre} (${error.message})`)
    return []
  }
  if (r.omitida) {
    m.notas.push(...avisoDeOmitida(c, fuente, r.omitida))
    return []
  }
  const hallazgos = r.hallazgos.filter((h) => esDeLaConsulta(h, c))
  anotar(fuente, r, hallazgos, c, m)
  if (hallazgos.length) return hallazgos
  m.sinResultado.push(fuente.nombre)
  if (r.cobertura && !r.limitaciones && c.institucion) m.notas.push(`Qué no cubre ${fuente.nombre}: ${r.cobertura}`)
  return []
}

/** El portal de la institución, si aún falta por consultar tras el acierto de una fuente general; sin palabras ya fue el primero. */
const propiaPendiente = (c: ConsultaNorma, acertada: FuenteNorma): FuenteNorma | undefined => {
  const propia = c.institucion && c.palabras && !c.numero ? POR_INSTITUCION.get(c.institucion) : undefined
  return propia === acertada || !GENERALES.includes(acertada) ? undefined : propia
}

/** Con resultados ya en la mano, un argumento que le falta al portal propio es un aviso y no un error. */
async function enSuPortal(propia: FuenteNorma, c: ConsultaNorma, limite: number, m: Marcha): Promise<ReadonlyArray<Hallazgo>> {
  try {
    return await consultar(propia, c, limite, m)
  } catch (e) {
    if (!(e instanceof ArgumentoInvalidoError)) throw e
    m.fallos.push(`${propia.nombre} (${e.message})`)
    return []
  }
}

const claveDe = ({ identidad: i, url }: Hallazgo): string => (i ? `${tipoEnSingular(i.tipo)}|${i.numero}|${i.anio}` : url)

/** Alterna las dos listas para que ninguna tape a la otra; una norma repetida se queda en la general. O(n). */
function repartir(generales: ReadonlyArray<Hallazgo>, propios: ReadonlyArray<Hallazgo>, limite: number): { readonly lista: ReadonlyArray<Hallazgo>; readonly sobran: boolean } {
  const vistas = new Set(generales.map(claveDe))
  const nuevos = propios.filter((h) => !vistas.has(claveDe(h)))
  const lista = Array.from({ length: Math.max(generales.length, nuevos.length) }, (_, k) => [generales[k], nuevos[k]]).flat().filter((h) => h !== undefined)
  return { lista: lista.slice(0, limite), sobran: lista.length > limite }
}

export async function enCascada(consulta: ConsultaNorma, limite: number): Promise<Cascada> {
  const c = normalizarConsulta(consulta)
  const m: Marcha = { sinResultado: [], fallos: [], notas: [], errores: [] }
  const { sinResultado, fallos, notas } = m
  for (const fuente of pasos(c)) {
    const hallazgos = await consultar(fuente, c, limite, m)
    if (!hallazgos.length) continue
    const propia = propiaPendiente(c, fuente)
    const propios = propia ? await enSuPortal(propia, c, limite, m) : []
    if (!propia || !propios.length) return { fuente: fuente.nombre, hallazgos: hallazgos.slice(0, limite), sinResultado, fallos, notas }
    const { lista, sobran } = repartir(hallazgos, propios, limite)
    if (sobran) notas.push(`Los ${limite} resultados se reparten entre las dos fuentes y quedan más sin mostrar: sube limite o afina las palabras.`)
    return { fuente: `${fuente.nombre} y ${propia.nombre}`, hallazgos: lista, sinResultado, fallos, notas }
  }
  const roto = m.errores.find((e) => e instanceof CanarioError)
  if (roto) throw roto
  if (m.errores.length && !sinResultado.length) throw new Error(`No se pudo consultar ninguna fuente: ${fallos.join('; ')}`)
  return { hallazgos: [], sinResultado, fallos, notas }
}
