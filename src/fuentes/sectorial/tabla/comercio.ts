/**
 * Comercio: la SIC publica tarjetas de un View de Drupal con filtros por GET y
 * la Supersociedades pagina su buscador por categoría (Liferay).
 */
import type * as cheerio from 'cheerio/slim'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, porAnio, recorteDe, type Pagina } from '../listado.ts'

// --- SIC (Drupal, tarjetas con filtros por GET) -----------------------------

const SIC = 'https://sedeelectronica.sic.gov.co/transparencia/normativa/busqueda-de-normas/entidad'
const TAMANO_PAGINA_SIC = 20
/** Resoluciones: sin palabra clave, la vista la dominan los nombramientos de personal. */
const TIPO_RESOLUCIONES = '177'

const plano = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** Lo que el portal ofrece pero no es normativa vigente. */
const excluida = (tipo: string, epigrafe: string): boolean =>
  /nombramiento|proyectos? de (?:resolucion|circular)|tablas de retencion/.test(plano(tipo)) || /^proyecto de\b/.test(plano(epigrafe))

/**
 * Número y año desde el título: número pegado al año («Resolución No. 65014 de
 * 2026») o número suelto con la fecha completa después («Circular externa No.
 * 002 del 15 de enero de 2026»). Sin número, el año igual sirve.
 */
function numeroYAnio(titulo: string): { numero: string; anio: string } {
  const adyacente = titulo.match(/(\d[\d.]*)\s*(?:de|del)?\s*((?:19|20)\d{2})/i)
  if (adyacente) return { numero: (adyacente[1] ?? '').replace(/\./g, ''), anio: adyacente[2] ?? '' }
  const numero = titulo.match(/No\.?\s*(\d[\d.]*)/i)?.[1]?.replace(/\./g, '') ?? ''
  const anio = titulo.match(/((?:19|20)\d{2})(?![\s\S]*((?:19|20)\d{2}))/)?.[1] ?? ''
  return { numero, anio }
}

const MESES: Record<string, string> = {
  enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
  julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10', noviembre: '11', diciembre: '12',
}

/** Fecha «15 de enero de 2026» dentro de la descripción → ISO; '' si no hay. */
function fechaDe(descripcion: string): string {
  const m = descripcion.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de\s+)?((?:19|20)\d{2})/i)
  const mes = m ? MESES[plano(m[2] ?? '')] : undefined
  if (!m || !mes) return ''
  return `${m[3] ?? ''}-${mes}-${(m[1] ?? '').padStart(2, '0')}`
}

function extraerSic($: cheerio.CheerioAPI): ActoSectorial[] {
  // Sin resultados la vista no pinta tarjetas; si tampoco hay `.view-empty`,
  // la página cambió de estructura.
  const filas = $('.normas--row')
  if (!filas.length && !$('.view-empty').length) {
    throw new CanarioError('no aparecen ni las tarjetas de resultados ni el aviso de vacío de la SIC')
  }

  const items: ActoSectorial[] = []
  filas.each((_, tarjeta) => {
    const $t = $(tarjeta)
    const tipo = colapsarEspacios($t.find('strong').first().text())
    const $enlace = $t.find('h2.field__label a').first()
    const titulo = colapsarEspacios($enlace.text())
    const epigrafe = colapsarEspacios($t.find('p').first().text())
    if (!titulo && !epigrafe) return
    if (excluida(tipo, epigrafe)) return
    const href = $enlace.attr('href') ?? ''
    const { numero, anio } = numeroYAnio(titulo)
    const fecha = fechaDe(epigrafe || titulo)
    items.push({
      tipo: tipo || 'Norma',
      numero,
      anio: anio || fecha.slice(0, 4),
      fecha,
      epigrafe: epigrafe || titulo,
      url: href ? new URL(href, SIC).toString() : '',
    })
  })
  return items
}

export const sic = deListado({
  id: 'sic',
  nombre: 'Superintendencia de Industria y Comercio',
  sector: 'protección al consumidor, competencia, propiedad industrial y protección de datos personales',
  portal: SIC,
  tiposDocumento: ['Resolución', 'Circular', 'Ley', 'Decreto'],
  advertencia:
    'Cubre el repositorio de normatividad de la SIC (leyes, decretos, resoluciones, circulares y doctrina que el ' +
    'propio portal indexa allí), pero NO la Circular Única completa como texto navegable —solo sus títulos y ' +
    'anexos sueltos, si el portal los indexa como filas—, ni conceptos/doctrina fuera de ese repositorio, ni el ' +
    'estado de trámites de protección al consumidor o de investigaciones de competencia. Los documentos son PDF ' +
    'o XLSX: no hay texto para buscar dentro del articulado, solo la descripción que publica el portal. La fecha ' +
    'se extrae de la descripción cuando la trae ("15 de enero de 2026"); si la fila no la trae, queda vacía.',
  /**
   * Sin texto se restringe a Resoluciones desde la propia consulta; con texto se
   * abre a todos los tipos, porque la palabra clave ya filtra el ruido.
   */
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    const p = new URLSearchParams()
    if (o.texto?.trim()) p.set('combine', (o.texto ?? '').trim())
    else p.set('field_clasificacion2_target_id', TIPO_RESOLUCIONES)
    if (o.anio) p.set('field_fecha_publicacion_value', o.anio)
    p.set('page', String(pagina - 1))
    return [{ url: `${SIC}?${p}` }]
  },
  leer: (p) => extraerSic(p.$),
  // La consulta ya la filtró el portal; repetirla aquí daría otro criterio.
  filtrar: (xs) => xs,
  total: () => undefined,
  nota: ({ paginas }, o) => {
    const paginasDelPortal = paginas[0]?.cuerpo.match(/Mostrando la p.gina \d+ de (\d+) p.ginas/i)?.[1] ?? '?'
    const { pagina } = recorteDe(o)
    return (
      `Página ${pagina} de ${paginasDelPortal} (de ${TAMANO_PAGINA_SIC} resultados); el portal no declara un total exacto, solo el número de páginas. ` +
      (o.texto?.trim()
        ? 'La búsqueda por texto abarca todos los tipos de norma del repositorio, pero se excluyeron nombramientos, ' +
          'proyectos de resolución/circular (aún no rigen) y tablas de retención documental.'
        : 'Sin texto de búsqueda solo se listan Resoluciones: sin palabra clave la vista la domina el nombramiento de personal, no la normativa.')
    )
  },
})

// --- Supersociedades (Liferay, buscador por categoría) ----------------------

const SOCIEDADES = 'https://www.supersociedades.gov.co/web/nuestra-entidad/normativa'
/** Resoluciones, según el `id` que usa el propio buscador del portal. */
const CATEGORIA_RESOLUCIONES = '1256464'
const TAMANO_PAGINA = 20

/** «Resolución 100-026149 de 24 de julio de 2026» → tipo + número (la fecha viene aparte). */
const TITULO = /^(.+?)\s+([\w.-]*\d[\w.-]*)\s+del?\s+.+$/i

/** El total que declara el portal para la categoría, si lo declara. */
const totalSociedades = (p: Pagina | undefined): number | undefined => {
  const txt = p?.$(`#cont_${CATEGORIA_RESOLUCIONES}`).attr('val')
  return txt ? Number(txt) : undefined
}

function extraerSociedades(p: Pagina): ActoSectorial[] {
  const items: ActoSectorial[] = []
  p.$('span.titulo-articulo').each((_, el) => {
    const $titulo = p.$(el)
    // Los datos viven en la tabla interna `table.wd-100`; la exterior solo trae
    // el ícono del PDF y el peso del archivo.
    const $card = $titulo.closest('table.wd-100')
    if (!$card.length) return
    const tituloTxt = colapsarEspacios($titulo.attr('title') ?? $titulo.text())
    const m = tituloTxt.match(TITULO)
    const tipoDelTitulo = m?.[1] ?? ''
    const epigrafeTxt = colapsarEspacios($card.find('p').first().text())
    const vigencia = colapsarEspacios($card.find('.estado-vigencia').first().text())

    // «Publicación: 24 Jul 2026 | Expedición 24 Jul 2026»: manda la expedición.
    // El portal trae años imposibles en algunas filas («Expedición 27 Dic
    // 0031», medido): se descarta la fecha sin año plausible y se cae a la
    // publicación, luego al año del título.
    const plausible = (s: string): boolean => /\b(19|20)\d{2}\b/.test(s)
    const linea = colapsarEspacios($card.find('.text-info-data[title]').first().text())
    const expedicion = linea.match(/Expedici[oó]n\s+([^|]+)/i)?.[1]?.trim() ?? ''
    const publicacion = linea.match(/Publicaci[oó]n:\s*([^|]+)/i)?.[1]?.trim() ?? ''
    const fecha = (plausible(expedicion) ? expedicion : '') || (plausible(publicacion) ? publicacion : '') || expedicion || linea

    items.push({
      tipo: tipoDelTitulo ? colapsarEspacios(tipoDelTitulo) : tituloTxt,
      numero: m?.[2] ?? '',
      anio: fecha.match(/\b(19|20)\d{2}\b/)?.[0] ?? tituloTxt.match(/\b(19|20)\d{2}\b/)?.[0] ?? '',
      fecha,
      epigrafe: vigencia ? `[${vigencia}] ${epigrafeTxt || tituloTxt}` : epigrafeTxt || tituloTxt,
      url: $titulo.closest('a').attr('href') ?? '',
    })
  })
  return items
}

export const supersociedades = deListado({
  id: 'supersociedades',
  nombre: 'Superintendencia de Sociedades',
  sector: 'sociedades comerciales, insolvencia y vigilancia societaria',
  portal: SOCIEDADES,
  tiposDocumento: ['Resolución'],
  advertencia:
    'Solo cubre resoluciones de la Superintendencia de Sociedades (~480 actos). NO cubre leyes, decretos, la ' +
    'Constitución, circulares (externas ni la Circular Básica Jurídica), el Decreto Único Reglamentario Sectorial, ' +
    'ni actas de conciliación. Los documentos son PDF: no hay texto para buscar dentro del articulado, solo el ' +
    'epígrafe que publica el portal. El estado "Vigente"/"Derogada" es el que declara el propio portal en cada ' +
    'fila, no una verificación de esta extensión.',
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    const start = (pagina - 1) * TAMANO_PAGINA
    const p = new URLSearchParams()
    p.set('id', CATEGORIA_RESOLUCIONES)
    if (o.texto?.trim()) p.set('keyword', o.texto.trim())
    p.set('start', String(start))
    p.set('end', String(start + TAMANO_PAGINA))
    return [{ url: `${SOCIEDADES}?${p}` }]
  },
  leer: (p, o) => {
    // El buscador sigue ahí aunque no haya resultados para esta categoría.
    if (!p.$('#searchKeyword').length) {
      throw new CanarioError('la página de normativa de la Supersociedades ya no trae su buscador interno')
    }
    const items = extraerSociedades(p)
    // Dos vacíos legítimos: el filtro no tiene nada (total 0) o se pidió una
    // página más allá del final (total > 0 pero `start` ya lo supera). Un vacío
    // DENTRO del rango que el portal dice tener sí es un parseo roto.
    const declarado = totalSociedades(p)
    const { pagina } = recorteDe(o)
    if (declarado && (pagina - 1) * TAMANO_PAGINA < declarado && items.length === 0) {
      throw new CanarioError('la categoría "Resoluciones" declara resultados en este rango pero no se pudo leer ninguna fila')
    }
    return items
  },
  filtrar: (xs, o) => porAnio(xs, o.anio),
  total: (r) => totalSociedades(r.paginas[0]),
  nota: (_r, o) =>
    'Solo cubre la categoría "Resoluciones" del buscador de normativa. NO incluye leyes, decretos ni ' +
    'Constitución (ya están en el Gestor Normativo de Función Pública), ni circulares, ni el Decreto Único ' +
    'Reglamentario Sectorial: para esas, consulta el portal directamente.' +
    (o.anio ? ' El filtro de año se aplicó sobre esta página de resultados, no sobre todo el histórico.' : ''),
})
