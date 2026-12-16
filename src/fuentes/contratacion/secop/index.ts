/** SECOP II en dos capas: datos.gov.co para búsqueda y ficha base; API OCDS y ficha pública para el detalle ampliado. */
import { pedir } from '../../../nucleo/http/index.ts'
import { descriptorPublico } from '../../../nucleo/dominios/tipos.ts'
import type { Contrato, FiltroContratos, PaginaContratos } from '../tipos.ts'
import { URL_CONJUNTO, urlDeBusqueda, urlDeFicha } from './consulta.ts'
import { detallar } from './detalle.ts'
import { contratoDe, filasDe, ID_CONTRATO } from './mapeo.ts'

// Medido el 2026-12-15: con $q, 0,5–1 s; por NIT ordenado por fecha y sin caché del portal, 5–22 s y una vez
// más de 30 s. Ordenar por :id baja a 0,6 s pero mezcla años, y la API v3 de la web exige token: se descartaron.
const PLAZO_MS = 60_000

async function filas(url: string): Promise<ReadonlyArray<Contrato>> {
  const r = await pedir(url, PLAZO_MS, 'application/json')
  return filasDe(r.status, r.cuerpo).map(contratoDe)
}

/** Un identificador repetido no se muestra dos veces ni gasta un puesto del límite. O(n) con un Set. */
function sinRepetidos(contratos: ReadonlyArray<Contrato>): { unicos: Contrato[]; repetidos: number } {
  const vistos = new Set<string>()
  const unicos = contratos.filter((c) => !vistos.has(c.id) && vistos.add(c.id))
  return { unicos, repetidos: contratos.length - unicos.length }
}

async function buscar(filtro: FiltroContratos): Promise<PaginaContratos> {
  const crudas = await filas(urlDeBusqueda(filtro))
  const { unicos, repetidos } = sinRepetidos(crudas)
  // Se pidieron limite + 1 filas: si llegaron todas hay otra página, aunque una repetida deje menos únicas.
  return { contratos: unicos.slice(0, filtro.limite), hayMas: crudas.length > filtro.limite, repetidos }
}

async function leer(id: string): Promise<Contrato | undefined> {
  const [contrato] = await filas(urlDeFicha(id))
  return contrato
}

export const SECOP = {
  descriptor: descriptorPublico('contratacion', {
    clave: 'secop',
    nombre: 'SECOP II (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura:
      'Capa base (búsqueda y ficha): contratos electrónicos de SECOP II registrados desde su lanzamiento en la vista ' +
      '«SECOP II - Contratos Electrónicos» de datos.gov.co (recurso jbjy-vk9h): entidad, contratista, objeto, fechas, valor y estado publicados. ' +
      'Con el detalle ampliado (detallado) se consulta además la API OCDS oficial de ANCP-CCE (apiocds.colombiacompra.gov.co): planeación, proceso, ' +
      'condiciones, adjudicación, contrato, ejecución, entidad y expediente, y la ficha pública de SECOP II (community.secop.gov.co) para los documentos descargables.',
    limitaciones:
      'La capa base es datos.gov.co: no incluye SECOP I ni la Tienda Virtual; los datos los publica ANCP-CCE y pueden estar incompletos o actualizarse después; ' +
      'el valor base sale sin columna de moneda; el filtro por nombre casa cada palabra del nombre en el texto publicado. El detalle ampliado depende de la API OCDS y de la ficha ' +
      'HTML pública de SECOP II: la lista de documentos puede no estar disponible si el WAF de Azure bloquea la lectura o la ficha responde error (se devuelve un aviso con la URL, no una ' +
      'lista vacía silenciosa); la API OCDS puede no tener el release de procesos antiguos. No se muestran cédulas, correos, teléfonos, direcciones ni identificadores de proveedores o personas: ' +
      'solo nombres públicos de entidad y proveedor y datos contractuales. No es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  }),
  conjunto: URL_CONJUNTO,
  ejemploId: 'CO1.PCCNTR.4433833',
  esId: (id: string): boolean => ID_CONTRATO.test(id),
  buscar,
  leer,
  detallar,
}
