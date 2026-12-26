import { baseDeNit, dvEscrito, type FiltroIdentidad } from '../../../nucleo/dominios/nit.ts'
import { literal, palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { consultaPaginada } from '../../../nucleo/socrata.ts'
import { clausulasDeFiltros, contiene, formasDeNit, type ColumnasDeFiltros } from '../clausulas.ts'
import type { FiltroContratos } from '../tipos.ts'

export const RECURSO = 'jbjy-vk9h'

type Consulta = Readonly<Record<string, string>>

const COLUMNAS = [
  'id_contrato',
  'nombre_entidad',
  'nit_entidad',
  'referencia_del_contrato',
  'proveedor_adjudicado',
  'tipodocproveedor',
  'documento_proveedor',
  'objeto_del_contrato',
  'tipo_de_contrato',
  'modalidad_de_contratacion',
  'fecha_de_firma',
  'fecha_de_inicio_del_contrato',
  'fecha_de_fin_del_contrato',
  'valor_del_contrato',
  'estado_contrato',
  'departamento',
  'ciudad',
  'proceso_de_compra',
  'urlproceso',
  'ultima_actualizacion',
] as const

const ORDEN = 'fecha_de_firma DESC NULL LAST, id_contrato'
const FILTRABLES: ColumnasDeFiltros = { fecha: 'fecha_de_firma', valor: 'valor_del_contrato', modalidad: 'modalidad_de_contratacion', tipo: 'tipo_de_contrato', estado: 'estado_contrato', departamento: 'departamento' }

function clausulaEntidad(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('nombre_entidad', f.nombre)
  return `nit_entidad in (${formasDeNit(f.nit).join(', ')})`
}

function clausulaContratista(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('proveedor_adjudicado', f.nombre)
  const formas = formasDeNit(f.nit)
  const conGuion = dvEscrito(f.nit) === undefined ? [] : [`${baseDeNit(f.nit)}-${dvEscrito(f.nit)}`]
  return `documento_proveedor in (${[...formas, ...conGuion].map(literal).join(', ')})`
}

export function consultaDeBusqueda(f: FiltroContratos): Consulta {
  const nombres = [f.entidad, f.contratista].flatMap((x) => (x?.clase === 'nombre' ? palabrasDeNombre(x.nombre) : []))
  const donde = [f.entidad && clausulaEntidad(f.entidad), f.contratista && clausulaContratista(f.contratista), ...clausulasDeFiltros(f, FILTRABLES)]
  return consultaPaginada({ columnas: COLUMNAS.join(','), orden: ORDEN, donde, texto: [f.palabras, ...nombres] }, { desde: (f.pagina - 1) * f.limite, cuantos: f.limite })
}

export const consultaDeFicha = (id: string): Consulta => ({ $select: COLUMNAS.join(','), $where: `id_contrato = ${literal(id)}`, $limit: '2' })
