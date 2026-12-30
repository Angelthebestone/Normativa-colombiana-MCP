import { leerPdf } from '../../../nucleo/documento/lectura.ts'
import { primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedirBytes } from '../../../nucleo/http/index.ts'
import { normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { sinDatosDePersonas } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, limpiarTermino } from '../../../nucleo/parse/texto.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { advertenciaPortalRoto } from '../../../nucleo/respuesta/dominio.ts'
import { actosDe, celdasDe, conTexto, deListado, identificar, limpio, seccionesDelTipo } from '../adaptador.ts'

const PARQUES = 'https://www.parquesnacionales.gov.co'
const FECHA_PARQUES = [/Publicado:\s*(\d{4}-\d{2}-\d{2})/, /\b(\d{1,2}\/\d{1,2}\/\d{4})\b/, /\b(\d{1,2}\s+de\s+[A-Za-zÀ-ÿ]+\s+de\s+\d{4})\b/]
const ANIOS = /\b(?:19|20)\d{2}\b/g

export const parques = deListado({
  id: 'parques',
  nombre: 'Parques Nacionales Naturales de Colombia',
  cobertura: 'ambiente y áreas protegidas; tipos: Ley, Decreto, Circular.',
  advertencia: 'Cubre solo Leyes, Decretos y Circulares de la página /normativas/. NO cubre el panel de "Resoluciones" de esa misma página: son decisiones individuales de registro de Reservas Naturales de la Sociedad Civil, no regulación general, y se verificó al menos un caso donde el título mostrado no corresponde al archivo enlazado. Tampoco cubre el Normograma en PDF, los Conceptos de la Oficina Jurídica ni las sentencias que enlaza la página. Tampoco hay texto de los actos: son enlaces a PDF. `tipo` es el panel en el que la propia entidad puso el documento, no algo deducido del título: hay al menos un caso comprobado (un archivo llamado "RESOLUCION-HONORARIOS-FIN.pdf") archivado bajo "Decretos". La página es estática y mantenida a mano: no hay buscador ni paginación en el portal — texto, año y página se aplican aquí sobre todo lo que la página trae, y una norma reciente puede no estar si aún no la han añadido.',
  portal: PARQUES,
  paginas: () => [{ url: `${PARQUES}/normativas/`, plazo: 60_000 }],
  extraer: (p) =>
    [['leyes', 'Ley'], ['decretos', 'Decreto'], ['circulares', 'Circular']].flatMap(([id, tipo]) => {
      const $panel = p.raiz.find(`#${id}`)
      if (!$panel.length) throw new CanarioError(`/normativas/ ya no trae el panel "${id}"`)
      const filas = $panel.find('table tr').has('a[href]:not([href^="#"])')
      const enlace = 'a.documento-normativa[href]'
      return actosDe(p, {
        filas: filas.length ? filas : $panel.find('.box-docgd').has(enlace),
        base: PARQUES,
        falta: `el panel "${id}" de /normativas/ no trae ninguna fila reconocible`,
        enlace: (f) => (f.find(enlace).attr('href') ?? f.find('a[href]:not([href^="#"])').attr('href')),
        repetidos: true,
        leer(f, url) {
          const $a = f.find(enlace).length ? f.find(enlace).first() : f.find('a[href]:not([href^="#"])').first()
          const titulo = limpio($a) || colapsarEspacios($a.attr('title') ?? '')
          if (!titulo) return null
          const todo = limpio(f)
          const epigrafe = colapsarEspacios(todo.replace(titulo, '')) || titulo
          const aviso = advertenciaPortalRoto(titulo, url)
          const fecha = FECHA_PARQUES.map((re) => re.exec(todo)?.[1]).find(Boolean)
          return {
            tipo,
            numero: tipo === 'Circular' ? /circular[-_ ](\d+)/i.exec(`${titulo} ${url}`)?.[1] : /(\d[\d.\-/]*)/.exec(titulo)?.[1],
            anio: (tipo === 'Circular' && primerAnio(fecha ?? '')) || (titulo.match(ANIOS) ?? todo.match(ANIOS))?.at(-1),
            fecha,
            epigrafe: aviso ? `${epigrafe} ⚠ ${aviso}` : epigrafe,
          }
        },
      })
    }),
  campos: (a) => `${a.epigrafe} ${a.tipo} ${a.numero}`,
  nota: () => 'Página estática sin buscador propio: el filtro se aplicó aquí sobre todo lo publicado, no hay más páginas que pedir al portal.',
})

const MADS = 'https://www.minambiente.gov.co'
const seccionMads = (ruta: string, tipo: string) => ({ url: `${MADS}/normativa/${ruta}/`, tipo })
const SECCIONES_MADS = [
  seccionMads('resoluciones', 'Resolución'),
  seccionMads('decretos', 'Decreto'),
  seccionMads('circulares', 'Circular'),
  seccionMads('leyes', 'Ley'),
]

export const minambiente = deListado({
  id: 'minambiente',
  nombre: 'Ministerio de Ambiente y Desarrollo Sostenible',
  cobertura: 'Consulta las resoluciones, decretos, circulares y leyes publicados en la sección oficial /normativa/ del Ministerio de Ambiente y Desarrollo Sostenible en PDF.',
  limitaciones: 'Cubre las colecciones públicas de /normativa/ (resoluciones, decretos, circulares y leyes) en PDF; los anexos empaquetados en .zip y el boletín de conceptos están excluidos y algunos PDF son escaneados (se devuelven como imágenes). No afirma vigencia.',
  portal: `${MADS}/normativa/`,
  paginas: ({ tipo }) => seccionesDelTipo(tipo, SECCIONES_MADS),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a.url-archivo[href]',
      base: MADS,
      falta: `la página de MinAmbiente (${p.url}) ya no contiene enlaces a.url-archivo`,
      enlace: ($a) => $a.attr('href')?.match(/^[^?]*\.pdf(?:\?.*)?$/i)?.[0],
      leer($a) {
        const titulo = colapsarEspacios($a.attr('title') ?? $a.attr('aria-label') ?? $a.text())
        const epigrafe = limpio($a.closest('.row')) || titulo
        if (!epigrafe) return null
        const { tipo, numero, anio } = identificar(titulo || epigrafe, 'resoluci[oó]n|decreto|circular|ley')
        return { tipo: p.tipo || tipo, numero: normalizarNumero(numero), anio: anio || identificar(epigrafe, 'resoluci[oó]n|decreto|circular|ley').anio, epigrafe }
      },
    }),
})

const ANM = 'https://www.anm.gov.co'

export const anm = deListado({
  id: 'anm',
  nombre: 'Agencia Nacional de Minería',
  cobertura: 'minería; tipos: Resolución, Circular.',
  advertencia: 'Solo cubre resoluciones y circulares propias de la ANM, que son las que la entidad expide. No incluye leyes ni decretos (el portal los enlaza, pero son del Congreso y la Presidencia), ni su normograma propio. Por número solo se ven los de la primera página de cada listado: acota con anio. El filtro de año en resoluciones usa la fecha de publicación en el portal, no el año que lleva el número del acto (una "Resolución 0484 de 2012" puede figurar publicada en 2013). El filtro de año no se aplica a circulares porque el campo del formulario del portal no filtra por año pese a decir que lo hace. El "[Vigencia según el portal: …]" que llevan algunos epígrafes es el texto que la ANM escribió en esa fila, NO una verificación de esta extensión ni una consulta a SUIN: no lo cites como estado de vigencia comprobado.',
  portal: ANM,
  dominiosDocumento: [ANM, 'https://saportalanm.blob.core.windows.net'],
  paginas({ texto, numero, anio }) {
    // Ningún filtro del portal mira el número: se lista y se filtra aquí.
    const descripcion = numero ? undefined : texto && limpiarTermino(texto)
    return [
      { tipo: 'Resolución', url: conTexto(`${ANM}/resoluciones`, { field_descripcion_value: descripcion, field_ano_value: anio, page: '0' }) },
      { tipo: 'Circular', url: conTexto(`${ANM}/circulares`, { field_descripcion_documento_value: descripcion, page: '0' }) },
    ]
  },
  extraer(p) {
    if (!p.raiz.find('table.views-view-table').length) {
      if (p.raiz.find('form[id^="views-exposed-form-tabla-"]').length) return []
      throw new CanarioError(`«${new URL(p.url).pathname}» de la ANM no trae su tabla de actos (${p.html.length} caracteres, título «${limpio(p.raiz.find('title').first())}»): si es una página de error, reintenta`)
    }
    return actosDe(p, {
      filas: 'table.views-view-table tbody tr',
      base: ANM,
      enlace: (tr) => tr.find('td').last().find('a[href]').attr('href') ?? p.url,
      repetidos: true,
      leer(tr) {
        const titulo = limpio(tr.find('.views-field-title'))
        if (!titulo) return null
        const vigencia = limpio(tr.find('.views-field-field-vigencia-texto'))
        return {
          tipo: p.tipo,
          numero: /(\d[\d.\-/]*)/.exec(titulo)?.[1],
          anio: titulo.match(ANIOS)?.at(-1),
          fecha: limpio(tr.find('.views-field-nothing')),
          epigrafe: (limpio(tr.find('[class*="views-field-field-descripcion"]').first()) || titulo) + (vigencia ? ` [Vigencia según el portal: ${vigencia}]` : ''),
        }
      },
    })
  },
  filtrar: (xs) => xs,
  total: () => undefined,
  nota: (_r, { anio }) =>
    anio && 'El portal filtra las resoluciones por fecha de publicación y no las circulares; solo se muestran las que llevan ese año en el número, de la primera página de cada listado: que no aparezca no prueba que no esté.',
})

const NOTIFICACIONES = `${ANM}/notificaciones-por-avisos`
const PLACAS_MAXIMO = 160

export const anmAvisos = deListado({
  id: 'anm_avisos',
  nombre: 'Avisos y notificaciones de la ANM',
  cobertura: 'Notificaciones por estado, aviso y edicto que la Agencia Nacional de Minería publica por placa de título minero, con su PDF.',
  limitaciones: 'Se busca por placa (palabras="FI6-144") o se listan las últimas; el año filtra la fecha de publicación. Son publicaciones de notificación: no dicen en qué va un trámite ni si el acto quedó en firme. El PDF suele reunir muchos expedientes; se omiten las cédulas, las cifras sueltas con su forma y los correos personales.',
  portal: NOTIFICACIONES,
  dominiosDocumento: [ANM, 'https://saportalanm.blob.core.windows.net'],
  sola: true,
  paginas: ({ texto, anio }) => [
    { url: conTexto(NOTIFICACIONES, { field_pla_tit_min_value: texto && limpiarTermino(texto), field_fecha_de_publicacion_o_fij_value: anio, page: '0' }) },
  ],
  extraer(p) {
    if (!p.raiz.find('table.views-view-table').length) {
      if (p.raiz.find('form[id^="views-exposed-form-tabla-notificaciones"]').length) return []
      throw new CanarioError('la ANM ya no trae la tabla de notificaciones por avisos')
    }
    return actosDe(p, {
      filas: 'table.views-view-table tbody tr',
      base: ANM,
      enlace: (tr) => tr.find('td').last().find('a[href]').attr('href') ?? p.url,
      repetidos: true,
      ninguna: 'las filas de notificaciones de la ANM ya no traen fecha y placa',
      leer(tr) {
        const [fecha = '', placas = '', tipo = '', numero = '', regional = ''] = celdasDe(tr)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !placas) return null
        const vistas = placas.length > PLACAS_MAXIMO ? `${placas.slice(0, PLACAS_MAXIMO)}…` : placas
        return {
          tipo: tipo || 'Notificación',
          numero,
          anio: fecha.slice(0, 4),
          fecha,
          titulo: `Notificación por ${(tipo || 'aviso').toLowerCase()} ${numero} de ${fecha.slice(0, 4)}`,
          epigrafe: `Placa(s): ${vistas} — ${regional} — publicada el ${fecha}`,
        }
      },
    })
  },
  filtrar: (xs) => xs,
  total: () => undefined,
  nota: () => 'Solo se lee la primera página del listado (las 10 más recientes que cumplen).',
  // Estos estados se toman por escaneo (fuentes sin incrustar y un logo) y la vía de escaneo no omite datos: se extrae el texto siempre.
  async leer(pedida) {
    const url = exigirOrigen(anmAvisos, pedida)
    const titulo = `Notificación de la ANM`
    const { status, datos } = await pedirBytes(url)
    if (status !== 200) throw new Error(`El PDF de la ANM respondió ${status}.`)
    const { texto, ilegibles, totalPaginas } = textoDePdf(datos)
    if (!texto.trim()) return { ...(await leerPdf(anmAvisos, { titulo, url })), censurada: true }
    return { titulo, url, urlPdf: url, ficha: [], censurada: true, texto: sinDatosDePersonas(texto), ilegibles: { paginas: ilegibles, total: totalPaginas } }
  },
})
