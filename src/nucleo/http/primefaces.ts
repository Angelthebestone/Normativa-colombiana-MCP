import { CanarioError } from '../parse/errores.ts'

/** Las cabeceras de un envío parcial de PrimeFaces. */
export const CABECERAS_PARCIAL = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' } as const

type Evento = { readonly tabla: string; readonly evento: 'filter' | 'page'; readonly vista: string }

/** Los campos con que una tabla de PrimeFaces filtra o pasa página. */
export const camposDeTabla = ({ tabla, evento, vista }: Evento): Record<string, string> => ({
  'javax.faces.ViewState': vista,
  'javax.faces.partial.ajax': 'true',
  'javax.faces.source': tabla,
  'javax.faces.partial.execute': tabla,
  'javax.faces.partial.render': tabla,
  'javax.faces.behavior.event': evento,
  'javax.faces.partial.event': evento,
  [`${tabla}_encodeFeature`]: 'true',
})

/** Los campos que piden `filas` filas desde `primera`. */
export const camposDePagina = (tabla: string, primera: number, filas: number): Record<string, string> => ({
  [`${tabla}_pagination`]: 'true',
  [`${tabla}_first`]: String(primera),
  [`${tabla}_rows`]: String(filas),
  [`${tabla}_skipChildren`]: 'true',
})

/** El HTML de la tabla que trae una respuesta parcial. */
export function tablaDeParcial(xml: string, tabla: string, quien: string): string {
  const html = new RegExp(`<update id="${tabla}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></update>`).exec(xml)?.[1]
  if (html === undefined) throw new CanarioError(`${quien} ya no devuelve el fragmento de la tabla ${tabla} al filtrar o pasar página`)
  return html
}
