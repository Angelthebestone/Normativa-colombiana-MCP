import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { esDeLaConsulta, esDelAnioDe, tipoEnSingular } from '../../nucleo/norma/identidad.ts'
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

// Un decreto ley, legislativo o extraordinario está en los portales como «Decreto N»: por el subtipo no aparece.
const SUBTIPO_DE_DECRETO = /^decreto (?:ley|legislativo|extraordinario|con fuerza de ley)$/i

function normalizarConsulta({ tipo: pedido, ...resto }: ConsultaNorma): ConsultaNorma {
  const tipo = pedido?.replace(/[-_\s]+/g, ' ').trim()
  const c: ConsultaNorma = tipo === undefined ? resto : { ...resto, tipo: resto.numero && SUBTIPO_DE_DECRETO.test(tipo) ? 'decreto' : tipo }
  if (!c.institucion) return c
  const i = institucionDe(c.institucion)
  exigir(i, `No conozco la institución "${c.institucion}". Usa una de: ${INSTITUCIONES.map((x) => x.id).join(', ')}.`)
  return { ...c, institucion: i.id }
}

const NORMOGRAMAS: ReadonlySet<string> = new Set(['dian', 'creg'])

function pasos(c: ConsultaNorma): FuenteNorma[] {
  const propia = c.institucion ? POR_INSTITUCION.get(c.institucion) : undefined
  if (!propia) return c.numero ? [...GENERALES, ...RESPALDOS] : [...GENERALES]
  if (propia.sola) return [propia]
  // Un normograma propio trae las notas y la doctrina de su entidad: si se pide, va antes que el Gestor.
  if ((!c.numero && !c.palabras) || (c.numero && NORMOGRAMAS.has(propia.clave))) return [propia, ...GENERALES]
  return [...GENERALES, propia]
}

const avisoDeOmitida = (c: ConsultaNorma, fuente: FuenteNorma, razon: string): string[] =>
  c.institucion && POR_INSTITUCION.has(c.institucion) ? [] : [`${fuente.nombre}: ${razon}`]

type Marcha = { readonly sinResultado: string[]; readonly fallos: string[]; readonly notas: string[]; readonly errores: Error[] }

type Tramite = { readonly c: ConsultaNorma; readonly limite: number; readonly m: Marcha }

function anotar(fuente: FuenteNorma, r: Busqueda, { hallazgos, c, notas }: { readonly hallazgos: ReadonlyArray<Hallazgo>; readonly c: ConsultaNorma; readonly notas: string[] }): void {
  const deOtroAnio = c.numero ? 0 : r.hallazgos.filter((h) => !esDelAnioDe(h, c)).length
  const sinAnio = c.numero || !c.anio ? 0 : hallazgos.filter((h) => !h.identidad && !h.anio).length
  if (deOtroAnio) notas.push(`${fuente.nombre}: no filtra por año; se descartaron ${deOtroAnio} resultado(s) que no son de ${c.anio}.`)
  if (sinAnio) notas.push(`${fuente.nombre}: ${sinAnio} resultado(s) no traen año legible y se muestran sin filtrar por ${c.anio}.`)
  if (r.nota) notas.push(`${fuente.nombre}: ${r.nota}`)
  // Hallada la norma pedida, lo que el portal cubre ya no decide nada: queda en catalogo://fuentes.
  if (r.limitaciones && !(c.numero && hallazgos.length)) {
    if (r.cobertura && !hallazgos.length) notas.push(`Cobertura de ${fuente.nombre}: ${r.cobertura}`)
    notas.push(`Limitaciones de ${fuente.nombre}: ${r.limitaciones}`)
  }
}

/** Lo que una fuente tiene para la consulta; deja en la marcha sus avisos y fallos. */
async function consultar(fuente: FuenteNorma, { c, limite, m }: Tramite): Promise<ReadonlyArray<Hallazgo>> {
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
  anotar(fuente, r, { hallazgos, c, notas: m.notas })
  if (hallazgos.length) return hallazgos
  m.sinResultado.push(fuente.nombre)
  if (r.cobertura && !r.limitaciones && c.institucion) m.notas.push(`Qué no cubre ${fuente.nombre}: ${r.cobertura}`)
  return []
}

type Adelantada = { readonly hallazgos: ReadonlyArray<Hallazgo>; readonly marcha: Marcha; readonly error?: unknown }

const marchaNueva = (): Marcha => ({ sinResultado: [], fallos: [], notas: [], errores: [] })

/** Consulta una fuente con su propia marcha; nunca rechaza, para que nadie deje un fallo sin recoger si otra lanza antes. */
async function adelantar(fuente: FuenteNorma, c: ConsultaNorma, limite: number): Promise<Adelantada> {
  const marcha = marchaNueva()
  try {
    return { hallazgos: await consultar(fuente, { c, limite, m: marcha }), marcha }
  } catch (error) {
    return { hallazgos: [], marcha, error }
  }
}

function volcar(destino: Marcha, { marcha }: Adelantada): void {
  destino.sinResultado.push(...marcha.sinResultado)
  destino.fallos.push(...marcha.fallos)
  destino.notas.push(...marcha.notas)
  destino.errores.push(...marcha.errores)
}

const claveDe = ({ identidad: i, url }: Hallazgo): string => (i ? `${tipoEnSingular(i.tipo)}|${i.numero}|${i.anio}` : url)

/** Alterna las dos listas para que ninguna tape a la otra; una norma repetida se queda en la general. O(n). */
function repartir(generales: ReadonlyArray<Hallazgo>, propios: ReadonlyArray<Hallazgo>, limite: number): { readonly lista: ReadonlyArray<Hallazgo>; readonly sobran: boolean } {
  const vistas = new Set(generales.map(claveDe))
  const nuevos = propios.filter((h) => !vistas.has(claveDe(h)))
  const lista = Array.from({ length: Math.max(generales.length, nuevos.length) }, (_, k) => [generales[k], nuevos[k]]).flat().filter((h) => h !== undefined)
  return { lista: lista.slice(0, limite), sobran: lista.length > limite }
}

type General = { readonly fuente: FuenteNorma; readonly hallazgos: ReadonlyArray<Hallazgo> }
type Propia = { readonly fuente: FuenteNorma; readonly suya: Adelantada }

/** Une lo de una fuente general con lo del portal propio; un argumento que a este le falta es un aviso y no un error. */
function juntar({ fuente: general, hallazgos }: General, { fuente: propia, suya }: Propia, { limite, m }: Tramite): Cascada {
  if (suya.error instanceof ArgumentoInvalidoError) m.fallos.push(`${propia.nombre} (${suya.error.message})`)
  else if (suya.error) throw suya.error
  if (!suya.hallazgos.length) return { ...m, fuente: general.nombre, hallazgos: hallazgos.slice(0, limite) }
  const { lista, sobran } = repartir(hallazgos, suya.hallazgos, limite)
  if (sobran) m.notas.push(`Los ${limite} resultados se reparten entre las dos fuentes y quedan más sin mostrar: sube limite o afina las palabras.`)
  return { ...m, fuente: `${general.nombre} y ${propia.nombre}`, hallazgos: lista }
}

export async function enCascada(consulta: ConsultaNorma, limite: number): Promise<Cascada> {
  const c = normalizarConsulta(consulta)
  const m = marchaNueva()
  // Con palabras el portal propio se consulta siempre: se pide a la vez que las generales, que están en otros dominios.
  const propia = c.institucion && c.palabras && !c.numero ? POR_INSTITUCION.get(c.institucion) : undefined
  const enCurso = propia && adelantar(propia, c, limite)
  for (const fuente of pasos(c)) {
    if (fuente === propia) continue
    const hallazgos = await consultar(fuente, { c, limite, m })
    if (!hallazgos.length) continue
    if (!propia || !enCurso) return { ...m, fuente: fuente.nombre, hallazgos: hallazgos.slice(0, limite) }
    const suya = await enCurso
    volcar(m, suya)
    return juntar({ fuente, hallazgos }, { fuente: propia, suya }, { c, limite, m })
  }
  const suya = await enCurso
  if (propia && suya) {
    volcar(m, suya)
    if (suya.error) throw suya.error
    if (suya.hallazgos.length) return { ...m, fuente: propia.nombre, hallazgos: suya.hallazgos.slice(0, limite) }
  }
  const roto = m.errores.find((e) => e instanceof CanarioError)
  if (roto) throw roto
  if (m.errores.length && !m.sinResultado.length) throw new Error(`No se pudo consultar ninguna fuente: ${m.fallos.join('; ')}`)
  return { ...m, hallazgos: [] }
}
