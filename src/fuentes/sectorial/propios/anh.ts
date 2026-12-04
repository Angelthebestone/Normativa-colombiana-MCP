import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { pedir } from '../../../nucleo/http/index.ts'

const BASE = 'https://www.anh.gov.co'
const RUTA = '/es/normatividad2/normatividad/'

export const TIPOS = {
  'Acto Legislativo': '9',
  Acuerdo: '10',
  Circular: '11',
  Decreto: '12',
  Ley: '13',
  Resolución: '14',
} as const
type TipoAnh = keyof typeof TIPOS

type DocumentoAnh = {
  tipo: string
  numero: string
  fecha: string
  epigrafe: string
  categoria: string
  urlPdf: string
  urlFicha: string
}

export const ES_ADMINISTRATIVO = (categoria: string): boolean => /^administrativo$/i.test(sinTildes(categoria).trim())

const esClaveAnh = (clave: string): clave is TipoAnh => Object.hasOwn(TIPOS, clave)

/** La clave de `TIPOS` que corresponde al tipo pedido; sin coincidencia, el portal no filtra. */
export const tipoDe = (tipo: string | undefined): TipoAnh | undefined => {
  if (!tipo?.trim()) return undefined
  return Object.keys(TIPOS).find((clave): clave is TipoAnh => esClaveAnh(clave) && tipoCompatible(tipo, clave))
}

export async function buscar(
  opts: {
    texto?: string | undefined
    tipo?: TipoAnh | undefined
    numero?: string | undefined
    desde?: string | undefined
    hasta?: string | undefined
    pagina?: number | undefined
  },
): Promise<{ pagina: number; items: DocumentoAnh[]; url: string }> {
  const p = new URLSearchParams()
  if (opts.tipo) p.set('type', TIPOS[opts.tipo])
  if (opts.numero) p.set('number', String(opts.numero).replace(/\D/g, ''))
  if (opts.texto?.trim()) p.set('keyword', opts.texto.trim())
  if (opts.desde) p.set('start_date', opts.desde)
  if (opts.hasta) p.set('end_date', opts.hasta)
  const pagina = Math.max(1, Math.trunc(opts.pagina ?? 1))
  p.set('page', String(pagina))

  const url = `${BASE}${RUTA}?${p}`
  const r = await pedir(url, 40_000)
  if (r.status !== 200) throw new Error(`El portal de la ANH respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const filas = $('tbody tr')
  if (!filas.length && !/name="keyword"/.test(r.cuerpo)) {
    throw new CanarioError('la página de normatividad de la ANH ya no trae su formulario de búsqueda')
  }

  const items: DocumentoAnh[] = []
  filas.each((_, tr) => {
    const $tr = $(tr)
    const celdas = $tr.find('td').map((__, td) => colapsarEspacios($(td).text())).get()
    const pdf = $tr.find('a[href$=".pdf"]').first().attr('href') ?? ''
    const ficha = $tr.find('a[title="Detalle"], a[href*="/normatividad2/normatividad/"]').last().attr('href') ?? ''
    // El portal escribe "None" cuando no hay categoría: es ausencia, no un dato.
    const categoria = colapsarEspacios($tr.text().match(/Disponible en:\s*([^]{0,80}?)\s*Acciones/)?.[1] ?? '').replace(/^none$/i, '')
    const epigrafe = colapsarEspacios($tr.find('.block-paragraph').text()) || celdas[4] || ''
    if (!celdas[1] && !epigrafe) return
    items.push({
      tipo: celdas[1] ?? '',
      numero: celdas[2] ?? '',
      fecha: celdas[3] ?? '',
      epigrafe,
      categoria,
      urlPdf: pdf ? new URL(pdf, BASE).toString() : '',
      urlFicha: ficha ? new URL(ficha, BASE).toString() : url,
    })
  })

  return { pagina, items, url }
}
