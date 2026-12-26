import { esNitDeSociedad } from '../../nucleo/dominios/nit.ts'
import { paraComparar } from '../../nucleo/parse/texto.ts'

// Roles que convierten «documento» o «identificación» en el de una persona (nombres de columna medidos en datos.gov.co el 2026-12-24).
const PERSONA = 'representante|rep|proveedor|contratista|supervisor|ordenador|titular|propietario|madre|padre|fallecido|funcionario|persona|beneficiario|estudiante|docente|victima|afiliado|solicitante|conductor|paciente|responsable|contribuyente|deudor|usuario|gerente|director|alcalde|candidato|servidor|empleado|trabajador|acudiente|interventor|sancionado|certificador'
const DOCUMENTO = new RegExp(`^((n|no|num|nro|numero|id)_(de_)?)?(documento|doc|identificacion|identific)(_?(del?_)?((la|el)_)?(${PERSONA})(_.*)?)?$`)

const PERSONALES: ReadonlyArray<RegExp> = [
  DOCUMENTO,
  /^((n|no|num|nro|numero|id)_(de_)?)?(documento|doc)_(de_)?(identidad|identificacion)/,
  /^(numero|num|nro|no)(documento|identificacion)/,
  /cedula(?!_?(catastral|castral))/,
  /^(cc|nuip|dni)$|^((n|no|num|nro|numero)_(de_)?)?pasaporte/,
  // Mezcla NIT de empresas con cédulas de comerciantes: no se distinguen.
  /^nit_(o_)?(identificacion|documento)/,
  /^contacto$|datos_de_contacto|(numero|tel|correo)_?(de_)?contacto|contacto_(telefono|correo|numero)/,
  /(fecha|fec|fch)_?(de_)?nac(imiento|_|$)/,
  /^(numero|num|no|nro)_(de_)?cuenta(_bancaria)?$|(^|_)cuenta_bancaria$/,
  /^nombre_(del?_)?propietarios?$/,
]

const CONTACTO = /mail|correo|telefono|numero_telefonico|telefax|celular|(^|_)(tel|fax|whatsapp)(_|\d|$)/
// Conteos, envíos postales y preguntas de encuesta que nombran un correo o un teléfono sin traer ninguno.
const SIN_CONTACTO = /tiene|servicio|utiliza|cantidad|total|carga|suscriptor|recepcion|seguimiento|respuesta|canal|fisico|certificado/

const DIRECCION = /(^|_)(direccion(?!ad|am)|direcc_|domicilio)|^dir(_(comercial|residencia|domicilio|notificacion|correspondencia))?$/
// «Dirección» de una entidad, de un órgano o del viento, y el municipio de domicilio, no son la dirección de una persona.
const DIRECCION_AJENA = /web|url|viento|territorial|entidad|institucion|sede|oficina|dependencia|gerencia|general|nacional|regional|establecimiento|^tipo_|(municipio|departamento|ciudad|pais|area|zona|region|servicio_a|trabajo|linea)_?(de_)?domicilio/

const normalizar = (s: string): string => paraComparar(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

function esNombrePersonal(nombre: string): boolean {
  if (PERSONALES.some((r) => r.test(nombre))) return true
  if (CONTACTO.test(nombre)) return !SIN_CONTACTO.test(nombre)
  return DIRECCION.test(nombre) && !DIRECCION_AJENA.test(nombre)
}

/** Si una columna identifica o ubica a una persona, por cualquiera de sus nombres (técnico o publicado). El NIT no cuenta. */
export function esPersonal(...nombres: ReadonlyArray<string>): boolean {
  const normales = nombres.map(normalizar)
  // Socrata recorta el nombre técnico: «numero_de_identificacion» puede publicarse como «… tributaria», que es un NIT.
  if (normales.some((n) => n.includes('identificacion_tributaria'))) return normales.some((n) => n.includes('cedula'))
  return normales.some(esNombrePersonal)
}

// El NIT de una entidad pública no es de una persona.
const COLUMNA_NIT = /^(?!.*entidad).*((^|_)nit(_|\d|$)|identificacion_tributaria)/

/** El valor de una columna de NIT, tapado si puede ser la cédula de una persona natural. */
export const sinCedulaEnNit = (columna: string, valor: string): string =>
  COLUMNA_NIT.test(normalizar(columna)) && /\d{5}/.test(valor) && !esNitDeSociedad(valor) ? '[omitido: puede ser una cédula]' : valor

export const notaDeOmitidas = (nombres: ReadonlyArray<string>): string | undefined =>
  nombres.length ? `Se omiten por ser datos personales las columnas: ${nombres.join(', ')}.` : undefined
