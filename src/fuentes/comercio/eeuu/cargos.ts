import { exigirOrigen, pedir, pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { z } from 'zod'
import type { Linea } from '../tipos.ts'

const GOVINFO = { nombre: 'govinfo', dominios: ['https://www.govinfo.gov'] }
const FR = 'https://www.federalregister.gov/api/v1/documents.json?conditions[term]=%22Customs%20User%20Fees%20To%20Be%20Adjusted%20for%20Inflation%22&order=newest&per_page=10&fields[]=title&fields[]=raw_text_url&fields[]=html_url'
const AVISO = /^Customs User Fees To Be Adjusted for Inflation in Fiscal Year (\d{4})$/
const CFR_2424 = 'https://www.govinfo.gov/link/cfr/19/24?sectionnum=24&link-type=pdf'

const AVISOS = z.object({ results: z.array(z.object({ title: z.string(), raw_text_url: z.string(), html_url: z.string() })) })

/** Sigue la redirección de un enlace permanente de govinfo hasta su documento. */
export async function destinoDeGovinfo(enlace: string): Promise<string> {
  const r = await pedir(enlace, { accept: '*/*' })
  const { location } = r.cabeceras
  if (!location) throw new Error(`govinfo respondió ${r.status} sin redirigir al documento.`)
  return exigirOrigen(GOVINFO, new URL(location, enlace).toString())
}

const cifra = (texto: string, patron: RegExp, que: string): string => {
  const hallada = patron.exec(texto)?.[1]
  if (!hallada) throw new CanarioError(`el aviso ya no trae ${que}`)
  return hallada
}

// El año fiscal de EE. UU. empieza el 1 de octubre.
const anioFiscal = (fecha: string): number => Number(fecha.slice(0, 4)) + (Number(fecha.slice(5, 7)) >= 10 ? 1 : 0)

/** La Merchandise Processing Fee del último aviso anual de ajuste publicado en el Federal Register. */
export async function mpf(): Promise<Linea> {
  const { cuerpo } = await pedirOk('Federal Register', FR, { accept: 'application/json' })
  const aviso = jsonConForma(AVISOS, cuerpo, 'la búsqueda del Federal Register').results.find((r) => AVISO.test(r.title))
  if (!aviso) throw new CanarioError('el Federal Register ya no devuelve el aviso anual de ajuste de tarifas aduaneras')
  const anio = Number(AVISO.exec(aviso.title)![1])
  const texto = (await pedirOk('Federal Register', aviso.raw_text_url)).cuerpo
  const tasa = cifra(texto, /ad valorem rate of\s+([\d.]+)\s+percent/, 'la tasa ad valorem')
  const minimo = cifra(texto, /Limitation: Minimum\s+([\d,.]+)/, 'el mínimo')
  const maximo = cifra(texto, /Limitation: Maximum\s+([\d,.]+)/, 'el máximo')
  const actual = anioFiscal(fechaBogota())
  return {
    titulo: 'Merchandise Processing Fee (MPF)',
    datos: [
      ['Tasa', `${tasa} % ad valorem (mínimo USD ${minimo}, máximo USD ${maximo})`],
      ['Año fiscal', `${anio} (desde el 1 de octubre de ${anio - 1})${anio < actual ? `: no es el año fiscal actual (${actual})` : ''}`],
      ['Aplica', 'a entradas formales. No se comprobó si Colombia queda exenta por el acuerdo de promoción comercial.'],
      ['Acto', aviso.title],
    ],
    enlace: aviso.html_url,
  }
}

/** La Harbor Maintenance Fee según el 19 CFR 24.24 de la edición anual de govinfo. */
export async function hmf(): Promise<Linea> {
  const url = await destinoDeGovinfo(CFR_2424)
  const { status, datos } = await pedirBytes(url)
  if (status !== 200) throw new Error(`govinfo respondió ${status} al pedir el 19 CFR 24.24.`)
  const texto = colapsarEspacios(textoDePdf(datos).texto)
  const porcentaje = cifra(texto, /port use fee of\s+([\d.]+)\s+per-?\s*cent/, 'la tasa del 19 CFR 24.24')
  const edicion = cifra(url, /CFR-(\d{4})/, 'el año de la edición')
  return {
    titulo: 'Harbor Maintenance Fee (HMF)',
    datos: [
      ['Tasa', `${porcentaje} % del valor de la carga; solo transporte marítimo, con las exenciones del propio 24.24`],
      ['Versión', `19 CFR 24.24, edición anual ${edicion}`],
    ],
    enlace: url,
  }
}
