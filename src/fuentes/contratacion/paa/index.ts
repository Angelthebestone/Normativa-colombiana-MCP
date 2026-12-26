import { diaDe } from '../../../nucleo/fecha.ts'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { conjuntoDe, filasDe, type Fila } from '../../../nucleo/socrata.ts'
import { contiene } from '../clausulas.ts'
import { busquedaSuelta, type PortalContratacion } from '../registros.ts'
import { cifra, texto, ubicacionDe } from '../valores.ts'

export { PAA_I } from './secop_i.ts'

const RECURSO = 'b6m4-qgqv'
const NOMBRE = 'Plan anual de adquisiciones de SECOP II'
const QUE = `${NOMBRE} (recurso ${RECURSO} de datos.gov.co)`
// El conjunto trae además el nombre, teléfono y correo de un contacto: no se piden.
const COLUMNAS = 'identificador_unico,anno,nombre_entidad,estado,version,valor_presupuesto_general,presupuesto_menor_cuantia,presupuesto_minima_cuantia,fecha_de_ultima_modificacion,departamento_paa,municipio_paa'
const ID = /^CO1\.APP\.\d+$/

function registroDe(fila: Fila): Registro {
  const [id, entidad, anno] = [texto(fila['identificador_unico']), texto(fila['nombre_entidad']), texto(fila['anno'])]
  if (!id || !ID.test(id) || !entidad) throw new CanarioError(`${QUE}: una fila llegó sin "nombre_entidad" o con otro "identificador_unico" («${id}»)`)
  return {
    id,
    titulo: `${entidad} — plan de adquisiciones ${anno ?? 'sin año publicado'}`,
    datos: [
      ['Presupuesto general', cifra(fila['valor_presupuesto_general'])],
      ['Tope de menor cuantía', cifra(fila['presupuesto_menor_cuantia'])],
      ['Tope de mínima cuantía', cifra(fila['presupuesto_minima_cuantia'])],
      ['Estado publicado', texto(fila['estado'])],
      ['Versión', texto(fila['version'])],
      ['Última modificación', diaDe(fila['fecha_de_ultima_modificacion'])],
      ['Ubicación', ubicacionDe(fila['municipio_paa'], fila['departamento_paa'])],
    ],
    enlace: conjuntoDe(RECURSO),
  }
}

async function leer(id: string): Promise<Registro | undefined> {
  const [fila] = await filasDe(RECURSO, { $select: COLUMNAS, $where: `identificador_unico=${literal(id)}`, $order: 'version DESC', $limit: '1' }, QUE)
  return fila && registroDe(fila)
}

const PLANES = busquedaSuelta({
  clave: 'paa',
  nombre: NOMBRE,
  recurso: RECURSO,
  que: QUE,
  cobertura: 'Encabezado de los planes anuales de adquisiciones publicados en SECOP II (conjunto b6m4-qgqv de datos.gov.co): entidad, año, presupuesto, topes de menor y mínima cuantía, estado y versión.',
  limitaciones: 'Solo el encabezado: no publica el detalle de lo que se va a comprar ni el NIT de la entidad. Filtra por entidad (nombre), palabras, departamento, estado, presupuesto y año.',
  columnas: COLUMNAS,
  orden: 'anno DESC NULL LAST, fecha_de_ultima_modificacion DESC NULL LAST, identificador_unico',
  filtrables: { entidad: (e) => (e.clase === 'nombre' ? contiene('nombre_entidad', e.nombre) : ''), estado: 'estado', departamento: 'departamento_paa', valor: 'valor_presupuesto_general' },
  propias: ({ desde, hasta }) => [desde && `anno >= ${desde.slice(0, 4)}`, hasta && `anno <= ${hasta.slice(0, 4)}`],
  registroDe,
  ficha: { ejemploId: 'CO1.APP.3040325', forma: ID, leer },
})

export const PAA: PortalContratacion = {
  ...PLANES,
  noAplica: (f) => (f.entidad?.clase === 'nit' ? `${NOMBRE} no publica el NIT de la entidad: no se consultó. Búscala por nombre.` : PLANES.noAplica?.(f)),
}
