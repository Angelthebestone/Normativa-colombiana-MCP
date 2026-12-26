import { diaDe } from '../../../nucleo/fecha.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conjuntoDe, type Fila } from '../../../nucleo/socrata.ts'
import { contiene, formasDeNit, porNombreONit } from '../clausulas.ts'
import { nombreConNit } from '../proponente.ts'
import { busquedaSuelta } from '../registros.ts'
import { texto, textoLibre } from '../valores.ts'

export { PROPONENTES_I } from './secop_i.ts'

const RECURSO = 'hgi6-6wh3'
const NOMBRE = 'Proponentes de SECOP II'
const QUE = `${NOMBRE} (recurso ${RECURSO} de datos.gov.co)`
const COLUMNAS = 'id_procedimiento,fecha_publicaci_n,nombre_procedimiento,nit_entidad,entidad_compradora,proveedor,nit_proveedor'

function registroDe(fila: Fila): Registro {
  const [proceso, entidad] = [texto(fila['id_procedimiento']), texto(fila['entidad_compradora'])]
  if (!proceso || !entidad) throw new CanarioError(`${QUE}: una fila llegó sin "id_procedimiento" o "entidad_compradora"`)
  return {
    id: proceso,
    sinFicha: true,
    titulo: nombreConNit(fila['proveedor'], fila['nit_proveedor']),
    datos: [
      ['Entidad compradora', nombreConNit(entidad, fila['nit_entidad'])],
      ['Procedimiento', textoLibre(fila['nombre_procedimiento'])],
      ['Publicado', diaDe(fila['fecha_publicaci_n'])],
      ['Identificador del proceso', proceso],
    ],
    enlace: conjuntoDe(RECURSO),
  }
}

export const PROPONENTES = busquedaSuelta({
  clave: 'proponentes',
  nombre: NOMBRE,
  recurso: RECURSO,
  que: QUE,
  cobertura: 'Proveedores que presentaron propuestas en procesos de SECOP II (conjunto hgi6-6wh3 de datos.gov.co): proveedor, entidad compradora, procedimiento y fecha.',
  limitaciones: 'No dice quién ganó ni cuánto ofreció. Filtra por entidad, contratista (el proponente), palabras y fecha de publicación; el documento de una persona natural no se muestra ni se busca.',
  columnas: COLUMNAS,
  agrupar: COLUMNAS,
  orden: 'fecha_publicaci_n DESC NULL LAST, id_procedimiento, proveedor',
  filtrables: {
    // Aquí el NIT de la entidad es una columna numérica.
    entidad: (e) => (e.clase === 'nombre' ? contiene('entidad_compradora', e.nombre) : `nit_entidad in (${formasDeNit(e.nit).join(', ')})`),
    contratista: porNombreONit('proveedor', 'nit_proveedor'),
    fecha: 'fecha_publicaci_n',
  },
  registroDe,
})
