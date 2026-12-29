import type { Fichero } from '../../nucleo/descarga/fichero.ts'
import { fechaBogota } from '../../nucleo/fecha.ts'
import { exigirOrigen, type Origen, pedirBytes } from '../../nucleo/http/index.ts'

/** Un fichero listo para guardar, con lo que la respuesta dice de él. */
export type Documento = Fichero & { readonly origen: string; readonly clase: 'original' | 'texto'; readonly aviso?: string }

/** Lo que pide un elemento de la llamada. */
export type Pedido = { readonly ref?: string; readonly tipo?: string; readonly numero?: string; readonly anio?: string; readonly institucion?: string }

type Texto = { readonly nombre: string; readonly titulo: string; readonly url: string; readonly cuerpo: string; readonly aviso?: string }

/** El texto como Markdown, con su título, su enlace y la fecha de consulta. */
export const documentoDeTexto = ({ nombre, titulo, url, cuerpo, aviso }: Texto): Documento => ({
  nombre,
  extension: 'md',
  datos: Buffer.from(`# ${titulo}\n\nEnlace oficial: ${url}\nFecha de consulta: ${fechaBogota()}\n\n${cuerpo}\n`, 'utf8'),
  origen: url,
  clase: 'texto',
  aviso,
})

const FIRMAS: ReadonlyArray<readonly [firma: Buffer, admitidas: readonly [string, ...string[]]]> = [
  [Buffer.from([0x50, 0x4b, 0x03, 0x04]), ['zip', 'docx', 'xlsx']],
  [Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), ['doc', 'xls']],
]

// La extensión la decide el contenido: una página de error no se guarda como si fuera el documento.
function extensionDe(datos: Buffer, url: string): string {
  // El Gestor antepone un tabulador y un salto a su PDF (medido el 2026-12-29); la norma admite la firma en el primer KB.
  if (datos.subarray(0, 1024).includes('%PDF-')) return 'pdf'
  // Un Word o un Excel son un ZIP: los delata su contenido aunque el enlace no diga la extensión.
  if (datos.includes('word/document.xml')) return 'docx'
  if (datos.includes('xl/workbook.xml')) return 'xlsx'
  const admitidas = FIRMAS.find(([firma]) => datos.subarray(0, firma.length).equals(firma))?.[1]
  if (!admitidas) throw new Error(`El enlace ${url} no entregó un PDF, Word, Excel ni ZIP: no se guardó como documento.`)
  // La extensión puede ir en la consulta: SIPI sirve su .xlsx desde «Save.ashx?p=…xlsx&m=0».
  return admitidas.find((e) => new RegExp(`\\.${e}(?:$|[?#/&])`, 'i').test(url)) ?? admitidas[0]
}

export const documentoDeBytes = (nombre: string, datos: Buffer, url: string): Documento => ({ nombre, extension: extensionDe(datos, url), datos, origen: url, clase: 'original' })

// Node lee las cabeceras como latin-1 y el Gestor escribe en ellas UTF-8 (medido el 2026-12-29).
function enUtf8(nombre: string): string {
  if ([...nombre].some((c) => c.charCodeAt(0) > 0xff)) return nombre
  const leido = Buffer.from(nombre, 'latin1').toString('utf8')
  return leido.includes('\uFFFD') ? nombre : leido
}

/** El fichero que publica la fuente, solo desde sus dominios y con el plazo y el tope de cualquier descarga. */
export async function documentoOriginal(nombre: string, url: string, origen: Origen): Promise<Documento> {
  const { status, datos, nombre: cabecera } = await pedirBytes(exigirOrigen(origen, url), { accept: '*/*' })
  if (status !== 200) throw new Error(`El fichero ${url} respondió ${status}.`)
  const elegido = cabecera ? enUtf8(cabecera).replace(/\.\w{2,5}$/, '') : nombre
  return documentoDeBytes(elegido, datos, url)
}
