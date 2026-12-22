import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import type { Contrato, FiltroContratos, PaginaContratos } from '../tipos.ts'
import { esUrlSecop, fechaDe, ID_CONTRATO, texto, valorLegible } from './campos.ts'
import { RECURSO, URL_CONJUNTO, urlDeBusqueda, urlDeFicha } from './consulta.ts'
import { expedienteDe } from './expediente.ts'

const QUE = `SECOP II (recurso ${RECURSO} de datos.gov.co)`

type Fila = Readonly<Record<string, unknown>>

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
    contratista: texto(fila['proveedor_adjudicado']),
    nitContratista: texto(fila['tipodocproveedor']) === 'NIT' ? texto(fila['documento_proveedor']) : undefined,
    objeto: texto(fila['objeto_del_contrato']),
    tipo: texto(fila['tipo_de_contrato']),
    modalidad: texto(fila['modalidad_de_contratacion']),
    fechaFirma: fechaDe(fila['fecha_de_firma']),
    fechaInicio: fechaDe(fila['fecha_de_inicio_del_contrato']),
    fechaFin: fechaDe(fila['fecha_de_fin_del_contrato']),
    valor: texto(fila['valor_del_contrato']),
    estado: texto(fila['estado_contrato']),
    ubicacion: [texto(fila['ciudad']), texto(fila['departamento'])].filter(Boolean).join(', ') || undefined,
    proceso: texto(fila['proceso_de_compra']),
    enlace: enlaceDe(fila['urlproceso']),
    actualizado: fechaDe(fila['ultima_actualizacion']),
  }
}

function filasDe(status: number, cuerpo: string): ReadonlyArray<Fila> {
  if (status === 200) {
    const filas = listaJson<unknown>(cuerpo, QUE)
    if (!filas.every((f): f is Fila => typeof f === 'object' && f !== null)) throw new CanarioError(`${QUE}: filas que no son objetos`)
    return filas
  }
  if (status === 400 && cuerpo.includes('query.soql.no-such-column')) {
    throw new CanarioError(`${QUE}: ya no existe la columna "${/"column"\s*:\s*"([^"]+)"/.exec(cuerpo)?.[1] ?? '?'}"`)
  }
  if (status === 404) throw new CanarioError(`${QUE}: el recurso ya no existe en datos.gov.co`)
  throw new Error(`SECOP II no respondió bien: datos.gov.co devolvió HTTP ${status}. Reintenta más tarde.`)
}

async function contratos(url: string): Promise<Contrato[]> {
  const r = await pedir(url, { accept: 'application/json' })
  return filasDe(r.status, r.cuerpo).map(contratoDe)
}

async function buscar(filtro: FiltroContratos): Promise<PaginaContratos> {
  const crudos = await contratos(urlDeBusqueda(filtro))
  const vistos = new Set<string>()
  const unicos = crudos.filter((c) => !vistos.has(c.id) && vistos.add(c.id))
  return { contratos: unicos.slice(0, filtro.limite), hayMas: crudos.length > filtro.limite, repetidos: crudos.length - unicos.length }
}

export const SECOP = {
  descriptor: {
    clave: 'secop',
    dominio: 'contratacion',
    nombre: 'SECOP II (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura: 'Capa base (búsqueda y ficha): contratos electrónicos de SECOP II registrados desde su lanzamiento en la vista «SECOP II - Contratos Electrónicos» de datos.gov.co (recurso jbjy-vk9h): entidad, contratista, objeto, fechas, valor y estado publicados. Con el detalle ampliado (detallado) se consulta además la API OCDS oficial de ANCP-CCE (apiocds.colombiacompra.gov.co): planeación, proceso, condiciones, adjudicación, contrato, ejecución, entidad y expediente, y la ficha pública de SECOP II (community.secop.gov.co) para los documentos descargables.',
    limitaciones: 'La capa base es datos.gov.co: no incluye SECOP I ni la Tienda Virtual; los datos los publica ANCP-CCE y pueden estar incompletos o actualizarse después; el valor base sale sin columna de moneda; el filtro por nombre casa cada palabra del nombre en el texto publicado. El detalle ampliado depende de la API OCDS y de la ficha HTML pública de SECOP II: la lista de documentos puede no estar disponible si el WAF de Azure bloquea la lectura o la ficha responde error (se devuelve un aviso con la URL, no una lista vacía silenciosa); la API OCDS puede no tener el release de un proceso: entonces sale la ficha base con un aviso. No se muestran cédulas, correos, teléfonos, direcciones ni identificadores de proveedores o personas: solo nombres públicos de entidad y proveedor y datos contractuales. No es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  } satisfies DescriptorFuente,
  conjunto: URL_CONJUNTO,
  ejemploId: 'CO1.PCCNTR.4433833',
  esId: (id: string): boolean => ID_CONTRATO.test(id),
  valorLegible,
  buscar,
  leer: async (id: string): Promise<Contrato | undefined> => (await contratos(urlDeFicha(id)))[0],
  expediente: expedienteDe,
}
