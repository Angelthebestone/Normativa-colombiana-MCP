import { valorLegible, type Contrato, type Expediente, type FiltroContratos, type FuenteContratos, type Relacionados } from '../../fuentes/contratacion/catalogo.ts'
import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import { codificarRef } from '../../nucleo/dominios/referencia.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import type { Elemento, Ficha } from '../../nucleo/respuesta/dominio.ts'

const OBJETO_EN_LISTADO = 280

const ADVERTENCIA_AMPLIADA =
  'El expediente original de SECOP II (API OCDS y ficha pública) puede estar incompleto o cambiar después de esta lectura.'

const conNit = (nombre: string, nit: string | undefined): string => (nit ? `${nombre} (NIT ${nit})` : nombre)
const enlaceDe = (f: FuenteContratos, c: Contrato): string => c.enlace ?? `${f.conjunto} (enlace del conjunto: el contrato no trae el suyo)`

export function elementoDe(f: FuenteContratos, c: Contrato): Elemento {
  const datos = [c.fechaFirma && `Firma: ${c.fechaFirma}`, c.valor && `Valor: ${valorLegible(c.valor)}`, c.estado && `Estado publicado: ${c.estado}`].filter(Boolean)
  return {
    titulo: `${conNit(c.entidad, c.nitEntidad)} — contrato ${c.referencia ?? c.id}`,
    lineas: [
      ...(c.contratista ? [`Contratista: ${conNit(c.contratista, c.nitContratista)}`] : []),
      ...(datos.length ? [datos.join(' · ')] : []),
      ...(c.objeto ? [`Objeto: ${recortado(c.objeto, OBJETO_EN_LISTADO)}`] : []),
      `Enlace: ${enlaceDe(f, c)}`,
    ],
    ref: codificarRef(f.descriptor.clave, c.id),
  }
}

const camposBase = (f: FuenteContratos, c: Contrato): Array<readonly [string, string | undefined]> => [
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
  ['Enlace oficial', enlaceDe(f, c)],
  ['ref', codificarRef(f.descriptor.clave, c.id)],
]

// La primera página comparte espacio con la ficha; las siguientes traen solo documentos y empiezan por el primero.
const DOCUMENTOS_EN_FICHA = 20
const DOCUMENTOS_POR_PAGINA = 70

function documentosDe({ documentos: d }: Expediente, pagina: number): ReadonlyArray<readonly [string, string]> {
  if (!('lista' in d)) return []
  const total = d.lista.length
  if (!total) return [['Documentos', 'La ficha original no lista documentos descargables.']]
  const [desde, cuantos] = pagina === 1 ? [0, DOCUMENTOS_EN_FICHA] : [(pagina - 2) * DOCUMENTOS_POR_PAGINA, DOCUMENTOS_POR_PAGINA]
  const tramo = d.lista.slice(desde, desde + cuantos)
  const quedan = desde + tramo.length < total
  const sigue = quedan ? `; ${pagina === 1 ? 'la lista completa' : 'los siguientes'}, con esta ref, detallado=true y pagina=${pagina + 1}` : ''
  if (!tramo.length) return [['Documentos', `La página ${pagina} está más allá del final: hay ${total} documentos.`]]
  return [
    ['Descarga de un documento', `${d.plantilla} (pon su id en lugar de <id>)`],
    [`Documentos ${desde + 1} a ${desde + tramo.length} de ${total}${sigue}`, `\n${tramo.map((x) => `${x.id} ${x.nombre}`).join('\n')}`],
  ]
}

/** Una página de los documentos de un expediente, sin repetir la ficha. */
export const paginaDeDocumentos = (f: FuenteContratos, c: Contrato, e: Expediente, pagina: number): Ficha => ({
  fuente: f.descriptor,
  titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
  campos: [...documentosDe(e, pagina), ['Enlace oficial', enlaceDe(f, c)], ['ref', codificarRef(f.descriptor.clave, c.id)]],
  pie: ['noLeidos' in e.documentos ? e.documentos.noLeidos : ADVERTENCIA_AMPLIADA],
})

function camposDelExpediente(e: Expediente, c: Contrato): Array<readonly [string, string | undefined]> {
  const otro = (url: string | undefined): string | undefined => (url === c.enlace ? undefined : url)
  return [
    ...e.campos,
    ...documentosDe(e, 1),
    ['Ficha original del contrato', otro(e.fichaOriginal)],
    ['Expediente SECOP II', otro(e.oportunidad)],
    ['Identificador OCDS', e.ocid],
  ]
}

type Ampliado = { readonly expediente?: Expediente; readonly relacionados?: Relacionados }

/** La ficha de un contrato; ampliada, también lo que publican su expediente y los conjuntos que lo nombran. */
export function fichaDe(f: FuenteContratos, c: Contrato, { expediente: e, relacionados: r }: Ampliado = {}): Ficha {
  const base = camposBase(f, c)
  const ausentes = base.filter(([, v]) => v === undefined).map(([k]) => k.toLowerCase())
  return {
    fuente: f.descriptor,
    titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
    campos: [...base, ['Otros contratos del mismo proceso', c.otros] as const, ...(e ? camposDelExpediente(e, c) : []), ...(r?.campos ?? [])].filter((x): x is readonly [string, string] => x[1] !== undefined),
    pie: [
      ...(ausentes.length ? [`La fuente no publica: ${ausentes.join(', ')}.`] : []),
      f.advertencia,
      ...(e?.sinRelease ? [`Aviso de la capa ampliada: ${e.sinRelease}`] : []),
      ...(e && 'noLeidos' in e.documentos ? [`Aviso de la capa ampliada: ${e.documentos.noLeidos}`] : []),
      ...(r?.avisos.map((a) => `Aviso de la capa ampliada: ${a}`) ?? []),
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

/** Los filtros aplicados en palabras; `deQue` dice a qué fecha se refiere `desde`. */
export const filtrosDe = (f: FiltroContratos, deQue = 'firmados desde'): string =>
  [
    f.palabras && `palabras «${f.palabras}»`,
    identidad('entidad', f.entidad),
    identidad('contratista', f.contratista),
    f.desde && `${deQue} ${f.desde}`,
    f.hasta && `hasta ${f.hasta}`,
    f.valorMin !== undefined && `valor desde ${valorLegible(String(f.valorMin))}`,
    f.valorMax !== undefined && `valor hasta ${valorLegible(String(f.valorMax))}`,
    ...(['modalidad', 'tipo', 'estado', 'departamento'] as const).map((k) => f[k] && `${k} «${f[k]}»`),
    `limite ${f.limite}`,
  ]
    .filter(Boolean)
    .join('; ')
