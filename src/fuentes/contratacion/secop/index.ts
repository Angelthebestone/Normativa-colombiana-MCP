/** SECOP II por la API Socrata de datos.gov.co: búsqueda acotada y ficha por identificador de contrato. */
import { pedir } from '../../../nucleo/http/index.ts'
import { descriptorPublico } from '../../../nucleo/dominios/tipos.ts'
import type { Contrato, FiltroContratos, FuenteContratos, PaginaContratos } from '../tipos.ts'
import { URL_CONJUNTO, urlDeBusqueda, urlDeFicha } from './consulta.ts'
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
  const { unicos, repetidos } = sinRepetidos(await filas(urlDeBusqueda(filtro)))
  return { contratos: unicos.slice(0, filtro.limite), hayMas: unicos.length > filtro.limite, repetidos }
}

async function leer(id: string): Promise<Contrato | undefined> {
  const [contrato] = await filas(urlDeFicha(id))
  return contrato
}

export const SECOP: FuenteContratos = {
  descriptor: descriptorPublico('contratacion', {
    clave: 'secop',
    nombre: 'SECOP II (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura:
      'Contratos electrónicos registrados en SECOP II desde su lanzamiento (vista «SECOP II - Contratos Electrónicos» ' +
      'de datos.gov.co): entidad, contratista, objeto, fechas, valor y estado publicados.',
    limitaciones:
      'No incluye SECOP I ni la Tienda Virtual; los datos los publica ANCP-CCE y pueden estar incompletos o actualizarse ' +
      'después; el valor sale sin columna de moneda; el filtro por nombre casa cada palabra del nombre en el texto publicado; no se muestran cédulas ni ' +
      'datos personales de representantes; no es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  }),
  conjunto: URL_CONJUNTO,
  ejemploId: 'CO1.PCCNTR.4433833',
  esId: (id) => ID_CONTRATO.test(id),
  buscar,
  leer,
}
