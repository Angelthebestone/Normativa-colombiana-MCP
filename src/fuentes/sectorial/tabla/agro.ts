/**
 * Agro y sanidad animal: MinAgricultura (TYPO3, listado completo en una
 * petición por categoría) e ICA (Kentico, listado paginado y buscador propio).
 */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, porAnio, porTexto, recorteDe, type Pagina } from '../listado.ts'

// --- MinAgricultura (TYPO3) -------------------------------------------------

const AGRO = 'https://www.minagricultura.gov.co'
/** Una ruta por tipo: el portal publica un listado completo en cada una. */
const RUTAS_AGRO: ReadonlyArray<{ tipo: string; ruta: string }> = [
  { tipo: 'Ley', ruta: '/normatividad/leyes' },
  { tipo: 'Decreto', ruta: '/normatividad/decretos' },
  { tipo: 'Resolución', ruta: '/normatividad/resoluciones' },
]

/**
 * "LEY 2337 DE OCTUBRE DE 2023" → "OCTUBRE DE 2023"; "RESOLUCION 000247 DEL 27
 * JULIO DE 2026" → "27 JULIO DE 2026". El portal no estructura día ni mes: si
 * el título no empieza por "TIPO NÚMERO" (las entradas "ANEXOS RESOLUCION…"),
 * queda el año, que es lo único garantizado.
 */
const TIPO_NUM = /^(LEY|DECRETO|RESOLUCI[ÓO]N|ACUERDO)\.?\s*(?:No\.?|N[ÚU]M(?:ERO)?\.?)?\s*[\d.]+\s*/i
function fechaAgro(titulo: string, anio: string): string {
  const sinCabecera = colapsarEspacios(titulo.replace(TIPO_NUM, ''))
  if (sinCabecera === colapsarEspacios(titulo)) return anio
  return sinCabecera.replace(/^(DE|DEL)\s+/i, '').trim() || anio
}

export const minagricultura = deListado({
  id: 'minagricultura',
  nombre: 'Ministerio de Agricultura y Desarrollo Rural',
  sector: 'agropecuario',
  portal: AGRO,
  tiposDocumento: ['Ley', 'Decreto', 'Resolución'],
  advertencia:
    'Solo PDF, sin texto articulado: no hay nada que extraer aquí, solo epígrafe y enlace. No publica vigencia. ' +
    'La fecha no viene estructurada: cuando el título del portal no trae un patrón "TIPO NÚMERO DE fecha" ' +
    'reconocible, "fecha" queda reducida al año. Se combinan leyes, decretos y resoluciones en una sola lista ' +
    'porque esta herramienta no tiene un parámetro de tipo; dentro de cada categoría van en el orden del portal ' +
    '(más reciente primero), sin intercalar por fecha entre categorías. Algunas resoluciones enlazan a un ' +
    'SharePoint del Ministerio en vez de a un PDF propio del dominio.',
  // Las tres categorías llegan completas en una sola petición cada una: el
  // buscador visible del portal es JavaScript que oculta tarjetas ya cargadas.
  paginas: () => RUTAS_AGRO.map((c) => ({ url: `${AGRO}${c.ruta}`, tipo: c.tipo })),
  leer: (p) => {
    const arts = p.$('article.item_norm')
    // El buscador (número/año) tiene que seguir ahí aunque no haya filas: si
    // desaparece, la plantilla cambió y una lista vacía se leería como «no hay».
    if (!arts.length && !p.cuerpo.includes('cnt_form_search_norm')) {
      throw new CanarioError(`la página ${new URL(p.url).pathname} de MinAgricultura ya no trae su listado de normas`)
    }
    return arts
      .map((_, el) => {
        const $a = p.$(el)
        const titulo = colapsarEspacios($a.attr('data-title') ?? '')
        const anio = colapsarEspacios($a.attr('data-year') ?? '')
        const epigrafe = colapsarEspacios($a.attr('data-info') ?? '') || titulo
        const href = $a.find('a[itemprop="url"]').first().attr('href') ?? ''
        return {
          tipo: p.tipo,
          numero: colapsarEspacios($a.attr('data-number') ?? ''),
          anio,
          fecha: fechaAgro(titulo, anio),
          epigrafe,
          url: href ? new URL(href, AGRO).toString() : p.url,
        }
      })
      .get()
      .filter((a) => a.numero || a.epigrafe)
  },
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, (a) => `${a.tipo} ${a.numero} ${a.epigrafe}`), o.anio),
  fusionar: true,
  recorte: 'local',
  nota: ({ fusionadas }) => {
    const notas = [
      'Combina leyes, decretos y resoluciones del Ministerio; la paginación (pagina/limite) es de esta ' +
        'extensión, no del portal: cada categoría se descarga completa en una sola petición.',
      fusionadas > 0 ? `${fusionadas} duplicado(s) fusionado(s) (la misma norma listada con enlaces distintos).` : '',
    ]
    return notas.filter(Boolean).join(' ')
  },
})

// --- ICA (Kentico) ----------------------------------------------------------

const ICA = 'https://www.ica.gov.co'
const RUTA_ICA = '/normatividad/normas-ica/resoluciones-oficinas-nacionales'

/**
 * Cada fila es un `.row.py-3` con `.tiponorma` y un `<h2><a>` «Tipo NÚMERO de
 * AÑO - "epígrafe"»; la fecha se lee de «Expedición:», no de «Publicación:».
 */
function filasIca(p: Pagina): ActoSectorial[] {
  const items: ActoSectorial[] = []
  p.$('.row.py-3').each((_, el) => {
    const $row = p.$(el)
    const $a = $row.find('h2 a').first()
    if (!$a.length) return
    const tipo = colapsarEspacios($row.find('.tiponorma').first().text()) || 'Norma'
    const titulo = colapsarEspacios($a.text())
    const m = titulo.match(/(\d[\d.]*)\s+de\s+(\d{4})/i)
    const guion = titulo.indexOf(' - ')
    const epigrafe = (guion >= 0 ? titulo.slice(guion + 3) : titulo).replace(/^["“]+|["”]+$/g, '').trim()
    // Cortar por «|» no basta: sin separador, «Expedición» se comía la nota de
    // vigencia y el Diario Oficial. Se captura la fecha por su forma.
    const fecha =
      colapsarEspacios($row.text()).match(
        /Expedici[óo]n:\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i,
      )?.[1] ?? ''
    const href = $a.attr('href') ?? ''
    items.push({
      tipo,
      numero: m?.[1] ?? '',
      anio: m?.[2] ?? '',
      fecha,
      epigrafe: epigrafe || titulo,
      url: href ? new URL(href, ICA).toString() : '',
    })
  })
  return items
}

export const ica = deListado({
  id: 'ica',
  nombre: 'Instituto Colombiano Agropecuario (ICA)',
  sector: 'agropecuario, sanidad animal y vegetal',
  portal: ICA,
  tiposDocumento: ['Resolución'],
  advertencia:
    'Solo PDF, sin texto articulado. No publica un campo de vigencia, aunque algunas resoluciones traen una nota ' +
    'de "Observación" en texto libre que a veces dice qué derogan; no se puede confiar en que esté siempre. ' +
    'El listado por defecto es SOLO "Resoluciones MSF y RT" (medidas sanitarias y fitosanitarias, requisitos de ' +
    'importación, emergencias sanitarias): el ICA también publica acuerdos, conceptos jurídicos, resoluciones de ' +
    'carácter administrativo, resoluciones seccionales, resoluciones OVM, un decreto único reglamentario y normas ' +
    'nacionales (leyes/decretos que expide el Congreso o el Gobierno, no el ICA), y ninguna de esas categorías ' +
    'entra en el listado por defecto. Con "texto" se usa el buscador del propio portal, que sí cruza todas las ' +
    'categorías pero SIEMPRE limita a un puñado de resultados (medido: 5) y no pagina.',
  paginas: (o) => {
    const texto = o.texto?.trim()
    if (texto) {
      return [{ url: `${ICA}/normatividad/resultados-normas?searchmode=AnyWord&searchtext=${encodeURIComponent(texto)}` }]
    }
    const { pagina } = recorteDe(o)
    return [{ url: `${ICA}${RUTA_ICA}${pagina > 1 ? `?page=${pagina}` : ''}` }]
  },
  leer: (p, o) => {
    if (o.texto?.trim()) {
      // La cabecera aparece incluso sin coincidencias: distingue «0 resultados
      // reales» de «la página cambió y no se pudo leer nada».
      if (!/Resultados de la/i.test(p.cuerpo)) {
        throw new CanarioError('la página de resultados de búsqueda del ICA cambió de estructura')
      }
      return filasIca(p)
    }
    if (!p.cuerpo.includes('tiponorma')) {
      throw new CanarioError('la página de resoluciones MSF/RT del ICA ya no trae su listado de normas')
    }
    const items = filasIca(p)
    if (!items.length) throw new CanarioError('la página del ICA no trajo ninguna fila reconocible pese a tener contenido')
    return items
  },
  filtrar: (xs, o) => porAnio(xs, o.anio),
  // El buscador solo devuelve lo que trae su página y no declara un total; el
  // listado por año tampoco lo declara, y ahí no se informa.
  total: ({ mostrados }, o) => (o.texto?.trim() ? mostrados : undefined),
  nota: ({ paginas }, o) => {
    if (o.texto?.trim()) {
      return (
        'Buscador propio del ICA: cruza todas las categorías de normatividad (leyes, decretos, resoluciones, ' +
        'conceptos jurídicos…) pero medido, SIEMPRE limita a 5 resultados sin importar el término, y no pagina ' +
        '("pagina" no tiene efecto aquí). Sirve para localizar un acto puntual, no para agotar un tema.'
      )
    }
    // Fuera de rango el portal no avisa: devuelve la página 1 en silencio, así
    // que manda el marcador del paginador, no el número pedido.
    const activa = colapsarEspacios(paginas[0]?.$('.page-item.active a').first().text() ?? '')
    const { pagina } = recorteDe(o)
    return [
      'Listado por defecto: solo "Resoluciones MSF y RT" (los actos sanitarios/fitosanitarios propios del ICA), ' +
        'una de ~10 categorías del portal. Usa "texto" para llegar a las demás vía el buscador del portal.',
      activa && activa !== String(pagina)
        ? `Se pidió la página ${pagina}, pero el ICA devolvió la página ${activa} (fuera de rango; el portal no avisa, solo cae a la 1).`
        : '',
    ]
      .filter(Boolean)
      .join(' ')
  },
})
