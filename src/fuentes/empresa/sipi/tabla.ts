import type { Nodo } from '../../../nucleo/html/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Clase } from './clases.ts'
import { expedienteDeDetalle } from './detalle.ts'

const QUE = 'SIPI (SIC)'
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
  if (Object.values(indices).includes(-1)) throw new CanarioError(`${QUE}: el listado ya no trae las columnas Expediente, denominación o título, Estado y Titular`)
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
  if (!panel.length) throw new CanarioError(`${QUE}: la respuesta ya no trae el panel de resultados`)
  const total = Number(/\d+/.exec(pagina.find(`${prefijo}_ctrlProcList_hdrNbItems`).text())?.[0] ?? 0)
  const tabla = pagina.find(`${prefijo}_ctrlProcList_gvwIPCases`)
  if (!tabla.length) {
    if (total) throw new CanarioError(`${QUE}: anuncia ${total} resultados pero no trae la tabla`)
    return { total: 0, filas: [], porPagina: POR_PAGINA }
  }
  const cabecera = tabla.find('th').mapa((th) => colapsarEspacios(th.text()))
  // El paginador es una fila más: las de datos son las que enlazan su expediente.
  const filas = tabla.find('tr').mapa((tr) => (tr.find('a[id*=lnkBtnCaseBrowser]').length ? expedienteDe(tr.children('td').mapa((td) => td), cabecera) : null))
  if (!filas.length) throw new CanarioError(`${QUE}: la tabla de resultados ya no trae filas con expediente`)
  return { total, filas, porPagina: POR_PAGINA }
}
