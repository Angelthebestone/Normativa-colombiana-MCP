import { fechaDmy, fechaEscrita, primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedir, pedirOk } from '../../../nucleo/http/index.ts'
import { filtrarPorTipo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { advertenciaPortalRoto } from '../../../nucleo/respuesta/dominio.ts'
import { regulador, actosDe, celdasDe, deListado, delAnioPedido, fusionar, indiceAnual, limpio, porAnio, porAnioDesc, porTexto, segunTipo, seccionesDelTipo, type Pedido } from '../adaptador.ts'
import { leerPdf } from '../../../nucleo/documento/lectura.ts'
import { leerUrl } from '../../../nucleo/url.ts'

const DNDA = 'https://www.derechodeautor.gov.co'
const SECCIONES_DNDA = [
  { url: `${DNDA}/es/resoluciones`, tipo: 'Resolución' },
  { url: `${DNDA}/es/circulares-0`, tipo: 'Circular' },
  { url: `${DNDA}/es/normatividad-y-jurisprudencia/directivas/directivas`, tipo: 'Directiva' },
] as const
const NUMERO_DNDA = /(?:No\.?\s*|Resoluci[oó]n\s+|Circular(?:\s+Externa)?\s+(?:No\.?\s*)?|Directiva\s+(?:No\.?\s*)?)(\d[\d-]*)/i

export const dnda = deListado({
  id: 'dnda',
  nombre: 'Dirección Nacional de Derecho de Autor (DNDA)',
  cobertura: 'Consulta las resoluciones (~56 PDF), circulares (~35 PDF) y directivas publicadas en la sede electrónica de la Dirección Nacional de Derecho de Autor (DNDA).',
  limitaciones: 'Busca y filtra por año sobre los títulos y descripciones publicados en esas secciones; no consulta el buscador externo de conceptos web de registroenlinea.gov.co. Varios PDF son escaneados y se devuelven como imágenes; no publica estado de vigencia.',
  portal: `${DNDA}/es/normatividad-y-jurisprudencia`,
  paginas: ({ tipo }) => seccionesDelTipo(tipo, SECCIONES_DNDA),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href$=".pdf"]',
      base: DNDA,
      falta: `la página de la DNDA (${p.url}) ya no contiene enlaces PDF`,
      leer($a, url) {
        const titulo = limpio($a)
        const tr = $a.closest('tr')
        const contexto = tr.length && tr.find('td').length > 1 ? celdasDe(tr).filter(Boolean).join(' — ') : limpio($a.closest('.views-row, li, p, tr'))
        const epigrafe = contexto.length > titulo.length ? contexto : titulo
        return epigrafe ? { tipo: p.tipo, numero: NUMERO_DNDA.exec(titulo)?.[1], anio: primerAnio(titulo) || /\/((?:19|20)\d{2})-\d{2}\//.exec(url)?.[1], epigrafe } : null
      },
    }),
})

const MINCIT = 'https://www.mincit.gov.co'
const RAIZ = `${MINCIT}/normatividad`
const CONJUNTAS = 'circulares-conjuntas'
const SECCIONES = ['decretos', 'leyes', 'resoluciones', 'circulares'] as const
const CABECERAS = ['No', 'Archivo', 'Tamaño', 'Fecha de expedición', 'Fecha de publicación']

type Seccion = { readonly nombre: string; readonly slug: string | undefined; readonly conjuntas: boolean; readonly disponibles: ReadonlyArray<string> }

function seccionesDe(tipo: string | undefined): ReadonlyArray<string> {
  if (!tipo) return SECCIONES
  const una = segunTipo(tipo, [['decreto', 'decretos'], ['ley', 'leyes'], ['resolucion', 'resoluciones'], ['circular', 'circulares']], '')
  if (!una) throw new ArgumentoInvalidoError(`MinCIT no publica el tipo "${tipo}" en esta fuente. Usa uno de: Ley, Decreto, Resolución, Circular.`)
  return [una]
}

const abarca = (slug: string, anio: string): boolean => {
  const [a = '', b = a] = slug.split('-')
  return [a, b].sort()[0]! <= anio && anio <= [a, b].sort()[1]!
}

/** Qué página de años enlaza el índice de la sección para el año pedido, o la más reciente. */
async function leerIndice(nombre: string, anio: string): Promise<Seccion> {
  const url = `${RAIZ}/${nombre}`
  const pagina = cargar((await pedirOk('El portal de MinCIT', url, { plazo: 60_000 })).cuerpo)
  const slugs = new Set(pagina.find('a[href]').mapa((a) => leerUrl(a.attr('href') ?? '', MINCIT)?.pathname.match(new RegExp(`^/normatividad/${nombre}/([^/]+)/*$`))?.[1]))
  const disponibles = [...slugs].filter((s) => /^\d{4}(?:-\d{4})?$/.test(s))
  const reciente = disponibles.find((s) => s.length === 4)
  if (!reciente) throw new CanarioError(`el índice de ${nombre} de MinCIT (${url}) no enlaza ningún año`)
  return { nombre, slug: anio ? disponibles.find((s) => abarca(s, anio)) : reciente, conjuntas: nombre === 'circulares' && slugs.has(CONJUNTAS), disponibles }
}

function identidadMincit(titulo: string, celda: string): { tipo: string; numero: string; anio: string; fecha: string } | null {
  const partes = titulo.split(' ')
  const i = partes.findIndex((p) => /^\d{1,6}(?:-\d{1,6})?[:.,;]?$/.test(p))
  if (i > 0 && !/^del?$/i.test(partes[i - 1]!)) {
    const resto = partes.slice(i + 1).join(' ')
    const anio = /\bde\s+((?:19|20)\d{2})\b/i.exec(resto)?.[1] ?? fechaDmy(celda).slice(0, 4)
    if (anio) return { tipo: partes.slice(0, i).join(' '), numero: normalizarNumero(partes[i]!.replace(/[:.,;]$/, '')), anio, fecha: fechaEscrita(resto.split(/[,.:;]/)[0]!) }
  }
  const m = /^(.+?)\s+del?\s+(\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+((?:19|20)\d{2}))\b/i.exec(titulo)
  return m && { tipo: m[1]!, numero: '', anio: m[3]!, fecha: fechaEscrita(m[2]!) }
}

async function leerPagina(url: string) {
  const pagina = cargar((await pedirOk('El portal de MinCIT', url, { plazo: 60_000 })).cuerpo)
  const tabla = pagina.find('table#Listado')
  if (!tabla.length) throw new CanarioError(`la página de MinCIT (${url}) no trae la tabla #Listado`)
  const th = tabla.find('thead th').mapa(limpio)
  const mal = CABECERAS.flatMap((c, i) => (th[i] === c ? [] : [`${i + 1}: «${th[i] ?? ''}» en vez de «${c}»`]))
  if (mal.length) throw new CanarioError(`la tabla #Listado de MinCIT (${url}) cambió sus columnas (${mal.join(', ')})`)
  const filas = tabla.find('tbody tr')
  const actos = actosDe({ raiz: pagina }, {
    filas,
    base: MINCIT,
    repetidos: true,
    enlace: (tr) => tr.find('a[href]').mapa((a) => a.attr('href') ?? '').find((h) => /\/getattachment\/|\/mincit_files\/|\.pdf(?:$|\?)/i.test(h)),
    leer(tr, destino) {
      const [, titulo = '', , celda = ''] = celdasDe(tr)
      const identidad = titulo && identidadMincit(titulo, celda)
      if (!identidad) return null
      const columna = fechaDmy(celda)
      const aviso = advertenciaPortalRoto(titulo, destino)
      return { ...identidad, fecha: identidad.fecha || (columna.startsWith(identidad.anio) ? columna : ''), epigrafe: aviso ? `${titulo} ⚠ ${aviso}` : titulo }
    },
  })
  return { actos, omitidas: filas.length - actos.length, vacia: !filas.length }
}

function notaDeSeleccion(anio: string, secciones: ReadonlyArray<Seccion>): string {
  if (!anio) {
    const [una] = secciones
    return secciones.length === 1
      ? `Sin anio solo se consultó ${una!.slug}${una!.conjuntas ? ' y las circulares conjuntas' : ''}; indica anio para otros años.`
      : `Sin anio solo se consultó lo más reciente de cada sección (${secciones.map((x) => `${x.nombre} ${x.slug}${x.conjuntas ? ' y conjuntas' : ''}`).join(', ')}); indica anio para otros años.`
  }
  const sin = (conjuntas: boolean): string => secciones.filter((s) => !s.slug && s.conjuntas === conjuntas).map((s) => s.nombre).join(', ')
  return [
    sin(false) && `El índice de ${sin(false)} no enlaza ${anio}; se consultaron las demás secciones.`,
    sin(true) && `El índice de ${sin(true)} no enlaza ${anio}; se consultaron las circulares conjuntas.`,
  ].filter(Boolean).join(' ')
}

/** El PDF al que lleva el enlace de descarga: el portal redirige de /getattachment a /mincit_files. */
async function pdfDe(url: string): Promise<string> {
  let actual = url
  for (let salto = 0; salto < 3; salto++) {
    if (/\.pdf$/i.test(new URL(actual).pathname)) return actual
    const r = await pedir(actual)
    if (r.status === 200 && /pdf/i.test(r.cabeceras['content-type'] ?? '')) return actual
    if (r.status === 200) break
    if (r.status < 300 || r.status >= 400) throw new Error(`El portal de MinCIT respondió ${r.status} al pedir ${actual}.`)
    if (!r.cabeceras['location']) throw new CanarioError(`el enlace de MinCIT (${actual}) redirige sin decir a dónde`)
    actual = exigirOrigen(mincit, new URL(r.cabeceras['location'], actual).toString())
  }
  throw new CanarioError(`el enlace de MinCIT (${url}) no lleva a un PDF`)
}

export const mincit = regulador({
  id: 'mincit',
  nombre: 'Ministerio de Comercio, Industria y Turismo',
  cobertura: 'comercio, industria, turismo y comercio exterior; tipos: Ley, Decreto, Resolución, Circular.',
  advertencia: 'Cubre solo lo que el MinCIT publica en su sección de normatividad: leyes, decretos, resoluciones y circulares, agrupados por año en el índice del portal. No cubre conceptos, doctrina, proyectos de normatividad ni jurisprudencia, ni el Decreto Único Reglamentario del sector (DUR): el DUR se lee con norma, tipo decreto, número 1074, año 2015, sin institución. El listado es lo que el portal publica y no prueba vigencia ni que una norma no exista. El texto se lee del PDF enlazado: cada enlace redirige a /mincit_files, ruta que el robots.txt del portal desaconseja a los rastreadores (medido el 2026-12-06); se pide un solo documento por lectura, a petición y sin recorrer el portal. Si el PDF es un escaneo, se dice y no se inventa su contenido.',
  portal: RAIZ,
  async buscar({ anio = '', tipo, texto, limite }) {
    const secciones = await Promise.all(seccionesDe(tipo).map((s) => leerIndice(s, anio)))
    const rutas = secciones.flatMap((s) => [s.slug, s.conjuntas && CONJUNTAS].filter(Boolean).map((slug) => `${s.nombre}/${slug}`))
    const sinAnio = new ArgumentoInvalidoError(`MinCIT no publica el año ${anio}. Años y rangos disponibles: ${secciones.map((s) => `${s.nombre}: ${s.disponibles.join(', ')}`).join('; ')}.`)
    if (anio && !rutas.length) throw sinAnio
    const leidas = await Promise.all(rutas.map(async (ruta) => ({ ruta, ...(await leerPagina(`${RAIZ}/${ruta}`)) })))
    const actos = leidas.flatMap((l) => l.actos)
    const { items: numerados, fusionadas } = fusionar(actos.filter((a) => a.numero))
    const aguja = texto && /^\d+(?:-\d+)*$/.test(texto) ? normalizarNumero(texto) : texto
    const items = filtrarPorTipo(porAnio(porTexto([...numerados, ...actos.filter((a) => !a.numero)], aguja), anio), tipo)
    if (anio && !items.length && !secciones.some((s) => s.slug)) throw sinAnio
    const omitidas = leidas.reduce((n, l) => n + l.omitidas, 0)
    const vacias = leidas.filter((l) => l.vacia).map((l) => l.ruta)
    const nota = [
      notaDeSeleccion(anio, secciones),
      omitidas && (omitidas === 1 ? 'Se omitió 1 fila del portal sin año o sin enlace de descarga.' : `Se omitieron ${omitidas} filas del portal sin año o sin enlace de descarga.`),
      vacias.length && `El portal no publica filas en ${vacias.join(', ')}.`,
      fusionadas && `${fusionadas} duplicado(s) fusionado(s).`,
    ].filter(Boolean).join(' ')
    return { items: (texto ? items : porAnioDesc(items)).slice(0, limite), total: items.length, nota }
  },
  async leer(pedida) {
    const url = exigirOrigen(mincit, pedida)
    return leerPdf(mincit, { titulo: `Acto del ${mincit.nombre}`, url, urlPdf: await pdfDe(url) })
  },
})

const AUDITORIA = 'https://www.auditoria.gov.co'
const NORMATIVIDAD_AGR = `${AUDITORIA}/web/guest/auditoria/normatividad`
const PORTLET = 'com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_Jjx7nXQXAbGp'
const BUSCADOR_AGR = (texto = ''): string =>
  `${NORMATIVIDAD_AGR}/resoluciones?${new URLSearchParams({
    p_p_id: PORTLET,
    p_p_lifecycle: '0',
    [`_${PORTLET}_mvcRenderCommandName`]: '/document_library/search',
    [`_${PORTLET}_keywords`]: texto,
    [`_${PORTLET}_repositoryId`]: '20123',
    [`_${PORTLET}_searchFolderId`]: '119348',
  })}`
// El portal muestra 10 por página y admite hasta 200 (medido el 2026-12-21: 91 de 91 conceptos de 2021).
const POR_CARPETA = 200
const VISOR_DE_CONCEPTOS = 'com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_h6j3F7UA67se'
const TODOS = `_${VISOR_DE_CONCEPTOS}_deltaEntry=${POR_CARPETA}`
const CARPETAS_DE_CONCEPTOS = `${NORMATIVIDAD_AGR}/conceptos-juridicos?p_p_id=${VISOR_DE_CONCEPTOS}&p_p_lifecycle=0&${TODOS}`

async function carpetaDeConceptos(anio: string | undefined): Promise<Pedido[]> {
  const carpetas = await indiceAnual('la Auditoría General', CARPETAS_DE_CONCEPTOS, 'a[href*="/document_library/"][href*="/view/"]')
  return delAnioPedido('La Auditoría General (conceptos)', carpetas, anio).map((c) => ({ url: `${c.url.split('?')[0]}?${TODOS}`, anio: c.anio }))
}

function datosDeArchivo(nombre: string, carpeta?: string) {
  const concepto = /Concepto\s+(\d+(?:\.\d+)*)[.-](\d{4})/i.exec(nombre)
  const resolucion = /Res(?:oluci[oó]n)?[_\s]+(?:Org[aá]nica|Reglamentaria|Ordinaria)?[_\s]*(\d+)[_\s-]+(\d{4})/i.exec(nombre)
  const circular = /Circular[_\s]+(\d+)[_\s-]+(\d{4})/i.exec(nombre)
  const [tipo, m] = carpeta || /\bconcepto\b/i.test(nombre) ? ['Concepto', concepto] : !resolucion && circular ? ['Circular', circular] : ['Resolución', resolucion]
  return { tipo: tipo as string, numero: (m as RegExpExecArray | null)?.[1], anio: (m as RegExpExecArray | null)?.[2] ?? carpeta ?? primerAnio(nombre), epigrafe: nombre }
}

const enConceptos = (tipo: string | undefined, texto: string | undefined): boolean => (tipo ? segunTipo(tipo, [['concepto', true]], false) : !texto)

export const auditoria = deListado({
  id: 'auditoria',
  nombre: 'Auditoría General de la República',
  cobertura: 'Consulta las resoluciones (orgánicas, reglamentarias y ordinarias), circulares y conceptos jurídicos de la Auditoría General de la República en su biblioteca documental pública (PDF).',
  limitaciones: 'Reemplaza a Contaduría General como candidata inicial de Derecho Fiscal y Presupuestal tras medirse el 2026-12-15 que www.contaduria.gov.co rechaza/corta conexiones TCP consecutivas (3/4 timeouts en curl y fallo en Node). Los conceptos están en una carpeta por año: hay que indicar anio, y sin él se responde qué años publica; sin palabras y con tipo consulta el buscador de Document Library de resoluciones sin filtro de texto (primera página); con palabras usa ese buscador sobre resoluciones, y los conceptos con palabras se filtran localmente. No publica estado de vigencia.',
  portal: `${NORMATIVIDAD_AGR}/resoluciones`,
  paginas: ({ texto, tipo, anio }) => (enConceptos(tipo, texto) ? carpetaDeConceptos(anio) : [{ url: BUSCADOR_AGR(texto) }]),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href*="/documents/"]',
      base: AUDITORIA,
      falta: p.raiz.find('.alert-info, .taglib-empty-result-message, .empty-result-message').length ? undefined : `la página de Auditoría General (${p.url}) no trae ni documentos ni aviso de vacío`,
      enlace: ($a) => $a.attr('href')?.match(/^(?!.*(?:Politica-editorial|Normograma\+Auditoria)).*\.pdf(?:[/?].*)?$/i)?.[0],
      leer($a, url) {
        const archivo = url.split('?')[0]!.split('/').find((x) => /\.pdf$/i.test(x)) ?? ''
        const nombre = colapsarEspacios(decodeURIComponent(archivo.replace(/\+/g, ' ')) || $a.text()).replace(/\.pdf$/i, '')
        return nombre ? datosDeArchivo(nombre, p.anio) : null
      },
    }),
  filtrar: (xs, { texto, numero, tipo, anio }) =>
    enConceptos(tipo, texto) && numero ? xs.filter((a) => normalizarNumero(a.numero) === normalizarNumero(numero)) : enConceptos(tipo, texto) ? porTexto(xs, texto, (a) => `${a.tipo} ${a.numero} ${a.anio} ${a.epigrafe}`) : porAnio(filtrarPorTipo(xs, tipo), anio),
  enOrdenDelPortal: true,
})
