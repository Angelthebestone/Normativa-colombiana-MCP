import { SECOP, type FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { escribirFichaDeDominio, escribirListadoDeDominio, type ResultadoFuente } from '../../nucleo/respuesta/dominio.ts'
import type { Parametros } from './esquema.ts'
import { filtroDe, idDeFicha } from './pedido.ts'
import { ADVERTENCIA, elementoDe, fichaDe, filtrosDe } from './vista.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const { clave, nombre } = SECOP.descriptor
const SOBRE_VACIO = 'Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado: SECOP II no cubre SECOP I ni la Tienda Virtual.'

async function consultar(filtro: FiltroContratos): Promise<ResultadoFuente> {
  try {
    const r = await SECOP.buscar(filtro)
    const nota = r.repetidos ? `Omití ${r.repetidos} fila(s) repetida(s) por identificador.` : undefined
    return { clave, nombre, elementos: r.contratos.map(elementoDe), hayMas: r.hayMas, nota }
  } catch (e) {
    return { clave, nombre, fallo: mensajeDe(e) }
  }
}

export async function escribir(p: Parametros): Promise<string> {
  if (p.ref === undefined) {
    const filtro = filtroDe(p)
    return escribirListadoDeDominio({ filtros: filtrosDe(filtro), fuentes: [await consultar(filtro)], pagina: filtro.pagina, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
  }
  const id = idDeFicha(p.ref, p)
  const contrato = await SECOP.leer(id)
  if (!contrato) {
    throw new Error(`${nombre} respondió sin el contrato ${id}: pudo retirarse o cambiar de identificador después del listado. No prueba que no exista; búscalo de nuevo o revisa ${SECOP.conjunto}.`)
  }
  return escribirFichaDeDominio(fichaDe(contrato, p.detallado ? await SECOP.expediente(contrato) : undefined))
}
