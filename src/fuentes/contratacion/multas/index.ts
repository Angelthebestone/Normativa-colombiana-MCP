import { diaDe } from '../../../nucleo/fecha.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conjuntoDe, type Fila } from '../../../nucleo/socrata.ts'
import { porNombreONit } from '../clausulas.ts'
import { nombreConNit } from '../proponente.ts'
import { busquedaSuelta } from '../registros.ts'
import { cifra, enlaceDeProceso, texto, textoLibre } from '../valores.ts'

const RECURSO = '4n4q-k399'
const NOMBRE = 'Multas y sanciones de SECOP I'
const QUE = `${NOMBRE} (recurso ${RECURSO} de datos.gov.co)`
const COLUMNAS = 'nombre_entidad,nit_entidad,municipio,numero_de_resolucion,documento_contratista,nombre_contratista,numero_de_contrato,valor_sancion,fecha_de_publicacion,fecha_de_firmeza,ruta_de_proceso'

function registroDe(fila: Fila): Registro {
  const entidad = texto(fila['nombre_entidad'])
  if (!entidad) throw new CanarioError(`${QUE}: una fila llegó sin el campo "nombre_entidad"`)
  const resolucion = texto(fila['numero_de_resolucion'])
  return {
    id: resolucion ?? '',
    sinFicha: true,
    titulo: `${entidad} — resolución ${resolucion ?? 'sin número publicado'}`,
    datos: [
      ['Contratista', nombreConNit(fila['nombre_contratista'], fila['documento_contratista'])],
      ['Contrato', textoLibre(fila['numero_de_contrato'])],
      ['Valor de la sanción', cifra(fila['valor_sancion'])],
      ['Publicada', diaDe(fila['fecha_de_publicacion'])],
      ['En firme', diaDe(fila['fecha_de_firmeza'])],
      ['Municipio de la entidad', texto(fila['municipio'])],
    ],
    // «Z ENTIDAD DE PRUEBA» publica sanciones ficticias en el conjunto (medido el 2026-12-26).
    notas: /entidad de prueba/i.test(entidad) ? ['Registro de prueba de la plataforma: no es una sanción real.'] : undefined,
    enlace: enlaceDeProceso(fila['ruta_de_proceso']) ?? conjuntoDe(RECURSO),
  }
}

export const MULTAS = busquedaSuelta({
  clave: 'multas',
  nombre: NOMBRE,
  recurso: RECURSO,
  que: QUE,
  cobertura: 'Multas y sanciones a contratistas que las entidades registraron en SECOP I (conjunto 4n4q-k399 de datos.gov.co): entidad, contratista, contrato, resolución, valor y fechas.',
  limitaciones: 'Solo las registradas en SECOP I; no es un certificado de antecedentes ni dice si la sanción fue revocada. Filtra por entidad, contratista, palabras, fecha de publicación y valor; el documento de una persona natural no se muestra ni se busca.',
  columnas: COLUMNAS,
  orden: 'fecha_de_publicacion DESC NULL LAST, numero_de_resolucion, :id',
  filtrables: {
    entidad: porNombreONit('nombre_entidad', 'nit_entidad'),
    contratista: porNombreONit('nombre_contratista', 'documento_contratista'),
    fecha: 'fecha_de_publicacion',
    valor: 'valor_sancion',
  },
  registroDe,
})
