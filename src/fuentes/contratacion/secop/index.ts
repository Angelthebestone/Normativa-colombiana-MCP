import { clausulasDeFiltros, type ColumnasDeFiltros, contiene, formasDeNit, nitVisible, nombreConNit, filasDelContrato, relacionadosDe, type Campo, type Contrato, type Expediente, type FiltroContratos, type FuenteContratos, type PaginaContratos, type Relacionados, texto, textoEntero, textoLibre, ubicacionDe, valorLegible } from '../registros.ts'
import { baseDeNit, dvEscrito, type FiltroIdentidad } from '../../../nucleo/dominios/nit.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { literal, palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../../nucleo/registro.ts'
import { conjuntoDe, consultaPaginada, type Fila, filasDe, rotuloDe } from '../../../nucleo/socrata.ts'
import { leerUrl } from '../../../nucleo/url.ts'

const ID_CONTRATO = /^CO1\.PCCNTR\.\d+$/

const secopDe = (url: unknown): URL | undefined => {
  const u = typeof url === 'string' ? leerUrl(url) : undefined
  return u?.protocol === 'https:' && (u.hostname === 'secop.gov.co' || u.hostname.endsWith('.secop.gov.co')) ? u : undefined
}

const esUrlSecop = (url: unknown): url is string => secopDe(url) !== undefined

function esUrlOportunidad(url: unknown): url is string {
  const u = secopDe(url)
  return u?.hostname === 'community.secop.gov.co' && u.pathname === '/Public/Tendering/OpportunityDetail/Index'
}

export const RECURSO = 'jbjy-vk9h'

type Consulta = Readonly<Record<string, string>>

const COLUMNAS = [
  'id_contrato',
  'nombre_entidad',
  'nit_entidad',
  'referencia_del_contrato',
  'proveedor_adjudicado',
  'tipodocproveedor',
  'documento_proveedor',
  'objeto_del_contrato',
  'tipo_de_contrato',
  'modalidad_de_contratacion',
  'fecha_de_firma',
  'fecha_de_inicio_del_contrato',
  'fecha_de_fin_del_contrato',
  'valor_del_contrato',
  'estado_contrato',
  'departamento',
  'ciudad',
  'proceso_de_compra',
  'urlproceso',
  'ultima_actualizacion',
] as const

const ORDEN = 'fecha_de_firma DESC NULL LAST, id_contrato'
const FILTRABLES: ColumnasDeFiltros = { fecha: 'fecha_de_firma', valor: 'valor_del_contrato', modalidad: 'modalidad_de_contratacion', tipo: 'tipo_de_contrato', estado: 'estado_contrato', departamento: 'departamento' }

function clausulaEntidad(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('nombre_entidad', f.nombre)
  return `nit_entidad in (${formasDeNit(f.nit).join(', ')})`
}

function clausulaContratista(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('proveedor_adjudicado', f.nombre)
  const formas = formasDeNit(f.nit)
  const conGuion = dvEscrito(f.nit) === undefined ? [] : [`${baseDeNit(f.nit)}-${dvEscrito(f.nit)}`]
  return `documento_proveedor in (${[...formas, ...conGuion].map(literal).join(', ')})`
}

function consultaDeBusqueda(f: FiltroContratos): Consulta {
  const nombres = [f.entidad, f.contratista].flatMap((x) => (x?.clase === 'nombre' ? palabrasDeNombre(x.nombre) : []))
  const donde = [f.entidad && clausulaEntidad(f.entidad), f.contratista && clausulaContratista(f.contratista), ...clausulasDeFiltros(f, FILTRABLES)]
  return consultaPaginada({ columnas: COLUMNAS.join(','), orden: ORDEN, donde, texto: [f.palabras, ...nombres] }, { desde: (f.pagina - 1) * f.limite, cuantos: f.limite })
}

const consultaDeFicha = (id: string): Consulta => ({ $select: COLUMNAS.join(','), $where: `id_contrato = ${literal(id)}`, $limit: '2' })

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

/** La ruta de descarga de un documento en la ficha original, con <id> en lugar del suyo. */
const RUTA_DE_DOCUMENTO = 'https://community.secop.gov.co/Public/Archive/RetrieveFile/Index?DocumentId=<id>&InCommunity=True&InPaymentGateway=False&DocUniqueIdentifier='
// Los conjuntos «SECOP II - Archivos Descarga Historico» de datos.gov.co, por año de entrega de la Agencia (medidos el 2026-12-30).
const DOCUMENTOS_HISTORICO = ['f8va-cf4m', 'kgcd-kt7i', '3skv-9na7', 'nbae-kzan', 'h4m3-b4e2', 'dmgg-8hin'] as const
// La ruta que publican esos conjuntos para cada documento (medida el 2026-12-30 en los tres contratos de prueba).
const RUTA_DE_DOCUMENTO_DATOS = 'https://community.secop.gov.co/Public/Archive/RetrieveFile/Index?DocumentId=<id>&InCommunity=False&InPaymentGateway=False&DocUniqueIdentifier='
const COLUMNAS_DOCUMENTO = 'id_documento,nombre_archivo,fecha_carga,url_descarga_documento'
const TOPE_DOCUMENTOS = 2000
const QUE_DOCUMENTOS = 'SECOP II - Archivos Descarga Historico'

type DocumentoConFecha = { readonly id: string; readonly nombre: string; readonly fecha: string }

function documentoDe(fila: Fila, recurso: string): DocumentoConFecha {
  const id = texto(fila['id_documento'])
  const nombre = texto(fila['nombre_archivo'])
  if (!id || !/^\d+$/.test(id)) throw new CanarioError(`${QUE_DOCUMENTOS} (recurso ${recurso}): una fila llegó sin un "id_documento" numérico`)
  if (!nombre) throw new CanarioError(`${QUE_DOCUMENTOS} (recurso ${recurso}): el documento ${id} llegó sin "nombre_archivo"`)
  const url = esReg(fila['url_descarga_documento']) ? texto(fila['url_descarga_documento']['url']) : undefined
  if (url !== RUTA_DE_DOCUMENTO_DATOS.replace('<id>', id)) {
    throw new CanarioError(`${QUE_DOCUMENTOS} (recurso ${recurso}): el documento ${id} trae otra URL de descarga («${url ?? 'ausente'}»); el conjunto cambió la ruta y no se puede armar una plantilla fiable.`)
  }
  return { id, nombre: sinDatosPersonales(nombre), fecha: diaDe(fila['fecha_carga']) ?? '' }
}

async function documentosEnDatos(id: string): Promise<ReadonlyArray<{ readonly nombre: string; readonly id: string }>> {
  const consulta = { $select: COLUMNAS_DOCUMENTO, $where: `n_mero_de_contrato=${literal(id)}`, $order: 'fecha_carga DESC, id_documento DESC', $limit: String(TOPE_DOCUMENTOS + 1) }
  const porConjunto = await Promise.all(DOCUMENTOS_HISTORICO.map(async (recurso) => {
    const filas = await filasDe(recurso, consulta, rotuloDe(QUE_DOCUMENTOS, recurso))
    if (filas.length > TOPE_DOCUMENTOS) throw new CanarioError(`${QUE_DOCUMENTOS} (recurso ${recurso}): el contrato ${id} supera los ${TOPE_DOCUMENTOS} documentos y la lista quedaría truncada`)
    return filas.map((f) => documentoDe(f, recurso))
  }))
  const unicos = new Map<string, DocumentoConFecha>()
  for (const d of porConjunto.flat()) if (!unicos.has(d.id)) unicos.set(d.id, d)
  return [...unicos.values()]
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || Number(b.id) - Number(a.id))
    .map(({ id: docId, nombre }) => ({ id: docId, nombre }))
}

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

const PLAZO_MS = 45_000
const FUENTE = 'API pública OCDS de ANCP-CCE (apiocds.colombiacompra.gov.co)'
const URL_RELEASE = 'https://apiocds.colombiacompra.gov.co/apiCCE-2.0/rest/release/id'
const PROCESO = /^CO1\.[A-Z0-9]+\.\d+$/
const ACEPTAR_HTML = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'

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

async function leerFichaDeDocumentos(ficha: string, referer: string): Promise<{ readonly lista: ReadonlyArray<{ readonly nombre: string; readonly id: string }> } | { readonly motivo: string }> {
  // Sin User-Agent de navegador: medido el 2026-12-30, community.secop.gov.co responde 403 (Azure WAF) a un cliente identificado y no se elude el cortafuegos.
  const r = await pedir(ficha, { plazo: PLAZO_MS, accept: ACEPTAR_HTML, cabeceras: { Referer: referer } })
  if (r.status !== 200) return { motivo: `la página respondió HTTP ${r.status}; el portal pudo limitar o bloquear el acceso automatizado` }
  if (esDesafio(r.cuerpo)) return { motivo: 'la ficha devolvió una página de desafío de seguridad (Azure WAF/ReCaptcha)' }
  return { lista: documentosDe(r.cuerpo) }
}

async function leerDocumentos(contrato: Contrato, ficha: string): Promise<Expediente['documentos']> {
  const sinLista = 'No se pudo leer la lista de documentos de la ficha original de SECOP II:'
  let motivoDatos: string
  try {
    const lista = await documentosEnDatos(contrato.id)
    if (lista.length) {
      return {
        plantilla: RUTA_DE_DOCUMENTO_DATOS,
        lista,
        aviso: `La lista de documentos se tomó de los conjuntos oficiales «SECOP II - Archivos Descarga Historico» de datos.gov.co (medido el 2026-12-30): son los archivos que SECOP II publicó para descarga y puede incluir documentos que ya no figuran en la ficha vigente. La descarga directa en community.secop.gov.co puede bloquear programas; si falla, abre el enlace en el navegador: ${ficha}.`,
      }
    }
    motivoDatos = `los conjuntos oficiales «SECOP II - Archivos Descarga Historico» de datos.gov.co no publican filas para el contrato ${contrato.id} (un vacío no prueba que no haya documentos)`
  } catch (e) {
    if (e instanceof CanarioError) throw e
    motivoDatos = `no se pudo leer la lista en los conjuntos «SECOP II - Archivos Descarga Historico» de datos.gov.co (${mensajeDe(e)})`
  }
  try {
    const leida = await leerFichaDeDocumentos(ficha, contrato.enlace ?? 'https://community.secop.gov.co/')
    if ('lista' in leida) return { plantilla: RUTA_DE_DOCUMENTO, lista: leida.lista }
    return { noLeidos: `${sinLista} ${leida.motivo}; además, ${motivoDatos}. Puedes revisar la ficha en ${ficha}.` }
  } catch (e) {
    if (e instanceof CanarioError) throw e
    return { noLeidos: `${sinLista} ${mensajeDe(e)}; además, ${motivoDatos}. Puedes revisar la ficha en ${ficha}.` }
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
  const [json, documentos] = await Promise.all([leerRelease(proceso), leerDocumentos(contrato, fichaOriginal)])
  const release =
    json === undefined
      ? { campos: [], sinRelease: `La API OCDS de ANCP-CCE no tiene el proceso ${proceso} de este contrato (HTTP 404): faltan planeación, adjudicación y ejecución. La ficha base de arriba sí es la publicada.` }
      : delRelease(json, contrato)
  return { ...release, fichaOriginal, documentos }
}

// Conjuntos de datos.gov.co que cuelgan de un contrato o de su proceso en SECOP II (medidos el 2026-12-25).
const ADICIONES = 'cb9c-h8sn'
const MODIFICACIONES = 'u8cx-r425'
const SUSPENSIONES = 'u99c-7mfm'
const PROCESOS = 'p6dx-8zbt'
const PROPONENTES = 'hgi6-6wh3'
const PROCESOS_POR_PORTAFOLIO = 20
const FILAS_CON_REPETIDAS = 100

const dias = (v: unknown): string | undefined => (Number(v) > 0 ? `${Number(v)} días` : undefined)
const valorPublicado = (v: unknown): string | undefined => (Number(v) > 0 ? `valor publicado ${valorLegible(String(Number(v)))}` : undefined)
const unidosRelacionados = (...partes: ReadonlyArray<string | undefined>): string => partes.filter(Boolean).join(' — ')

/** Las adiciones y sus modificaciones comparten identificador (CO1.CTRMOD): un renglón por cada una. */
async function cambios(id: string): Promise<ReadonlyArray<string>> {
  const donde = `id_contrato=${literal(id)}`
  const [adiciones, modificaciones] = await Promise.all([
    filasDelContrato(ADICIONES, { $where: donde, $order: 'fecharegistro DESC' }),
    filasDelContrato(MODIFICACIONES, { $select: 'identificador_modificacion,proposito_modificacion,valor_modificacion,dias_extendidos,estado_modificacion,fecha_de_aprobacion', $where: donde, $order: 'fecha_de_aprobacion DESC' }),
  ])
  const porId = new Map<string, Fila>(modificaciones.map((f) => [texto(f['identificador_modificacion']) ?? '', f]))
  const registradas = new Set(adiciones.map((f) => texto(f['identificador'])))
  const renglon = (a: Fila | undefined, m: Fila | undefined): string =>
    unidosRelacionados(
      diaDe(m?.['fecha_de_aprobacion']) ?? diaDe(a?.['fecharegistro']),
      texto(a?.['tipo']) ?? texto(m?.['estado_modificacion']),
      valorPublicado(m?.['valor_modificacion']),
      dias(m?.['dias_extendidos']),
      textoLibre(a?.['descripcion']) ?? textoLibre(m?.['proposito_modificacion']),
    )
  return [...adiciones.map((a) => renglon(a, porId.get(texto(a['identificador']) ?? ''))), ...modificaciones.filter((m) => !registradas.has(texto(m['identificador_modificacion']))).map((m) => renglon(undefined, m))]
}

async function suspensiones(id: string): Promise<ReadonlyArray<string>> {
  const columnas = 'tipo,fecha_de_aprobacion,proposito_de_la_modificacion'
  // El conjunto repite filas idénticas: se agrupan.
  const filas = await filasDelContrato(SUSPENSIONES, { $select: columnas, $group: columnas, $where: `id_contrato=${literal(id)}`, $order: 'fecha_de_aprobacion DESC', $limit: String(FILAS_CON_REPETIDAS) })
  return filas.map((f) => unidosRelacionados(diaDe(f['fecha_de_aprobacion']), texto(f['tipo']), textoLibre(f['proposito_de_la_modificacion'])))
}

async function proponentes(proceso: string | undefined): Promise<ReadonlyArray<string>> {
  if (!proceso) return []
  // El contrato nombra el portafolio (CO1.BDOS) y los proponentes, el proceso (CO1.REQ).
  const procesos = await filasDelContrato(PROCESOS, { $select: 'id_del_proceso', $where: `id_del_portafolio=${literal(proceso)}`, $limit: String(PROCESOS_POR_PORTAFOLIO) })
  const ids = procesos.flatMap((p) => texto(p['id_del_proceso']) ?? [])
  if (!ids.length) return []
  const filas = await filasDelContrato(PROPONENTES, { $select: 'proveedor,nit_proveedor', $group: 'proveedor,nit_proveedor', $where: `id_procedimiento in (${ids.map(literal).join(', ')})`, $order: 'proveedor' })
  return filas.map((f) => nombreConNit(f['proveedor'], f['nit_proveedor']))
}

const relacionadosSecop = ({ id, proceso }: Contrato): Promise<Relacionados> =>
  relacionadosDe([
    { etiqueta: 'Adiciones y modificaciones', recurso: ADICIONES, renglones: () => cambios(id) },
    { etiqueta: 'Suspensiones y reanudaciones', recurso: SUSPENSIONES, renglones: () => suspensiones(id) },
    { etiqueta: 'Proponentes del proceso', recurso: PROPONENTES, renglones: () => proponentes(proceso) },
  ])

const URL_CONJUNTO = conjuntoDe(RECURSO)
const QUE = rotuloDe('SECOP II', RECURSO)

function obligatorio(fila: Fila, campo: string): string {
  const v = texto(fila[campo])
  if (v === undefined) throw new CanarioError(`${QUE}: una fila llegó sin el campo "${campo}"`)
  return v
}

function enlaceDe(v: unknown): string | undefined {
  const url = typeof v === 'object' && v !== null && 'url' in v ? v.url : undefined
  return esUrlSecop(url) ? url : undefined
}

function contratoDe(fila: Fila): Contrato {
  const id = obligatorio(fila, 'id_contrato')
  if (!ID_CONTRATO.test(id)) throw new CanarioError(`${QUE}: "id_contrato" llegó con otra forma («${id}»)`)
  return {
    id,
    entidad: obligatorio(fila, 'nombre_entidad'),
    nitEntidad: texto(fila['nit_entidad']),
    referencia: texto(fila['referencia_del_contrato']),
    contratista: textoEntero(fila['proveedor_adjudicado']),
    nitContratista: texto(fila['tipodocproveedor']) === 'NIT' ? nitVisible(fila['documento_proveedor'], fila['proveedor_adjudicado']) : undefined,
    objeto: textoEntero(fila['objeto_del_contrato']),
    tipo: texto(fila['tipo_de_contrato']),
    modalidad: texto(fila['modalidad_de_contratacion']),
    fechaFirma: diaDe(fila['fecha_de_firma']),
    fechaInicio: diaDe(fila['fecha_de_inicio_del_contrato']),
    fechaFin: diaDe(fila['fecha_de_fin_del_contrato']),
    valor: texto(fila['valor_del_contrato']),
    estado: texto(fila['estado_contrato']),
    ubicacion: ubicacionDe(fila['ciudad'], fila['departamento']),
    proceso: texto(fila['proceso_de_compra']),
    enlace: enlaceDe(fila['urlproceso']),
    actualizado: diaDe(fila['ultima_actualizacion']),
  }
}

const contratos = async (consulta: Readonly<Record<string, string>>): Promise<Contrato[]> => (await filasDe(RECURSO, consulta, QUE)).map(contratoDe)

async function buscar(filtro: FiltroContratos): Promise<PaginaContratos> {
  const crudos = await contratos(consultaDeBusqueda(filtro))
  const vistos = new Set<string>()
  const unicos = crudos.filter((c) => !vistos.has(c.id) && vistos.add(c.id))
  return { contratos: unicos.slice(0, filtro.limite), hayMas: crudos.length > filtro.limite, repetidos: crudos.length - unicos.length }
}

export const SECOP: FuenteContratos = {
  descriptor: {
    clave: 'secop',
    dominio: 'contratacion',
    nombre: 'SECOP II (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura: 'Capa base (búsqueda y ficha): contratos electrónicos de SECOP II registrados desde su lanzamiento en la vista «SECOP II - Contratos Electrónicos» de datos.gov.co (recurso jbjy-vk9h): entidad, contratista, objeto, fechas, valor y estado publicados. Con el detalle ampliado (detallado) se consulta además la API OCDS oficial de ANCP-CCE (apiocds.colombiacompra.gov.co): planeación, proceso, condiciones, adjudicación, contrato, ejecución, entidad y expediente, y los documentos descargables se listan desde los conjuntos oficiales «SECOP II - Archivos Descarga Historico» de datos.gov.co (seis conjuntos, medidos el 2026-12-30); si el contrato no está allí, se intenta la ficha pública de SECOP II (community.secop.gov.co).',
    limitaciones: 'La capa base es datos.gov.co: no incluye SECOP I ni la Tienda Virtual; los datos los publica ANCP-CCE y pueden estar incompletos o actualizarse después; el valor base sale sin columna de moneda; el filtro por nombre casa cada palabra del nombre en el texto publicado. El detalle ampliado depende de la API OCDS y de la lista de documentos oficiales: los conjuntos «Archivos Descarga Historico» pueden incluir documentos que ya no figuran en la ficha vigente, y allí donde no publican filas la ficha HTML de community.secop.gov.co puede responder 403 (Azure WAF, medido el 2026-12-30): se devuelve un aviso con la URL, no una lista vacía silenciosa. La descarga directa de cada archivo en community.secop.gov.co da 403 a un cliente identificado: la respuesta entrega la ruta para abrirla en el navegador. La API OCDS puede no tener el release de un proceso: entonces sale la ficha base con un aviso. No se muestran cédulas, correos, teléfonos, direcciones ni identificadores de proveedores o personas: solo nombres públicos de entidad y proveedor y datos contractuales. No es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  },
  conjunto: URL_CONJUNTO,
  ejemploId: 'CO1.PCCNTR.4433833',
  advertencia:
    'Datos publicados por SECOP II (ANCP - Colombia Compra Eficiente) en datos.gov.co: pueden estar incompletos o haberse actualizado después de esta consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato; verifica en el enlace oficial. Valores tal como los publica SECOP, sin columna de moneda.',
  sobreVacio: 'Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado: SECOP II no cubre SECOP I (repite con fuente="secop_i") ni la Tienda Virtual.',
  esId: (id: string): boolean => ID_CONTRATO.test(id),
  buscar,
  leer: async (id: string): Promise<Contrato | undefined> => (await contratos(consultaDeFicha(id)))[0],
  expediente: expedienteDe,
  relacionados: relacionadosSecop,
}
