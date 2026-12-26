import { diaDe } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { mensajeDe } from '../../../nucleo/registro.ts'
import type { Campo, Contrato, Expediente } from '../tipos.ts'
import { esUrlOportunidad, esUrlSecop, ID_CONTRATO } from './campos.ts'
import { texto, valorLegible } from '../valores.ts'
import { documentosDe, RUTA_DE_DOCUMENTO } from './documentos.ts'

const PLAZO_MS = 45_000
const FUENTE = 'API pública OCDS de ANCP-CCE (apiocds.colombiacompra.gov.co)'
const URL_RELEASE = 'https://apiocds.colombiacompra.gov.co/apiCCE-2.0/rest/release/id'
const PROCESO = /^CO1\.[A-Z0-9]+\.\d+$/
const ACEPTAR_HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
const NAVEGADOR = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: ACEPTAR_HTML,
  'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8',
}

type Reg = Readonly<Record<string, unknown>>
type Leer = (v: unknown) => string | undefined
type Tabla = ReadonlyArray<readonly [etiqueta: string, ruta: string, leer: Leer]>

const esReg = (v: unknown): v is Reg => typeof v === 'object' && v !== null && !Array.isArray(v)

const en = (v: unknown, ruta: string): unknown => ruta.split('.').reduce<unknown>((x, k) => (esReg(x) ? x[k] : undefined), v)

function lista(v: unknown, ruta: string): Reg[] {
  const x = en(v, ruta)
  return Array.isArray(x) ? x.filter(esReg) : []
}

const unidos = (separador: string, ...partes: ReadonlyArray<string | undefined>): string | undefined => partes.filter((p) => p !== undefined).join(separador) || undefined

const enCifras = (v: unknown, moneda?: string): string | undefined => (typeof v === 'number' && Number.isFinite(v) ? unidos(' ', valorLegible(String(v)), moneda) : undefined)

const monto: Leer = (v) => enCifras(en(v, 'amount'), texto(en(v, 'currency')))
const cantidad: Leer = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : texto(v))
const siNo: Leer = (v) => (typeof v === 'boolean' ? (v ? 'Sí' : 'No') : undefined)
const varios: Leer = (v) => unidos(', ', ...[v].flat().map(texto))
const primero = (...rutas: ReadonlyArray<string>): Leer => (v) => rutas.map((r) => texto(en(v, r))).find((x) => x !== undefined)
const salvo = (sabida: string | undefined): Leer => (v) => (diaDe(v) === sabida ? undefined : diaDe(v))

const itemsDe: Leer = (v) =>
  lista({ v }, 'v')
    .map((i) => [texto(i['description']), unidos(' ', cantidad(i['quantity']), texto(en(i, 'unit.name'))), monto(en(i, 'unit.value'))])
    .filter((partes) => partes.some((p) => p !== undefined))
    .map(([descripcion = 'Ítem', ...resto]) => unidos(' — ', descripcion, ...resto))
    .join('\n') || undefined

const DEL_RELEASE: Tabla = [
  ['Planeación — justificación', 'planning.rationale', texto],
  ['Planeación — presupuesto', 'planning.budget.amount', monto],
  ['Planeación — portafolio', 'planning.budget.description', texto],
  ['Planeación — fuente de financiación', 'planning.budget.budgetSource', texto],
  ['Planeación — meta', 'planning.budget.goal', texto],
  ['Planeación — CDP asignado', 'planning.budget.budgetAvailabilityCertificate.assignatedValue', monto],
  ['Planeación — CDP vigente', 'planning.budget.budgetAvailabilityCertificate.currentValue', monto],
  ['Proceso — estado', 'tender', (t) => unidos(' — ', texto(en(t, 'status')), texto(en(t, 'statusDetails')))],
  ['Proceso — modalidad', 'tender.procurementMethodDetails', texto],
  ['Proceso — categoría', 'tender', primero('mainProcurementCategoryDetails', 'mainProcurementCategory')],
  ['Proceso — justificación de la modalidad', 'tender.procurementMethodRationale', texto],
  ['Proceso — valor del proceso', 'tender.value', monto],
  ['Proceso — presentación desde', 'tender.tenderPeriod.startDate', diaDe],
  ['Proceso — presentación hasta', 'tender.tenderPeriod.endDate', diaDe],
  ['Proceso — periodo del contrato desde', 'tender.contractPeriod.startDate', diaDe],
  ['Proceso — periodo del contrato hasta', 'tender.contractPeriod.endDate', diaDe],
  ['Proceso — oferentes', 'tender.numberOfTenderers', cantidad],
  ['Proceso — descripción', 'tender.description', texto],
  ['Proceso — ítems', 'tender.items', itemsDe],
  ['Condiciones — pago anticipado', 'tender.contractTerms.hasAnticipatedPayment', siNo],
  ['Condiciones — valor del anticipo', 'tender.contractTerms.anticipatedPayment', monto],
  ['Condiciones — obligaciones ambientales', 'tender.contractTerms.hasEnviromentalObligations', siNo],
  ['Condiciones — obligaciones poscontractuales', 'tender.contractTerms.hasPostContractObligations', siNo],
  ['Condiciones — otras', 'tender.contractTerms.otherTerms', varios],
]

const DEL_PREMIO: Tabla = [
  ['Adjudicación — estado', '', primero('statusDetails', 'status')],
  ['Adjudicación — fecha', 'date', diaDe],
  ['Adjudicación — valor', 'value', monto],
]

const delContrato = (c: Contrato): Tabla => [
  ['Contrato — referencia en SECOP II original', 'id', texto],
  ['Contrato — estado OCDS', 'status', texto],
  ['Contrato — fecha de firma en SECOP II original', 'dateSigned', salvo(c.fechaFirma)],
  ['Contrato — inicio en SECOP II original', 'period.startDate', salvo(c.fechaInicio)],
  ['Contrato — fin en SECOP II original', 'period.endDate', salvo(c.fechaFin)],
  ['Contrato — valor en SECOP II original', 'value', monto],
  ['Ejecución — inicio', 'implementation.startDate', diaDe],
  ['Ejecución — fin', 'implementation.endDate', diaDe],
]

const MEDIDAS: Readonly<Record<string, string>> = {
  valorFacturado: 'Valor facturado',
  valorPagado: 'Valor pagado',
  valorPendientePago: 'Pendiente de pago',
  valorPendienteEjecucion: 'Pendiente de ejecución',
  valorAmortizado: 'Valor amortizado',
  valorPendienteAmortizacion: 'Pendiente de amortización',
}

const CARACTERIZACION = [
  ['Dependencia', 'BusinessOperationName'],
  ['Sector', 'sector'],
  ['Orden', 'order'],
  ['Nivel', 'level'],
  ['Rama', 'branch'],
] as const

const campo = (etiqueta: string, valor: string | undefined): Campo[] => (valor === undefined ? [] : [[etiqueta, valor]])

const camposDe = (raiz: Reg | undefined, tabla: Tabla): Campo[] => tabla.flatMap(([etiqueta, ruta, leer]) => campo(etiqueta, leer(ruta ? en(raiz, ruta) : raiz)))

function ejecucionDe(contrato: Reg): Campo[] {
  const moneda = texto(en(contrato, 'value.currency'))
  const medidas = en(contrato, 'implementation.financialProgress.measures')
  const pagos = lista(contrato, 'implementation.transactions').flatMap((t) => unidos(' — ', diaDe(t['date']), enCifras(en(t, 'value.amount'), moneda), texto(en(t, 'payer.name'))) ?? [])
  return [
    ...Object.entries(esReg(medidas) ? medidas : {}).flatMap(([k, v]) => campo(`Ejecución — ${MEDIDAS[k] ?? k}`, enCifras(v, moneda))),
    ...campo('Ejecución — transacciones', pagos.join('\n') || undefined),
  ]
}

function entidadDe(release: Reg): Campo[] {
  const comprador = texto(en(release, 'buyer.id'))
  const compradoras = lista(release, 'parties').filter((p) => [p['roles']].flat().some((r) => ['procuringEntity', 'buyer'].includes(texto(r) ?? '')))
  const entidad = compradoras.find((p) => comprador !== undefined && texto(p['id']) === comprador) ?? compradoras[0]
  const partes = CARACTERIZACION.map(([rotulo, clave]) => texto(en(entidad, `details.${clave}`)) && `${rotulo}: ${texto(en(entidad, `details.${clave}`))}`)
  return campo('Entidad — caracterización', unidos(' · ', ...partes))
}

function oportunidadDe(release: Reg, base: Contrato): string | undefined {
  const url = texto(lista(release, 'tender.documents').find((d) => texto(d['title']) === 'URLProceso')?.['url'])
  if (esUrlOportunidad(url)) return url
  return esUrlSecop(base.enlace) ? base.enlace : undefined
}

function delRelease(json: unknown, base: Contrato): Pick<Expediente, 'campos' | 'ocid' | 'oportunidad'> {
  const [release] = lista(json, 'releases')
  if (!release) throw new CanarioError(`${FUENTE}: el campo "releases" llegó ausente, vacío o con forma inesperada (proceso ${base.proceso ?? '?'}).`)
  const contrato = lista(release, 'contracts').find((c) => texto(c['awardID']) === base.id)
  if (!contrato) {
    throw new CanarioError(`${FUENTE}: ningún elemento de "contracts" tiene awardID igual al id del contrato ${base.id}; el release no corresponde al contrato o cambió contracts[].awardID.`)
  }
  const premio = lista(release, 'awards').find((a) => texto(a['id']) === base.id)
  const campos = [
    ...camposDe(release, DEL_RELEASE),
    ...camposDe(premio, DEL_PREMIO),
    ...campo('Adjudicación — proveedores', lista(premio, 'suppliers').flatMap((s) => texto(s['name']) ?? []).join(', ')),
    ...camposDe(contrato, delContrato(base)),
    ...ejecucionDe(contrato),
    ...entidadDe(release),
  ]
  return { campos, ocid: texto(release['ocid']), oportunidad: oportunidadDe(release, base) }
}

async function leerRelease(proceso: string): Promise<unknown | undefined> {
  const r = await pedir(`${URL_RELEASE}/${encodeURIComponent(proceso)}`, { plazo: PLAZO_MS, accept: 'application/json' })
  if (r.status === 404) return undefined
  if (r.status !== 200) throw new Error(`API OCDS de ANCP-CCE respondió HTTP ${r.status} al consultar el proceso ${proceso}. Reintenta más tarde.`)
  return jsonDe(r.cuerpo, `API OCDS de ANCP-CCE (apiocds.colombiacompra.gov.co): la respuesta del proceso ${proceso}`)
}

const esDesafio = (html: string): boolean => /azure\s*waf/i.test(html) || (/recaptcha/i.test(html) && !html.includes('grdContractDocument'))

async function leerDocumentos(ficha: string, referer: string): Promise<Expediente['documentos']> {
  const sinLista = 'No se pudo leer la lista de documentos de la ficha original de SECOP II:'
  try {
    const r = await pedir(ficha, { plazo: PLAZO_MS, accept: ACEPTAR_HTML, cabeceras: { ...NAVEGADOR, Referer: referer } })
    if (r.status !== 200) {
      return { noLeidos: `${sinLista} la página respondió HTTP ${r.status}; el portal pudo limitar o bloquear el acceso automatizado. Puedes revisar la ficha en ${ficha}.` }
    }
    if (esDesafio(r.cuerpo)) {
      return {
        noLeidos: `La ficha original de SECOP II devolvió una página de desafío de seguridad (Azure WAF/ReCaptcha); no se pudo leer la lista de documentos sin resolverlo. Abre la ficha en el navegador: ${ficha}.`,
      }
    }
    return { plantilla: RUTA_DE_DOCUMENTO, lista: documentosDe(r.cuerpo) }
  } catch (e) {
    if (e instanceof CanarioError) throw e
    return { noLeidos: `${sinLista} ${mensajeDe(e)}. Puedes revisar la ficha en ${ficha}.` }
  }
}

/** Lo que publica el expediente original de SECOP II sobre un contrato ya leído de datos.gov.co. */
export async function expedienteDe(contrato: Contrato): Promise<Expediente> {
  const { id, proceso } = contrato
  if (!ID_CONTRATO.test(id)) throw new Error(`SECOP II: el identificador «${id}» no tiene forma de contrato electrónico CO1.PCCNTR.número; no se puede abrir el expediente ampliado de SECOP II.`)
  if (!proceso || !PROCESO.test(proceso)) {
    throw new Error(
      `SECOP II: el contrato ${id} no tiene un proceso de compra válido (proceso_de_compra: «${proceso ?? 'ausente'}», se esperaba una forma CO1.BDOS.número) para consultar la API OCDS.`,
    )
  }
  const fichaOriginal = `https://community.secop.gov.co/Public/Tendering/ContractDetailView/Index?UniqueIdentifier=${encodeURIComponent(id)}&IsFromContractNotice=True&ShowSpreadsheets=False&isModal=true&asPopupView=true`
  // Son dos dominios y van a la vez: el Referer no cambia la ficha (medido el 2026-12-25), así que no se espera al OCDS.
  const [json, documentos] = await Promise.all([leerRelease(proceso), leerDocumentos(fichaOriginal, contrato.enlace ?? 'https://community.secop.gov.co/')])
  const release =
    json === undefined
      ? { campos: [], sinRelease: `La API OCDS de ANCP-CCE no tiene el proceso ${proceso} de este contrato (HTTP 404): faltan planeación, adjudicación y ejecución. La ficha base de arriba sí es la publicada.` }
      : delRelease(json, contrato)
  return { ...release, fichaOriginal, documentos }
}
