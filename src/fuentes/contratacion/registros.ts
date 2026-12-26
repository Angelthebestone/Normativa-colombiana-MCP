import { baseDeNit, type FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import { paginaDe, type Portal, type Registro } from '../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { palabrasDeNombre } from '../../nucleo/parse/soql.ts'
import { conjuntoDe, consultaPaginada, filasDe, type Fila } from '../../nucleo/socrata.ts'
import { clausulasDeFiltros, type ClausulaDeIdentidad, type ColumnasDeFiltros } from './clausulas.ts'
import type { FiltroContratos } from './tipos.ts'

/** Un portal de lo que se busca suelto en contratación, fuera del contrato: multas, proponentes o planes. */
export type PortalContratacion = Portal<FiltroContratos>

type Filtrables = ColumnasDeFiltros & { readonly entidad?: ClausulaDeIdentidad; readonly contratista?: ClausulaDeIdentidad }

// Cada filtro con el nombre que le da la herramienta y la columna que hace falta para aplicarlo.
const FILTROS = [
  ['entidad', 'entidad', 'entidad'],
  ['contratista', 'contratista', 'contratista'],
  ['valorMin', 'valor_min', 'valor'],
  ['valorMax', 'valor_max', 'valor'],
  ['modalidad', 'modalidad', 'modalidad'],
  ['tipo', 'tipo', 'tipo'],
  ['estado', 'estado', 'estado'],
  ['departamento', 'departamento', 'departamento'],
] as const satisfies ReadonlyArray<readonly [keyof FiltroContratos, string, keyof Filtrables]>

/** Por qué un portal no se consulta: un filtro que no publica. */
function motivoDeOmision(nombre: string, f: FiltroContratos, filtrables: Filtrables): string | undefined {
  const sobran = FILTROS.filter(([campo, , columna]) => f[campo] !== undefined && filtrables[columna] === undefined).map(([, publico]) => publico)
  return sobran.length ? `${nombre} no publica «${sobran.join('», «')}»: no se consultó. Quita ese filtro para consultarla.` : undefined
}

/** Las palabras que acortan la búsqueda por el índice de texto del portal; sin él, algunas consultas agotan el plazo. */
export const indiceDe = (...filtros: ReadonlyArray<FiltroIdentidad | undefined>): ReadonlyArray<string> =>
  filtros.flatMap((x) => (!x ? [] : x.clase === 'nombre' ? palabrasDeNombre(x.nombre) : [baseDeNit(x.nit)]))

type Suelta = Pick<DescriptorFuente, 'nombre' | 'cobertura' | 'limitaciones'> & {
  readonly clave: DescriptorFuente['clave']
  readonly recurso: string
  readonly que: string
  readonly columnas: string
  readonly agrupar?: string
  readonly orden: string
  readonly filtrables: Filtrables
  /** Las cláusulas que no salen de una columna filtrable. */
  readonly propias?: (f: FiltroContratos) => ReadonlyArray<string | false | undefined>
  readonly registroDe: (fila: Fila) => Registro
  /** Sin ficha, el registro está completo en el listado. */
  readonly ficha?: { readonly ejemploId: string; readonly forma: RegExp; readonly leer: (id: string) => Promise<Registro | undefined> }
}

/** Un conjunto de datos.gov.co que se busca suelto: solo cambian sus columnas, sus filtros y cómo se escribe una fila. */
export function busquedaSuelta({ clave, nombre, cobertura, limitaciones, recurso, que, filtrables, propias, registroDe, ficha, ...c }: Suelta): PortalContratacion {
  return {
    descriptor: { clave, dominio: 'contratacion', nombre, portal: conjuntoDe(recurso), cobertura, limitaciones, capacidades: ficha ? ['buscar', 'ficha'] : ['buscar'] },
    ejemploId: ficha?.ejemploId ?? '',
    esId: (id) => ficha?.forma.test(id) ?? false,
    noAplica: (f) => motivoDeOmision(nombre, f, filtrables),
    async buscar(f, tramo) {
      const donde = [f.entidad && filtrables.entidad?.(f.entidad), f.contratista && filtrables.contratista?.(f.contratista), ...clausulasDeFiltros(f, filtrables), ...(propias?.(f) ?? [])]
      const consulta = consultaPaginada({ ...c, donde, texto: [f.palabras, ...indiceDe(f.entidad, f.contratista)] }, tramo)
      return paginaDe(await filasDe(recurso, consulta, que), tramo.cuantos, registroDe)
    },
    leer: async (id) => ficha?.leer(id),
  }
}
