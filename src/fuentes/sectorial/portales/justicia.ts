import { primerAnio } from '../../../nucleo/fecha.ts'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../../../nucleo/http/index.ts'
import { actosDe, deListado, identificar, limpio, segunTipo, seccionesDelTipo } from '../adaptador.ts'
import { leerPdf } from '../../../nucleo/documento/lectura.ts'

const CNE = 'https://www.cne.gov.co'
const SECCIONES_CNE = [
  { url: `${CNE}/acuerdos-cne`, tipo: 'Acuerdo' },
  { url: `${CNE}/component/phocadownload/category/35-circulares`, tipo: 'Circular' },
  { url: `${CNE}/component/phocadownload/category/8-resoluciones`, tipo: 'Resolución' },
  { url: `${CNE}/decretos`, tipo: 'Decreto' },
] as const

export const cne = deListado({
  id: 'cne',
  nombre: 'Consejo Nacional Electoral (CNE)',
  cobertura: 'Consulta los acuerdos, circulares, resoluciones de orden nacional y decretos publicados en las colecciones PhocaDownload del Consejo Nacional Electoral (CNE) en PDF.',
  limitaciones: 'Las resoluciones CNE recientes de 2024 alojadas en SharePoint externo no se incluyen aquí (solo las colecciones directas del portal). Varios PDF son escaneados y se devuelven como imágenes; no publica estado de vigencia.',
  portal: `${CNE}/la-entidad/normatividad`,
  paginas: ({ tipo }) => seccionesDelTipo(tipo, SECCIONES_CNE),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href*="download="]',
      base: CNE,
      falta: `la página del CNE (${p.url}) ya no contiene enlaces de descarga PhocaDownload`,
      saltar: (texto) => !texto || /^descargar$/i.test(texto),
      leer($a) {
        const { tipo, numero, anio } = identificar(limpio($a))
        return { tipo: p.tipo || tipo, numero, anio, epigrafe: limpio($a) }
      },
    }),
  leer: (url) => leerPdf(cne, { titulo: `Acto del ${cne.nombre}`, url }),
})

const CNDJ = 'https://www.cndj.gov.co'
const PORTAL_CNDJ = `${CNDJ}/web/comision-nacional-de-disciplina-judicial/normatividad`

export const cndj = deListado({
  id: 'cndj',
  nombre: 'Comisión Nacional de Disciplina Judicial (CNDJ)',
  cobertura: 'Consulta los acuerdos reglamentarios de la Comisión Nacional de Disciplina Judicial (y leyes disciplinarias compiladas) en su página oficial de normatividad en PDF.',
  limitaciones: 'Solo indexa la tabla oficial de normatividad en Liferay (~20 actos reglamentarios publicados); las providencias de relatoría están fuera de esta tabla y varios PDF son escaneados (se devuelven como imágenes). No afirma estado de vigencia.',
  portal: PORTAL_CNDJ,
  dominiosDocumento: [CNDJ, 'https://www.ramajudicial.gov.co'],
  // La tabla repite actos con enlaces de dos dominios.
  fusionar: true,
  paginas: () => [{ url: PORTAL_CNDJ }],
  extraer: (p) =>
    actosDe(p, {
      filas: p.raiz.find('tr').has('a[href*="/documents/"]'),
      base: CNDJ,
      falta: `la tabla de normatividad de la CNDJ (${p.url}) ya no contiene filas con enlaces /documents/`,
      enlace: 'a[href*="/documents/"]',
      url: (href) => new URL(href, CNDJ).toString().replace('//uat.cndj.gov.co', '//www.cndj.gov.co'),
      leer(tr) {
        const celda = (i: number): string => limpio(tr.find('td').eq(i))
        const titulo = colapsarEspacios((tr.find('a[href*="/documents/"]').attr('title') ?? '').replace(/^Ver\s+/i, ''))
        const epigrafe = celda(0) || titulo
        if (!epigrafe) return null
        const { tipo = 'Acuerdo', crudo, numero, anio } = identificar(titulo || epigrafe, 'acuerdo|ley')
        const limpioEpigrafe = epigrafe.replace(/^(?:acuerdo|ley)\s+(?:no\.?\s*)?\d+\s+(?:del?\s+\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+|de\s+)?\d{4}\s+(?:acuerdo\s+)?/i, '').trim() || epigrafe
        return { tipo: crudo ? segunTipo(crudo, [['ley', 'Ley']], 'Acuerdo') : tipo, numero: normalizarNumero(numero), anio: anio || primerAnio(celda(1)) || primerAnio(epigrafe), fecha: celda(1), epigrafe: limpioEpigrafe }
      },
    }),
  leer: (url) => leerPdf(cndj, { titulo: `Acto de la ${cndj.nombre}`, url }),
})

const INPEC = 'https://www.inpec.gov.co'
const PORTAL_INPEC = `${INPEC}/web/guest/institucion/normativa/resoluciones`
const PORTLET = 'com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_juxi'
const [ACTOS, DESTACADAS, SALUD, ACUERDOS_INPEC] = [
  { url: `${PORTAL_INPEC}/-/document_library/juxi/view/141619`, tipo: 'Resolución' },
  { url: `${PORTAL_INPEC}?p_p_id=${PORTLET}&_${PORTLET}_delta=60`, tipo: 'Resolución' },
  { url: `${INPEC}/web/guest/normatividad-salud-penitenciaria` },
  { url: `${INPEC}/web/guest/institucion/normativa/acuerdos`, tipo: 'Acuerdo' },
] as const
const TIPOS_INPEC: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:resoluci[oó]n|resol\b|r0+\d)/i, 'Resolución'],
  [/^decreto\b/i, 'Decreto'],
  [/^ley\b/i, 'Ley'],
  [/^acuerdo\b/i, 'Acuerdo'],
  [/^protocolo\b/i, 'Protocolo'],
]

function anioInpec(crudo: string): string {
  const pegado = /\b\d{4}((?:19|20)\d{2})\b/.exec(crudo)?.[1]
  const corto = /\b\d{1,2}(?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)(\d{2})\b/i.exec(crudo)?.[1]
  return pegado ?? (corto ? `20${corto}` : '')
}

export const inpec = deListado({
  id: 'inpec',
  nombre: 'Instituto Nacional Penitenciario y Carcelario (INPEC)',
  cobertura: 'Consulta las resoluciones administrativas y actos de ejecución penitenciaria, el repositorio de salud penitenciaria (leyes, decretos y protocolos) y acuerdos del INPEC en su biblioteca Liferay.',
  limitaciones: 'Cubre únicamente las colecciones públicas activas en el portal Liferay del INPEC (Actos Administrativos, Resoluciones destacadas, Salud Penitenciaria y Acuerdos); varios PDF son escaneados (se entregan como imágenes). No afirma vigencia.',
  portal: PORTAL_INPEC,
  paginas: ({ tipo }) =>
    segunTipo(
      tipo,
      [['acuerdo', [ACUERDOS_INPEC]], ['decreto', [SALUD]], ['ley', [SALUD]], ['resolucion', [ACTOS, DESTACADAS, SALUD]]],
      [ACTOS, DESTACADAS, SALUD, ACUERDOS_INPEC],
    ),
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href*="view_file/"], a[href*="/documents/d/"]',
      base: INPEC,
      falta: p.url === ACUERDOS_INPEC.url ? undefined : `la página del INPEC (${p.url}) ya no contiene enlaces de documentos Liferay`,
      enlace: ($a) => $a.attr('href')?.split('?')[0],
      saltar: (texto) => !texto || /normograma|folleto|logo/i.test(texto),
      leer($a) {
        const crudo = limpio($a)
        const epigrafe = colapsarEspacios(crudo.replace(/_/g, ' '))
        const id = identidadDeTitulo(epigrafe)
        const numero = /^(?:resoluci[oó]n|resol|decreto|ley|acuerdo|r)\s*(?:no\.?\s*)?0*(\d+)\b/i.exec(epigrafe)?.[1] ?? ''
        return { tipo: TIPOS_INPEC.find(([re]) => re.test(epigrafe))?.[1] ?? p.tipo, numero: id?.numero ?? normalizarNumero(numero), anio: id?.anio ?? (primerAnio(epigrafe) || anioInpec(crudo)), epigrafe }
      },
    }),
  async leer(pedida) {
    const url = exigirOrigen(inpec, pedida)
    const titulo = `Acto del ${inpec.nombre}`
    if (/\/documents\//i.test(url)) return leerPdf(inpec, { titulo, url })
    const pagina = cargar((await pedirOk('El portal del INPEC', url)).cuerpo)
    const descarga = pagina.find('a[href*="/documents/"]')
      .filter((a) => /descargar|download=true/i.test(`${a.text()} ${a.attr('href')}`))
      .attr('href')
      ?.trim()
    if (!descarga) throw new CanarioError(`la ficha del INPEC (${url}) ya no incluye enlace /documents/ de descarga`)
    return leerPdf(inpec, { titulo: limpio(pagina.find('h1, h2.header-title, .taglib-header .header-title').first()) || titulo, url, urlPdf: new URL(descarga, url).toString() })
  },
})
