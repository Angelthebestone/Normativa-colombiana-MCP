import { fechaEscrita, primerAnio } from '../../../nucleo/fecha.ts'
import { leerPdf } from '../../../nucleo/documento/lectura.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { exigirOrigen, pedirOk } from '../../../nucleo/http/index.ts'
import type { Lectura } from '../../../nucleo/norma/fuente.ts'
import { filtrarPorTipo, identidadDeTitulo, normalizarNumero, presentarTipo, tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, limpiarTermino, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, actosDe, conTexto, deListado, delAnioPedido, limpio, porAnio, porTexto, segunTipo, seccionesDelTipo, type Pagina, leerUnaVez } from '../adaptador.ts'

const FOGAFIN = 'https://www.fogafin.gov.co'
const PORTAL_FOGAFIN = `${FOGAFIN}/asuntos-juridicos/normatividad`
const RE_FISCAL = /^(ley|decreto|resoluci[oó]n|circular\s+externa|circular|carta\s+circular)(?:\s+(junta\s+directiva|directora?|externa))?\s*:?\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b/i
const ORGANO: Readonly<Record<string, string>> = { 'junta directiva': ' de Junta Directiva', director: ' del Director', directora: ' de la Directora' }

function actoFiscal(titulo: string, porDefecto: string) {
  const id = identidadDeTitulo(titulo)
  const m = RE_FISCAL.exec(titulo)
  const organo = sinTildes(m?.[2] ?? '').toLowerCase().replace(/\s+/g, ' ')
  const tipo = segunTipo(m?.[1], [['ley', 'Ley'], ['decreto', 'Decreto'], ['resolucion', 'Resolución'], ['circular', 'Circular'], ['carta', 'Circular']], porDefecto)
  return { tipo: m ? `${tipo}${ORGANO[organo] ?? ''}` : (id?.tipo ?? porDefecto), numero: id?.numero ?? normalizarNumero(m?.[3] ?? ''), anio: id?.anio ?? primerAnio(titulo) }
}

export const fogafin = deListado({
  id: 'fogafin',
  nombre: 'Fondo de Garantías de Instituciones Financieras (Fogafín)',
  cobertura: 'Consulta las leyes, decretos, resoluciones y circulares publicados en la compilación oficial de normatividad de Fogafín (entidad adscrita al Ministerio de Hacienda y Crédito Público) en PDF, algunos escaneados.',
  limitaciones: 'El portal del Ministerio de Hacienda (www.minhacienda.gov.co) bloquea peticiones automatizadas con reto antibot Radware/ShieldSquare; este adaptador reemplaza con Fogafín (sector Hacienda) sobre su compilación pública (sin búsqueda propia en el servidor y omitiendo enlaces externos a EVA Función Pública). No afirma vigencia.',
  portal: PORTAL_FOGAFIN,
  paginas: () => [{ url: PORTAL_FOGAFIN }],
  extraer: (p) =>
    actosDe(p, {
      filas: '.container-file-item',
      base: FOGAFIN,
      falta: `la página de Fogafín (${p.url}) ya no contiene elementos .container-file-item`,
      enlace: 'a[href*="/sites/default/files/"][href$=".pdf"]',
      leer(fila) {
        const titulo = limpio(fila)
        if (!titulo) return null
        const seccion = limpio(fila.closest('.coh-accordion-tabs-content').prev('.coh-accordion-title'))
        const epigrafe = [titulo, limpio(fila.next('.coh-style-default-section-content')), seccion && `[${seccion}]`].filter(Boolean).join(' — ')
        return { ...actoFiscal(titulo, 'Norma'), epigrafe }
      },
    }),
})

const DNP = 'https://www.dnp.gov.co'
const PND = { url: `${DNP}/normativa/leyes-plan-nacional-de-desarrollo-y-estructura-dnp` }
const NORMOGRAMA_DNP = { url: `${DNP}/normativa/normograma` }

export const dnp = deListado({
  id: 'dnp',
  nombre: 'Departamento Nacional de Planeación (DNP)',
  cobertura: 'Consulta las leyes del Plan Nacional de Desarrollo, estructura del DNP, circulares y resoluciones internas y los actos compilados del Decreto Único Reglamentario 1082 de 2015 alojados en colaboracion.dnp.gov.co.',
  limitaciones: 'Sin tipo="decreto" no descarga el compendio de DUR 1082/2015 (3,4 MB) para mantener latencia baja; enlaces heredados en HTTP de Presidencia quedan fuera por seguridad TLS y no consulta documentos CONPES del aplicativo SisCONPES. No afirma vigencia.',
  portal: PND.url,
  dominiosDocumento: ['https://colaboracion.dnp.gov.co', DNP],
  paginas: ({ tipo }) =>
    segunTipo(
      tipo,
      [
        ['decreto', [{ url: `${DNP}/normativa/decreto-unico-reglamentario-1082-de-26-de-mayo-2015`, tipo: 'Decreto' }, PND]],
        ['ley', [{ ...PND, tipo: 'Ley' }]],
        ['resolucion', [NORMOGRAMA_DNP]],
        ['circular', [NORMOGRAMA_DNP]],
      ],
      [PND, NORMOGRAMA_DNP],
    ),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href^="https://colaboracion.dnp.gov.co/"][href$=".pdf"], a[href^="https://colaboracion.dnp.gov.co/"][href*=".pdf?"]',
      base: DNP,
      falta: `la página del DNP (${p.url}) ya no contiene enlaces PDF en colaboracion.dnp.gov.co`,
      enlace: ($a) => $a.attr('href')?.match(/^(?!.*edicto)[^#]+/i)?.[0],
      url: (href) => new URL(href, p.url).toString(),
      leer($a) {
        const texto = limpio($a)
        const epigrafe = texto.length > 6 ? texto : limpio($a.closest('tr,li,p,div'))
        return epigrafe ? { ...actoFiscal(epigrafe, p.tipo || 'Norma'), epigrafe } : null
      },
    }),
})

const SOLIDARIA = 'https://www.supersolidaria.gov.co'
const SECCIONES_SOLIDARIA = [
  { url: `${SOLIDARIA}/es/content/resoluciones-generales`, tipo: 'Resolución' },
  { url: `${SOLIDARIA}/es/content/circulares-externas-por-ano`, tipo: 'Circular' },
]
const NUMERO_SOLIDARIA = /N[°º.]?\s*(\d[\d-]*)|(?:Resoluci[oó]n|Circular(?:\s+Externa)?)\s+(\d[\d-]*)/i

export const supersolidaria = deListado({
  id: 'supersolidaria',
  nombre: 'Superintendencia de la Economía Solidaria',
  cobertura: 'Consulta los índices públicos de Resoluciones Generales (~273 PDF) y Circulares Externas (~347 PDF) de la Superintendencia de la Economía Solidaria en su portal oficial.',
  limitaciones: 'No incluye resoluciones de intervención, la Circular Básica Jurídica/Contable como texto estructurado ni las normas externas enlazadas en el normograma (leyes y decretos están en Gestor/SUIN). Los resultados buscan sobre los títulos y nombres de archivo de los listados; no publica estado de vigencia.',
  portal: `${SOLIDARIA}/es/content/normativa`,
  paginas: ({ tipo }) => seccionesDelTipo(tipo, SECCIONES_SOLIDARIA),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href*="/sites/default/files/"][href$=".pdf"]',
      base: SOLIDARIA,
      falta: `la página de Supersolidaria (${p.url}) ya no contiene enlaces PDF en /sites/default/files/`,
      repetidos: true,
      leer($a, url) {
        const titulo = limpio($a)
        if (!titulo) return null
        const id = identidadDeTitulo(titulo)
        const m = NUMERO_SOLIDARIA.exec(titulo)
        const fecha = /\/((?:19|20)\d{2})(\d{2})(\d{2})_/.exec(url)?.slice(1).join('-')
        return { tipo: p.tipo || id?.tipo, numero: id?.numero ?? m?.[1] ?? m?.[2], anio: id?.anio ?? fecha?.slice(0, 4), fecha, epigrafe: titulo }
      },
    }),
})

const FINANCIERA = 'https://www.superfinanciera.gov.co'
const ORIGEN_FINANCIERA = { nombre: 'Superintendencia Financiera', dominios: [FINANCIERA] }
const INDICE_FINANCIERA = `${FINANCIERA}/publicaciones/20149/`
const TIPOS_FINANCIERA = ['Circular Externa', 'Carta Circular', 'Resolución'] as const

const tablaFinanciera = leerUnaVez(async (url: string, falta: string) => {
  const { cuerpo } = await pedirOk('La Superfinanciera', url, { seguir: ORIGEN_FINANCIERA })
  const pagina = cargar(cuerpo)
  const tabla = pagina.find('table').first()
  if (!tabla.length) throw new CanarioError(falta)
  const filas = tabla.find('tr:not(:has(th))')
  return filas.mapa((tr) => tr.find('td').mapa((td) => ({
    texto: limpio(td),
    href: td.find('a[href]').attr('href'),
    enlaces: td.find('a[href]').mapa((a) => ({ texto: limpio(a), href: a.attr('href') ?? '' })).filter((e) => e.href),
  }))).filter((celdas) => celdas.length >= 3)
})

async function aniosFinanciera(): Promise<{ anio: string; urls: string[] }[]> {
  const filas = await tablaFinanciera(INDICE_FINANCIERA, 'la página de circulares, cartas circulares y resoluciones ya no trae su tabla de años')
  const anios = filas.filter(([a]) => /^\d{4}$/.test(a!.texto)).map((celdas) => ({ anio: celdas[0]!.texto, urls: celdas.map((c) => new URL(c.href ?? '', INDICE_FINANCIERA).toString()) }))
  if (!anios.length) throw new CanarioError('la tabla de años de circulares de la Superfinanciera no trajo ningún año legible')
  return anios
}

export const superfinanciera = regulador({
  id: 'superfinanciera',
  nombre: 'Superintendencia Financiera de Colombia',
  cobertura: 'Sector financiero, asegurador y bursátil; tipos: Circular Externa, Carta Circular, Resolución.',
  advertencia: 'Solo cubre Circulares Externas, Cartas Circulares y Resoluciones desde 2005 (antes de eso, nada publicado aquí). No incluye la Circular Básica Jurídica, la Financiera ni la Contable y Financiera: esas son compilaciones vivas que se actualizan por capítulos, no actos individuales con número y fecha propios, y no aparecen en este listado. Los PDF suelen ser escaneos y se entregan como imágenes. La "fecha" que da el portal por fila es solo día y mes; el año se toma de la página en la que aparece, no del propio acto. No publica vigencia.',
  portal: INDICE_FINANCIERA,
  async buscar({ anio: pedido, texto = '', tipo, limite }) {
    const [{ anio, urls }] = delAnioPedido('La Superfinanciera', await aniosFinanciera(), pedido)
    const pedidos = TIPOS_FINANCIERA.map((t, i) => ({ t, i })).filter(({ t }) => !tipo || tipoCompatible(tipo, t) || tipoCompatible(t, tipo))
    const actos = await Promise.all(
      pedidos.map(async ({ t, i }): Promise<ActoSectorial[]> => {
        const filas = await tablaFinanciera(urls[i]!, `la página de ${t.toLowerCase()}s de ${anio} ya no trae su tabla de actos`)
        return filas
          .filter(([numero, , epigrafe]) => numero!.texto || epigrafe!.texto)
          .map(([numero, fecha, epigrafe]) => {
            const anexos = (epigrafe!.enlaces ?? []).map((e) => `${e.texto || 'Anexo'}: ${new URL(e.href, urls[i]).toString()}`)
            const base = epigrafe!.texto.replace(/\s*(?:Anexo\d*\.?\s*)+$/i, '').trim() || epigrafe!.texto
            return {
              tipo: t,
              numero: numero!.texto,
              anio,
              fecha: fecha!.texto ? `${fecha!.texto} de ${anio}` : anio,
              epigrafe: [base, anexos.length ? `Anexos: ${anexos.join(', ')}` : ''].filter(Boolean).join(' '),
              url: numero!.href ? new URL(numero!.href, urls[i]).toString() : urls[i]!,
            }
          })
      }),
    )
    if (pedidos.length && !actos.flat().length) throw new CanarioError(`ninguna tabla de ${anio} (${pedidos.map(({ t }) => t).join(', ')}) trajo filas legibles`)
    const items = filtrarPorTipo(porTexto(actos.flat(), limpiarTermino(texto), (x) => `${x.numero} ${x.epigrafe}`), tipo)
    return { items: items.slice(0, limite), total: items.length, nota: `Tablas de ${anio} consultadas: ${pedidos.map(({ t, i }) => `${t} (${urls[i]})`).join(', ') || 'ninguna, porque no publica ese tipo'}.` }
  },
})

const SIC = 'https://sedeelectronica.sic.gov.co/transparencia/normativa/busqueda-de-normas/entidad'

const TIPO_NOMBRADO = /^["“]?(circular(?:\s+(?:externa|conjunta|[úu]nica))?|resoluci[oó]n|decreto|ley|acuerdo|concepto|informe motivado)\b/i
const TIPO_DE_CATEGORIA: Readonly<Record<string, string>> = { resoluciones: 'Resolución', circulares: 'Circular', decretos: 'Decreto', leyes: 'Ley' }
const OTRO_EMISOR = /\sdel?\s+(?:la\s+)?((?:ministerio|comisi[óo]n|superintendencia|departamento|presidencia|unidad|agencia|instituto)\b.*)$/i
// Categorías con las que la SIC publica actos que no ha expedido ella.
const CATEGORIA_AJENA = /otras entidades|normativa aplicable/i

/** El tipo sale del nombre del acto; la categoría del portal solo cuando no lo nombra. */
function tipoYEmisorSic(categoria: string, titulo: string, epigrafe: string): { tipo: string; emisor?: string } {
  const nombrado = TIPO_NOMBRADO.exec(titulo)?.[1] ?? TIPO_NOMBRADO.exec(epigrafe)?.[1]
  const tipo = nombrado ? presentarTipo(nombrado.toLowerCase()) : (TIPO_DE_CATEGORIA[categoria.split(',')[0]!.toLowerCase()] ?? 'Documento')
  const emisor = OTRO_EMISOR.exec(titulo)?.[1] ?? (CATEGORIA_AJENA.test(categoria) ? 'publicado en la normativa de la SIC' : undefined)
  return { tipo, emisor }
}

function numeroYAnio(titulo: string): { numero?: string; anio?: string } {
  const adyacente = /(\d[\d.]*)\s*(?:de|del)?\s*((?:19|20)\d{2})/i.exec(titulo)
  // «Resolución 86504 del 24 de 10 de 2025»: junto al año está el mes, no el número.
  const numero = (/(?:No\.?|resoluci[oó]n|circular|decreto|ley)\s*(\d[\d.]*)/i.exec(titulo) ?? adyacente)?.[1]?.replace(/\.$/, '').replace(/\./g, '')
  return { numero, anio: adyacente?.[2] ?? (fechaEscrita(titulo).slice(0, 4) || titulo.match(/(?:19|20)\d{2}/g)?.at(-1)) }
}

/** La ficha de un acto sin PDF: su descripción y a dónde lo enlaza la SIC. El resto de la página es menú. */
function sinAdjunto(pagina: Nodo, { titulo, url }: { readonly titulo: string; readonly url: string }): Lectura {
  const descripcion = limpio(pagina.find('.node--sic--descripcion').first())
  if (!titulo || !pagina.find('.data--node').length) throw new CanarioError('la ficha de la SIC ya no trae su título y su bloque de datos')
  // El enlace va en un showModal con la URL escapada como cadena de JavaScript.
  const enlace = /showModal\('([^']+)'/.exec(pagina.find('.sic-enlace-link').attr('onclick') ?? '')?.[1]?.replace(/\\u002D/g, '-').replace(/\\u003A/g, ':').replace(/\\\//g, '/')
  const fecha = limpio(pagina.find('.sic--fecha1 time').first())
  const motivo = [
    'La SIC no adjunta el documento en su ficha: lo que sigue NO es el texto del acto.',
    enlace && `Lo enlaza a ${enlace} (no verificado: compruebe que sea ese acto).`,
    descripcion && `Descripción de la ficha: ${descripcion}`,
    fecha && `Fecha de expedición según la ficha: ${fecha}`,
  ].filter(Boolean).join('\n')
  return { titulo, url, ficha: [], texto: '', sinTexto: motivo }
}

export const sic = deListado({
  id: 'sic',
  nombre: 'Superintendencia de Industria y Comercio',
  cobertura: 'protección al consumidor, competencia, propiedad industrial y protección de datos personales; tipos: Resolución, Circular, Ley, Decreto.',
  advertencia: 'Cubre el repositorio de normatividad de la SIC (leyes, decretos, resoluciones, circulares y doctrina que el propio portal indexa allí), pero NO la Circular Única completa como texto navegable —solo sus títulos y anexos sueltos, si el portal los indexa como filas—, ni conceptos/doctrina fuera de ese repositorio, ni el estado de trámites de protección al consumidor o de investigaciones de competencia. Los documentos son PDF o XLSX: no hay texto para buscar dentro del articulado, solo la descripción que publica el portal. La fecha se extrae de la descripción cuando la trae ("15 de enero de 2026"); si la fila no la trae, queda vacía.',
  portal: SIC,
  paginas: ({ texto, anio }) => [{ url: conTexto(SIC, { combine: texto, field_clasificacion2_target_id: texto ? undefined : '177', field_fecha_publicacion_value: anio, page: '0' }) }],
  extraer(p) {
    const filas = p.raiz.find('.normas--row')
    if (!filas.length && !p.raiz.find('.view-empty').length) throw new CanarioError('no aparecen ni las tarjetas de resultados ni el aviso de vacío de la SIC')
    return actosDe(p, {
      filas,
      base: SIC,
      enlace: 'h2.field__label a',
      repetidos: true,
      leer(fila) {
        const crudoTipo = limpio(fila.find('strong').first())
        const titulo = limpio(fila.find('h2.field__label a').first())
        const epigrafe = limpio(fila.find('p').first()) || titulo
        const excluida = /nombramiento|tablas de retencion/.test(sinTildes(crudoTipo).toLowerCase())
        if (!epigrafe || excluida) return null
        const { numero, anio } = numeroYAnio(titulo)
        const fecha = fechaEscrita(epigrafe)
        // La categoría «Proyectos de…» se conserva: con ella se descartan.
        const identidad = /^proyecto/i.test(crudoTipo) ? { tipo: crudoTipo } : tipoYEmisorSic(crudoTipo, titulo, epigrafe)
        return { ...identidad, numero, anio: anio || fecha.slice(0, 4), fecha, epigrafe }
      },
    })
  },
  descartar: (a) => {
    const plano = sinTildes(`${a.tipo} ${a.epigrafe}`).toLowerCase()
    return /proyectos? de (?:resolucion|circular)|recibir comentarios|consulta publica/.test(plano) || /^proyecto\b/.test(sinTildes(a.epigrafe).toLowerCase()) || /\/proyecto-/i.test(a.url)
  },
  filtrar: (xs, { anio }) => xs.filter((a) => !anio || !a.anio || a.anio === anio),
  total: () => undefined,
  declara: (p) => Number(/Mostrando la p.gina \d+ de (\d+) p.ginas/i.exec(p.html)?.[1]) || undefined,
  nota: ({ declarado: [ultima = '?'], leidos, descartados }, { texto }) =>
    `${descartados ? `Se excluyeron ${descartados} proyecto(s) o consulta(s) pública(s) sin expedir. ` : ''}${leidos - descartados ? '' : 'Las 20 filas de la primera página son actos de personal, proyectos o tablas, que se excluyen: puede haber normas en las siguientes; añade anio u otra palabra. '}Página 1 de ${ultima} (de 20 resultados); el portal no declara un total exacto, solo el número de páginas. ${
      texto
        ? 'La búsqueda por texto abarca todos los tipos de norma del repositorio, pero se excluyeron nombramientos, proyectos de resolución/circular (aún no rigen) y tablas de retención documental.'
        : 'Sin texto de búsqueda solo se listan Resoluciones: sin palabra clave la vista la domina el nombramiento de personal, no la normativa.'
    }`,
  async leer(pedida): Promise<Lectura> {
    const url = exigirOrigen(sic, pedida)
    const pagina = cargar((await pedirOk('La SIC', url)).cuerpo)
    const pdf = pagina.find('.sic--adjuntos a[href*=".pdf"]').attr('href')
    const titulo = limpio(pagina.find('h1').first())
    return pdf ? leerPdf(sic, { titulo, url, urlPdf: new URL(pdf, url).toString() }) : sinAdjunto(pagina, { titulo, url })
  },
})

const SOCIEDADES = 'https://www.supersociedades.gov.co/web/nuestra-entidad/normativa'
const CATEGORIA_RESOLUCIONES = '1256464'
const totalSociedades = (p: Pagina): number | undefined => Number(p.raiz.find(`#cont_${CATEGORIA_RESOLUCIONES}`).attr('val')) || undefined

export const supersociedades = deListado({
  id: 'supersociedades',
  nombre: 'Superintendencia de Sociedades',
  cobertura: 'sociedades comerciales, insolvencia y vigilancia societaria; tipos: Resolución.',
  advertencia: 'Solo cubre resoluciones de la Superintendencia de Sociedades (~480 actos). NO cubre leyes, decretos, la Constitución, circulares (externas ni la Circular Básica Jurídica), el Decreto Único Reglamentario Sectorial, ni actas de conciliación. Los documentos son PDF: no hay texto para buscar dentro del articulado, solo el epígrafe que publica el portal. El estado "Vigente"/"Derogada" es el que declara el propio portal en cada fila, no una verificación de esta extensión.',
  portal: SOCIEDADES,
  paginas: ({ texto }) => [{ url: conTexto(SOCIEDADES, { id: CATEGORIA_RESOLUCIONES, keyword: texto, start: '0', end: '20' }) }],
  extraer(p) {
    if (!p.raiz.find('#searchKeyword').length) throw new CanarioError('la página de normativa de la Supersociedades ya no trae su buscador interno')
    const items = actosDe(p, {
      filas: p.raiz.find('span.titulo-articulo').filter((el) => el.closest('table.wd-100').length > 0),
      base: SOCIEDADES,
      enlace: ($t) => $t.closest('a').attr('href'),
      url: (href) => href,
      repetidos: true,
      leer($t) {
        const $card = $t.closest('table.wd-100')
        const titulo = colapsarEspacios($t.attr('title') ?? $t.text())
        const m = /^(.+?)\s+([\w.-]*\d[\w.-]*)\s+del?\s+.+$/i.exec(titulo)
        const linea = limpio($card.find('.text-info-data[title]').first())
        const expedicion = /Expedici[oó]n\s+([^|]+)/i.exec(linea)?.[1]?.trim() ?? ''
        const publicacion = /Publicaci[oó]n:\s*([^|]+)/i.exec(linea)?.[1]?.trim() ?? ''
        const fecha = [expedicion, publicacion].find((f) => primerAnio(f)) || expedicion || linea
        const vigencia = limpio($card.find('.estado-vigencia').first())
        return { tipo: m?.[1] ?? titulo, numero: m?.[2], anio: primerAnio(fecha) || primerAnio(titulo), fecha, epigrafe: `${vigencia ? `[${vigencia}] ` : ''}${limpio($card.find('p').first()) || titulo}` }
      },
    })
    if (totalSociedades(p) && !items.length) throw new CanarioError('la categoría "Resoluciones" declara resultados en este rango pero no se pudo leer ninguna fila')
    return items
  },
  filtrar: (xs, { anio }) => porAnio(xs, anio),
  declara: totalSociedades,
  total: ({ declarado }) => declarado[0],
  nota: (_r, { anio }) =>
    `Solo cubre la categoría "Resoluciones" del buscador de normativa. NO incluye leyes, decretos ni Constitución (ya están en el Gestor Normativo de Función Pública), ni circulares, ni el Decreto Único Reglamentario Sectorial: para esas, consulta el portal directamente.${anio ? ' El filtro de año se aplicó sobre esta página de resultados, no sobre todo el histórico.' : ''}`,
})
