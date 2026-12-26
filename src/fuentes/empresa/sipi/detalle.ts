import type { Nodo } from '../../../nucleo/html/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Expediente } from './tabla.ts'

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
