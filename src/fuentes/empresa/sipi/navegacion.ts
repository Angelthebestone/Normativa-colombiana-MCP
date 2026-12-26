import { sesionWebForms, type Pantalla } from '../../../nucleo/http/webforms.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Clase } from './clases.ts'
import { resultadosDe, type Resultados } from './tabla.ts'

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
