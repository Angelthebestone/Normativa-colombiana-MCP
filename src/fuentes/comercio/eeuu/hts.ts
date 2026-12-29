import { z } from 'zod'
import { pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL } from '../../../nucleo/parse/json.ts'
import { indiceDe } from '../indice.ts'
import { interesa } from './capitulo99.ts'

const SITIO = 'https://www.usitc.gov'
export const ARCHIVO = `${SITIO}/harmonized_tariff_information/hts/archive/list`
const QUIEN = 'USITC (Harmonized Tariff Schedule)'
// Medido el 2026-12-29: la revisión 24 pesa 12,7 MB y trae 35.819 filas; muy por debajo, el fichero llegó mal.
const MINIMO_DE_LINEAS = 10_000
const TESTIGO = '09011100'

const FILA = z.object({ htsno: z.string(), indent: z.string(), description: z.string(), general: TEXTO_OPCIONAL, special: TEXTO_OPCIONAL, other: TEXTO_OPCIONAL, footnotes: z.array(z.object({ value: z.string() })).nullish() })
type Fila = z.output<typeof FILA>

const texto = z.string()
const LINEA = z.object({ c: texto, n: texto, d: texto, g: texto, s: texto, o: texto, h: z.boolean(), f: texto })
const INDICE = z.object({ lineas: z.array(LINEA), capitulo99: z.array(z.object({ n: texto, d: texto, g: texto })) })
export type LineaHts = z.output<typeof LINEA>
export type IndiceHts = z.output<typeof INDICE>

export type Revision = { readonly url: string; readonly nombre: string; readonly anio: number; readonly fecha: string }

const ENLACE_JSON = /href="(\/sites\/default\/files\/tata\/hts\/hts_(\d{4})_(revision_(\d+)|basic_edition)_json\.json)"/g

/** La revisión más reciente que publica el archivo del HTS, con la fecha de su entrada. */
export async function revisionVigente(): Promise<Revision> {
  const { cuerpo } = await pedirOk(QUIEN, ARCHIVO)
  const halladas = [...cuerpo.matchAll(ENLACE_JSON)].map((m) => ({ ruta: m[1]!, anio: Number(m[2]), numero: Number(m[4] ?? 0) }))
  const [ultima] = halladas.sort((a, b) => b.anio - a.anio || b.numero - a.numero)
  if (!ultima) throw new CanarioError(`${QUIEN}: la página de archivo ya no enlaza ningún JSON del arancel`)
  const release = ultima.numero ? `${ultima.anio}HTSRev${ultima.numero}` : `${ultima.anio}HTSBasic`
  const fecha = new RegExp(`release=${release}&(?:amp;)?releaseDate=(\\d\\d)%2F(\\d\\d)%2F(\\d{4})`).exec(cuerpo)
  return {
    url: `${SITIO}${ultima.ruta}`,
    anio: ultima.anio,
    nombre: ultima.numero ? `HTS ${ultima.anio}, revisión ${ultima.numero}` : `HTS ${ultima.anio}, edición básica`,
    fecha: fecha ? `${fecha[3]}-${fecha[1]}-${fecha[2]}` : 'sin fecha publicada',
  }
}

const soloDigitos = (htsno: string): string => htsno.replaceAll('.', '')
const notasDe = (f: Fila): string => (f.footnotes ?? []).map((n) => n.value.trim()).filter((v) => /9903|99\d\d\.\d\d/.test(v)).join(' ')

type Nivel = { readonly indent: number; readonly fila: Fila }

// La tasa vive en la línea de 8 dígitos; las de 10 la heredan del nivel superior por indent.
function lineaDe(fila: Fila, padres: ReadonlyArray<Nivel>): LineaHts {
  const conTasa = [fila, ...padres.map((p) => p.fila).reverse()].find((f) => f.general)
  return {
    c: soloDigitos(fila.htsno),
    n: fila.htsno,
    d: [...padres.map((p) => p.fila.description), fila.description].map((s) => s.replace(/:$/, '')).join(' › '),
    g: conTasa?.general ?? '',
    s: conTasa?.special ?? '',
    o: conTasa?.other ?? '',
    h: conTasa !== undefined && conTasa !== fila,
    f: [notasDe(fila), conTasa && conTasa !== fila ? notasDe(conTasa) : ''].filter(Boolean).join(' '),
  }
}

/** Reduce el JSON completo a las líneas de 8 y 10 dígitos y a las filas del capítulo 99 que se enseñan. */
export function armarIndice(filas: ReadonlyArray<Fila>): IndiceHts {
  const lineas: LineaHts[] = []
  const padres: Nivel[] = []
  for (const fila of filas) {
    const indent = Number(fila.indent)
    while (padres.length && padres.at(-1)!.indent >= indent) padres.pop()
    const digitos = soloDigitos(fila.htsno)
    if ((digitos.length === 8 || digitos.length === 10) && !digitos.startsWith('99')) lineas.push(lineaDe(fila, padres))
    padres.push({ indent, fila })
  }
  const conHijas = new Set(lineas.filter((l) => l.c.length === 10).map((l) => l.c.slice(0, 8)))
  const hojas = lineas.filter((l) => l.c.length === 10 || !conHijas.has(l.c)).sort((a, b) => (a.c < b.c ? -1 : 1))
  const capitulo99 = filas
    .filter((f) => f.htsno.startsWith('9903'))
    .map((f) => ({ n: f.htsno, d: f.description, g: f.general ?? '' }))
    .filter(interesa)
  if (hojas.length < MINIMO_DE_LINEAS || !hojas.some((l) => l.c.startsWith(TESTIGO))) {
    throw new CanarioError(`${QUIEN}: el JSON trae ${hojas.length} líneas y debería traer el café ${TESTIGO}`)
  }
  return { lineas: hojas, capitulo99 }
}

const esIndice = (x: unknown): x is IndiceHts => INDICE.safeParse(x).success

export async function indiceHts(r: Revision): Promise<IndiceHts> {
  return indiceDe(`hts:${r.url}`, esIndice, async () => {
    const { status, datos } = await pedirBytes(r.url, { accept: 'application/json', efimero: true })
    if (status !== 200) throw new Error(`${QUIEN} respondió ${status} al pedir el arancel.`)
    return armarIndice(jsonConForma(z.array(FILA), datos.toString('utf8'), QUIEN))
  })
}
