/** Cómo se lee un contrato publicado: listado corto con `ref` y ficha completa con sus límites. */
import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad, type Nit } from '../../nucleo/dominios/nit.ts'
import { codificarRef } from '../../nucleo/dominios/referencia.ts'
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import type { Elemento, Ficha } from '../../nucleo/respuesta/dominio.ts'
import type { Contrato, FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'

// Un objeto de contrato llega a 2.000 caracteres; en el listado basta para reconocerlo, la ficha lo trae entero.
const OBJETO_EN_LISTADO = 280

export const ADVERTENCIA =
  'Datos publicados por SECOP II (ANCP - Colombia Compra Eficiente) en datos.gov.co: pueden estar incompletos o ' +
  'haberse actualizado después de esta consulta. No es un certificado de contratación ni prueba el estado procesal, ' +
  'la vigencia o la ejecución del contrato; verifica en el enlace oficial. Valores tal como los publica SECOP, sin columna de moneda.'

export const SOBRE_VACIO =
  'Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado: SECOP II no cubre SECOP I ni la Tienda Virtual.'

/** «118400000» → «118.400.000»; el separador decimal del portal (punto) pasa a coma. */
export function valorLegible(valor: string): string {
  const [entero = '', decimales] = valor.split('.')
  const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimales && /[1-9]/.test(decimales) ? `${agrupado},${decimales}` : agrupado
}

const conNit = (nombre: string, nit: string | undefined): string => (nit ? `${nombre} (NIT ${nit})` : nombre)

function recortado(texto: string, tope: number): string {
  return texto.length <= tope ? texto : `${texto.slice(0, tope).replace(/\s+\S*$/, '')}…`
}

export function enlaceDe(c: Contrato, conjunto: string): string {
  return c.enlace ?? `${conjunto} (enlace del conjunto: el contrato no trae el suyo)`
}

export function elementoDe(c: Contrato, descriptor: DescriptorFuente, conjunto: string): Elemento {
  const datos = [
    c.fechaFirma ? `Firma: ${c.fechaFirma}` : undefined,
    c.valor ? `Valor: ${valorLegible(c.valor)}` : undefined,
    c.estado ? `Estado publicado: ${c.estado}` : undefined,
  ].filter((d) => d !== undefined)
  return {
    titulo: `${conNit(c.entidad, c.nitEntidad)} — contrato ${c.referencia ?? c.id}`,
    lineas: [
      ...(c.contratista ? [`Contratista: ${conNit(c.contratista, c.nitContratista)}`] : []),
      ...(datos.length ? [datos.join(' · ')] : []),
      ...(c.objeto ? [`Objeto: ${recortado(c.objeto, OBJETO_EN_LISTADO)}`] : []),
      `Enlace: ${enlaceDe(c, conjunto)}`,
    ],
    ref: codificarRef(descriptor.clave, c.id),
  }
}

export type CampoCrudo = readonly [string, string | undefined]
export type Campo = readonly [string, string]

export function camposBase(c: Contrato, descriptor: DescriptorFuente, conjunto: string): CampoCrudo[] {
  return [
    ['Entidad', conNit(c.entidad, c.nitEntidad)],
    ['Referencia del contrato', c.referencia],
    ['Identificador en SECOP', c.id],
    ['Contratista', c.contratista ? conNit(c.contratista, c.nitContratista) : undefined],
    ['Objeto', c.objeto],
    ['Tipo de contrato', c.tipo],
    ['Modalidad', c.modalidad],
    ['Fecha de firma', c.fechaFirma],
    ['Fecha de inicio', c.fechaInicio],
    ['Fecha de fin', c.fechaFin],
    ['Valor del contrato', c.valor ? valorLegible(c.valor) : undefined],
    ['Estado publicado', c.estado],
    ['Ubicación', c.ubicacion],
    ['Proceso de compra', c.proceso],
    ['Última actualización en SECOP', c.actualizado],
    ['Enlace oficial', enlaceDe(c, conjunto)],
    ['ref', codificarRef(descriptor.clave, c.id)],
  ]
}

export function separarCampos(campos: ReadonlyArray<CampoCrudo>): { publicados: Campo[]; ausentes: string[] } {
  const publicados = campos.filter((e): e is Campo => e[1] !== undefined)
  const ausentes = campos.filter(([, v]) => v === undefined).map(([k]) => k.toLowerCase())
  return { publicados, ausentes }
}

export function pieBase(ausentes: ReadonlyArray<string>, descriptor: DescriptorFuente): string[] {
  return [
    ...(ausentes.length ? [`La fuente no publica: ${ausentes.join(', ')}.`] : []),
    `Cobertura: ${descriptor.cobertura}`,
    `Limitaciones: ${descriptor.limitaciones}`,
    ADVERTENCIA,
  ]
}

export function fichaDe(c: Contrato, descriptor: DescriptorFuente, conjunto: string): Ficha {
  const { publicados, ausentes } = separarCampos(camposBase(c, descriptor, conjunto))
  return {
    fuente: { clave: descriptor.clave, nombre: descriptor.nombre },
    titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
    campos: publicados,
    pie: pieBase(ausentes, descriptor),
  }
}

// Un DV que no cuadra no se rechaza: se dice y se busca por la base, con el DV escrito y con el calculado.
function notaDeDv(nit: Nit): string {
  const escrito = dvEscrito(nit)
  const calculado = digitoDeVerificacion(baseDeNit(nit))
  return escrito === undefined || escrito === calculado
    ? ''
    : ` (el dígito de verificación ${escrito} no corresponde al calculado, ${calculado}; se buscó por la base ${baseDeNit(nit)})`
}

function identidad(campo: string, f: FiltroIdentidad | undefined): string | undefined {
  if (!f) return undefined
  return f.clase === 'nit' ? `${campo} por NIT ${f.nit}${notaDeDv(f.nit)}` : `${campo} por nombre que contiene «${f.nombre}»`
}

export function filtrosDe(f: FiltroContratos): string {
  return [
    f.palabras ? `palabras «${f.palabras}»` : undefined,
    identidad('entidad', f.entidad),
    identidad('contratista', f.contratista),
    f.desde ? `firmados desde ${f.desde}` : undefined,
    f.hasta ? `hasta ${f.hasta}` : undefined,
    `limite ${f.limite}`,
  ]
    .filter((x) => x !== undefined)
    .join('; ')
}
