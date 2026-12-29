import { pedirOk } from '../../../nucleo/http/index.ts'
import { leerHtml } from '../../../nucleo/html/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Linea } from '../tipos.ts'

export const ALERTAS = 'https://www.accessdata.fda.gov/cms_ia/country_CO.html'
const QUIEN = 'FDA (import alerts de Colombia)'

/** Las alertas de importación de la FDA que nombran a Colombia; no están ordenadas por código arancelario. */
export async function alertasDeColombia(): Promise<ReadonlyArray<Linea>> {
  const { cuerpo } = await pedirOk(QUIEN, ALERTAS)
  const lineas: Linea[] = []
  leerHtml(cuerpo).find('tr').cada((tr) => {
    const celdas = tr.find('td').mapa((td) => colapsarEspacios(td.text()))
    const [numero, tipo, fecha, nombre] = celdas
    if (!numero || !/^\d{2}-\d+/.test(numero) || !nombre) return
    const enlace = tr.find('a').attr('href') ?? ''
    lineas.push({
      titulo: `Alerta de importación ${numero}: ${nombre}`,
      datos: [['Tipo', tipo], ['Publicada', fecha]],
      enlace: new URL(enlace || ALERTAS, ALERTAS).toString(),
    })
  })
  if (!lineas.length) throw new CanarioError(`${QUIEN}: la tabla de alertas ya no tiene la forma esperada`)
  return lineas
}
