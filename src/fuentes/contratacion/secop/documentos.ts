import { CanarioError } from '../../../nucleo/parse/errores.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'

const PORTAL = 'SECOP II (community.secop.gov.co)'
const TABLA = '#grdContractDocument'
const ACCIONES: ReadonlySet<string> = new Set(['', 'download', 'downloaddetail', 'downloadviewdetail', 'view', 'detail', 'descargar', 'descargardetalle', 'ver', 'detalle'])

const textoDe = (n: Nodo): string => colapsarEspacios(n.text())

const esAccion = (texto: string): boolean => ACCIONES.has(texto.toLowerCase().replace(/[^a-z0-9áéíóúñ]/g, ''))

function nombreDe(a: Nodo, id: string): string {
  const texto = textoDe(a)
  if (texto && !esAccion(texto)) return texto
  const fila = a.closest('tr')
  const etiqueta = fila.find('label').mapa(textoDe).find(Boolean)
  if (etiqueta) return etiqueta
  const version = /CO1\.[A-Z0-9]+\.\d+/.exec(textoDe(fila))?.[0]
  const esVersion = /grdContractVersionsGrid/i.test(a.closest('table').attr('id') ?? '') || version?.includes('CTRMOD')
  if (!esVersion) return `Documento del contrato ${id}`
  return version ? `Versión del contrato ${version}` : 'Versión del contrato'
}

/** La ruta de descarga de un documento, con <id> en lugar del suyo. */
export const RUTA_DE_DOCUMENTO = 'https://community.secop.gov.co/Public/Archive/RetrieveFile/Index?DocumentId=<id>&InCommunity=True&InPaymentGateway=False&DocUniqueIdentifier='

/** Los documentos descargables de la ficha pública de un contrato, sin repetir. */
export function documentosDe(html: string): ReadonlyArray<{ readonly nombre: string; readonly id: string }> {
  const pagina = cargar(html)
  if (!pagina.find(TABLA).length) throw new CanarioError(`${PORTAL}: no se encontró la tabla de documentos "${TABLA}" en la ficha; la página cambió o el HTML no es la ficha de detalle del contrato.`)
  const documentos = new Map<string, string>()
  pagina.find('a[onclick*="DownloadFinalDocument"]').cada((a) => {
    const onclick = a.attr('onclick') ?? ''
    const id = /['"](\d{5,})['"]/.exec(onclick)?.[1]
    if (!id) throw new CanarioError(`${PORTAL}: el enlace DownloadFinalDocument no trae un id de documento legible («${onclick.slice(0, 80)}»).`)
    if (!documentos.has(id)) documentos.set(id, nombreDe(a, id))
  })
  return [...documentos].map(([id, nombre]) => ({ nombre: sinDatosPersonales(nombre), id }))
}
