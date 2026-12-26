import { diaDe } from '../../../nucleo/fecha.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { proponenteSecopI } from '../proponente.ts'
import { filasDelContrato, relacionadosDe } from '../relacionados.ts'
import type { Contrato, Relacionados } from '../tipos.ts'
import { texto, textoLibre } from '../valores.ts'

// Las dos tablas identifican el proceso con el número del contrato de «SECOP Integrado» (medido el 2026-12-25).
const MODIFICACIONES = '36vw-pbq2'
const PROPONENTES = 'tauh-5jvn'
const COLUMNAS_PROPONENTE = 'proponente,tipo_doc_proponente,num_doc_proponente,calificacion,adjudicado'

async function modificaciones(id: string): Promise<ReadonlyArray<string>> {
  const filas = await filasDelContrato(MODIFICACIONES, { $where: `id_proceso=${literal(id)}`, $order: 'fecha_modificacion DESC, id_modificacion DESC' })
  return filas.map((f) => {
    const cambio = `${textoLibre(f['valor_anterior']) ?? 'sin dato'} → ${textoLibre(f['valor_nuevo']) ?? 'sin dato'}`
    return [diaDe(String(f['fecha_modificacion'] ?? '').replace(' ', 'T')), `${texto(f['campo_modificado']) ?? 'cambio'}: ${cambio}`, textoLibre(f['justificacion_cambio'])].filter(Boolean).join(' — ')
  })
}

async function proponentes(id: string): Promise<ReadonlyArray<string>> {
  const filas = await filasDelContrato(PROPONENTES, { $select: COLUMNAS_PROPONENTE, $group: COLUMNAS_PROPONENTE, $where: `id_proceso=${literal(id)}`, $order: 'proponente' })
  return filas.map(proponenteSecopI)
}

export const relacionadosSecopI = ({ id }: Contrato): Promise<Relacionados> =>
  relacionadosDe([
    { etiqueta: 'Modificaciones al proceso', recurso: MODIFICACIONES, renglones: () => modificaciones(id) },
    { etiqueta: 'Proponentes del proceso', recurso: PROPONENTES, renglones: () => proponentes(id) },
  ])
