import { contiene, formasDeNit, porNombreONit, nombreConNit, nombreDeProponenteI, busquedaSuelta, texto, textoLibre } from '../registros.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conjuntoDe, type Fila } from '../../../nucleo/socrata.ts'

const RECURSO = 'tauh-5jvn'
const NOMBRE = 'Proponentes de SECOP I'
const QUE = `${NOMBRE} (recurso ${RECURSO} de datos.gov.co)`
const COLUMNAS = 'id_proceso,tipo_doc_proponente,num_doc_proponente,proponente,calificacion,adjudicado,numero_contrato,fecha_publicacion_del_proceso'
const porProponente = porNombreONit('proponente', 'num_doc_proponente')

function registroDe(fila: Fila): Registro {
  const proceso = texto(fila['id_proceso'])
  if (!proceso) throw new CanarioError(`${QUE}: una fila llegó sin el campo "id_proceso"`)
  return {
    id: proceso,
    sinFicha: true,
    titulo: nombreDeProponenteI(fila),
    datos: [
      ['Calificación publicada', texto(fila['calificacion'])],
      ['Adjudicado', texto(fila['adjudicado'])],
      ['Contrato', texto(fila['numero_contrato'])],
      ['Proceso publicado', diaDe(fila['fecha_publicacion_del_proceso'])],
      ['Identificador del proceso', proceso],
    ],
    enlace: `https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=${encodeURIComponent(proceso)}`,
  }
}

export const PROPONENTES_I = busquedaSuelta({
  clave: 'proponentes_i',
  nombre: NOMBRE,
  recurso: RECURSO,
  que: QUE,
  cobertura: 'Proponentes por proceso de SECOP I con su calificación y si se les adjudicó (conjunto tauh-5jvn de datos.gov.co).',
  limitaciones: 'No publica la entidad ni el objeto: el enlace del proceso los trae. Filtra por contratista (el proponente), palabras y fecha de publicación; el documento de una persona natural no se muestra ni se busca.',
  columnas: COLUMNAS,
  agrupar: COLUMNAS,
  orden: 'fecha_publicacion_del_proceso DESC NULL LAST, id_proceso, proponente',
  filtrables: {
    contratista: (c) => `${porProponente(c)}${c.clase === 'nit' ? " AND upper(tipo_doc_proponente) like 'NIT DE PERSONA JUR%'" : ''}`,
    fecha: 'fecha_publicacion_del_proceso',
  },
  registroDe,
})

const RECURSO_PROPONENTES = 'hgi6-6wh3'
const NOMBRE_PROPONENTES = 'Proponentes de SECOP II'
const QUE_PROPONENTES = `${NOMBRE_PROPONENTES} (recurso ${RECURSO_PROPONENTES} de datos.gov.co)`
const COLUMNAS_PROPONENTES = 'id_procedimiento,fecha_publicaci_n,nombre_procedimiento,nit_entidad,entidad_compradora,proveedor,nit_proveedor'

function registroDeProponentes(fila: Fila): Registro {
  const [proceso, entidad] = [texto(fila['id_procedimiento']), texto(fila['entidad_compradora'])]
  if (!proceso || !entidad) throw new CanarioError(`${QUE_PROPONENTES}: una fila llegó sin "id_procedimiento" o "entidad_compradora"`)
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
    enlace: conjuntoDe(RECURSO_PROPONENTES),
  }
}

export const PROPONENTES = busquedaSuelta({
  clave: 'proponentes',
  nombre: NOMBRE_PROPONENTES,
  recurso: RECURSO_PROPONENTES,
  que: QUE_PROPONENTES,
  cobertura: 'Proveedores que presentaron propuestas en procesos de SECOP II (conjunto hgi6-6wh3 de datos.gov.co): proveedor, entidad compradora, procedimiento y fecha.',
  limitaciones: 'No dice quién ganó ni cuánto ofreció. Filtra por entidad, contratista (el proponente), palabras y fecha de publicación; el documento de una persona natural no se muestra ni se busca.',
  columnas: COLUMNAS_PROPONENTES,
  agrupar: COLUMNAS_PROPONENTES,
  orden: 'fecha_publicaci_n DESC NULL LAST, id_procedimiento, proveedor',
  filtrables: {
    // Aquí el NIT de la entidad es una columna numérica.
    entidad: (e) => (e.clase === 'nombre' ? contiene('entidad_compradora', e.nombre) : `nit_entidad in (${formasDeNit(e.nit).join(', ')})`),
    contratista: porNombreONit('proveedor', 'nit_proveedor'),
    fecha: 'fecha_publicaci_n',
  },
  registroDe: registroDeProponentes,
})
