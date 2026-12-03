/**
 * Minería: la ANM publica cada tipo de acto en su propia vista de Drupal, de
 * esas solo son suyas las resoluciones y las circulares.
 */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, limpiarTermino } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, recorteDe } from '../listado.ts'

// --- ANM (Drupal, una vista por tipo) ---------------------------------------

const ANM = 'https://www.anm.gov.co'

/** Una vista de Drupal por tipo de acto, con su formulario de filtros propio. */
const VISTAS_ANM: ReadonlyArray<{ tipo: string; ruta: string; campoTexto: string; campoAnio?: string }> = [
  { tipo: 'Resolución', ruta: '/resoluciones', campoTexto: 'field_descripcion_value', campoAnio: 'field_ano_value' },
  { tipo: 'Circular', ruta: '/circulares', campoTexto: 'field_descripcion_documento_value' },
]

export const anm = deListado({
  id: 'anm',
  nombre: 'Agencia Nacional de Minería',
  sector: 'minería',
  portal: ANM,
  tiposDocumento: ['Resolución', 'Circular'],
  advertencia:
    'Solo cubre resoluciones y circulares propias de la ANM, que son las que la entidad expide. ' +
    'No incluye leyes ni decretos (el portal los enlaza, pero son del Congreso y la Presidencia), ' +
    'ni su normograma propio, ni el texto de los actos: son PDF, no texto extraíble. El filtro de ' +
    'año en resoluciones usa la fecha de publicación en el portal, no el año que lleva el número ' +
    'del acto (una "Resolución 0484 de 2012" puede figurar publicada en 2013). El filtro de año no ' +
    'se aplica a circulares porque el campo del formulario del portal no filtra por año pese a decir ' +
    'que lo hace. El "[Vigencia según el portal: …]" que llevan algunos epígrafes es el texto que la ANM ' +
    'escribió en esa fila, NO una verificación de esta extensión ni una consulta a SUIN: no lo cites como ' +
    'estado de vigencia comprobado.',
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    return VISTAS_ANM.map((v) => {
      const p = new URLSearchParams()
      const texto = o.texto ? limpiarTermino(o.texto) : ''
      if (texto) p.set(v.campoTexto, texto)
      // Medido: el «filtro de año» de circulares es el campo de vigencia y pedirle
      // 2015 devuelve CERO filas, así que el año no se le envía.
      if (o.anio && v.campoAnio) p.set(v.campoAnio, o.anio)
      p.set('page', String(pagina - 1)) // el paginador de Drupal empieza en 0
      return { url: `${ANM}${v.ruta}?${p}`, tipo: v.tipo }
    })
  },
  leer: (p) => {
    const $ = p.$
    // El canario mira la tabla que el parser necesita, no el id de la vista.
    if (!$('table.views-view-table').length) {
      throw new CanarioError(`«${new URL(p.url).pathname}» de la ANM ya no trae su tabla de actos`)
    }
    const items: ActoSectorial[] = []
    $('table.views-view-table tbody tr').each((_, tr) => {
      const $tr = $(tr)
      const titulo = colapsarEspacios($tr.find('.views-field-title').text())
      if (!titulo) return // fila de cabecera u otra cosa que no es un acto
      const descripcion = colapsarEspacios($tr.find('[class*="views-field-field-descripcion"]').first().text())
      const vigencia = colapsarEspacios($tr.find('.views-field-field-vigencia-texto').text())
      // La plantilla de la ANM deja el enlace al PDF en un último `<td>` sin
      // clase distintiva, así que se toma el último de la fila.
      const href = $tr.find('td').last().find('a[href]').first().attr('href') ?? ''
      items.push({
        tipo: p.tipo,
        numero: titulo.match(/(\d[\d.\-/]*)/)?.[1] ?? '',
        anio: titulo.match(/\b(?:19|20)\d{2}\b/g)?.at(-1) ?? '',
        fecha: colapsarEspacios($tr.find('.views-field-nothing').text()),
        epigrafe: (descripcion || titulo) + (vigencia ? ` [Vigencia según el portal: ${vigencia}]` : ''),
        url: href ? new URL(href, ANM).toString() : p.url,
      })
    })
    return items
  },
  // El portal filtra por sus propios campos: repetir el filtro aquí sería otro criterio.
  filtrar: (xs) => xs,
  total: () => undefined,
  unir: ' | ',
  nota: (_r, o) =>
    o.anio
      ? 'El año se aplicó solo a resoluciones y sobre la fecha de publicación en el portal, no sobre ' +
        'el que lleva el número del acto; en circulares no se pudo filtrar por año y se listan sin filtrar.'
      : undefined,
})
