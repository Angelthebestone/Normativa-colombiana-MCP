/** Adaptador de la Gaceta de la Propiedad Industrial (SIPI — Superintendencia de Industria y Comercio). */
import { exigirAnio, mesDe, primerAnio } from '../../../nucleo/fecha.ts'
import { pedir, type Respuesta } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../adaptador.ts'

const BASE = 'https://sipi.sic.gov.co/sipi'
const PORTAL = `${BASE}/Extra/Default.aspx`
const PREFIJO_XLSX = '\\\\WPFS01\\SwordDocs\\SharedFolder\\Journal\\'

const DOMINIOS: ReadonlyArray<{ readonly codigo: string; readonly nombre: string; readonly re: RegExp }> = [
  { codigo: '2', nombre: 'Patentes / Trazados', re: /patente|modelo|trazado|invencion/ },
  { codigo: '3', nombre: 'Diseños Industriales', re: /diseno|industrial/ },
  { codigo: '1', nombre: 'Signos Distintivos', re: /.*/ },
]

function unirCookies(jar: Map<string, string>, crudo: string): void {
  for (const parte of (crudo || '').split('; ')) {
    const i = parte.indexOf('=')
    if (i > 0) jar.set(parte.slice(0, i), parte.slice(i + 1))
  }
}

function cookieHdr(jar: Map<string, string>): Record<string, string> {
  const c = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
  return c ? { Cookie: c } : {}
}

function camposDeFormulario($: ReturnType<typeof cargar>): URLSearchParams {
  const f = new URLSearchParams()
  $('input[name], select[name]').each((_, el) => {
    const n = $(el).attr('name')
    if (!n || /submit|button|checkbox/i.test($(el).attr('type') ?? '')) return
    f.set(n, el.tagName === 'select' ? '-1' : ($(el).attr('value') ?? ''))
  })
  return f
}

async function abrirBuscadorGaceta(): Promise<{ url: string; html: string; jar: Map<string, string> }> {
  const jar = new Map<string, string>()
  let u = PORTAL
  let r: Respuesta = await pedir(u, 25_000)
  unirCookies(jar, r.cookies)
  for (let i = 0; i < 4 && r.status >= 300 && r.status < 400; i++) {
    u = new URL(r.cabeceras['location'] ?? PORTAL, u).toString()
    r = await pedir(u, 25_000, 'text/html,*/*', cookieHdr(jar))
    unirCookies(jar, r.cookies)
  }
  const $def = cargar(r.cuerpo)
  const formUrl = new URL($def('form').attr('action') ?? u, u).toString()
  const f = camposDeFormulario($def)
  f.set('__EVENTTARGET', 'ctl00$MainContent$lnkRegistryActivitySearch')
  f.set('__EVENTARGUMENT', '')
  let pub = await pedir(
    formUrl,
    25_000,
    'text/html,*/*',
    { ...cookieHdr(jar), 'Content-Type': 'application/x-www-form-urlencoded', Referer: u },
    f.toString(),
  )
  unirCookies(jar, pub.cookies)
  if (pub.status >= 300 && pub.status < 400) {
    u = new URL(pub.cabeceras['location'] ?? u, formUrl).toString()
    pub = await pedir(u, 25_000, 'text/html,*/*', cookieHdr(jar))
    unirCookies(jar, pub.cookies)
  }
  if (pub.status !== 200) throw new Error(`SIPI (SIC) respondió ${pub.status} al abrir la Gaceta.`)
  return { url: u, html: pub.cuerpo, jar }
}

function dominioPara(o: OpcionesSectorial): { codigo: string; nombre: string } {
  const pista = sinTildes(`${o.tipo ?? ''} ${o.texto ?? ''}`).toLowerCase()
  return DOMINIOS.find((d) => d.re.test(pista)) ?? DOMINIOS[2]!
}

function fechaIsoDe(texto: string): string {
  const m = /(\d{1,2})\s+([a-záéíóú]+)\s+(\d{4})/i.exec(texto)
  const mes = m ? mesDe(m[2] ?? '') : undefined
  if (!m || !mes) return primerAnio(texto)
  return `${m[3]}-${String(mes).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
}

function extraerGacetas(html: string, dominio: string): ActoSectorial[] {
  const $ = cargar(html)
  const contador = $('#MainContent_h3NrResults').text().trim()
  if (!contador) {
    throw new CanarioError('SIPI (Gaceta de Propiedad Industrial) ya no devuelve #MainContent_h3NrResults')
  }
  const items: ActoSectorial[] = []
  $('#MainContent_gvDummies tr').each((_, tr) => {
    const celdas = $(tr).find('td')
    if (celdas.length < 3) return
    const numero = colapsarEspacios(celdas.eq(0).text())
    const fechaTxt = colapsarEspacios(celdas.eq(1).text())
    const pPath = $(tr).find('input[ppath], input[pPath]').attr('ppath')?.trim() ?? ''
    if (!numero || !pPath) return
    const fecha = fechaIsoDe(fechaTxt)
    const anio = fecha.slice(0, 4) || primerAnio(fechaTxt)
    const docUrl = `${BASE}/Save.ashx?p=${encodeURIComponent(`${PREFIJO_XLSX}${pPath}`)}&m=0&i=0`
    items.push({
      tipo: 'Gaceta',
      numero,
      anio,
      fecha,
      epigrafe: `Gaceta de la Propiedad Industrial N° ${numero} (${dominio}, ${fechaTxt})`,
      url: docUrl,
    })
  })
  return items
}

export default regulador({
  id: 'sic_gaceta',
  nombre: 'SIC Gaceta de la Propiedad Industrial (SIPI)',
  sector: 'derecho de propiedad industrial: signos distintivos, patentes y diseños industriales',
  portal: PORTAL,
  acceso: 'publico',
  dominiosDocumento: ['https://sipi.sic.gov.co'],
  tiposDocumento: ['Gaceta'],
  areas: ['Derecho de Propiedad Industrial'],
  cobertura:
    'Consulta las ediciones publicadas de la Gaceta de la Propiedad Industrial en SIPI (Signos Distintivos, Patentes/' +
    'Trazados y Diseños Industriales) y lee sus cuadros Excel (.xlsx) mediante descarga oficial Save.ashx.',
  limitaciones:
    'Sin año ni número de gaceta en palabras consulta las ediciones de 2026; cada descarga Excel cubre una edición completa ' +
    'en texto tabular extraído en memoria (las imágenes de signos se omiten). No afirma vigencia ni concesión definitiva.',
  advertencia: 'Ediciones de la Gaceta de Propiedad Industrial en SIPI (.xlsx); no afirma vigencia.',
  canario: 'institucion="sic_gaceta", anio="2025", limite=3',
  async buscar(opts) {
    const { url, html, jar } = await abrirBuscadorGaceta()
    const $pub = cargar(html)
    const formUrl = new URL($pub('form').attr('action') ?? url, url).toString()
    const f = camposDeFormulario($pub)
    const dom = dominioPara(opts)
    f.set('__EVENTTARGET', 'ctl00$MainContent$lnkbtnJournalSearch')
    f.set('__EVENTARGUMENT', '')
    f.set('ctl00$MainContent$ddlDomain', dom.codigo)

    const numTxt = /^\d+$/.test((opts.texto ?? '').trim()) ? (opts.texto ?? '').trim() : ''
    if (numTxt) f.set('ctl00$MainContent$txtJounalNb', numTxt)
    if (opts.anio) {
      exigirAnio(opts.anio)
      f.set('ctl00$MainContent$txtActivityStart', `01/01/${opts.anio}`)
      f.set('ctl00$MainContent$txtActivityEnd', `31/12/${opts.anio}`)
    } else if (!numTxt) {
      f.set('ctl00$MainContent$txtActivityStart', '01/01/2026')
      f.set('ctl00$MainContent$txtActivityEnd', '31/12/2026')
    }

    const r = await pedir(
      formUrl,
      30_000,
      'text/html,*/*',
      { ...cookieHdr(jar), 'Content-Type': 'application/x-www-form-urlencoded', Referer: url },
      f.toString(),
    )
    if (r.status !== 200) throw new Error(`SIPI respondió ${r.status} al buscar la Gaceta.`)

    const items = extraerGacetas(r.cuerpo, dom.nombre)
    const limite = opts.limite ?? 10
    return {
      items: items.slice(0, limite),
      total: items.length,
      url: PORTAL,
      ...(opts.anio || numTxt ? {} : { nota: 'Sin año ni número se consultaron las ediciones de 2026.' }),
    }
  },
})
