import { diaDe } from '../../../nucleo/fecha.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import type { Fila } from '../../../nucleo/socrata.ts'
import { porNombreONit } from '../clausulas.ts'
import { nombreDeProponenteI } from '../proponente.ts'
import { busquedaSuelta } from '../registros.ts'
import { texto } from '../valores.ts'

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
