import { diaDe } from '../../../nucleo/fecha.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import type { Fila } from '../../../nucleo/socrata.ts'
import { nombreConNit } from '../proponente.ts'
import { filasDelContrato, relacionadosDe } from '../relacionados.ts'
import type { Contrato, Relacionados } from '../tipos.ts'
import { texto, textoLibre, valorLegible } from '../valores.ts'

// Conjuntos de datos.gov.co que cuelgan de un contrato o de su proceso en SECOP II (medidos el 2026-12-25).
const ADICIONES = 'cb9c-h8sn'
const MODIFICACIONES = 'u8cx-r425'
const SUSPENSIONES = 'u99c-7mfm'
const PROCESOS = 'p6dx-8zbt'
const PROPONENTES = 'hgi6-6wh3'
const PROCESOS_POR_PORTAFOLIO = 20
const FILAS_CON_REPETIDAS = 100

const dias = (v: unknown): string | undefined => (Number(v) > 0 ? `${Number(v)} días` : undefined)
const valorPublicado = (v: unknown): string | undefined => (Number(v) > 0 ? `valor publicado ${valorLegible(String(Number(v)))}` : undefined)
const unidos = (...partes: ReadonlyArray<string | undefined>): string => partes.filter(Boolean).join(' — ')

/** Las adiciones y sus modificaciones comparten identificador (CO1.CTRMOD): un renglón por cada una. */
async function cambios(id: string): Promise<ReadonlyArray<string>> {
  const donde = `id_contrato=${literal(id)}`
  const [adiciones, modificaciones] = await Promise.all([
    filasDelContrato(ADICIONES, { $where: donde, $order: 'fecharegistro DESC' }),
    filasDelContrato(MODIFICACIONES, { $select: 'identificador_modificacion,proposito_modificacion,valor_modificacion,dias_extendidos,estado_modificacion,fecha_de_aprobacion', $where: donde, $order: 'fecha_de_aprobacion DESC' }),
  ])
  const porId = new Map<string, Fila>(modificaciones.map((f) => [texto(f['identificador_modificacion']) ?? '', f]))
  const registradas = new Set(adiciones.map((f) => texto(f['identificador'])))
  const renglon = (a: Fila | undefined, m: Fila | undefined): string =>
    unidos(
      diaDe(m?.['fecha_de_aprobacion']) ?? diaDe(a?.['fecharegistro']),
      texto(a?.['tipo']) ?? texto(m?.['estado_modificacion']),
      valorPublicado(m?.['valor_modificacion']),
      dias(m?.['dias_extendidos']),
      textoLibre(a?.['descripcion']) ?? textoLibre(m?.['proposito_modificacion']),
    )
  return [...adiciones.map((a) => renglon(a, porId.get(texto(a['identificador']) ?? ''))), ...modificaciones.filter((m) => !registradas.has(texto(m['identificador_modificacion']))).map((m) => renglon(undefined, m))]
}

async function suspensiones(id: string): Promise<ReadonlyArray<string>> {
  const columnas = 'tipo,fecha_de_aprobacion,proposito_de_la_modificacion'
  // El conjunto repite filas idénticas: se agrupan.
  const filas = await filasDelContrato(SUSPENSIONES, { $select: columnas, $group: columnas, $where: `id_contrato=${literal(id)}`, $order: 'fecha_de_aprobacion DESC', $limit: String(FILAS_CON_REPETIDAS) })
  return filas.map((f) => unidos(diaDe(f['fecha_de_aprobacion']), texto(f['tipo']), textoLibre(f['proposito_de_la_modificacion'])))
}

async function proponentes(proceso: string | undefined): Promise<ReadonlyArray<string>> {
  if (!proceso) return []
  // El contrato nombra el portafolio (CO1.BDOS) y los proponentes, el proceso (CO1.REQ).
  const procesos = await filasDelContrato(PROCESOS, { $select: 'id_del_proceso', $where: `id_del_portafolio=${literal(proceso)}`, $limit: String(PROCESOS_POR_PORTAFOLIO) })
  const ids = procesos.flatMap((p) => texto(p['id_del_proceso']) ?? [])
  if (!ids.length) return []
  const filas = await filasDelContrato(PROPONENTES, { $select: 'proveedor,nit_proveedor', $group: 'proveedor,nit_proveedor', $where: `id_procedimiento in (${ids.map(literal).join(', ')})`, $order: 'proveedor' })
  return filas.map((f) => nombreConNit(f['proveedor'], f['nit_proveedor']))
}

export const relacionadosSecop = ({ id, proceso }: Contrato): Promise<Relacionados> =>
  relacionadosDe([
    { etiqueta: 'Adiciones y modificaciones', recurso: ADICIONES, renglones: () => cambios(id) },
    { etiqueta: 'Suspensiones y reanudaciones', recurso: SUSPENSIONES, renglones: () => suspensiones(id) },
    { etiqueta: 'Proponentes del proceso', recurso: PROPONENTES, renglones: () => proponentes(proceso) },
  ])
