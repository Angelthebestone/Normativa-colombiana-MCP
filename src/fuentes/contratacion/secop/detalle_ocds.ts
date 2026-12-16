/**
 * Mapeo puro del release OCDS de ANCP-CCE al expediente ampliado (`DetalleContrato`), sin E/S.
 * Recibe el JSON parseado y el contrato base de Socrata; lo ausente o «No Definido» se omite y la forma inesperada lanza `CanarioError`.
 */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Contrato, DetalleContrato, ItemProceso, Monto, TransaccionContrato } from '../tipos.ts'

const FUENTE = 'API pública OCDS de ANCP-CCE (apiocds.colombiacompra.gov.co)'
const URL_RELEASE = 'https://apiocds.colombiacompra.gov.co/apiCCE-2.0/rest/release/id'
// El endpoint /release/id pide el proceso de compra (proceso_de_compra de Socrata, p. ej. CO1.BDOS.6888276).
const PROCESO_VALIDO = /^CO1\.[A-Z0-9]+\.\d+$/
// La API OCDS usa «No Definido» como ausencia, igual que la vista Socrata (medido en CO1.BDOS.6888276 el 2026-12-16).
const AUSENCIA = /^no\s+definid[oa]$/i

export const esProcesoOcdsValido = (p: unknown): p is string => typeof p === 'string' && PROCESO_VALIDO.test(p)

export const urlReleaseDe = (proceso: string): string => `${URL_RELEASE}/${encodeURIComponent(proceso)}`

type Reg = Readonly<Record<string, unknown>>
type Planeacion = NonNullable<DetalleContrato['planeacion']>
type Proceso = NonNullable<DetalleContrato['proceso']>
type Condiciones = NonNullable<DetalleContrato['condiciones']>
type Adjudicacion = NonNullable<DetalleContrato['adjudicacion']>
type SeccionContrato = NonNullable<DetalleContrato['contrato']>
type Ejecucion = NonNullable<DetalleContrato['ejecucion']>
type Entidad = NonNullable<DetalleContrato['entidad']>

const esReg = (v: unknown): v is Reg => typeof v === 'object' && v !== null && !Array.isArray(v)
const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const fechaDe = (v: unknown): string | undefined => texto(v)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
const objeto = (r: Reg | undefined, k: string): Reg | undefined => { const v = r?.[k]; return esReg(v) ? v : undefined }
const arreglo = (r: Reg | undefined, k: string): unknown[] => { const v = r?.[k]; return Array.isArray(v) ? v : [] }
const rolesDe = (p: Reg): ReadonlyArray<string> => arreglo(p, 'roles').map(texto).filter((r): r is string => r !== undefined)

// exactOptionalPropertyTypes: un campo opcional no acepta `undefined` explícito. Se construye el registro y se copian solo los definidos.
function limpiar<T extends object>(campos: { [K in keyof T]-?: T[K] | undefined }): T | undefined {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(campos)) if (v !== undefined) out[k] = v
  return Object.keys(out).length ? (out as T) : undefined
}

function texto(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const t = colapsarEspacios(v)
  return t && !AUSENCIA.test(t) ? t : undefined
}

// numberOfTenderers y quantity pueden llegar como número; el tipo de salida los publica como texto.
function textoONumero(v: unknown): string | undefined {
  const n = numero(v)
  return n === undefined ? texto(v) : String(n)
}

function montoDe(v: unknown): Monto | undefined {
  if (!esReg(v)) return undefined
  const amount = numero(v['amount'])
  if (amount === undefined) return undefined
  const moneda = texto(v['currency'])
  return { valor: String(amount), ...(moneda ? { moneda } : {}) }
}

function planeacionDe(release: Reg): Planeacion | undefined {
  const planning = objeto(release, 'planning')
  const budget = objeto(planning, 'budget')
  const cert = objeto(budget, 'budgetAvailabilityCertificate')
  return limpiar<Planeacion>({
    justificacion: texto(planning?.['rationale']),
    presupuesto: montoDe(budget?.['amount']),
    portafolio: texto(budget?.['description']),
    fuente: texto(budget?.['budgetSource']),
    meta: texto(budget?.['goal']),
    asignado: montoDe(cert?.['assignatedValue']),
    vigente: montoDe(cert?.['currentValue']),
  })
}

function itemDe(raw: unknown): ItemProceso | undefined {
  if (!esReg(raw)) return undefined
  const unit = objeto(raw, 'unit')
  return limpiar<ItemProceso>({
    descripcion: texto(raw['description']),
    cantidad: textoONumero(raw['quantity']),
    unidad: texto(unit?.['name']),
    valorUnitario: montoDe(objeto(unit, 'value')),
  })
}

function procesoDe(tender: Reg | undefined): Proceso | undefined {
  const periodo = objeto(tender, 'tenderPeriod')
  const periodoContrato = objeto(tender, 'contractPeriod')
  const items = arreglo(tender, 'items').map(itemDe).filter((i): i is ItemProceso => i !== undefined)
  return limpiar<Proceso>({
    estado: texto(tender?.['status']),
    estadoDetalle: texto(tender?.['statusDetails']),
    modalidad: texto(tender?.['procurementMethodDetails']),
    categoria: texto(tender?.['mainProcurementCategoryDetails']) ?? texto(tender?.['mainProcurementCategory']),
    justificacionModalidad: texto(tender?.['procurementMethodRationale']),
    valor: montoDe(tender?.['value']),
    presentacionDesde: fechaDe(periodo?.['startDate']),
    presentacionHasta: fechaDe(periodo?.['endDate']),
    contratoDesde: fechaDe(periodoContrato?.['startDate']),
    contratoHasta: fechaDe(periodoContrato?.['endDate']),
    oferentes: textoONumero(tender?.['numberOfTenderers']),
    descripcion: texto(tender?.['description']),
    items: items.length ? items : undefined,
  })
}

const siNo = (v: unknown): string | undefined => (typeof v === 'boolean' ? (v ? 'Sí' : 'No') : undefined)

function otrasDe(v: unknown): string | undefined {
  const lista = Array.isArray(v) ? v : [v]
  const partes = lista.map(texto).filter((x): x is string => x !== undefined)
  return partes.length ? partes.join(', ') : undefined
}

function condicionesDe(terms: Reg | undefined): Condiciones | undefined {
  return limpiar<Condiciones>({
    pagoAnticipado: siNo(terms?.['hasAnticipatedPayment']),
    valorAnticipo: montoDe(terms?.['anticipatedPayment']),
    obligacionesAmbientales: siNo(terms?.['hasEnviromentalObligations']),
    obligacionesPoscontractuales: siNo(terms?.['hasPostContractObligations']),
    otras: otrasDe(terms?.['otherTerms']),
  })
}

function adjudicacionDe(release: Reg, awardID: string): Adjudicacion | undefined {
  const premio = arreglo(release, 'awards').filter(esReg).find((a) => texto(a['id']) === awardID)
  const proveedores = arreglo(premio, 'suppliers')
    .filter(esReg)
    .map((s) => texto(s['name']))
    .filter((n): n is string => n !== undefined)
    .join(', ')
  return limpiar<Adjudicacion>({
    id: texto(premio?.['id']),
    fecha: fechaDe(premio?.['date']),
    estado: texto(premio?.['statusDetails']) ?? texto(premio?.['status']),
    valor: montoDe(premio?.['value']),
    proveedores: proveedores || undefined,
  })
}

function contratoDe(c: Reg): SeccionContrato | undefined {
  const periodo = objeto(c, 'period')
  return limpiar<SeccionContrato>({
    referencia: texto(c['id']),
    estado: texto(c['status']),
    fechaFirma: fechaDe(c['dateSigned']),
    inicio: fechaDe(periodo?.['startDate']),
    fin: fechaDe(periodo?.['endDate']),
    valor: montoDe(c['value']),
  })
}

const ETIQUETAS_MEDIDAS: Readonly<Record<string, string>> = {
  valorFacturado: 'Valor facturado',
  valorPagado: 'Valor pagado',
  valorPendientePago: 'Pendiente de pago',
  valorPendienteEjecucion: 'Pendiente de ejecución',
  valorAmortizado: 'Valor amortizado',
  valorPendienteAmortizacion: 'Pendiente de amortización',
}

function medidasDe(medidas: unknown, moneda?: string): ReadonlyArray<readonly [string, Monto]> | undefined {
  if (!esReg(medidas)) return undefined
  const pares: Array<[string, Monto]> = []
  for (const [clave, valor] of Object.entries(medidas)) {
    const amount = numero(valor)
    if (amount === undefined) continue
    const etiqueta = ETIQUETAS_MEDIDAS[clave] ?? clave
    pares.push([etiqueta, { valor: String(amount), ...(moneda ? { moneda } : {}) }])
  }
  return pares.length ? pares : undefined
}

function transaccionesDe(impl: Reg | undefined, moneda?: string): ReadonlyArray<TransaccionContrato> | undefined {
  const out: TransaccionContrato[] = []
  for (const t of arreglo(impl, 'transactions').filter(esReg)) {
    const fecha = fechaDe(t['date'])
    const amount = numero(objeto(t, 'value')?.['amount'])
    const pagador = texto(objeto(t, 'payer')?.['name'])
    const tx = limpiar<TransaccionContrato>({
      fecha,
      valor: amount !== undefined ? { valor: String(amount), ...(moneda ? { moneda } : {}) } : undefined,
      pagador,
    })
    if (tx) out.push(tx)
  }
  return out.length ? out : undefined
}

function ejecucionDe(c: Reg, moneda?: string): Ejecucion | undefined {
  const impl = objeto(c, 'implementation')
  const finanzas = objeto(impl, 'financialProgress')
  return limpiar<Ejecucion>({
    inicio: fechaDe(impl?.['startDate']),
    fin: fechaDe(impl?.['endDate']),
    medidas: medidasDe(finanzas?.['measures'], moneda),
    transacciones: transaccionesDe(impl, moneda),
  })
}

function entidadDe(release: Reg, buyerId: string | undefined): Entidad | undefined {
  const parties = arreglo(release, 'parties').filter(esReg)
  const compradora = (p: Reg): boolean => {
    const roles = rolesDe(p)
    return roles.includes('procuringEntity') || roles.includes('buyer')
  }
  const entidad =
    parties.find((p) => compradora(p) && buyerId !== undefined && texto(p['id']) === buyerId) ??
    parties.find(compradora)
  const detalles = objeto(entidad, 'details')
  return limpiar<Entidad>({
    dependencia: texto(detalles?.['BusinessOperationName']),
    nivel: texto(detalles?.['level']),
    orden: texto(detalles?.['order']),
    sector: texto(detalles?.['sector']),
    rama: texto(detalles?.['branch']),
  })
}

// La URL del proceso solo es válida si es la ficha de oportunidad pública en el host oficial de SECOP II.
function urlValida(url: unknown, oportunidad: boolean): url is string {
  if (typeof url !== 'string') return false
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'https:') return false
  if (oportunidad) {
    return u.hostname === 'community.secop.gov.co' && u.pathname === '/Public/Tendering/OpportunityDetail/Index'
  }
  return u.hostname === 'secop.gov.co' || u.hostname.endsWith('.secop.gov.co')
}

function expedienteDe(tender: Reg | undefined, base: Contrato): string | undefined {
  const docs = arreglo(tender, 'documents').filter(esReg)
  const urlProceso = docs.find((d) => texto(d['title']) === 'URLProceso')
  const url = texto(urlProceso?.['url'])
  if (urlValida(url, true)) return url
  // La fila Socrata ya trae el enlace oficial; sirve de referer y expediente si la OCDS no publica el del proceso.
  if (urlValida(base.enlace, false)) return base.enlace
  return undefined
}

/**
 * Convierte el paquete `{ releases: [...] }` de la API OCDS en el detalle del contrato base.
 * Exige el contrato con `awardID === base.id`: sin él, el release no es del contrato pedido o cambió el campo.
 */
export function mapearRelease(json: unknown, base: Contrato): Omit<DetalleContrato, 'documentos' | 'avisos'> {
  if (!esReg(json)) throw new CanarioError(`${FUENTE}: la respuesta no es un objeto JSON.`)
  const releases = arreglo(json, 'releases')
  const release = releases[0]
  if (!releases.length || !esReg(release)) {
    throw new CanarioError(
      `${FUENTE}: el campo "releases" llegó ausente, vacío o con forma inesperada (proceso ${base.proceso ?? '?'}).`,
    )
  }
  const contratos = arreglo(release, 'contracts').filter(esReg)
  const contratoOcds = contratos.find((c) => texto(c['awardID']) === base.id)
  if (!contratoOcds) {
    throw new CanarioError(
      `${FUENTE}: ningún elemento de "contracts" tiene awardID igual al id del contrato ${base.id}; ` +
        `el release no corresponde al contrato o cambió contracts[].awardID.`,
    )
  }

  const awardID = texto(contratoOcds['awardID']) ?? base.id
  const moneda = texto(objeto(contratoOcds, 'value')?.['currency'])
  const tender = objeto(release, 'tender')
  const terms = objeto(tender, 'contractTerms')
  const buyerId = texto(objeto(release, 'buyer')?.['id'])
  const ocid = texto(release['ocid'])

  const planeacion = planeacionDe(release)
  const proceso = procesoDe(tender)
  const condiciones = condicionesDe(terms)
  const adjudicacion = adjudicacionDe(release, awardID)
  const contrato = contratoDe(contratoOcds)
  const ejecucion = ejecucionDe(contratoOcds, moneda)
  const entidad = entidadDe(release, buyerId)
  const expediente = expedienteDe(tender, base)

  return {
    ...(ocid ? { ocid } : {}),
    ...(planeacion ? { planeacion } : {}),
    ...(proceso ? { proceso } : {}),
    ...(condiciones ? { condiciones } : {}),
    ...(adjudicacion ? { adjudicacion } : {}),
    ...(contrato ? { contrato } : {}),
    ...(ejecucion ? { ejecucion } : {}),
    ...(entidad ? { entidad } : {}),
    ...(expediente ? { expediente } : {}),
  }
}
