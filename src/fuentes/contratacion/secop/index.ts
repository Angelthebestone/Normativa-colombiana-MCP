import { diaDe } from '../../../nucleo/fecha.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conjuntoDe, filasDe, type Fila } from '../../../nucleo/socrata.ts'
import type { Contrato, FiltroContratos, FuenteContratos, PaginaContratos } from '../tipos.ts'
import { esUrlSecop, ID_CONTRATO } from './campos.ts'
import { nitVisible } from '../proponente.ts'
import { texto, textoEntero, ubicacionDe } from '../valores.ts'
import { consultaDeBusqueda, consultaDeFicha, RECURSO } from './consulta.ts'
import { expedienteDe } from './expediente.ts'
import { relacionadosSecop } from './relacionados.ts'

const URL_CONJUNTO = conjuntoDe(RECURSO)
const QUE = `SECOP II (recurso ${RECURSO} de datos.gov.co)`

function obligatorio(fila: Fila, campo: string): string {
  const v = texto(fila[campo])
  if (v === undefined) throw new CanarioError(`${QUE}: una fila llegó sin el campo "${campo}"`)
  return v
}

function enlaceDe(v: unknown): string | undefined {
  const url = typeof v === 'object' && v !== null && 'url' in v ? v.url : undefined
  return esUrlSecop(url) ? url : undefined
}

function contratoDe(fila: Fila): Contrato {
  const id = obligatorio(fila, 'id_contrato')
  if (!ID_CONTRATO.test(id)) throw new CanarioError(`${QUE}: "id_contrato" llegó con otra forma («${id}»)`)
  return {
    id,
    entidad: obligatorio(fila, 'nombre_entidad'),
    nitEntidad: texto(fila['nit_entidad']),
    referencia: texto(fila['referencia_del_contrato']),
    contratista: textoEntero(fila['proveedor_adjudicado']),
    nitContratista: texto(fila['tipodocproveedor']) === 'NIT' ? nitVisible(fila['documento_proveedor'], fila['proveedor_adjudicado']) : undefined,
    objeto: textoEntero(fila['objeto_del_contrato']),
    tipo: texto(fila['tipo_de_contrato']),
    modalidad: texto(fila['modalidad_de_contratacion']),
    fechaFirma: diaDe(fila['fecha_de_firma']),
    fechaInicio: diaDe(fila['fecha_de_inicio_del_contrato']),
    fechaFin: diaDe(fila['fecha_de_fin_del_contrato']),
    valor: texto(fila['valor_del_contrato']),
    estado: texto(fila['estado_contrato']),
    ubicacion: ubicacionDe(fila['ciudad'], fila['departamento']),
    proceso: texto(fila['proceso_de_compra']),
    enlace: enlaceDe(fila['urlproceso']),
    actualizado: diaDe(fila['ultima_actualizacion']),
  }
}

const contratos = async (consulta: Readonly<Record<string, string>>): Promise<Contrato[]> => (await filasDe(RECURSO, consulta, QUE)).map(contratoDe)

async function buscar(filtro: FiltroContratos): Promise<PaginaContratos> {
  const crudos = await contratos(consultaDeBusqueda(filtro))
  const vistos = new Set<string>()
  const unicos = crudos.filter((c) => !vistos.has(c.id) && vistos.add(c.id))
  return { contratos: unicos.slice(0, filtro.limite), hayMas: crudos.length > filtro.limite, repetidos: crudos.length - unicos.length }
}

export const SECOP: FuenteContratos = {
  descriptor: {
    clave: 'secop',
    dominio: 'contratacion',
    nombre: 'SECOP II (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura: 'Capa base (búsqueda y ficha): contratos electrónicos de SECOP II registrados desde su lanzamiento en la vista «SECOP II - Contratos Electrónicos» de datos.gov.co (recurso jbjy-vk9h): entidad, contratista, objeto, fechas, valor y estado publicados. Con el detalle ampliado (detallado) se consulta además la API OCDS oficial de ANCP-CCE (apiocds.colombiacompra.gov.co): planeación, proceso, condiciones, adjudicación, contrato, ejecución, entidad y expediente, y la ficha pública de SECOP II (community.secop.gov.co) para los documentos descargables.',
    limitaciones: 'La capa base es datos.gov.co: no incluye SECOP I ni la Tienda Virtual; los datos los publica ANCP-CCE y pueden estar incompletos o actualizarse después; el valor base sale sin columna de moneda; el filtro por nombre casa cada palabra del nombre en el texto publicado. El detalle ampliado depende de la API OCDS y de la ficha HTML pública de SECOP II: la lista de documentos puede no estar disponible si el WAF de Azure bloquea la lectura o la ficha responde error (se devuelve un aviso con la URL, no una lista vacía silenciosa); la API OCDS puede no tener el release de un proceso: entonces sale la ficha base con un aviso. No se muestran cédulas, correos, teléfonos, direcciones ni identificadores de proveedores o personas: solo nombres públicos de entidad y proveedor y datos contractuales. No es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  },
  conjunto: URL_CONJUNTO,
  ejemploId: 'CO1.PCCNTR.4433833',
  advertencia:
    'Datos publicados por SECOP II (ANCP - Colombia Compra Eficiente) en datos.gov.co: pueden estar incompletos o haberse actualizado después de esta consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato; verifica en el enlace oficial. Valores tal como los publica SECOP, sin columna de moneda.',
  sobreVacio: 'Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado: SECOP II no cubre SECOP I (repite con fuente="secop_i") ni la Tienda Virtual.',
  esId: (id: string): boolean => ID_CONTRATO.test(id),
  buscar,
  leer: async (id: string): Promise<Contrato | undefined> => (await contratos(consultaDeFicha(id)))[0],
  expediente: expedienteDe,
  relacionados: relacionadosSecop,
}
