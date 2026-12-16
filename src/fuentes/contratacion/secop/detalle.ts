/**
 * Expediente ampliado de SECOP II (`detallado: true`): pide la API OCDS oficial y la ficha HTML pública.
 * El parseo y mapeo es puro y vive en detalle_ocds.ts y detalle_html.ts; aquí solo hay red, plazo y avisos.
 */
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import type { Contrato, DetalleContrato, DocumentoContrato } from '../tipos.ts'
import { documentosDe, esDesafioWaf, fichaOriginalDe } from './detalle_html.ts'
import { esProcesoOcdsValido, mapearRelease, urlReleaseDe } from './detalle_ocds.ts'

const PLAZO_OCDS_MS = 45_000
const PLAZO_FICHA_MS = 45_000
const ACEPTAR_JSON = 'application/json'
const ACEPTAR_HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
const REFERER_DEFECTO = 'https://community.secop.gov.co/'
// Medido el 2026-12-16: sin cabeceras de navegador ni Referer la ficha pública puede responder 403 del WAF de Azure;
// con UA de navegador, Accept-Language y Referer responde 200 (~199 KB) sin cookie. No se resuelve CAPTCHA/WAF.
const UA_NAVEGADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function cabecerasFicha(referer: string): Record<string, string> {
  return {
    'User-Agent': UA_NAVEGADOR,
    Accept: ACEPTAR_HTML,
    'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8',
    Referer: referer,
  }
}

async function leerOcds(proceso: string, contrato: Contrato): Promise<Omit<DetalleContrato, 'documentos' | 'avisos'>> {
  const r = await pedir(urlReleaseDe(proceso), PLAZO_OCDS_MS, ACEPTAR_JSON)
  if (r.status === 404) {
    throw new Error(
      `API OCDS de ANCP-CCE: no se encontró el proceso ${proceso} (HTTP 404). Verifica el identificador de proceso de compra; la fuente original no tiene ese release.`,
    )
  }
  if (r.status !== 200) {
    throw new Error(`API OCDS de ANCP-CCE respondió HTTP ${r.status} al consultar el proceso ${proceso}. Reintenta más tarde.`)
  }
  let json: unknown
  try {
    json = JSON.parse(r.cuerpo)
  } catch {
    throw new CanarioError(`API OCDS de ANCP-CCE (apiocds.colombiacompra.gov.co): la respuesta del proceso ${proceso} no es JSON válido.`)
  }
  return mapearRelease(json, contrato)
}

type DocumentosYavisos = {
  readonly documentos: ReadonlyArray<DocumentoContrato>
  readonly avisos: ReadonlyArray<string>
}

// La ficha HTML es una mejora: si el WAF/HTTP impide leerla se informa en `avisos` con la URL, nunca una lista vacía silenciosa.
async function leerDocumentos(fichaOriginal: string, expediente: string | undefined): Promise<DocumentosYavisos> {
  const referer = expediente ?? REFERER_DEFECTO
  try {
    const r = await pedir(fichaOriginal, PLAZO_FICHA_MS, ACEPTAR_HTML, cabecerasFicha(referer))
    if (r.status !== 200) {
      return {
        documentos: [],
        avisos: [
          `No se pudo leer la lista de documentos de la ficha original de SECOP II: la página respondió HTTP ${r.status}; ` +
            `el portal pudo limitar o bloquear el acceso automatizado. Puedes revisar la ficha en ${fichaOriginal}.`,
        ],
      }
    }
    if (esDesafioWaf(r.cuerpo)) {
      return {
        documentos: [],
        avisos: [
          `La ficha original de SECOP II devolvió una página de desafío de seguridad (Azure WAF/ReCaptcha); no se pudo leer la ` +
            `lista de documentos sin resolverlo. Abre la ficha en el navegador: ${fichaOriginal}.`,
        ],
      }
    }
    // Una página real sin la tabla de documentos es cambio de estructura: documentosDe lanza CanarioError y se propaga.
    return { documentos: documentosDe(r.cuerpo), avisos: [] }
  } catch (e) {
    if (e instanceof CanarioError) throw e
    const motivo = e instanceof Error ? e.message : String(e)
    return {
      documentos: [],
      avisos: [`No se pudo leer la lista de documentos de la ficha original de SECOP II: ${motivo}. Puedes revisar la ficha en ${fichaOriginal}.`],
    }
  }
}

/**
 * Expediente ampliado de un contrato SECOP II por su identificador base (ref).
 * Pide el release OCDS del proceso de compra y la ficha pública para los documentos; los fallos de la ficha HTML son avisos, no errores fatales.
 */
export async function detallar(contrato: Contrato): Promise<DetalleContrato> {
  const fichaOriginal = fichaOriginalDe(contrato.id)
  if (!fichaOriginal) {
    throw new Error(
      `SECOP II: el identificador «${contrato.id}» no tiene forma de contrato electrónico CO1.PCCNTR.número; ` +
        `no se puede abrir el expediente ampliado de SECOP II.`,
    )
  }
  const proceso = contrato.proceso
  if (!esProcesoOcdsValido(proceso)) {
    throw new Error(
      `SECOP II: el contrato ${contrato.id} no tiene un proceso de compra válido (proceso_de_compra: ` +
        `«${proceso ?? 'ausente'}», se esperaba una forma CO1.BDOS.número) para consultar la API OCDS.`,
    )
  }

  const ocds = await leerOcds(proceso, contrato)
  const { documentos, avisos } = await leerDocumentos(fichaOriginal, ocds.expediente)
  return { ...ocds, fichaOriginal, documentos, avisos }
}
