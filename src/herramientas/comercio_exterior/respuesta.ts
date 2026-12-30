import { type Bloque, NOMBRE_DE_MERCADO, type Mercado, type Respuesta } from '../../fuentes/comercio/catalogo.ts'
import { codificarRef } from '../../nucleo/dominios/pedido.ts'
import { compactar } from './compacto.ts'

export const PREFIJO_REF = 'comercio'

export type Consulta = {
  readonly operacion: 'exportar' | 'importar'
  readonly mercado: Mercado
  readonly seccion: Bloque
  readonly codigo?: string
  readonly destino?: string
  readonly pagina: number
}

type Origen = { readonly nombre: string; readonly clave: string; readonly idioma: string }

export const refDe = (c: Consulta): string => codificarRef(PREFIJO_REF, [c.operacion, c.mercado, c.seccion, c.codigo ?? '-', c.destino ?? '-', c.pagina].join('.'))

const sentido = (c: Consulta): string => {
  const mercado = `${NOMBRE_DE_MERCADO[c.mercado]}${c.destino ? ` (destino ${c.destino})` : ''}`
  return c.operacion === 'exportar' ? `Exportar de Colombia a ${mercado}` : `Importar a Colombia desde ${mercado}`
}

const NO_SE_SUMA = 'Las tasas van por separado: no se suman ni se calcula el valor a pagar, y que una preferencia o un recargo aplique al envío no se afirma aquí.'

const NO_ES_CERO: Readonly<Record<Bloque, string>> = {
  arancel: 'No significa que no haya arancel ni que sea cero.',
  impuestos: 'No significa que no haya impuestos.',
  requisitos: 'No significa que no haya requisitos ni restricciones.',
  sanciones: 'No significa que no haya régimen sancionatorio.',
}

function lineasDeEstado(c: Consulta, r: Extract<Respuesta, { readonly tipo: 'hallado' }>): ReadonlyArray<string> {
  if (r.estado.tipo === 'cubierto') return ['Estado del bloque: cubierto.']
  const nombre = r.estado.tipo === 'parcial' ? 'cubierto en parte' : 'no cubierto'
  return [`Estado del bloque: ${nombre}. ${r.estado.motivo}`, `Enlace oficial: ${r.estado.enlace}`, ...(r.estado.tipo === 'no_cubierto' ? [NO_ES_CERO[c.seccion]] : [])]
}

function lineasHalladas(c: Consulta, r: Extract<Respuesta, { readonly tipo: 'hallado' }>, desde: number): ReadonlyArray<string> {
  if (!r.lineas.length) return r.total ? [`La página ${c.pagina} no tiene líneas: hay ${r.total} en total.`] : []
  const lineas = r.compacta ? compactar(r.lineas, desde) : r.lineas.flatMap((l, i) => [
    '',
    `${desde + i + 1}. ${l.titulo}`,
    ...l.datos.flatMap(([etiqueta, valor]) => (valor === undefined ? [] : [`   ${etiqueta}: ${valor}`])),
    `   Enlace: ${l.enlace}`,
  ])
  const hasta = desde + r.lineas.length
  const faltan = r.total - hasta
  return [...lineas, '', `Líneas ${desde + 1}-${hasta} de ${r.total}${faltan > 0 ? `: faltan ${faltan}; repite con pagina=${c.pagina + 1}.` : '.'}`]
}

/** La respuesta de una consulta: bloque, estado declarado, líneas sin sumar y su ref. */
export function escribirRespuesta(c: Consulta, origen: Origen, r: Respuesta, desde: number): string {
  const cabeza = [
    `Modo: comercio exterior. ${sentido(c)}. Bloque: ${c.seccion}.${c.codigo ? ` Código: ${c.codigo}.` : ''}`,
    `Fuente: ${origen.nombre} (${origen.clave}). Textos de la fuente en ${origen.idioma}.`,
  ]
  if (r.tipo === 'codigo_inexistente') {
    return [...cabeza, `Código no encontrado en la nomenclatura del mercado. ${r.detalle}`, `No es arancel cero ni ausencia de medidas. Verifica el código en ${r.enlace}`].join('\n')
  }
  return [
    ...cabeza,
    ...lineasDeEstado(c, r),
    ...lineasHalladas(c, r, desde),
    ...r.notas,
    ...(r.estado.tipo === 'no_cubierto' ? [] : [`ref: ${refDe(c)}`, ...(c.seccion === 'arancel' || c.seccion === 'impuestos' ? [NO_SE_SUMA] : [])]),
  ].join('\n')
}
