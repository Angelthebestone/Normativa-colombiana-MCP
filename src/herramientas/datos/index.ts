import { PORTALES_DATOS } from '../../fuentes/datos/catalogo.ts'
import { buscarEnDominio, leerDeDominio } from '../../nucleo/dominios/consulta.ts'
import { abrirRef, exigirModo, paginacionDe, portalesDe, rangoDeFechas } from '../../nucleo/dominios/pedido.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Parametros } from './esquema.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const MODOS = 'Búsqueda: palabras, tema o fuente, con limite y pagina. Consulta: ref, con palabras, desde, hasta, territorio, limite y pagina.'
const ADVERTENCIA = 'Cifras tal como las publica el proveedor de cada dataset: aquí no se suman, promedian ni completan, y no son una certificación estadística. Verifica en el enlace oficial.'
const SOBRE_VACIO = 'Un vacío no prueba que no existan datos del tema.'

export async function escribir(p: Parametros): Promise<string> {
  const { limite, pagina } = paginacionDe(p, 5)
  if (p.ref !== undefined) {
    exigirModo(p, ['tema', 'fuente'], 'consulta', MODOS)
    const { desde, hasta } = rangoDeFechas(p)
    const { portal, id } = abrirRef(p.ref, 'datos', PORTALES_DATOS)
    const { territorio, palabras } = p
    return leerDeDominio({ modo: 'consulta', portales: [portal], id, extra: { desde, hasta, territorio, palabras, tramo: { desde: (pagina - 1) * limite, cuantos: limite } }, titulo: `Dataset ${id}`, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
  }
  exigirModo(p, ['desde', 'hasta', 'territorio'], 'búsqueda', MODOS)
  const { palabras, tema, fuente } = p
  exigir(palabras || tema || fuente, `Falta palabras, tema o fuente. ${MODOS} No se consultó ningún portal.`)
  const filtros = [palabras && `palabras «${palabras}»`, tema && `tema «${tema}»`, fuente && `fuente ${fuente}`, `limite ${limite}`].filter(Boolean).join('; ')
  return buscarEnDominio({ limite, pagina, portales: portalesDe(PORTALES_DATOS, fuente), filtro: { palabras, tema, fuente }, filtros, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
}
