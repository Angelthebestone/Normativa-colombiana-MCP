import { diaDe } from '../../../nucleo/fecha.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { conjuntoDe, filasDe, type Fila } from '../../../nucleo/socrata.ts'
import { porNombreONit } from '../clausulas.ts'
import { nombreConNit } from '../proponente.ts'
import { busquedaSuelta } from '../registros.ts'
import { cifra, texto, textoLibre, ubicacionDe } from '../valores.ts'

const ENCABEZADO = 'prdx-nxyp'
const DETALLE = 'azeg-sgqg'
const NOMBRE = 'Plan anual de adquisiciones de SECOP I'
const QUE = `${NOMBRE} (recursos ${ENCABEZADO} y ${DETALLE} de datos.gov.co)`
// Cada plan se repite en una fila por cargue (224 en uno de 2026, medido el 2026-12-25): el listado agrupa.
const AGRUPADAS = 'identificador_paa,anno_paa,nombre_entidad,nit_entidad,departamento_paa,municipio_paa'
const COLUMNAS_DE_FICHA = `${AGRUPADAS},ppto_total,limite_menor_cuantia,limite_minima_cuantia,fecha_cargue`
const ID = /^\d{1,10}$/
const ADQUISICIONES = 15

function registroDe(fila: Fila, propios: Registro['datos'] = []): Registro {
  const [id, entidad] = [texto(fila['identificador_paa']), texto(fila['nombre_entidad'])]
  if (!id || !ID.test(id) || !entidad) throw new CanarioError(`${QUE}: una fila llegó sin "nombre_entidad" o con otro "identificador_paa" («${id}»)`)
  return {
    id,
    titulo: `${entidad} — plan de adquisiciones ${texto(fila['anno_paa']) ?? 'sin año publicado'}`,
    datos: [
      ['Entidad', nombreConNit(entidad, fila['nit_entidad'])],
      ['Último cargue', diaDe(fila['cargue'] ?? fila['fecha_cargue'])],
      ['Ubicación', ubicacionDe(fila['municipio_paa'], fila['departamento_paa'])],
      ...propios,
    ],
    enlace: conjuntoDe(ENCABEZADO),
  }
}

// El detalle trae además un contacto responsable: no se pide.
async function adquisiciones(id: string): Promise<string | undefined> {
  const consulta = { $select: 'descripcio_item,valor_estimado,modalidad,fecha_inicio', $where: `idpaa=${id}`, $order: 'id', $limit: String(ADQUISICIONES + 1) }
  const filas = await filasDe(DETALLE, consulta, QUE)
  const renglones = filas.slice(0, ADQUISICIONES).map((f) => [textoLibre(f['descripcio_item']), cifra(f['valor_estimado']), texto(f['modalidad']), texto(f['fecha_inicio'])].filter(Boolean).join(' — '))
  if (filas.length > ADQUISICIONES) renglones.push(`… y más: ${conjuntoDe(DETALLE)}`)
  return renglones.join('\n') || undefined
}

async function leer(id: string): Promise<Registro | undefined> {
  const [fila] = await filasDe(ENCABEZADO, { $select: COLUMNAS_DE_FICHA, $where: `identificador_paa=${literal(id)}`, $order: 'fecha_cargue DESC', $limit: '1' }, QUE)
  if (!fila) return undefined
  return registroDe(fila, [
    ['Presupuesto total', cifra(fila['ppto_total'])],
    ['Tope de menor cuantía', cifra(fila['limite_menor_cuantia'])],
    ['Tope de mínima cuantía', cifra(fila['limite_minima_cuantia'])],
    [`Adquisiciones previstas (hasta ${ADQUISICIONES})`, await adquisiciones(id)],
  ])
}

export const PAA_I = busquedaSuelta({
  clave: 'paa_i',
  nombre: NOMBRE,
  recurso: ENCABEZADO,
  que: QUE,
  cobertura: 'Planes anuales de adquisiciones de SECOP I de los últimos tres años (conjuntos prdx-nxyp y azeg-sgqg de datos.gov.co): entidad, año, presupuesto, topes y, en la ficha, las adquisiciones previstas.',
  limitaciones: 'Cada versión cargada del plan sale como un registro aparte. El portal pierde letras con tilde en algunos nombres: si por nombre no aparece, busca por NIT. Filtra por entidad, palabras, departamento y año.',
  columnas: `${AGRUPADAS},max(fecha_cargue) as cargue`,
  agrupar: AGRUPADAS,
  orden: 'anno_paa DESC, identificador_paa DESC',
  filtrables: { entidad: porNombreONit('nombre_entidad', 'nit_entidad'), departamento: 'departamento_paa' },
  propias: ({ desde, hasta }) => [desde && `anno_paa >= ${literal(desde.slice(0, 4))}`, hasta && `anno_paa <= ${literal(hasta.slice(0, 4))}`],
  registroDe: (fila) => registroDe(fila),
  ficha: { ejemploId: '371183', forma: ID, leer },
})
