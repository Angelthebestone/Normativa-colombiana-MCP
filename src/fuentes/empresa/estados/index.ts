import { z } from 'zod'
import { sinConsultarCedula, SOLO_POR_NIT, type FiltroEmpresa } from '../identidad.ts'
import { tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import type { Dato, Pagina, Portal, Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conForma } from '../../../nucleo/parse/json.ts'
import { conjuntoDe, type Fila, filasDe } from '../../../nucleo/socrata.ts'

// «10.000 Empresas más Grandes del País»: cifras en billones de pesos, incluye vigiladas por otras superintendencias (medido el 2026-12-25).
export const GRANDES = '6cat-2gcs'
const QUE = 'Las 10.000 empresas más grandes (Supersociedades, datos.gov.co)'

const EMPRESA = z.object({
  raz_n_social: z.string(),
  supervisor: z.string().optional(),
  ingresos_operacionales: z.string().optional(),
  ganancia_p_rdida: z.string().optional(),
  total_activos: z.string().optional(),
  total_pasivos: z.string().optional(),
  total_patrimonio: z.string().optional(),
  a_o_de_corte: z.string(),
})
type Empresa = z.infer<typeof EMPRESA>

const renglonDe = (e: Empresa): string => {
  const cifras = [['activo', e.total_activos], ['pasivo', e.total_pasivos], ['patrimonio', e.total_patrimonio], ['ingresos', e.ingresos_operacionales], ['ganancia (pérdida)', e.ganancia_p_rdida]]
  const escritas = cifras.map(([nombre, v]) => `${nombre} ${v ?? 'no publicado'}`).join('; ')
  return `${e.a_o_de_corte.replace(/\.0+$/, '')} · ${e.raz_n_social} (supervisa ${e.supervisor ?? 'sin dato'}): ${escritas}`
}

export async function datosDeGrandes(nit: string): Promise<ReadonlyArray<Dato>> {
  const filas = await filasDe(GRANDES, { $select: Object.keys(EMPRESA.shape).join(','), $where: `nit=${nit}`, $order: 'a_o_de_corte DESC', $limit: '20' }, QUE)
  if (!filas.length) return []
  return [['No reporta estados NIIF a Supersociedades; está en las 10.000 empresas más grandes (billones de COP)', `\n${filas.map((f) => renglonDe(conForma(EMPRESA, f, `${QUE}:`))).join('\n')}`]]
}

// Estado de situación financiera y de resultado integral, medidos el 2026-12-25: cortes 2015-2025, en miles de pesos.
// Los cortes de 2017 llaman a los totales «Activos», «Pasivos» y «Patrimonio».
const ACTIVO = ['Total de activos', 'Activos']
const PASIVO = ['Total pasivos', 'Pasivos']
const PATRIMONIO = ['Patrimonio total', 'Patrimonio']
const BALANCE = { recurso: 'pfdp-zks5', conceptos: [...ACTIVO, ...PASIVO, ...PATRIMONIO] }
// El propio conjunto publica «p\uFFFDrdida» (medido el 2026-12-25); la grafía correcta se pide por si la arregla.
const GANANCIA = ['Ganancia (p\uFFFDrdida)', 'Ganancia (pérdida)']
const RESULTADO = { recurso: 'prwj-nzxa', conceptos: ['Ingresos de actividades ordinarias', ...GANANCIA] }
// Orden y rótulo de cada cifra con los nombres bajo los que el conjunto la publica.
const CIFRAS = [
  ['activo', ACTIVO],
  ['pasivo', PASIVO],
  ['patrimonio', PATRIMONIO],
  ['ingresos', ['Ingresos de actividades ordinarias']],
  ['ganancia (pérdida)', GANANCIA],
] as const
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MAXIMO_FILAS = '5000'
const QUE_ESTADOS = 'Estados financieros NIIF de Supersociedades (datos.gov.co)'
const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

const RENGLON = z.object({ fecha_corte: z.string(), punto_entrada: z.string(), periodo: z.string(), concepto: z.string(), valor: z.string().optional(), numero_radicado: z.string() })
type Renglon = z.infer<typeof RENGLON>

// Antes de 2018 el periodo del corte viene como «2015-dic-31», «2016» o «2016-S2»; desde entonces, como «Periodo Actual».
const esDelCorte = ({ periodo, fecha_corte }: Renglon): boolean => {
  const [anio, mes, dia] = fecha_corte.slice(0, 10).split('-')
  const semestre = `${anio}-S${Number(mes) > 6 ? 2 : 1}`
  return periodo === 'Periodo Actual' || periodo === anio || periodo === semestre || periodo === `${anio}-${MESES[Number(mes) - 1]}-${dia}`
}

// Las cifras de un semestre se rotulan para no leerlas como las de un año.
const cifraDe = ({ valor, periodo }: Renglon): string => `${numero.format(Number(valor))}${/-S[12]$/.test(periodo) ? ` (${periodo})` : ''}`

async function renglones({ recurso, conceptos }: typeof BALANCE, nit: string): Promise<ReadonlyArray<Renglon>> {
  const lista = conceptos.map((c) => `'${c}'`).join(',')
  const halladas: ReadonlyArray<Fila> = await filasDe(recurso, { $select: Object.keys(RENGLON.shape).join(','), $where: `nit=${nit} AND concepto in(${lista})`, $order: 'fecha_corte DESC, numero_radicado DESC', $limit: MAXIMO_FILAS }, QUE_ESTADOS)
  if (!halladas.length && (await filasDe(recurso, { $select: 'nit', $where: `nit=${nit}`, $limit: '1' }, QUE_ESTADOS)).length) {
    throw new CanarioError(`${QUE_ESTADOS}: ${recurso} tiene filas del NIT pero ninguna con los conceptos ${conceptos.join(', ')}`)
  }
  return halladas.map((f) => conForma(RENGLON, f, `${QUE_ESTADOS}:`))
}

/** Un renglón por corte y tipo de estado, del más reciente al más antiguo; O(filas). */
function cortesDe(filas: ReadonlyArray<Renglon>): ReadonlyArray<string> {
  const cortes = new Map<string, Map<string, string>>()
  for (const f of filas.filter(esDelCorte)) {
    const clave = `${f.fecha_corte.slice(0, 10)} · ${f.punto_entrada.replace(/^\d+\s+/, '')}`
    const cifras = cortes.get(clave) ?? new Map<string, string>()
    // La primera fila de cada concepto es la del radicado más reciente.
    if (!cifras.has(f.concepto) && f.valor !== undefined) cifras.set(f.concepto, cifraDe(f))
    cortes.set(clave, cifras)
  }
  return [...cortes]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([clave, cifras]) => `${clave}: ${CIFRAS.map(([rotulo, nombres]) => `${rotulo} ${nombres.map((n) => cifras.get(n)).find(Boolean) ?? 'sin cifra del periodo'}`).join('; ')}`)
}

async function datosDe(nit: string): Promise<ReadonlyArray<Dato>> {
  const balance = await renglones(BALANCE, nit)
  if (!balance.length) return datosDeGrandes(nit)
  const cortes = cortesDe([...balance, ...(await renglones(RESULTADO, nit))])
  if (!cortes.length) throw new CanarioError(`${QUE_ESTADOS}: ningún renglón trae un periodo que corresponda a su fecha de corte`)
  return [['Estados financieros por año (miles de COP)', `\n${cortes.join('\n')}`]]
}

async function leer(id: string): Promise<Registro | undefined> {
  const enlace = conjuntoDe(BALANCE.recurso)
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, enlace)
  const datos = await datosDe(id)
  if (!datos.length) return undefined
  return { id, titulo: `Cifras publicadas del NIT ${id}`, datos, enlace, notas: [`Conjuntos: ${[BALANCE, RESULTADO].map((c) => conjuntoDe(c.recurso)).join(' y ')}.`] }
}

export const SUPERSOC_ESTADOS: Portal<FiltroEmpresa> = {
  descriptor: {
    clave: 'supersoc_estados',
    dominio: 'empresa',
    nombre: 'Supersociedades — estados financieros NIIF por año',
    portal: conjuntoDe(BALANCE.recurso),
    cobertura: `Activo, pasivo, patrimonio, ingresos y ganancia de cada corte reportado a Supersociedades desde 2015, separado o consolidado; si no reporta, su paso por las 10.000 empresas más grandes (${conjuntoDe(GRANDES)}).`,
    limitaciones: 'Copia publicada en datos.gov.co, no el estado firmado ni sus notas; quien no reporta NIIF (bancos, emisores) solo puede salir en las 10.000 más grandes. Solo por NIT de sociedad.',
    capacidades: ['ficha'],
  },
  ejemploId: '860005224',
  esId: tieneFormaDeSociedad,
  noAplica: () => `Supersociedades — estados financieros ${SOLO_POR_NIT}`,
  buscar: async (): Promise<Pagina> => ({ registros: [], hayMas: false }),
  leer,
}
