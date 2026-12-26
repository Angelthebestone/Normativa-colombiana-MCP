import type { FiltroContratos, FuenteContratos } from '../../fuentes/contratacion/catalogo.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { escribirFichaDeDominio, escribirListadoDeDominio, type ResultadoFuente } from '../../nucleo/respuesta/dominio.ts'
import type { Parametros } from './esquema.ts'
import { destinoDe, fichaPedida, filtroDe } from './pedido.ts'
import { escribirFichaSuelta, escribirSuelta } from './sueltas.ts'
import { elementoDe, fichaDe, filtrosDe, paginaDeDocumentos } from './vista.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

async function consultar(fuente: FuenteContratos, filtro: FiltroContratos): Promise<ResultadoFuente> {
  const { clave, nombre } = fuente.descriptor
  if (!activa(clave)) return { clave, nombre, omitida: avisoApagada(clave, nombre) }
  try {
    const r = await fuente.buscar(filtro)
    const nota = r.repetidos ? `Omití ${r.repetidos} fila(s) repetida(s) por identificador.` : undefined
    return { clave, nombre, elementos: r.contratos.map((c) => elementoDe(fuente, c)), hayMas: r.hayMas, nota }
  } catch (e) {
    return { clave, nombre, fallo: mensajeDe(e) }
  }
}

export async function escribir(p: Parametros): Promise<string> {
  if (p.ref === undefined) {
    const destino = destinoDe(p.fuente)
    const filtro = filtroDe(p, 'suelta' in destino)
    if ('suelta' in destino) return escribirSuelta(destino, filtro)
    const { fuente } = destino
    const { sobreVacio, advertencia } = fuente
    return escribirListadoDeDominio({ filtros: filtrosDe(filtro), fuentes: [await consultar(fuente, filtro)], pagina: filtro.pagina, sobreVacio, advertencia })
  }
  const pedida = fichaPedida(p.ref, p)
  if ('portal' in pedida) return escribirFichaSuelta(pedida.portal, pedida.id)
  const { fuente, id } = pedida
  const { clave, nombre } = fuente.descriptor
  if (!activa(clave)) return avisoApagada(clave, nombre)
  const contrato = await fuente.leer(id)
  if (!contrato) {
    throw new Error(`${nombre} respondió sin el contrato ${id}: pudo retirarse o cambiar de identificador después del listado. No prueba que no exista; búscalo de nuevo o revisa ${fuente.conjunto}.`)
  }
  if (p.pagina !== undefined && p.pagina > 1) {
    exigir(fuente.expediente, `«pagina» recorre los documentos del expediente de SECOP II y ${nombre} no los publica por API: están en ${contrato.enlace ?? fuente.conjunto}.`)
    return escribirFichaDeDominio(paginaDeDocumentos(fuente, contrato, await fuente.expediente(contrato), p.pagina))
  }
  const [expediente, relacionados] = p.detallado ? await Promise.all([fuente.expediente?.(contrato), fuente.relacionados(contrato)]) : []
  return escribirFichaDeDominio(fichaDe(fuente, contrato, { expediente, relacionados }))
}
