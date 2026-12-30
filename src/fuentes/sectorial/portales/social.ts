import type { Nodo } from '../../../nucleo/html/index.ts'
import { fechaDmy, primerAnio } from '../../../nucleo/fecha.ts'
import { pedirBytes, exigirOrigen, pedirOk } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { advertenciaPortalRoto } from '../../../nucleo/respuesta/dominio.ts'
import { leerActo, leerPdf, textoDeWord } from '../../../nucleo/documento/lectura.ts'
import { actosDe, conTexto, deListado, delAnioPedido, identificar, indiceAnual, limpio, porAnio, porTexto, segunTipo, type Pagina } from '../adaptador.ts'

const MINTRABAJO = 'https://www.mintrabajo.gov.co'
const rutaSuinDe = (url: string): string | undefined => {
  try {
    const u = new URL(url)
    return /(?:^|\.)suin-juriscol\.gov\.co$/i.test(u.hostname) ? (u.searchParams.get('ruta') ?? undefined) : undefined
  } catch {
    return undefined
  }
}
const filasMintrabajo = (p: Pagina): Nodo =>
  p.raiz.find('table tbody tr').filter((tr) => tr.find('td').length >= 5 && /norma|circular|decreto|resoluci[oó]n|ley/i.test(limpio(tr)))

const TIPO_SINGULAR: Readonly<Record<string, string>> = { leyes: 'Ley', decretos: 'Decreto', resoluciones: 'Resolución', circulares: 'Circular' }
export const mintrabajo = deListado({
  id: 'mintrabajo',
  nombre: 'Ministerio del Trabajo',
  cobertura: 'trabajo, empleo y seguridad social; tipos: Ley, Decreto, Resolución, Circular.',
  advertencia: 'Cubre solo lo que el Mintrabajo publica en su marco legal (leyes, decretos, resoluciones y circulares del Ministerio). No cubre conceptos, doctrina, ni la normativa de otras entidades. El enlace de cada fila es un PDF, que se lee con norma, o un acortador externo, que no. El número sale de la celda «Norma» del portal y a veces el propio portal lo escribe mal: la fila "Ley 2021 de 2021" enlaza el PDF de la Ley 2101 de 2021. Antes de citar un número, ábrelo.',
  portal: `${MINTRABAJO}/web/guest/normatividad`,
  paginas: () => [
    {
      url: `${MINTRABAJO}/web/guest/marco-legal`,
      plazo: 90_000,
      rechazo: (status) => (status === 302 ? new CanarioError('la página de normatividad del Mintrabajo redirige (302) a otra ruta') : undefined),
    },
  ],
  extraer: (p) =>
    actosDe(p, {
      filas: filasMintrabajo(p),
      base: MINTRABAJO,
      falta: 'no se encontró ninguna fila de norma en el marco legal',
      enlace: 'a[href]',
      repetidos: true,
      leer(tr, url) {
        const conRotulo = tr.find('td[data-label]')
        const [tipo, norma, epigrafe, fecha] = [0, 1, 2, 3].map((i) => limpio((conRotulo.eq(i).length ? conRotulo : tr.find('td')).eq(i))) as [string, string, string, string]
        if (!tipo || !norma) return null
        const numero = /(?<!\bde\s)\b(\d{1,6})\b/i.exec(norma)?.[1] ?? ''
        const suelto = primerAnio(norma)
        const anio = /\bde\s+((?:19|20)\d{2})\b/i.exec(norma)?.[1] ?? (suelto && suelto !== numero ? suelto : primerAnio(fecha))
        const aviso = advertenciaPortalRoto(`${tipo} ${norma}`, url)
        const rutaSuin = rutaSuinDe(url)
        const notaSuin = rutaSuin ? `Enlace externo en SUIN-Juriscol: léelo con ref="suin:${rutaSuin}".` : ''
        // Delante: la lista recorta el epígrafe y al final el aviso no se veía.
        const prefijo = [aviso, notaSuin].filter(Boolean).join(' ')
        return { tipo: TIPO_SINGULAR[tipo.toLowerCase()] ?? tipo, numero, anio, fecha, epigrafe: prefijo ? `⚠ ${prefijo} ${epigrafe}` : epigrafe }
      },
    }),
  fusionar: true,
  declara: (p) => filasMintrabajo(p).length,
  nota({ declarado: [filas = 0], leidos, fusionadas }) {
    const omitidas = filas - leidos
    return [
      omitidas && `Se omitieron ${omitidas} filas del portal sin enlace de descarga.`,
      fusionadas && `${fusionadas} duplicado(s) fusionado(s) (la misma norma listada dos veces).`,
    ].filter(Boolean).join(' ')
  },
  leer(pedida) {
    const rutaSuin = rutaSuinDe(pedida)
    if (rutaSuin) {
      throw new ArgumentoInvalidoError(
        `Este acto del marco legal de Mintrabajo está alojado en SUIN-Juriscol, no en mintrabajo.gov.co. Léelo con norma ref="suin:${rutaSuin}" o por tipo, número y año sin institución.`,
      )
    }
    return leerActo(mintrabajo, pedida)
  },
})

const DEPORTE = 'https://www.mindeporte.gov.co'
const RES_DEPORTE = `${DEPORTE}/transparencia-y-acceso-a-informacion-publica/2-normativa/2-1-normatividad/normatividad-general-y-reglamentaria/resoluciones`
const CIRC_DEPORTE = `${DEPORTE}/mindeporte/quienes-somos/dependencias/direccion-inspeccion-vigilancia-y-control/grupo-interno-de-trabajo-deporte-profesional`
const RESOLUCIONES_DEPORTE = { url: RES_DEPORTE, enlaces: 'a[href*="/resoluciones/"]', tipo: 'Resolución' }
const CIRCULARES_DEPORTE = { url: CIRC_DEPORTE, enlaces: 'a[href*="/documentos-y-circulares-"]', tipo: 'Circular' }

export const mindeporte = deListado({
  id: 'mindeporte',
  nombre: 'Ministerio del Deporte (MinDeporte)',
  cobertura: 'Consulta las resoluciones generales (por año) y circulares de deporte profesional publicadas por el Ministerio del Deporte en PDF en /files/.',
  limitaciones: 'El portal separa sus actos por año: hay que indicar anio, y sin él se responde qué años publica. Los actos escaneados se devuelven como imágenes; no afirma estado de vigencia.',
  portal: RES_DEPORTE,
  async paginas({ anio, tipo }) {
    const indices = segunTipo(tipo, [['circular', [CIRCULARES_DEPORTE]], ['resolucion', [RESOLUCIONES_DEPORTE]]], [RESOLUCIONES_DEPORTE, CIRCULARES_DEPORTE])
    const publicadas = await Promise.all(indices.map(async (i) => (await indiceAnual('MinDeporte', i.url, i.enlaces)).map((p) => ({ ...p, tipo: i.tipo }))))
    return delAnioPedido('MinDeporte', publicadas.flat(), anio).map(({ url, tipo: clase }) => ({ url, tipo: clase }))
  },
  extraer: (p) =>
    actosDe(p, {
      filas: 'a[href*="/files/"][href$=".pdf"], a[href*="/files/"][href*=".pdf?"]',
      base: DEPORTE,
      falta: `la página de MinDeporte (${p.url}) ya no contiene enlaces PDF en /files/`,
      leer($a) {
        const parrafos = $a.closest('ul').prev('a').find('p')
        const [nombre, descripcion, fecha] = [0, 1, 2].map((i) => limpio(parrafos.eq(i))) as [string, string, string]
        const tarjeta = [nombre, descripcion].filter(Boolean).join(' — ')
        const epigrafe = tarjeta || limpio($a).replace(/^[-•\s]+/, '')
        if (!epigrafe) return null
        const titulo = (tarjeta && nombre) || epigrafe
        const { tipo, crudo, numero, anio } = identificar(titulo, 'resoluci[oó]n|circular(?:\\s+externa)?|decreto')
        const rotulo = p.tipo || tipo || 'Resolución'
        return { tipo: segunTipo(crudo ?? p.tipo, [['circular', 'Circular']], rotulo), numero: normalizarNumero(numero), anio: anio || primerAnio(epigrafe) || primerAnio(p.url), fecha: tarjeta && fecha, epigrafe }
      },
    }),
})

const ICBF = 'https://www.icbf.gov.co'
const INTERNA = `${ICBF}/normograma/normativa-interna`
const CONCEPTOS = `${ICBF}/concepto`

export const icbf = deListado({
  id: 'icbf',
  nombre: 'Instituto Colombiano de Bienestar Familiar (ICBF)',
  cobertura: 'Consulta el Normograma interno (resoluciones, circulares y acuerdos) y el repositorio de conceptos jurídicos (doctrina) del ICBF con texto extraído de sus archivos Word o PDF.',
  limitaciones: 'Consulta la primera página de resultados por sección (hasta 100 filas); no indexa normativa externa (leyes y decretos están en Gestor/SUIN). El estado de vigencia solo se traslada si figura en la ficha del acto.',
  portal: `${ICBF}/tejido-juridico`,
  paginas: ({ texto, numero, anio, tipo }) =>
    (tipo ? segunTipo(tipo, [['concepto', [CONCEPTOS]]], [INTERNA]) : [INTERNA, CONCEPTOS]).map((base) => ({ url: conTexto(base, { field_numero_value: numero, field_epigrafe_value: numero ? undefined : texto, field_anio_value: anio }) })),
  extraer(p) {
    if (!p.raiz.find('form[id^="views-exposed-form-normograma"]').length) throw new CanarioError(`el normograma del ICBF (${p.url}) ya no trae el formulario de búsqueda`)
    return actosDe(p, {
      filas: 'table tbody tr',
      base: ICBF,
      enlace: (tr) => tr.find('td').eq(4).find('a[href]').attr('href'),
      repetidos: true,
      leer(tr) {
        const [tipo, numero, anio, resumen] = [0, 1, 2, 3].map((i) => limpio(tr.find('td').eq(i))) as [string, string, string, string]
        return tipo ? { tipo, numero, anio, epigrafe: resumen || `${tipo} ${numero} de ${anio}` } : null
      },
    })
  },
  filtrar: (xs) => xs,
  enOrdenDelPortal: true,
  async leer(pedida) {
    const url = exigirOrigen(icbf, pedida)
    const generico = `Acto del ${icbf.nombre}`
    const esWord = (u: string): boolean => /\.docx?$/i.test(new URL(u).pathname)
    const esPdf = (u: string): boolean => /\.pdf$/i.test(new URL(u).pathname)
    if (esPdf(url)) return leerPdf(icbf, { titulo: generico, url })
    if (esWord(url)) {
      const texto = await textoDeWord(icbf, url)
      return { titulo: generico, url, ficha: [], texto: texto ?? '', sinTexto: texto ? undefined : 'El archivo Word no contiene texto extraíble.' }
    }
    const pagina = cargar((await pedirOk('El portal del ICBF', url)).cuerpo)
    const titulo = limpio(pagina.find('h1').first()) || generico
    const enlace = pagina.find('main a[href*="/sites/default/files/"], main a[href$=".docx"], main a[href$=".pdf"]').attr('href')?.trim()
    if (!enlace) {
      const texto = textoDe(pagina.find('main'))
      if (!texto) throw new CanarioError(`la ficha del ICBF (${url}) ya no trae enlace de descarga ni texto`)
      return { titulo, url, ficha: [], texto }
    }
    const archivo = exigirOrigen(icbf, new URL(enlace, url).toString())
    if (esPdf(archivo)) return leerPdf(icbf, { titulo, url, urlPdf: archivo })
    if (!esWord(archivo)) throw new CanarioError(`formato de archivo inesperado en ICBF: ${archivo}`)
    const texto = await textoDeWord(icbf, archivo)
    return { titulo, url, original: async () => (await pedirBytes(archivo)).datos, ficha: [`Archivo: ${archivo}`], texto: texto ?? '', sinTexto: texto ? undefined : `Archivo Word sin texto legible en ${archivo}.` }
  },
})

const VICTIMAS = 'https://www.unidadvictimas.gov.co'

export const unidadvictimas = deListado({
  id: 'unidadvictimas',
  nombre: 'Unidad para las Víctimas',
  cobertura: 'víctimas, reparación integral y atención humanitaria; tipos: Informes, Planeación, Presupuesto, Documento (excluye tutelas).',
  advertencia: 'Cubre la biblioteca de documentos de la Unidad para las Víctimas (informes, planeación, presupuesto y otros documentos institucionales). Excluye tutelas para no exponer nombres de accionantes particulares. No es normativa en sentido estricto: son documentos de gestión, no actos con fuerza normativa, y no se publica vigencia. El enlace de cada resultado lleva a la página del documento, donde está el archivo (PDF la mayoría); este adaptador no lee el texto del archivo. La búsqueda por texto filtra sobre el título y la categoría del documento.',
  portal: `${VICTIMAS}/documentos_bibliotec/`,
  paginas: () => [{ url: `${VICTIMAS}/documentos_bibliotec/`, plazo: 60_000 }],
  extraer: (p) =>
    actosDe(p, {
      filas: '.e-loop-item',
      base: VICTIMAS,
      falta: 'no se encontró el listado de documentos (e-loop-item)',
      ninguna: 'el listado no trajo ninguna fila con enlace',
      enlace: 'a[href*="/documentos_bibliotec/"]',
      repetidos: true,
      leer(fila) {
        const epigrafe = limpio(fila.find('h2.elementor-heading-title').first()) || limpio(fila.find('h1').first())
        const fecha = limpio(fila.find('time').first())
        if (!epigrafe) return null
        return {
          tipo: limpio(fila.find('p.elementor-heading-title').first()) || 'Documento',
          numero: /(?:resoluci[oó]n|decreto|ley|circular)\s*(?:n[°o]?\.?|no\.?)?\s*([\d]{2,8})/i.exec(epigrafe)?.[1],
          anio: primerAnio(fecha),
          fecha,
          epigrafe,
        }
      },
    }),
  descartar: (a) => /\btutelas?\b/i.test(a.tipo) || /\baccionante\s*:/i.test(a.epigrafe),
  filtrar: (xs, { texto }) => porTexto(xs, texto, (a) => `${a.tipo} ${a.anio} ${a.fecha} ${a.epigrafe}`),
  nota: ({ total, descartados }, { limite }) =>
    [
      descartados && `Se excluyeron ${descartados} tutela(s) para no mostrar nombres de accionantes.`,
      total > limite && `Coinciden ${total}; se muestran ${limite}. Afina las palabras, el tipo o el año para llegar al resto.`,
    ].filter(Boolean).join(' ') || undefined,
  async leer(pedida) {
    const url = exigirOrigen(unidadvictimas, pedida)
    const pagina = cargar((await pedirOk(`El portal de ${unidadvictimas.nombre}`, url)).cuerpo)
    const titulo = limpio(pagina.find('h1').first()) || `Documento de ${unidadvictimas.nombre}`
    const resumen = textoDe(pagina.find('.elementor-widget-theme-post-content').first())
    const ficha = pagina.find('[data-elementor-type="single-post"]')
    const hrefPdf = ficha.find('a[href*="/wp-content/uploads/"][href$=".pdf"], a[href$=".pdf"], a[href*=".pdf?"]').attr('href')?.trim()
    const pdf = hrefPdf ? new URL(hrefPdf, url).toString() : ''
    if (!resumen && !pdf) throw new CanarioError(`la ficha de la Unidad para las Víctimas (${url}) ya no trae resumen ni enlace PDF`)
    const texto = resumen || titulo
    return {
      titulo,
      url,
      ficha: pdf ? [`PDF: ${pdf}`] : [],
      urlPdf: pdf || undefined,
      texto: pdf ? `${texto}\n\nEste adaptador entrega la ficha y el enlace del archivo; abre el PDF para leer el documento completo: ${pdf}` : texto,
    }
  },
})

const VIVIENDA = 'https://www.minvivienda.gov.co'
const TIPOS_VIVIENDA = ['Ley', 'Decreto', 'Resolución', 'Circular', 'CONPES', 'Auto', 'Acuerdo'] as const

export const minvivienda = deListado({
  id: 'minvivienda',
  nombre: 'Ministerio de Vivienda, Ciudad y Territorio',
  cobertura: 'Consulta el repositorio público de normativa del Ministerio de Vivienda, Ciudad y Territorio (leyes, decretos, resoluciones, circulares de Fonvivienda y MinVivienda, CONPES, autos y acuerdos).',
  limitaciones: 'Cada consulta lee la página de resultados del portal (20 filas) y filtra el año en local sobre esa página; cuando la fila enlaza PDF en /sites/default/files/ extrae el texto del PDF (o entrega imágenes si es escaneo) y en otro caso lee la ficha HTML. No publica estado de vigencia.',
  portal: `${VIVIENDA}/normativa`,
  paginas: ({ texto, tipo }) => [{ url: conTexto(`${VIVIENDA}/normativa`, { search_api_fulltext: texto, tipo: TIPOS_VIVIENDA.find((t) => paraComparar(t) === paraComparar(tipo ?? '')) }) }],
  extraer(p) {
    if (!p.raiz.find('#views-exposed-form-normativa-block-1, form[action^="/normativa"]').length) throw new CanarioError('la página de normativa de MinVivienda ya no trae su formulario de búsqueda')
    return actosDe(p, {
      filas: '.views-row',
      base: VIVIENDA,
      enlace: (f) => f.find('a[href$=".pdf"], a[href*="/sites/default/files/"]').attr('href') ?? f.find('.listing-title a').attr('href'),
      repetidos: true,
      leer(f) {
        const titulo = limpio(f.find('.listing-title'))
        if (!titulo) return null
        const m = /^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s+(\d[\w]*)\s*(?:-|de)\s*(\d{4})/i.exec(titulo)
        const fecha = fechaDmy(limpio(f.find('.views-field-field-legal-regulation-date .field-content')))
        const dependencia = limpio(f.find('.views-field-field-topic'))
        return { tipo: m?.[1], numero: m?.[2], anio: m?.[3] ?? fecha.slice(0, 4), fecha, epigrafe: `${limpio(f.find('.views-field-field-summary')) || titulo}${dependencia ? ` [${dependencia}]` : ''}` }
      },
    })
  },
  filtrar: (xs, { anio }) => porAnio(xs, anio),
})

const SNR = 'https://www.supernotariado.gov.co/transparencia'
const [INSTRUCCIONES, CIRCULARES_SNR, DECRETOS_SNR] = [
  { url: `${SNR}/normatividad/instrucciones/`, tipo: 'Instrucción Administrativa' },
  { url: `${SNR}/normatividad/circulares/`, tipo: 'Circular' },
  { url: `${SNR}/normatividad/decretos/`, tipo: 'Decreto' },
] as const

export const snr = deListado({
  id: 'snr',
  nombre: 'Superintendencia de Notariado y Registro',
  cobertura: 'Consulta instrucciones administrativas, circulares y decretos publicados en la sección de normatividad vigente de la Superintendencia de Notariado y Registro (PDF alojados en servicios.supernotariado.gov.co).',
  limitaciones: 'La sección de resoluciones del portal no expone enlaces PDF en HTML estático, por lo que esta fuente consulta instrucciones administrativas, circulares y decretos (hasta 20 resultados de la primera página por sección). El filtro de año se aplica sobre los resultados devueltos; no publica estado de vigencia.',
  portal: `${SNR}/normatividad-vigente/`,
  dominiosDocumento: ['https://servicios.supernotariado.gov.co'],
  paginas: ({ texto, tipo }) =>
    segunTipo(tipo, [['instruccion', [INSTRUCCIONES]], ['circular', [CIRCULARES_SNR]], ['decreto', [DECRETOS_SNR]]], [INSTRUCCIONES, CIRCULARES_SNR, DECRETOS_SNR]).map((s) =>
      texto ? { ...s, cabeceras: { 'Content-Type': 'application/x-www-form-urlencoded' }, cuerpo: `r=${encodeURIComponent(texto)}` } : s,
    ),
  extraer(p) {
    if (!p.raiz.find('form.inbus').length) throw new CanarioError(`la sección ${p.url} de SNR ya no trae el formulario de búsqueda form.inbus`)
    return actosDe(p, {
      filas: '.contenido_download a[href*="servicios.supernotariado.gov.co/files/"]',
      base: 'https://servicios.supernotariado.gov.co',
      repetidos: true,
      leer($a) {
        const epigrafe = limpio($a)
        if (!epigrafe) return null
        const codigo = /\b(IA|CIR)-(\d{4})-0*(\d+)-\d+/i.exec(epigrafe)
        if (codigo) return { tipo: /^ia/i.test(codigo[1]!) ? INSTRUCCIONES.tipo : 'Circular', numero: codigo[3], anio: codigo[2], epigrafe }
        const id = identidadDeTitulo(epigrafe)
        return id ? { ...id, epigrafe } : { tipo: p.tipo, anio: primerAnio(epigrafe), epigrafe }
      },
    })
  },
  filtrar: (xs, { anio }) => porAnio(xs, anio),
  enOrdenDelPortal: true,
})
