/** Parseo puro de la ficha HTML de contrato de SECOP II a documentos descargables. */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { DocumentoContrato } from '../tipos.ts'
import { PATRON_ID_SECOP } from './campos.ts'
import { ID_CONTRATO } from './mapeo.ts'

const TABLA_DOCUMENTOS = '#grdContractDocument'
const ANCLAS_DESCARGA = 'a[onclick*="DownloadFinalDocument"]'
const TABLA_VERSION = /grdContractVersionsGrid/i
const FICHA_DETALLE =
  'https://community.secop.gov.co/Public/Tendering/ContractDetailView/Index' +
  '?UniqueIdentifier={id}&IsFromContractNotice=True&ShowSpreadsheets=False&isModal=true&asPopupView=true'
// Ruta pública de descarga directa verificada el 2026-12-16: responde application/pdf sin cookie de sesión.
const RUTA_DESCARGA =
  'https://community.secop.gov.co/Public/Archive/RetrieveFile/Index' +
  '?DocumentId={id}&InCommunity=True&InPaymentGateway=False&DocUniqueIdentifier='

// Textos de ancla que son solo acciones, no nombres de archivo (medido en las fichas de 2026-12-16).
const TEXTOS_ACCION = new Set([
  'download',
  'downloaddetail',
  'downloadviewdetail',
  'view',
  'detail',
  'descargar',
  'descargardetalle',
  'ver',
  'detalle',
])

/** La ficha ampliada solo existe para contratos electrónicos SECOP II (CO1.PCCNTR.número). */
export function fichaOriginalDe(id: string): string | undefined {
  if (!ID_CONTRATO.test(id)) return undefined
  return FICHA_DETALLE.replace('{id}', encodeURIComponent(id))
}

/** Página de desafío del WAF (Azure/ReCaptcha): la lectura de documentos se devuelve como aviso, no como canario. */
export const esDesafioWaf = (html: string): boolean =>
  /azure\s*waf/i.test(html) || (/recaptcha/i.test(html) && !html.includes('grdContractDocument'))

function esTextoDeAccion(texto: string): boolean {
  const normalizado = texto.toLowerCase().replace(/[^a-z0-9áéíóúñ]/g, '')
  return normalizado === '' || TEXTOS_ACCION.has(normalizado)
}

function idDeOnclick(onclick: string): string | undefined {
  // El id es el único literal JS de solo dígitos (`'documentId=' + '…'` o `'id=' + '…'`); el mkey contiguo lleva letras.
  return /['"](\d{5,})['"]/.exec(onclick)?.[1]
}

const rutaDescarga = (id: string): string => RUTA_DESCARGA.replace('{id}', encodeURIComponent(id))

/** Sin tabla de documentos en una página que no es desafío, lanza CanarioError: cambió la estructura. */
export function documentosDe(html: string): ReadonlyArray<DocumentoContrato> {
  const $ = cargar(html)
  if (!$(TABLA_DOCUMENTOS).length) {
    throw new CanarioError(
      `SECOP II (community.secop.gov.co): no se encontró la tabla de documentos "${TABLA_DOCUMENTOS}" en la ficha; ` +
        `la página cambió o el HTML no es la ficha de detalle del contrato.`,
    )
  }

  const vistos = new Set<string>()
  const documentos: DocumentoContrato[] = []

  $(ANCLAS_DESCARGA).each((_, el) => {
    const $a = $(el)
    const onclick = $a.attr('onclick') ?? ''
    const id = idDeOnclick(onclick)
    // Un enlace de descarga sin id legible es un parseo roto, no un duplicado: si no, la ficha diría que no hay documentos.
    if (!id) throw new CanarioError(`SECOP II (community.secop.gov.co): el enlace DownloadFinalDocument no trae un id de documento legible («${onclick.slice(0, 80)}»).`)
    if (vistos.has(id)) return
    vistos.add(id)

    const fila = $a.closest('tr')
    const textoAncla = colapsarEspacios($a.text())
    const etiqueta = fila
      .find('label')
      .map((__, l) => colapsarEspacios($(l).text()))
      .get()
      .find(Boolean)
    const versionId = PATRON_ID_SECOP.exec(colapsarEspacios(fila.text()))?.[0]
    const esFilaVersion =
      TABLA_VERSION.test($a.closest('table').attr('id') ?? '') || (versionId?.includes('CTRMOD') ?? false)

    let nombre: string | undefined
    if (textoAncla && !esTextoDeAccion(textoAncla)) nombre = textoAncla
    if (!nombre && etiqueta) nombre = etiqueta
    if (!nombre) {
      nombre = esFilaVersion
        ? versionId
          ? `Versión del contrato ${versionId}`
          : 'Versión del contrato'
        : `Documento del contrato ${id}`
    }

    documentos.push({ nombre, ruta: rutaDescarga(id) })
  })

  return documentos
}
