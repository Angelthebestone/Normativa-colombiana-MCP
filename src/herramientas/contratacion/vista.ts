import { SECOP, type Contrato, type Expediente, type FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'
import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import { codificarRef } from '../../nucleo/dominios/referencia.ts'
import type { Elemento, Ficha } from '../../nucleo/respuesta/dominio.ts'

const OBJETO_EN_LISTADO = 280
const { descriptor, conjunto, valorLegible } = SECOP

export const ADVERTENCIA =
  'Datos publicados por SECOP II (ANCP - Colombia Compra Eficiente) en datos.gov.co: pueden estar incompletos o haberse actualizado después de esta consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato; verifica en el enlace oficial. Valores tal como los publica SECOP, sin columna de moneda.'
const ADVERTENCIA_AMPLIADA =
  'Expediente original de SECOP II (API OCDS y ficha pública): puede estar incompleto o cambiar después de esta lectura; no es certificado ni prueba por sí solo el estado, la vigencia o la ejecución del contrato. Las rutas de documentos son descargas directas oficiales.'

const conNit = (nombre: string, nit: string | undefined): string => (nit ? `${nombre} (NIT ${nit})` : nombre)
const recortado = (texto: string, tope: number): string => (texto.length <= tope ? texto : `${texto.slice(0, tope).replace(/\s+\S*$/, '')}…`)
const enlaceDe = (c: Contrato): string => c.enlace ?? `${conjunto} (enlace del conjunto: el contrato no trae el suyo)`

export function elementoDe(c: Contrato): Elemento {
  const datos = [c.fechaFirma && `Firma: ${c.fechaFirma}`, c.valor && `Valor: ${valorLegible(c.valor)}`, c.estado && `Estado publicado: ${c.estado}`].filter(Boolean)
  return {
    titulo: `${conNit(c.entidad, c.nitEntidad)} — contrato ${c.referencia ?? c.id}`,
    lineas: [
      ...(c.contratista ? [`Contratista: ${conNit(c.contratista, c.nitContratista)}`] : []),
      ...(datos.length ? [datos.join(' · ')] : []),
      ...(c.objeto ? [`Objeto: ${recortado(c.objeto, OBJETO_EN_LISTADO)}`] : []),
      `Enlace: ${enlaceDe(c)}`,
    ],
    ref: codificarRef(descriptor.clave, c.id),
  }
}

const camposBase = (c: Contrato): Array<readonly [string, string | undefined]> => [
  ['Entidad', conNit(c.entidad, c.nitEntidad)],
  ['Referencia del contrato', c.referencia],
  ['Identificador en SECOP', c.id],
  ['Contratista', c.contratista && conNit(c.contratista, c.nitContratista)],
  ['Objeto', c.objeto],
  ['Tipo de contrato', c.tipo],
  ['Modalidad', c.modalidad],
  ['Fecha de firma', c.fechaFirma],
  ['Fecha de inicio', c.fechaInicio],
  ['Fecha de fin', c.fechaFin],
  ['Valor del contrato', c.valor && valorLegible(c.valor)],
  ['Estado publicado', c.estado],
  ['Ubicación', c.ubicacion],
  ['Proceso de compra', c.proceso],
  ['Última actualización en SECOP', c.actualizado],
  ['Enlace oficial', enlaceDe(c)],
  ['ref', codificarRef(descriptor.clave, c.id)],
]

function camposDelExpediente(e: Expediente, c: Contrato): Array<readonly [string, string | undefined]> {
  const lista = 'lista' in e.documentos ? e.documentos.lista : undefined
  const otro = (url: string | undefined): string | undefined => (url === c.enlace ? undefined : url)
  return [
    ...e.campos,
    [
      lista?.length ? `Documentos y rutas de descarga (${lista.length})` : 'Documentos y rutas de descarga',
      lista && (lista.map((d) => `${d.nombre} — ${d.ruta}`).join('\n') || 'La ficha original no lista documentos descargables.'),
    ],
    ['Ficha original del contrato', otro(e.fichaOriginal)],
    ['Expediente SECOP II', otro(e.oportunidad)],
    ['Identificador OCDS', e.ocid],
  ]
}

/** La ficha de un contrato; con el expediente, también lo que publica SECOP II original. */
export function fichaDe(c: Contrato, e?: Expediente): Ficha {
  const base = camposBase(c)
  const ausentes = base.filter(([, v]) => v === undefined).map(([k]) => k.toLowerCase())
  return {
    fuente: descriptor,
    titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
    campos: [...base, ...(e ? camposDelExpediente(e, c) : [])].filter((x): x is readonly [string, string] => x[1] !== undefined),
    pie: [
      ...(ausentes.length ? [`La fuente no publica: ${ausentes.join(', ')}.`] : []),
      `Cobertura: ${descriptor.cobertura}`,
      `Limitaciones: ${descriptor.limitaciones}`,
      ADVERTENCIA,
      ...(e?.sinRelease ? [`Aviso de la capa ampliada: ${e.sinRelease}`] : []),
      ...(e && 'noLeidos' in e.documentos ? [`Aviso de la capa ampliada: ${e.documentos.noLeidos}`] : []),
      ...(e ? [ADVERTENCIA_AMPLIADA] : []),
    ],
  }
}

function identidad(campo: string, f: FiltroIdentidad | undefined): string | undefined {
  if (!f) return undefined
  if (f.clase === 'nombre') return `${campo} por nombre que contiene «${f.nombre}»`
  const [base, escrito] = [baseDeNit(f.nit), dvEscrito(f.nit)]
  const calculado = digitoDeVerificacion(base)
  const nota = escrito === undefined || escrito === calculado ? '' : ` (el dígito de verificación ${escrito} no corresponde al calculado, ${calculado}; se buscó por la base ${base})`
  return `${campo} por NIT ${f.nit}${nota}`
}

export const filtrosDe = (f: FiltroContratos): string =>
  [
    f.palabras && `palabras «${f.palabras}»`,
    identidad('entidad', f.entidad),
    identidad('contratista', f.contratista),
    f.desde && `firmados desde ${f.desde}`,
    f.hasta && `hasta ${f.hasta}`,
    `limite ${f.limite}`,
  ]
    .filter(Boolean)
    .join('; ')
