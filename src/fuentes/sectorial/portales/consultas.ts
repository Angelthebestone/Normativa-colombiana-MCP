import { primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedirJson, pedirOk } from '../../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../../nucleo/norma/documento.ts'
import { filtrarPorTipo, identidadDeTitulo, normalizarNumero, presentarTipo } from '../../../nucleo/norma/identidad.ts'
import { sinCedulasNiCorreos } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe, listaJson } from '../../../nucleo/parse/json.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { acto, conTexto, fusionar, porAnio, porAnioDesc, segunTipo, tipoAdmitido } from '../listado.ts'

const RELATORIA = 'https://relatoria.colombiacompra.gov.co'
const API_ANCP = `${RELATORIA}/wp-json/wp/v2`

type EntradaWp = { readonly date?: string; readonly link?: string; readonly title?: { readonly rendered?: string }; readonly content?: { readonly rendered?: string } }

function actoAncp(e: EntradaWp, esConcepto: boolean): ActoSectorial {
  const titulo = textoDeFragmento(e.title?.rendered ?? '')
  const url = e.link?.trim()
  if (!titulo || !url) throw new CanarioError('la API de Relatoría ANCP-CCE devolvió un elemento sin título ni enlace')
  const cuerpo = textoDeFragmento(e.content?.rendered ?? '')
  const concepto = esConcepto ? /^C-(\d+)\s+de\s+(\d{4})/i.exec(titulo) : null
  const id = esConcepto ? { tipo: 'Concepto', numero: concepto?.[1], anio: concepto?.[2] } : identidadDeTitulo(titulo)
  const rotulo = esConcepto ? 'Concepto' : /^\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)/.exec(titulo)?.[1]
  return acto({
    tipo: presentarTipo(rotulo || id?.tipo || 'Norma'),
    numero: id?.numero,
    anio: id?.anio ?? e.date?.slice(0, 4),
    fecha: e.date?.slice(0, 10),
    epigrafe: `${titulo}${cuerpo ? ` — ${cuerpo.slice(0, 260)}` : ''}`,
    url,
  })
}

export const ancp = regulador({
  id: 'ancp',
  nombre: 'ANCP - Colombia Compra Eficiente',
  cobertura: 'Consulta la Relatoría pública de ANCP-CCE: normativa compilada de contratación estatal (~250 actos) y conceptos jurídicos de Colombia Compra Eficiente (~7.986 conceptos) con texto completo legible.',
  limitaciones: 'No incluye datos transaccionales de SECOP I/II/TVEC, laudos ni providencias del Consejo de Estado en esta vía (las providencias del Consejo van en jurisprudencia). El filtro por anio recorta en local sobre la página devuelta porque WordPress indexa por fecha de publicación en el portal y no por año del acto; no publica estado de vigencia.',
  portal: `${RELATORIA}/normativa/`,
  async buscar({ texto, tipo, anio, limite }) {
    const secciones = tipo ? segunTipo(tipo, [['concepto', ['conceptos']]], ['normativa']) : ['normativa', 'conceptos']
    const items: ActoSectorial[] = []
    let total = 0
    for (const seccion of secciones) {
      const faltan = limite - items.length
      if (faltan <= 0) break
      const r = await pedirOk(`La Relatoría de ANCP-CCE (${seccion})`, conTexto(`${API_ANCP}/${seccion}`, { per_page: String(Math.min(anio ? limite : faltan, 20)), _fields: 'date,link,title,content', search: texto }))
      const declarados = r.cabeceras['x-wp-total'] ?? ''
      if (!/^\d+$/.test(declarados)) throw new CanarioError(`la Relatoría de ANCP-CCE (${seccion}) no devolvió la cabecera x-wp-total esperada`)
      const actos = porAnio(listaJson<EntradaWp>(r.cuerpo, `la API de Relatoría ANCP-CCE (${seccion})`).map((e) => actoAncp(e, seccion === 'conceptos')), anio)
      items.push(...actos)
      total += anio ? actos.length : Number(declarados)
    }
    return { items: items.slice(0, limite), total }
  },
  async leer(pedida) {
    const url = exigirOrigen(ancp, pedida)
    const [, tipo, slug] = /^\/(normativa|conceptos)\/([^/]+)/.exec(new URL(url).pathname) ?? []
    if (!slug) throw new CanarioError(`la URL de ANCP-CCE no tiene forma /normativa/<slug>/ ni /conceptos/<slug>/: ${pedida}`)
    const { cuerpo } = await pedirOk('La Relatoría de ANCP-CCE', `${API_ANCP}/${tipo}?slug=${encodeURIComponent(slug)}&_fields=date,link,title,content`)
    const e = listaJson<EntradaWp>(cuerpo, 'la lectura de Relatoría ANCP-CCE')[0]
    const texto = textoDe(cargar(e?.content?.rendered ?? ''))
    if (!e || !texto) throw new CanarioError(`la Relatoría de ANCP-CCE no devolvió contenido legible para ${pedida}`)
    return {
      titulo: cargar(e.title?.rendered ?? '').text().trim() || `Acto de ${ancp.nombre}`,
      url: e.link?.trim() || url,
      texto,
      ficha: e.date ? [`Fecha de publicación en relatoría: ${e.date.slice(0, 10)}`] : [],
    }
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
  const numero = (/\bN(?:[°º]|o\.?)?\s*([\d.]{1,8})\b/i.exec(documentacion) ?? /\b([\d.]{1,8})\s+de\s+(?:19|20)\d{2}\b/.exec(documentacion))?.[1]
  const enArchivo = /(?:ley|decreto|resolucion|circular|acuerdo|acta)_0*(\d+)[-_](?:19|20)\d{2}/i.exec(campo('url'))?.[1]
  return acto({
    tipo: campo('tipo_norma') || 'Sin clasificar',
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
    }
  },
})
