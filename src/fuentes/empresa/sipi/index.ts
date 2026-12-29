import { sinConsultarCedula, type FiltroEmpresa } from '../identidad.ts'
import { esPersonaJuridica, tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { type Pantalla, sesionWebForms } from '../../../nucleo/http/formularios.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'

/** Lo que distingue en SIPI a marcas, patentes y diseños; el resto del recorrido es el mismo. */
export type Clase = {
  readonly clave: 'sipi_marcas' | 'sipi_patentes' | 'sipi_disenos'
  readonly nombre: string
  readonly plural: string
  readonly menu: string
  readonly control: string
  readonly campoTexto: string
  // La columna de fecha por la que se ordena para que lo más reciente salga primero.
  readonly orden: string
  readonly rotuloOrden: string
}

export const CLASES: ReadonlyArray<Clase> = [
  { clave: 'sipi_marcas', nombre: 'SIC — marcas y signos distintivos (SIPI)', plural: 'signos distintivos', menu: 'lnkTMSearch', control: 'ctrlTMSearch', campoTexto: 'txtDeno', orden: 'DTRENEWAL', rotuloOrden: 'por vigencia, de la más lejana a la más antigua' },
  { clave: 'sipi_patentes', nombre: 'SIC — patentes (SIPI)', plural: 'patentes y trazados', menu: 'lnkPTSearch', control: 'ctrlPTSearch', campoTexto: 'txtTitle', orden: 'PatentDate', rotuloOrden: 'de la presentada más recientemente a la más antigua' },
  { clave: 'sipi_disenos', nombre: 'SIC — diseños industriales (SIPI)', plural: 'diseños industriales', menu: 'lnkDSSearch', control: 'ctrlDSSearch', campoTexto: 'txtTitle', orden: 'DesignDate', rotuloOrden: 'del presentado más recientemente al más antiguo' },
]

const QUE_TABLA = 'SIPI (SIC)'
const POR_PAGINA = 50

/** Una fila del listado de SIPI con sus columnas tal como las rotula; `titulares` ya separados. */
export type Expediente = {
  readonly numero: string
  readonly titulo: string
  readonly estado: string
  readonly titulares: ReadonlyArray<string>
  readonly otros: ReadonlyArray<readonly [string, string]>
}

export type Resultados = { readonly total: number; readonly filas: ReadonlyArray<Expediente>; readonly porPagina: number }

// Las columnas que cambian entre marcas, patentes y diseños; las ausentes en una clase se saltan.
const OTRAS = [['Certificado', 'Certificado'], ['Fecha de presentación', 'Presentada'], ['Vigencia', 'Vigencia hasta'], ['Clase', 'Clase Niza']] as const

const columnasDe = (cabecera: ReadonlyArray<string>) => {
  const de = (prefijo: string): number => cabecera.findIndex((c) => c.startsWith(prefijo))
  const indices = { numero: de('Expediente'), titulo: cabecera.findIndex((c) => /^(Denominaci|T[ií]tulo)/.test(c)), estado: de('Estado'), titulares: de('Titular') }
  if (Object.values(indices).includes(-1)) throw new CanarioError(`${QUE_TABLA}: el listado ya no trae las columnas Expediente, denominación o título, Estado y Titular`)
  return indices
}

function expedienteDe(celdas: ReadonlyArray<Nodo>, cabecera: ReadonlyArray<string>): Expediente {
  const i = columnasDe(cabecera)
  const texto = (n: number): string => colapsarEspacios(celdas[n]?.text() ?? '')
  const otros = OTRAS.flatMap(([columna, rotulo]) => {
    const valor = texto(cabecera.findIndex((c) => c.startsWith(columna)))
    return valor ? [[rotulo, valor] as const] : []
  })
  const titulares = (celdas[i.titulares]?.textoConSaltos() ?? '').split('\n').map(colapsarEspacios).filter(Boolean)
  return { numero: texto(i.numero), titulo: texto(i.titulo), estado: texto(i.estado), titulares, otros }
}

/** El listado de una clase; sin tabla, solo es «sin resultados» si el panel de resultados sigue ahí y vacío. */
export function resultadosDe(html: string, { control }: Clase): Resultados {
  const pagina = cargar(html)
  const prefijo = `#MainContent_${control}`
  const unico = expedienteDeDetalle(pagina, control)
  if (unico) return { total: 1, filas: [unico], porPagina: POR_PAGINA }
  const panel = pagina.find(`${prefijo}_upProcList`)
  if (!panel.length) throw new CanarioError(`${QUE_TABLA}: la respuesta ya no trae el panel de resultados`)
  const total = Number(/\d+/.exec(pagina.find(`${prefijo}_ctrlProcList_hdrNbItems`).text())?.[0] ?? 0)
  const tabla = pagina.find(`${prefijo}_ctrlProcList_gvwIPCases`)
  if (!tabla.length) {
    if (total) throw new CanarioError(`${QUE_TABLA}: anuncia ${total} resultados pero no trae la tabla`)
    return { total: 0, filas: [], porPagina: POR_PAGINA }
  }
  const cabecera = tabla.find('th').mapa((th) => colapsarEspacios(th.text()))
  // El paginador es una fila más: las de datos son las que enlazan su expediente.
  const filas = tabla.find('tr').mapa((tr) => (tr.find('a[id*=lnkBtnCaseBrowser]').length ? expedienteDe(tr.children('td').mapa((td) => td), cabecera) : null))
  if (!filas.length) throw new CanarioError(`${QUE_TABLA}: la tabla de resultados ya no trae filas con expediente`)
  return { total, filas, porPagina: POR_PAGINA }
}

const QUE = 'SIPI (SIC), ficha del expediente'

// Solo se leen las columnas del nombre: la tabla trae además identificación y dirección. Con nombre de pila es una persona natural.
function titularesDe(tabla: Nodo): ReadonlyArray<string> {
  const cabecera = tabla.find('th').mapa((th) => colapsarEspacios(th.text()))
  const [nombres, apellidos] = ['Nombre(s)', 'Apellido(s)'].map((c) => cabecera.indexOf(c))
  if (nombres === undefined || apellidos === undefined || nombres < 0 || apellidos < 0) throw new CanarioError(`${QUE}: la tabla de solicitantes ya no trae Nombre(s) y Apellido(s)`)
  return tabla.find('tr').mapa((tr) => {
    const celdas = tr.children('td').mapa((td) => colapsarEspacios(td.text()))
    const razon = celdas[apellidos]
    return razon ? (celdas[nombres] ? 'persona natural' : razon) : null
  })
}

// Los mismos datos que trae el listado, con el sufijo de su rótulo en la ficha.
const ROTULADOS = [['lblRegNr', 'Certificado'], ['lblDtFiled', 'Presentada'], ['lblDtExpiration', 'Vigencia hasta']] as const

function otrosDe(pagina: Nodo, prefijo: string): ReadonlyArray<readonly [string, string]> {
  const clases = pagina.find(`${prefijo}_hdrClassif_lblheader`).closest('div').parent().find('tr').mapa((tr) => /^\d{1,2}$/.exec(colapsarEspacios(tr.children('td').first().text()))?.[0])
  const datos = ROTULADOS.map(([sufijo, rotulo]) => [rotulo, colapsarEspacios(pagina.find(`${prefijo}_${sufijo}`).closest('td').next('td').text())] as const)
  return [...datos, ['Clase Niza', [...new Set(clases)].join(', ')] as const].filter(([, valor]) => valor)
}

/** La ficha a la que SIPI salta cuando una búsqueda tiene un solo resultado; `undefined` si la página no es una. */
export function expedienteDeDetalle(pagina: Nodo, control: string): Expediente | undefined {
  const prefijo = `#MainContent_${control.replace('Search', '')}`
  const estado = pagina.find(`${prefijo}_lblCurrentStatus`)
  if (!estado.length) return undefined
  // El título de la página es «número - tipo - denominación».
  const [numero = '', tipo = '', ...denominacion] = colapsarEspacios(pagina.find('title').text()).split(' - ')
  const duenos = pagina.find(`${prefijo}_ctrlApplicant_ctrlOwner_gvCustomers`)
  const tabla = duenos.find('td').length ? duenos : pagina.find(`${prefijo}_ctrlApplicant_ctrlApplicant_gvCustomers`)
  if (!numero || !tabla.length) throw new CanarioError(`${QUE}: ya no trae el número en el título o la tabla de solicitantes`)
  return { numero, titulo: denominacion.join(' - '), estado: colapsarEspacios(estado.text()), titulares: titularesDe(tabla), otros: [...(tipo ? [['Tipo', tipo] as const] : []), ...otrosDe(pagina, prefijo)] }
}

// Sin credenciales ni captcha: es la consulta que SIPI ofrece sin iniciar sesión (medido el 2026-12-25).
export const PORTAL_SIPI = 'https://sipi.sic.gov.co/sipi/Extra/Default.aspx'
const ORIGEN = { nombre: 'SIPI (SIC)', dominios: ['https://sipi.sic.gov.co'] }
const CLIENTE = 'ctl00$MainContent$ctrlCustomerSearch'

type Sesion = ReturnType<typeof sesionWebForms>

const criterio = ({ control }: Clase): string => `ctl00$MainContent$${control}`

function exigirEn({ html }: Pantalla, selector: string, paso: string): void {
  if (!cargar(html).find(selector).length) throw new CanarioError(`SIPI (SIC): tras ${paso} ya no aparece ${selector}`)
}

async function avanzada(clase: Clase): Promise<{ sesion: Sesion; pantalla: Pantalla }> {
  const sesion = sesionWebForms(ORIGEN, PORTAL_SIPI)
  const sencilla = await sesion.enviar(await sesion.abrir(), `ctl00$MainContent$${clase.menu}`)
  exigirEn(sencilla, `#MainContent_${clase.control}_lnkAdvanceSearch`, 'abrir la búsqueda')
  const pantalla = await sesion.enviar(sencilla, `${criterio(clase)}$lnkAdvanceSearch`)
  exigirEn(pantalla, `#MainContent_${clase.control}_lnkbtnSearch`, 'pedir la búsqueda avanzada')
  return { sesion, pantalla }
}

/** Las casillas de los solicitantes cuyo número es el NIT, con o sin dígito de verificación; la dirección que trae la tabla no se lee. */
function casillasDe({ html }: Pantalla, nit: string): ReadonlyArray<string> {
  const pagina = cargar(html)
  const tabla = pagina.find('#MainContent_ctrlCustomerSearch_ctrlCustomerList_gvCustomers')
  if (!tabla.length) {
    if (!pagina.find('#MainContent_ctrlCustomerSearch_upCustomerList').length) throw new CanarioError('SIPI (SIC): la búsqueda de solicitantes ya no trae su panel')
    return []
  }
  const columna = tabla.find('th').mapa((th) => colapsarEspacios(th.text())).findIndex((c) => c.startsWith('Número de identificación'))
  if (columna < 0) throw new CanarioError('SIPI (SIC): la tabla de solicitantes ya no trae el número de identificación')
  return tabla.find('tr').mapa((tr) => {
    const numero = tr.children('td').mapa((td) => td.text().replace(/\D/g, ''))[columna] ?? ''
    const casilla = tr.find('input[name]').attr('name')
    return casilla && numero.startsWith(nit) && numero.length <= nit.length + 1 ? casilla : null
  })
}

/** Lo que un NIT tiene registrado como solicitante o titular, con lo más reciente primero. */
export async function porTitular(clase: Clase, nit: string): Promise<Resultados | undefined> {
  const { sesion, pantalla } = await avanzada(clase)
  const solicitantes = await sesion.enviar(pantalla, `${criterio(clase)}$ApplicantOwnerList$lnkBtnSearch`)
  exigirEn(solicitantes, '#MainContent_ctrlCustomerSearch_lnkbtnSearch', 'abrir la búsqueda de solicitantes')
  const hallados = await sesion.enviar(solicitantes, `${CLIENTE}$lnkbtnSearch`, { [`${CLIENTE}$ddlIdType`]: 'NI', [`${CLIENTE}$tbCodeNr`]: nit })
  const casillas = casillasDe(hallados, nit)
  if (!casillas.length) return undefined
  const elegidos = await sesion.enviar(hallados, 'ctl00$masterNavigation$btnSelect', Object.fromEntries(casillas.map((c) => [c, 'on'])))
  let listado = await sesion.enviar(elegidos, `${criterio(clase)}$lnkbtnSearch`)
  const primera = resultadosDe(listado.html, clase)
  if (primera.total <= 1) return primera
  // El primer clic en la columna ordena de la más antigua y el segundo, al revés.
  for (let clic = 0; clic < 2; clic++) listado = await sesion.enviar(listado, `${criterio(clase)}$ctrlProcList$gvwIPCases`, { __EVENTARGUMENT: `Sort$${clase.orden}` })
  return resultadosDe(listado.html, clase)
}

type Pedido = { readonly campo: string; readonly valor: string; readonly pagina?: number }

/** Lo que casa con un campo del formulario (denominación, título o expediente), en la página pedida de 50. */
export async function porCampo(clase: Clase, { campo, valor, pagina = 1 }: Pedido): Promise<Resultados> {
  const { sesion, pantalla } = await avanzada(clase)
  let listado = await sesion.enviar(pantalla, `${criterio(clase)}$lnkbtnSearch`, { [`${criterio(clase)}$${campo}`]: valor })
  if (pagina > 1 && resultadosDe(listado.html, clase).total > (pagina - 1) * resultadosDe(listado.html, clase).porPagina) {
    listado = await sesion.enviar(listado, `${criterio(clase)}$ctrlProcList$gvwIPCases`, { __EVENTARGUMENT: `Page$${pagina}` })
  }
  return resultadosDe(listado.html, clase)
}

const LINEAS_EN_FICHA = 25
// El identificador de un expediente lleva prefijo para no confundirse con un NIT (los radicados anteriores a 1992 son solo cifras).
const ID_EXPEDIENTE = /^exp-((?:\d{8,10})|(?:[A-Z]{2}\d{4}\/\d{7}))$/

/** Los titulares que son sin duda personas jurídicas; de los demás solo se dice cuántos son. */
function titularesVisibles({ titulares }: Expediente): string | undefined {
  const juridicas = titulares.filter(esPersonaJuridica)
  if (!juridicas.length) return undefined
  const otros = titulares.length - juridicas.length
  return `${juridicas.join('; ')}${otros ? ` y ${otros} titular(es) no mostrado(s), que pueden ser personas naturales` : ''}`
}

const registroDe = (e: Expediente, titulares: string): Registro => ({
  id: `exp-${e.numero}`,
  titulo: e.titulo || '(sin denominación: signo figurativo)',
  datos: [['Expediente', e.numero], ['Estado', e.estado], ['Titular', titulares], ...e.otros],
  enlace: PORTAL_SIPI,
})

const lineaDe = (e: Expediente): string => [e.numero, e.titulo || '(figurativa)', e.estado, ...e.otros.map(([r, v]) => `${r} ${v}`)].join(' · ')

function fichaDeTitular(clase: Clase, nit: string, { total, filas }: Resultados): Registro {
  const nombres = [...new Set(filas.flatMap((f) => f.titulares).filter(esPersonaJuridica))]
  const vistas = filas.slice(0, LINEAS_EN_FICHA)
  const titulo = nombres[0] ?? `Titular con NIT ${nit}`
  const lista: Dato = [`${vistas.length} de ${total} (${clase.rotuloOrden})`, total ? `\n${vistas.map(lineaDe).join('\n')}` : `SIPI no lista ${clase.plural} de este titular.`]
  return { id: nit, titulo, datos: [['NIT', nit], [`Total de ${clase.plural}`, String(total)], lista], enlace: PORTAL_SIPI, notas: total > vistas.length ? [`Faltan ${total - vistas.length}: búscalos por denominación o en el portal.`] : undefined }
}

async function buscarEn(clase: Clase, { nombre }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  const porPagina = 50
  const pagina = Math.floor(desde / porPagina) + 1
  const { total, filas } = await porCampo(clase, { campo: clase.campoTexto, valor: nombre, pagina })
  const tramo = filas.slice(desde % porPagina, (desde % porPagina) + cuantos)
  const registros = tramo.flatMap((e) => {
    const titulares = titularesVisibles(e)
    return titulares ? [registroDe(e, titulares)] : []
  })
  const omitidos = tramo.length - registros.length
  const nota = `SIPI halla ${total} con esa denominación o título.${omitidos ? ` Se omiten ${omitidos} de esta página: su titular puede ser una persona natural.` : ''}`
  return { registros, hayMas: total > desde + cuantos, nota }
}

async function leerEn(clase: Clase, id: string): Promise<Registro | undefined> {
  const expediente = ID_EXPEDIENTE.exec(id)?.[1]
  if (expediente !== undefined) {
    const { filas } = await porCampo(clase, { campo: 'txtAppNr', valor: expediente })
    const hallado = filas.find((f) => f.numero === expediente)
    const titulares = hallado && titularesVisibles(hallado)
    return hallado && titulares ? registroDe(hallado, titulares) : undefined
  }
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, PORTAL_SIPI)
  const resultados = await porTitular(clase, id)
  return resultados && fichaDeTitular(clase, id, resultados)
}

const portalDe = (clase: Clase): Portal<FiltroEmpresa> => ({
  descriptor: {
    clave: clase.clave,
    dominio: 'empresa',
    nombre: clase.nombre,
    portal: PORTAL_SIPI,
    cobertura: `Los ${clase.plural} de la base de propiedad industrial de la SIC: por NIT, los del titular (total y los ${LINEAS_EN_FICHA} primeros); por nombre, los que lleven esas palabras en la denominación o el título, con titular, estado y fechas.`,
    limitaciones: `Se consulta solo con fuente="${clase.clave}". Los titulares que pueden ser personas naturales no se muestran; son de la base SIPI y no certifican vigencia ni titularidad: verifica en el expediente.`,
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '860005224',
  esId: (id) => tieneFormaDeSociedad(id) || ID_EXPEDIENTE.test(id),
  buscar: (filtro, tramo) => buscarEn(clase, filtro, tramo),
  leer: (id) => leerEn(clase, id),
})

export const PORTALES_SIPI: ReadonlyArray<Portal<FiltroEmpresa>> = CLASES.map(portalDe)
