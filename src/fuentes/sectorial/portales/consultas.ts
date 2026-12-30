import { primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedirJson, pedirOk } from '../../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../../nucleo/norma/documento.ts'
import { filtrarPorTipo, identidadDeTitulo, normalizarNumero, presentarTipo } from '../../../nucleo/norma/identidad.ts'
import { sinCedulasNiCorreos } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, acto, limpio, fusionar, porAnio, porAnioDesc, segunTipo, tipoAdmitido } from '../adaptador.ts'

const RELATORIA = 'https://relatoria.colombiacompra.gov.co'
const SIN_RESULTADOS_ANCP = /No se encontraron resultados que coincidan/i
const POR_PAGINA_ANCP = 10
// Tope de páginas por sección cuando se filtra por año, que el portal no sabe filtrar.
const PAGINAS_ANCP_POR_ANIO = 5

type SeccionAncp = 'normativa' | 'conceptos'
type PaginaAncp = { readonly actos: ReadonlyArray<ActoSectorial>; readonly paginas: number }

// El extracto del portal nombra a quien pidió el concepto («Actor») y sus radicados: solo se toman estos campos.
const campoAncp = (extracto: string, campo: string): string | undefined => new RegExp(`(?:^|– )${campo}: (.+?)(?= – [A-ZÁÉÍÓÚ][^:–]{2,40}: |$)`).exec(extracto)?.[1]?.trim()

function actoAncp(articulo: Nodo, seccion: SeccionAncp): ActoSectorial {
  const enlace = articulo.find('h2 a').first()
  const [titulo, url] = [limpio(enlace), enlace.attr('href')?.trim()]
  if (!titulo || !url) throw new CanarioError('la Relatoría de ANCP-CCE devolvió un resultado sin título ni enlace')
  const extracto = limpio(articulo.find('.entry-excerpt'))
  const [dia, mes, anio] = campoAncp(extracto, 'Fecha')?.split('/') ?? []
  const concepto = seccion === 'conceptos' ? /^C-(\d+)\s+de\s+(\d{4})/i.exec(titulo) : null
  const id = seccion === 'conceptos' ? { tipo: 'Concepto', numero: concepto?.[1], anio: concepto?.[2] } : identidadDeTitulo(titulo)
  const publicado = campoAncp(extracto, seccion === 'conceptos' ? 'Descriptor' : 'Epígrafe')
  const detalle = publicado === 'N/A' ? undefined : publicado
  return acto({
    tipo: presentarTipo((seccion === 'conceptos' ? 'Concepto' : /^\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)/.exec(titulo)?.[1]) || id?.tipo || 'Norma'),
    numero: id?.numero,
    anio: id?.anio ?? anio,
    fecha: anio && mes && dia ? `${anio}-${mes}-${dia}` : undefined,
    epigrafe: detalle ? `${titulo} — ${detalle}` : titulo,
    url,
  })
}

async function paginaAncp(seccion: SeccionAncp, texto: string, pagina: number): Promise<PaginaAncp> {
  const ruta = pagina > 1 ? `${RELATORIA}/page/${pagina}/` : `${RELATORIA}/`
  const { cuerpo } = await pedirOk(`La Relatoría de ANCP-CCE (${seccion})`, `${ruta}?${new URLSearchParams({ s: texto, post_type: seccion })}`)
  const doc = cargar(cuerpo)
  const actos = doc.find('article').mapa((a) => actoAncp(a, seccion))
  if (!actos.length && !SIN_RESULTADOS_ANCP.test(cuerpo)) throw new CanarioError(`la Relatoría de ANCP-CCE (${seccion}) ya no trae resultados ni el aviso de vacío`)
  return { actos, paginas: Math.max(actos.length ? 1 : 0, ...doc.find('.page-numbers').mapa((p) => Number(limpio(p)) || 0)) }
}

export const ancp = regulador({
  id: 'ancp',
  nombre: 'ANCP - Colombia Compra Eficiente',
  cobertura: 'Consulta la Relatoría pública de ANCP-CCE: normativa compilada de contratación estatal y conceptos jurídicos de Colombia Compra Eficiente, con texto completo legible.',
  limitaciones: 'No incluye datos transaccionales de SECOP I/II/TVEC, laudos ni providencias del Consejo de Estado en esta vía (las providencias del Consejo van en jurisprudencia). El filtro por anio recorta en local sobre las páginas leídas, porque el buscador del portal no filtra por año; no publica estado de vigencia.',
  portal: `${RELATORIA}/normativa/`,
  async buscar({ texto = '', tipo, anio, limite }) {
    const secciones = tipo ? segunTipo<ReadonlyArray<SeccionAncp>>(tipo, [['concepto', ['conceptos']]], ['normativa']) : (['normativa', 'conceptos'] as const)
    const listas: ActoSectorial[][] = []
    let [quedan, leidas] = [0, 0]
    for (const seccion of secciones) {
      const primera = await paginaAncp(seccion, texto, 1)
      const actos = porAnio(primera.actos, anio)
      const cupo = Math.ceil(limite / secciones.length)
      // Con anio se sigue pasando páginas hasta juntar el cupo: el año se filtra antes de recortar.
      const tope = Math.min(primera.paginas, anio ? PAGINAS_ANCP_POR_ANIO : Math.ceil(cupo / POR_PAGINA_ANCP))
      let p = 1
      while (p < tope && (!anio || actos.length < cupo)) actos.push(...porAnio((await paginaAncp(seccion, texto, ++p)).actos, anio))
      listas.push(actos)
      quedan += Math.max(0, primera.paginas - p)
      leidas = Math.max(leidas, p)
    }
    const max = Math.max(0, ...listas.map((l) => l.length))
    const items: ActoSectorial[] = []
    for (let i = 0; i < max; i++) for (const l of listas) if (l[i]) items.push(l[i]!)
    const parcial = anio && items.length < limite
    const nota = !quedan ? undefined : parcial
      ? `Solo se revisaron las primeras ${leidas} página(s) de cada sección y quedan ${quedan}: que un acto de ${anio} no aparezca no prueba que no esté. Afina las palabras.`
      : `El portal tiene ${quedan} página(s) más de resultados: sube limite o afina las palabras.`
    return { items: items.slice(0, limite), nota }
  },
  async leer(pedida) {
    const url = exigirOrigen(ancp, pedida)
    if (!/^\/(normativa|conceptos)\/[^/]+/.test(new URL(url).pathname)) throw new CanarioError(`la URL de ANCP-CCE no tiene forma /normativa/<slug>/ ni /conceptos/<slug>/: ${pedida}`)
    const { cuerpo } = await pedirOk('La Relatoría de ANCP-CCE', url)
    const doc = cargar(cuerpo)
    const contenido = doc.find('.rel-legal-content').first()
    contenido.find('#cce-normativa-nav, .cce-nav-floating, #cce-nav-open-btn').reemplazar()
    const texto = textoDe(contenido)
    if (!texto) throw new CanarioError(`la Relatoría de ANCP-CCE no devolvió contenido legible para ${pedida}`)
    const titulo = limpio(doc.find('title').first()).split(' – ')[0]
    return { titulo: titulo || `Acto de ${ancp.nombre}`, url, texto, ficha: [] }
  },
})

const API_MINCIENCIAS = 'https://buscador.minciencias.gov.co:4000/search/'
const TOPE_MINCIENCIAS = 1000

type HitMinciencias = { readonly _source: Readonly<Record<string, unknown>> }
type RespuestaMinciencias = { readonly result?: { readonly hits?: { readonly total?: { readonly value?: number }; readonly hits?: ReadonlyArray<HitMinciencias> } } }

function actoMinciencias({ _source: fuente }: HitMinciencias): ActoSectorial | null {
  const campo = (nombre: string): string => (typeof fuente?.[nombre] === 'string' ? String(fuente[nombre]).trim() : '')
  if (!campo('url').startsWith('https://')) return null
  const documentacion = campo('documentacion')
  const tipo = campo('tipo_norma') || 'Sin clasificar'
  const sentencia = /sentencia/i.test(tipo) ? /sentencia[-_\s]*(SU|C|T)[-_\s]*0*(\d+)[-_](?:19|20)\d{2}/i.exec(campo('url')) ?? /\b(SU|C|T)[-_\s]?0*(\d{1,4})\b/.exec(documentacion) : null
  const numero = sentencia
    ? `${sentencia[1]!.toUpperCase()}-${sentencia[2]!}`
    : (/\bN(?:[°º]|o\.?)?\s*([\d.]{1,8})\b/i.exec(documentacion) ?? /\b([\d.]{1,8})\s+de\s+(?:19|20)\d{2}\b/.exec(documentacion))?.[1]
  const enArchivo = /(?:ley|decreto|resolucion|circular|acuerdo|acta)_0*(\d+)[-_](?:19|20)\d{2}/i.exec(campo('url'))?.[1]
  return acto({
    tipo,
    numero: numero?.replace(/\./g, '') ?? enArchivo,
    anio: /^\d{4}$/.test(campo('anio')) ? campo('anio') : primerAnio(documentacion),
    epigrafe: textoDeFragmento(campo('tema')) || textoDeFragmento(documentacion) || 'Sin epígrafe',
    url: campo('url'),
  })
}

async function consultarMinciencias(query: string, anio: string | undefined) {
  const consulta = { page: 0, rowsPerPage: TOPE_MINCIENCIAS, query, field: 'all', filter: anio ? { anio: [Number(anio)] } : {} }
  const hits = (await pedirJson<RespuestaMinciencias>(API_MINCIENCIAS, consulta, 60_000)).result?.hits
  const [total, filas] = [hits?.total?.value, hits?.hits]
  if (typeof total !== 'number' || !Array.isArray(filas)) throw new CanarioError('la respuesta del buscador de Minciencias no trae result.hits.total.value ni result.hits.hits')
  return { total, filas }
}

export const minciencias = regulador({
  id: 'minciencias',
  nombre: 'Ministerio de Ciencia, Tecnología e Innovación',
  cobertura: 'ciencia, tecnología e innovación; tipos: Ley, Decreto, Resolución, Circular, Acuerdo, Acta.',
  advertencia: 'Solo cubre lo que el buscador del Ministerio indexa: normas internas y generales de Minciencias y de Colciencias, no todo el sector de ciencia y tecnología. El tipo y el año son los que declara el portal, y medido el 2026-12-04 no siempre coinciden con el documento (un «Decreto 2878 de 2001» venía rotulado «Acta»): el número se extrae de «documentacion» y conviene abrir el PDF antes de citar. Sin texto se consulta «*» y se ordena por año en local, porque el buscador no ordena por fecha. Los documentos son PDF y se leen con norma. El portal solo da el AÑO, no el día ni el mes. No publica vigencia.',
  portal: 'https://buscador.minciencias.gov.co/',
  dominiosDocumento: ['https://minciencias.gov.co'],
  async buscar({ texto, anio, tipo, limite }) {
    const directa = await consultarMinciencias(texto || '*', anio)
    // El índice distingue tildes: «investigacion» da 0 e «investigaci?n», 73 (medido el 2026-12-26).
    const { total, filas } = !directa.total && texto ? await consultarMinciencias(texto.replace(/(?<=\p{L}{2})[aeioun]/giu, '?'), anio) : directa
    const actos = filas.map(actoMinciencias).filter((a) => a !== null)
    const { items, fusionadas } = fusionar(filtrarPorTipo(porAnio(actos, anio), tipo))
    const omitidos = filas.length - actos.length
    const nota = [
      !texto && 'Sin texto se consulta «*» y se ordena por año en local: el buscador no ordena por fecha.',
      tipo && 'El buscador no filtra por tipo de norma: se filtró en local sobre todas las coincidencias.',
      fusionadas && `${fusionadas} duplicado(s) fusionado(s) (el índice repite el mismo documento).`,
      omitidos && `Se omitieron ${omitidos} coincidencia(s) del portal sin enlace https.`,
      total > TOPE_MINCIENCIAS && `El portal declara ${total} coincidencias; solo se leyeron las primeras ${TOPE_MINCIENCIAS}.`,
    ].filter(Boolean).join(' ')
    return { items: (texto ? items : porAnioDesc(items)).slice(0, limite), total: items.length, nota }
  },
})

const SIC = 'https://buscadoractos.sic.gov.co'
const TIPOS_SIC: ReadonlyArray<readonly [string, string]> = [['resolucion', 'RE-RESOLUCION'], ['sentencia', 'SE-SENTENCIA']]
const CAMPO = 'acto.informacion_acto'

type ActoSic = {
  readonly informacion_acto?: ReadonlyArray<{ readonly tipo?: string; readonly numero?: string; readonly fecha?: string; readonly dependencia?: string; readonly numero_radicacion?: string; readonly ano_radicacion?: string }>
  readonly subclases?: ReadonlyArray<{ readonly nombre_clase?: string; readonly nombre?: string }>
  readonly contenido_archivo?: string
}
type DocumentoSic = { readonly _id?: string; readonly found?: boolean; readonly _source?: { readonly acto?: ActoSic } }

const radicacion = (i: { numero_radicacion?: string; ano_radicacion?: string }, rotulo: string): string => (i.ano_radicacion && i.numero_radicacion ? `${rotulo} ${i.ano_radicacion}-${i.numero_radicacion}` : '')

function actoSic({ _id: id, _source: fuente }: DocumentoSic): ActoSectorial | null {
  const info = fuente?.acto?.informacion_acto?.[0]
  if (!id || !info) return null
  const tipo = info.tipo === 'RE-RESOLUCION' ? 'Resolución' : info.tipo === 'SE-SENTENCIA' ? 'Sentencia' : info.tipo || 'Acto'
  const numero = normalizarNumero(info.numero ?? '')
  const sub = fuente?.acto?.subclases?.[0]
  const epigrafe = [info.dependencia, [sub?.nombre_clase, sub?.nombre].filter(Boolean).join(': '), radicacion(info, 'Rad.')].filter(Boolean).join(' — ')
  return acto({ tipo, numero, anio: info.fecha?.slice(0, 4), fecha: info.fecha?.slice(0, 10), epigrafe: colapsarEspacios(epigrafe) || `${tipo} ${numero}`, url: `${SIC}/sic-actos/_doc/${encodeURIComponent(id)}` })
}

export const sicActos = regulador({
  id: 'sic_actos',
  nombre: 'SIC Actos y Sanciones',
  cobertura: 'Consulta las resoluciones administrativas sancionatorias, recursos y sentencias indexados en el Buscador de Actos Administrativos de la SIC (protección de datos personales, consumidor, competencia, cámaras y metrología legal), con texto completo.',
  limitaciones: 'Indexa actos administrativos y sentencias de delegaturas publicados en buscadoractos.sic.gov.co (no reemplaza la Circular Única ni la relatoría judicial dedicada sic_relatoria); las consultas con palabras devuelven las coincidencias más relevantes. Los números de cédula y los correos que no son de entidades públicas se omiten del texto. No afirma firmeza ni vigencia.',
  portal: `${SIC}/#/`,
  async buscar({ texto, tipo, anio, limite }) {
    const clase = tipoAdmitido('SIC Actos', tipo, TIPOS_SIC)
    const must = texto ? [{ multi_match: { query: texto, fields: [`${CAMPO}.numero^3`, `${CAMPO}.dependencia^2`, 'acto.subclases.nombre_clase^2', 'acto.contenido_archivo'] } }] : undefined
    const filter = [clase && { term: { [`${CAMPO}.tipo.keyword`]: clase } }, anio && { range: { [`${CAMPO}.fecha`]: { gte: `${anio}-01-01`, lte: `${anio}-12-31` } } }].filter(Boolean)
    const consulta = {
      size: limite,
      _source: [CAMPO, 'acto.subclases'],
      sort: [...(texto ? ['_score'] : []), { [`${CAMPO}.fecha`]: 'desc' }],
      query: must || filter.length ? { bool: { must, filter: filter.length ? filter : undefined } } : { match_all: {} },
    }
    const { hits } = await pedirJson<{ hits?: { total?: { value?: number }; hits?: DocumentoSic[] } }>(`${SIC}/sic-actos/_search`, consulta, 35_000)
    if (!Array.isArray(hits?.hits)) throw new CanarioError('el buscador de actos de la SIC no devolvió hits.hits como lista')
    const items = hits.hits.map(actoSic).filter((a) => a !== null)
    if (hits.hits.length && !items.length) throw new CanarioError('los resultados de buscadoractos.sic.gov.co ya no traen informacion_acto')
    return { items, total: hits.total?.value }
  },
  async leer(pedida) {
    const url = exigirOrigen(sicActos, pedida)
    const { cuerpo } = await pedirOk('El buscador de actos de la SIC', url, { accept: 'application/json' })
    const { found, _source: fuente } = jsonDe<DocumentoSic>(cuerpo, 'documento de buscadoractos.sic.gov.co')
    const texto = fuente?.acto?.contenido_archivo?.trim()
    if (!found || !texto) throw new CanarioError(`el documento de SIC Actos (${url}) ya no incluye acto.contenido_archivo`)
    const info = fuente?.acto?.informacion_acto?.[0] ?? {}
    return {
      titulo: colapsarEspacios(`${info.tipo === 'SE-SENTENCIA' ? 'Sentencia' : 'Resolución'} ${info.numero ?? ''} ${info.fecha ? `(${info.fecha})` : ''} — ${sicActos.nombre}`),
      url,
      ficha: [info.dependencia && `Dependencia: ${info.dependencia}`, radicacion(info, 'Radicación:'), info.fecha && `Fecha: ${info.fecha}`].filter((l): l is string => Boolean(l)),
      texto: enBloquesDeLineas(sinCedulasNiCorreos(texto).split(/\r?\n/)),
      censurada: true,
    }
  },
})
