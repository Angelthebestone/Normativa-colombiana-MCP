import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { acto, actosDe, conTexto, deListado, limpio, porAnio } from '../adaptador.ts'

const AGRO = 'https://www.minagricultura.gov.co'
const TIPO_NUM = /^(LEY|DECRETO|RESOLUCI[ÓO]N|ACUERDO)\.?\s*(?:No\.?|N[ÚU]M(?:ERO)?\.?)?\s*[\d.]+\s*/i

function fechaAgro(titulo: string, anio: string): string {
  const sinCabecera = colapsarEspacios(titulo.replace(TIPO_NUM, ''))
  return sinCabecera === titulo ? anio : sinCabecera.replace(/^(DE|DEL)\s+/i, '').trim() || anio
}

export const minagricultura = deListado({
  id: 'minagricultura',
  nombre: 'Ministerio de Agricultura y Desarrollo Rural',
  cobertura: 'agropecuario; tipos: Ley, Decreto, Resolución.',
  advertencia: 'Los actos son PDF, muchos escaneados, que se leen con norma. No publica vigencia. La fecha no viene estructurada: cuando el título del portal no trae un patrón "TIPO NÚMERO DE fecha" reconocible, "fecha" queda reducida al año. Se combinan leyes, decretos y resoluciones en una sola lista; con "tipo" se filtra por uno de ellos y, sin "texto", la lista va del año más reciente al más antiguo (dentro del año, en el orden del portal). Algunas resoluciones enlazan a un SharePoint del Ministerio en vez de a un PDF propio del dominio.',
  portal: AGRO,
  paginas: () => ['Ley', 'Decreto', 'Resolución'].map((tipo, i) => ({ tipo, url: `${AGRO}/normatividad/${['leyes', 'decretos', 'resoluciones'][i]}` })),
  extraer(p) {
    const filas = p.raiz.find('article.item_norm')
    if (!filas.length && !p.html.includes('cnt_form_search_norm')) {
      throw new CanarioError(`la página ${new URL(p.url).pathname} de MinAgricultura ya no trae su listado de normas`)
    }
    return filas
      .mapa(($a) => {
        const dato = (nombre: string): string => colapsarEspacios($a.attr(`data-${nombre}`) ?? '')
        const [titulo, anioAttr] = [dato('title'), dato('year')]
        const href = $a.find('a[itemprop="url"]').attr('href')
        const url = href ? new URL(href, AGRO).toString() : p.url
        const archivo = decodeURIComponent(url.split(/[?#]/)[0]!.split('/').at(-1) ?? '').replace(/\.pdf$/i, '')
        const deArchivo = /(?:ley|decreto|resoluci[oó]n|acuerdo)[_\s-]+(?:n[o°º.]?[_\s-]+)?(\d+)[_\s-]+.*?((?:19|20)\d{2})/i.exec(archivo)
        const numero = dato('number') || deArchivo?.[1] || ''
        const anio = anioAttr || deArchivo?.[2] || ''
        return acto({ tipo: p.tipo, numero, anio, fecha: fechaAgro(titulo, anio), epigrafe: dato('info') || titulo, url })
      })
      .filter((a) => a.numero || a.epigrafe)
  },
  campos: (a) => `${a.tipo} ${a.numero} ${a.epigrafe}`,
  fusionar: true,
  nota: ({ fusionadas }) =>
    `Combina leyes, decretos y resoluciones del Ministerio; la paginación (pagina/limite) es de esta extensión, no del portal: cada categoría se descarga completa en una sola petición.${fusionadas ? ` ${fusionadas} duplicado(s) fusionado(s) (la misma norma listada con enlaces distintos).` : ''}`,
})

const ICA = 'https://www.ica.gov.co'
const EXPEDICION = /Expedici[óo]n:\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i

export const ica = deListado({
  id: 'ica',
  nombre: 'Instituto Colombiano Agropecuario (ICA)',
  cobertura: 'agropecuario, sanidad animal y vegetal; tipos: Resolución.',
  advertencia: 'Solo PDF, sin texto articulado. No publica un campo de vigencia, aunque algunas resoluciones traen una nota de "Observación" en texto libre que a veces dice qué derogan; no se puede confiar en que esté siempre. El listado por defecto es SOLO "Resoluciones MSF y RT" (medidas sanitarias y fitosanitarias, requisitos de importación, emergencias sanitarias): el ICA también publica acuerdos, conceptos jurídicos, resoluciones de carácter administrativo, resoluciones seccionales, resoluciones OVM, un decreto único reglamentario y normas nacionales (leyes/decretos que expide el Congreso o el Gobierno, no el ICA), y ninguna de esas categorías entra en el listado por defecto. Con "texto" se usa el buscador del propio portal, que sí cruza todas las categorías pero SIEMPRE limita a un puñado de resultados (medido: 5) y no pagina.',
  portal: ICA,
  paginas: ({ texto }) => [{ url: texto ? `${ICA}/normatividad/resultados-normas?searchmode=AnyWord&searchtext=${encodeURIComponent(texto)}` : `${ICA}/normatividad/normas-ica/resoluciones-oficinas-nacionales`, texto }],
  extraer(p) {
    const { texto } = p
    if (texto && !/Resultados de la/i.test(p.html)) throw new CanarioError('la página de resultados de búsqueda del ICA cambió de estructura')
    if (!texto && !p.html.includes('tiponorma')) throw new CanarioError('la página de resoluciones MSF/RT del ICA ya no trae su listado de normas')
    return actosDe(p, {
      filas: '.row.py-3',
      base: ICA,
      enlace: 'h2 a',
      repetidos: true,
      ninguna: texto ? undefined : 'la página del ICA no trajo ninguna fila reconocible pese a tener contenido',
      leer(fila) {
        const titulo = limpio(fila.find('h2 a').first())
        const m = /(\d[\d.]*)\s+de\s+(\d{4})/i.exec(titulo)
        const epigrafe = titulo.replace(/^.*? - /, '').replace(/^["“]+|["”]+$/g, '').trim()
        return { tipo: limpio(fila.find('.tiponorma').first()), numero: m?.[1], anio: m?.[2], fecha: EXPEDICION.exec(limpio(fila))?.[1], epigrafe: epigrafe || titulo }
      },
    })
  },
  filtrar: (xs, o) => porAnio(xs, o.anio),
  total: ({ total }, o) => (o.texto ? undefined : total),
  nota: (_r, { texto }) =>
    texto
      ? 'Buscador propio del ICA: cruza todas las categorías de normatividad (leyes, decretos, resoluciones, conceptos jurídicos…) pero medido, SIEMPRE limita a 5 resultados sin importar el término, y no pagina ("pagina" no tiene efecto aquí). Sirve para localizar un acto puntual, no para agotar un tema.'
      : 'Listado por defecto: solo "Resoluciones MSF y RT" (los actos sanitarios/fitosanitarios propios del ICA), una de ~10 categorías del portal. Usa palabras para llegar a las demás vía el buscador del portal.',
})

const ANT = 'https://www.ant.gov.co'
const TIPO_ANT = /^\s*([A-ZÁÉÍÓÚÑ][A-Za-záéíóúñ]*(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-záéíóúñ]*)*?)\s*(?:No\.?|N°\.?)?\s*\d/

export const ant = deListado({
  id: 'ant',
  nombre: 'Agencia Nacional de Tierras',
  cobertura: 'tierras, reforma agraria y ordenamiento territorial; tipos: Resolución, Decreto, Ley, Circular, Concepto, Sentencia, Directiva, Manual.',
  advertencia: 'Cubre la normativa que la ANT publica en su sección de normativa (resoluciones ANT, decretos, leyes, circulares, conceptos, sentencias, directivas y manuales relacionados con tierras). Los enlaces son PDF: con la ref se lee su texto o, si es un escaneo, sus páginas como imagen. La búsqueda por texto filtra sobre el título del acto en el portal, no sobre su contenido. No publica vigencia.',
  portal: `${ANT}/normativa`,
  paginas: ({ texto }) => [{ url: conTexto(`${ANT}/normativa`, { title: texto }), plazo: 90_000, texto }],
  extraer(p) {
    if (p.texto && !p.raiz.find('article.pxc-norma').length) return []
    return actosDe(p, {
      filas: 'article.pxc-norma',
      base: ANT,
      enlace: 'a[href$=".pdf"], a[href*=".pdf?"]',
      repetidos: true,
      falta: 'no se encontró el listado de normativa (article.pxc-norma)',
      ninguna: 'el listado de la ANT no trajo ninguna fila con enlace',
      leer(fila) {
        const titulo = limpio(fila.find('h2 span').first())
        if (!titulo) return null
        const objeto = fila
          .find('div')
          .mapa((d) => limpio(d))
          .find((t) => t.length > 20 && !t.includes(titulo.slice(0, 20)) && !/descargar|file-size|\.pdf|\.doc/i.test(t))
        const fecha = /\b(19|20)\d{2}-\d{2}-\d{2}\b/.exec(titulo)?.[0]
        const expedicion = limpio(fila.find('p.publicacion-info')).replace(/^Fecha de expedición\s*/i, '')
        const epigrafe = colapsarEspacios(objeto ?? /^[^ ]+ ?- ?(.+)$/.exec(titulo)?.[1] ?? '')
        const tipoInferido = /\bmemorando\b/i.test(epigrafe) ? 'Memorando' : /\bconcepto\b/i.test(epigrafe) ? 'Concepto' : /\bcircular\b/i.test(epigrafe) ? 'Circular' : 'Documento'
        return {
          tipo: TIPO_ANT.exec(titulo)?.[1]?.trim() ?? tipoInferido,
          numero: /(?:No\.?|N°\.?)?\s*([\d]{6,})\b/.exec(titulo)?.[1],
          anio: (fecha ?? /\b(19|20)\d{2}\b/.exec(expedicion)?.[0])?.slice(0, 4),
          fecha: fecha ?? expedicion,
          epigrafe,
        }
      },
    })
  },
  filtrar: (xs) => xs,
  nota: ({ total }, { limite }) => (total > limite ? `Coinciden ${total}; se muestran ${limite}. Afina las palabras, el tipo o el año para llegar al resto.` : undefined),
})
