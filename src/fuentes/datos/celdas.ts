import { esNitDeSociedad } from '../../nucleo/dominios/nit.ts'
import type { Dato, Tramo } from '../../nucleo/dominios/portal.ts'
import { sinDatosPersonales } from '../../nucleo/parse/cedulas.ts'
import { paraComparar, textoONada } from '../../nucleo/parse/texto.ts'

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

const NO_PUBLICADO = 'no publicado'

/** El texto de un campo que llega con etiquetas HTML. */
export const sinEtiquetas = (v: unknown): string | undefined => textoONada(textoONada(v)?.replace(/<[^>]+>/g, ' '))

/** El principio de un texto largo; con «…» si se cortó. */
export const recortar = (s: string | undefined, tope: number): string | undefined => (s && s.length > tope ? `${s.slice(0, tope - 1)}…` : s)

// Una fecha sin hora sale sola; con hora, sin la «T» ni los segundos.
const FECHA_Y_HORA = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/

function crudo(v: unknown): string {
  if (typeof v === 'string') return v
  if (v === undefined || v === null) return ''
  // Las columnas de enlace de Socrata llegan como objeto.
  if (typeof v === 'object' && 'url' in v && typeof v.url === 'string') return v.url
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** El valor de una celda como texto legible y sin datos personales. */
function textoDeCelda(v: unknown): string {
  const limpio = crudo(v).replace(/\s+/g, ' ').trim()
  const fecha = FECHA_Y_HORA.exec(limpio)
  if (fecha) return fecha[2] === '00:00' ? fecha[1]! : `${fecha[1]} ${fecha[2]}`
  return limpio ? sinDatosPersonales(limpio) : NO_PUBLICADO
}

/** Una fila como la escriben todas las fuentes de datos: «Fila N: columna: valor | …». */
const filaADato = (numero: number, celdas: ReadonlyArray<readonly [columna: string, valor: unknown]>): Dato => [
  `Fila ${numero}`,
  celdas.map(([columna, valor]) => `${columna}: ${sinCedulaEnNit(columna, textoDeCelda(valor))}`).join(' | '),
]

export function notaDeFilas(mostradas: number, { desde, cuantos }: Tramo, hayMas: boolean): string {
  const pagina = Math.floor(desde / cuantos) + 1
  if (!mostradas) return `0 filas para los filtros pedidos (página ${pagina}). Un vacío no prueba que no existan datos.`
  return `Mostrando ${mostradas} fila(s) (página ${pagina}, desde fila ${desde + 1}); ${hayMas ? `hay más filas: pide pagina=${pagina + 1}` : 'no hay más filas'}.`
}

/** Las filas de una página, numeradas desde la primera del conjunto. */
export const escribirFilas = <F>(vistas: ReadonlyArray<F>, { desde }: Tramo, celdas: (fila: F) => ReadonlyArray<readonly [string, unknown]>): ReadonlyArray<Dato> =>
  vistas.map((f, i) => filaADato(desde + i + 1, celdas(f)))

/** La página pedida de unas filas que llegaron todas, con su nota. */
export function ventanaDe<F>(todas: ReadonlyArray<F>, tramo: Tramo): { readonly vistas: ReadonlyArray<F>; readonly nota: string } {
  const fin = tramo.desde + tramo.cuantos
  const vistas = todas.slice(tramo.desde, fin)
  return { vistas, nota: notaDeFilas(vistas.length, tramo, todas.length > fin) }
}
