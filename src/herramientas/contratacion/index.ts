/** Herramienta `contratacion`: búsqueda de contratos publicados y ficha por `ref`, sin estado entre llamadas. */
import { escribirFichaDeDominio, escribirListadoDeDominio, type ResultadoFuente } from '../../nucleo/respuesta/dominio.ts'
import type { FiltroContratos, FuenteContratos } from '../../fuentes/contratacion/catalogo.ts'
import type { Parametros } from './esquema.ts'
import { pedidoDe } from './pedido.ts'
import { ADVERTENCIA, elementoDe, fichaDe, filtrosDe, SOBRE_VACIO } from './vista.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const nombre = (f: FuenteContratos) => ({ clave: f.descriptor.clave, nombre: f.descriptor.nombre })

// Una fuente que falla no tumba a las demás: su sección dice el fallo y las otras traen sus resultados.
async function consultar(f: FuenteContratos, filtro: FiltroContratos): Promise<ResultadoFuente> {
  try {
    const r = await f.buscar(filtro)
    const nota = r.repetidos ? `Omití ${r.repetidos} fila(s) repetida(s) por identificador.` : undefined
    if (!r.contratos.length) return { ...nombre(f), clase: 'vacio', ...(nota ? { nota } : {}) }
    const elementos = r.contratos.map((c) => elementoDe(c, f))
    return { ...nombre(f), clase: 'resultados', elementos, hayMas: r.hayMas, ...(nota ? { nota } : {}) }
  } catch (e) {
    return { ...nombre(f), clase: 'fallo', motivo: e instanceof Error ? e.message : String(e) }
  }
}

/** @example escribir({ entidad: '890.201.222-0', desde: '2024-01-01', limite: 5 }) */
export async function escribir(p: Parametros): Promise<string> {
  const pedido = pedidoDe(p)
  if (pedido.clase === 'ficha') {
    const contrato = await pedido.fuente.leer(pedido.id)
    if (!contrato) {
      throw new Error(
        `${pedido.fuente.descriptor.nombre} respondió sin el contrato ${pedido.id}: pudo retirarse o cambiar de ` +
          `identificador después del listado. No prueba que no exista; búscalo de nuevo o revisa ${pedido.fuente.conjunto}.`,
      )
    }
    return escribirFichaDeDominio(fichaDe(contrato, pedido.fuente))
  }
  const consultas = pedido.consultadas.map((f) => consultar(f, pedido.filtro))
  const desactivadas = pedido.desactivadas.map((f): ResultadoFuente => ({ ...nombre(f), clase: 'desactivada' }))
  return escribirListadoDeDominio({
    filtros: filtrosDe(pedido.filtro),
    fuentes: [...(await Promise.all(consultas)), ...desactivadas],
    pagina: pedido.filtro.pagina,
    sobreVacio: SOBRE_VACIO,
    advertencia: ADVERTENCIA,
  })
}
