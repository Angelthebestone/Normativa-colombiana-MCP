import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { filasDe } from '../../../nucleo/socrata.ts'
import { filtrarTerritorio, type ColumnasTerritorio, type FuenteTerritorio } from '../territorio.ts'
import { describirFiltros, type EsquemaDataset } from './columnas.ts'

const columnasDe = ({ territorio }: EsquemaDataset): ColumnasTerritorio =>
  Object.fromEntries(Object.entries(territorio).map(([rol, c]) => [rol, { campo: c.fieldName, numerica: c.dataTypeName === 'number' }]))

// Una consulta por nivel: juntarlas con OR tardó hasta 40 s en SECOP II, contra un plazo de 60 (medido el 2026-12-25).
const distintasDe = (id: string): FuenteTerritorio['distintas'] => (consultas) =>
  Promise.all(
    consultas.map(({ campos, donde }) => {
      const select = campos.join(',')
      // Con el límite en 11, «narino» no veía el resto de municipios homónimos (medido el 2026-12-24).
      return filasDe(id, { $select: select, $where: donde, $group: select, $limit: '500' }, `datos.gov.co (territorio en ${id})`)
    }),
  )

/** La cláusula SoQL del territorio pedido, por código DANE o por nombre sin ambigüedad. */
export function resolverTerritorio(id: string, esquema: EsquemaDataset, valor: string): Promise<{ readonly clausula: string; readonly nota?: string }> {
  const sinColumna: FuenteTerritorio['sinColumna'] = (pedido, clase) =>
    new ArgumentoInvalidoError(`El dataset ${id} no publica columna de ${clase} territorial para «${pedido}». Este dataset ${describirFiltros(esquema)}.`)
  return filtrarTerritorio({ columnas: columnasDe(esquema), distintas: distintasDe(id), sinColumna }, valor)
}
