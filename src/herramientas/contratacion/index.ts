/** Herramienta `contratacion`: búsqueda de contratos publicados y ficha por `ref`, sin estado entre llamadas. */
import { escribirFichaDeDominio, escribirListadoDeDominio, type ResultadoFuente } from '../../nucleo/respuesta/dominio.ts'
import { SECOP, type FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'
import type { Parametros } from './esquema.ts'
import { pedidoDe } from './pedido.ts'
import { fichaDetalladaDe } from './detallada.ts'
import { ADVERTENCIA, elementoDe, fichaDe, filtrosDe, SOBRE_VACIO } from './vista.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const cabecera = { clave: SECOP.descriptor.clave, nombre: SECOP.descriptor.nombre }

// Un fallo de la fuente se devuelve como sección «fallo», no como excepción: el escritor común lo presenta
// como un portal que falló y no como un vacío, para que quien llama no lo confunda con «no hay contratos».
async function consultar(filtro: FiltroContratos): Promise<ResultadoFuente> {
  try {
    const r = await SECOP.buscar(filtro)
    const nota = r.repetidos ? `Omití ${r.repetidos} fila(s) repetida(s) por identificador.` : undefined
    if (!r.contratos.length) return { ...cabecera, clase: 'vacio', ...(nota ? { nota } : {}) }
    const elementos = r.contratos.map((c) => elementoDe(c, SECOP.descriptor, SECOP.conjunto))
    return { ...cabecera, clase: 'resultados', elementos, hayMas: r.hayMas, ...(nota ? { nota } : {}) }
  } catch (e) {
    return { ...cabecera, clase: 'fallo', motivo: e instanceof Error ? e.message : String(e) }
  }
}

/** @example escribir({ entidad: '890.201.222-0', desde: '2024-01-01', limite: 5 }) */
export async function escribir(p: Parametros): Promise<string> {
  const pedido = pedidoDe(p)
  if (pedido.clase === 'ficha') {
    const contrato = await SECOP.leer(pedido.id)
    if (!contrato) {
      throw new Error(
        `${SECOP.descriptor.nombre} respondió sin el contrato ${pedido.id}: pudo retirarse o cambiar de ` +
          `identificador después del listado. No prueba que no exista; búscalo de nuevo o revisa ${SECOP.conjunto}.`,
      )
    }
    // Sin try/catch: si el expediente original falla, el error llega al cliente con su mensaje, no una ficha vacía.
    if (pedido.detallado) {
      const detalle = await SECOP.detallar(contrato)
      return escribirFichaDeDominio(fichaDetalladaDe(contrato, detalle, SECOP.descriptor, SECOP.conjunto))
    }
    return escribirFichaDeDominio(fichaDe(contrato, SECOP.descriptor, SECOP.conjunto))
  }
  const resultado = await consultar(pedido.filtro)
  return escribirListadoDeDominio({
    filtros: filtrosDe(pedido.filtro),
    fuentes: [resultado],
    pagina: pedido.filtro.pagina,
    sobreVacio: SOBRE_VACIO,
    advertencia: ADVERTENCIA,
  })
}
