import type * as cheerio from 'cheerio/slim'

import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import type { Diario } from './portal.ts'

function filasDeLaTabla($: cheerio.CheerioAPI): Diario[] {
  const items: Diario[] = []
  $('tr[data-ri]').each((_, tr) => {
    const $tr = $(tr)
    const campo = (sufijo: string): string => colapsarEspacios($tr.find(`label[id$=":${sufijo}"]`).first().text())
    const numero = campo('numeroDiario')
    if (!numero) return
    items.push({ numero, tipoEdicion: campo('tipoEdicion'), fecha: campo('fechaDiario') })
  })
  return items
}

function totalDeclarado($: cheerio.CheerioAPI): number {
  const texto = colapsarEspacios($('[id$="dtbDiariosOficiales_paginator_top"] .ui-paginator-current').first().text())
  const m = texto.match(/de\s+([\d.]+)/)
  return m ? Number(m[1]!.replace(/\./g, '')) : -1
}

export function leerPagina(html: string): { items: Diario[]; total: number } {
  // Una sola lectura del HTML: la tabla, el paginador y las filas salen del mismo documento.
  const $ = cargar(html)
  if (!$('#dtbDiariosOficiales').length) {
    throw new CanarioError('la respuesta del Diario Oficial ya no trae la tabla dtbDiariosOficiales')
  }
  const total = totalDeclarado($)
  if (total < 0) throw new CanarioError('la respuesta del Diario Oficial ya no trae el paginador de la tabla')
  const items = filasDeLaTabla($)
  if (total > 0 && !items.length) {
    throw new CanarioError(
      `el Diario Oficial dice tener ${total} registro(s) pero no se pudo leer ninguna fila (cambiaron las etiquetas de la tabla)`,
    )
  }
  return { items, total }
}

export function leerParcial(xml: string): Diario[] {
  const m = xml.match(/<update id="dtbDiariosOficiales"><!\[CDATA\[([\s\S]*?)\]\]><\/update>/)
  if (!m) throw new CanarioError('el paginador del Diario Oficial ya no devuelve el fragmento de la tabla')
  return filasDeLaTabla(cargar(m[1]!))
}
