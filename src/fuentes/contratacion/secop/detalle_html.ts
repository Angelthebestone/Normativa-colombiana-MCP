/**
 * Parseo puro de la ficha pública de detalle de contrato de SECOP II (HTML) a documentos descargables.
 * Sin E/S: recibe el HTML ya obtenido. La ruta de descarga directa y la URL de la ficha se construyen aquí.
 */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { DocumentoContrato } from '../tipos.ts'
import { ID_CONTRATO } from './mapeo.ts'

const TABLA_DOCUMENTOS = '#grdContractDocument'
const ANCLAS_DESCARGA = 'a[onclick*="DownloadFinalDocument"]'
const TABLA_VERSION = /grdContractVersionsGrid/i
const ID_VERSION = /CO1\.[A-Z0-9]+\.\d+/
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
  // El id es el único literal JS de solo dígitos; el mkey contiguo lleva letras, '_' y '-', no es solo dígitos.
  // Vale para `'documentId=' + '707014015'` y para `'id=' + '707014015'` (DocumentDisplay/Detail).
  return /['"](\d{5,})['"]/.exec(onclick)?.[1]
}

const rutaDescarga = (id: string): string => RUTA_DESCARGA.replace('{id}', encodeURIComponent(id))

/**
 * Extrae los documentos de la ficha: anclas DownloadFinalDocument, id numérico y nombre no vacío.
 * Si la tabla de documentos no existe en una página que no es desafío, lanza CanarioError (cambió la estructura).
 */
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
    const id = idDeOnclick($a.attr('onclick') ?? '')
    if (!id || vistos.has(id)) return
    vistos.add(id)

    const fila = $a.closest('tr')
    const textoAncla = colapsarEspacios($a.text())
    const etiqueta = fila
      .find('label')
      .map((__, l) => colapsarEspacios($(l).text()))
      .get()
      .find(Boolean)
    const versionId = ID_VERSION.exec(colapsarEspacios(fila.text()))?.[0]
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
