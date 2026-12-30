import { createHash } from 'node:crypto'
import { clausulasDeFiltros, type ColumnasDeFiltros, porNombreONit, nitVisible, proponenteSecopI, indiceDe, filasDelContrato, relacionadosDe, type Contrato, type FiltroContratos, type FuenteContratos, type PaginaContratos, type Relacionados, enlaceDeProceso, texto, textoEntero, textoLibre, ubicacionDe, valorLegible } from '../registros.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { mensajeDe } from '../../../nucleo/registro.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { conjuntoDe, consultaPaginada, type Fila, filasDe, rotuloDe } from '../../../nucleo/socrata.ts'

// Las dos tablas identifican el proceso con el número del contrato de «SECOP Integrado» (medido el 2026-12-25).
const MODIFICACIONES = '36vw-pbq2'
const PROPONENTES = 'tauh-5jvn'
const COLUMNAS_PROPONENTE = 'proponente,tipo_doc_proponente,num_doc_proponente,calificacion,adjudicado'

async function modificaciones(id: string): Promise<ReadonlyArray<string>> {
  const filas = await filasDelContrato(MODIFICACIONES, { $where: `id_proceso=${literal(id)}`, $order: 'fecha_modificacion DESC, id_modificacion DESC' })
  return filas.map((f) => {
    const cambio = `${textoLibre(f['valor_anterior']) ?? 'sin dato'} → ${textoLibre(f['valor_nuevo']) ?? 'sin dato'}`
    return [diaDe(String(f['fecha_modificacion'] ?? '').replace(' ', 'T')), `${texto(f['campo_modificado']) ?? 'cambio'}: ${cambio}`, textoLibre(f['justificacion_cambio'])].filter(Boolean).join(' — ')
  })
}

async function proponentes(id: string): Promise<ReadonlyArray<string>> {
  const filas = await filasDelContrato(PROPONENTES, { $select: COLUMNAS_PROPONENTE, $group: COLUMNAS_PROPONENTE, $where: `id_proceso=${literal(id)}`, $order: 'proponente' })
  return filas.map(proponenteSecopI)
}

const relacionadosSecopI = ({ id }: Contrato): Promise<Relacionados> =>
  relacionadosDe([
    { etiqueta: 'Modificaciones al proceso', recurso: MODIFICACIONES, renglones: () => modificaciones(id) },
    { etiqueta: 'Proponentes del proceso', recurso: PROPONENTES, renglones: () => proponentes(id) },
  ])

// «SECOP Integrado»: 14,6 millones de filas de SECOP I, al día (medido el 2026-12-25).
const RECURSO = 'rpmr-utcd'
const URL_CONJUNTO = conjuntoDe(RECURSO)
const QUE = rotuloDe('SECOP I', RECURSO)
const ES_SECOP_I = "origen='SECOPI'"
const JURIDICA = 'Nit de Persona Jurídica'
const ID_PROCESO = /^\d{2}-\d{1,3}-\d+$/
// La ref de una fila lleva su número y, tras «~», su huella: varias filas comparten número (medido el 2026-12-29).
const ID_FICHA = /^\d{2}-\d{1,3}-\d+(?:~[0-9a-f]{8})?$/
const SIN_ENTIDAD = 'Entidad no publicada'
const FILAS_DE_UN_PROCESO = 11
const FILAS_DE_UNA_FICHA = 1000
const COLUMNAS =
  'numero_del_contrato,nombre_de_la_entidad,nit_de_la_entidad,nom_raz_social_contratista,tipo_documento_proveedor,documento_proveedor,objeto_a_contratar,objeto_del_proceso,tipo_de_contrato,modalidad_de_contrataci_n,fecha_de_firma_del_contrato,fecha_inicio_ejecuci_n,fecha_fin_ejecuci_n,valor_contrato,estado_del_proceso,municipio_entidad,departamento_entidad,numero_de_proceso,url_contrato'
const ORDEN = 'fecha_de_firma_del_contrato DESC NULL LAST, numero_del_contrato'

const FILTRABLES: ColumnasDeFiltros = { fecha: 'fecha_de_firma_del_contrato', valor: 'valor_contrato', modalidad: 'modalidad_de_contrataci_n', tipo: 'tipo_de_contrato', estado: 'estado_del_proceso', departamento: 'departamento_entidad' }

type Consulta = Readonly<Record<string, string>>

const porEntidad = porNombreONit('nombre_de_la_entidad', 'nit_de_la_entidad')
const porContratista = porNombreONit('nom_raz_social_contratista', 'documento_proveedor')

function consultaDe(f: FiltroContratos): Consulta {
  const donde = [
    ES_SECOP_I,
    f.entidad && porEntidad(f.entidad),
    // Solo personas jurídicas por número: el de una natural es su cédula.
    f.contratista && `${porContratista(f.contratista)}${f.contratista.clase === 'nit' ? ` AND tipo_documento_proveedor=${literal(JURIDICA)}` : ''}`,
    ...clausulasDeFiltros(f, FILTRABLES),
  ]
  // Por el NIT de la entidad sin el índice de texto el portal agota 25 s; con él, 1,8 s (medido el 2026-12-25).
  return consultaPaginada({ columnas: COLUMNAS, orden: ORDEN, donde, texto: [f.palabras, ...indiceDe(f.entidad, f.contratista)] }, { desde: (f.pagina - 1) * f.limite, cuantos: f.limite })
}

// Sin el documento del contratista: el de una persona natural es su cédula.
const huellaDe = (c: Contrato): string => createHash('sha256').update(JSON.stringify([c.contratista, c.objeto, c.valor, c.fechaFirma])).digest('hex').slice(0, 8)

function contratoDe(fila: Fila): Contrato {
  const id = texto(fila['numero_del_contrato'])
  const entidad = texto(fila['nombre_de_la_entidad']) ?? SIN_ENTIDAD
  if (!id || !ID_PROCESO.test(id)) throw new CanarioError(`${QUE}: "numero_del_contrato" llegó con otra forma («${id}»)`)
  const contrato: Contrato = {
    id,
    entidad,
    nitEntidad: texto(fila['nit_de_la_entidad']),
    contratista: textoEntero(fila['nom_raz_social_contratista']),
    nitContratista: texto(fila['tipo_documento_proveedor']) === JURIDICA ? nitVisible(fila['documento_proveedor'], fila['nom_raz_social_contratista']) : undefined,
    objeto: textoEntero(fila['objeto_a_contratar']) ?? textoEntero(fila['objeto_del_proceso']),
    tipo: texto(fila['tipo_de_contrato']),
    modalidad: texto(fila['modalidad_de_contrataci_n']),
    fechaFirma: diaDe(fila['fecha_de_firma_del_contrato']),
    fechaInicio: diaDe(fila['fecha_inicio_ejecuci_n']),
    fechaFin: diaDe(fila['fecha_fin_ejecuci_n']),
    valor: texto(fila['valor_contrato']),
    estado: texto(fila['estado_del_proceso']),
    ubicacion: ubicacionDe(fila['municipio_entidad'], fila['departamento_entidad']),
    proceso: texto(fila['numero_de_proceso']),
    enlace: enlaceDeProceso(fila['url_contrato']),
  }
  return { ...contrato, fila: huellaDe(contrato) }
}

// «NO DEFINIDO» en una fila es dato faltante; la columna ausente en todas delata un cambio del portal.
function contratosDe(filas: ReadonlyArray<Fila>): ReadonlyArray<Contrato> {
  if (filas.length && filas.every((f) => !('nombre_de_la_entidad' in f))) {
    throw new CanarioError(`${QUE}: ninguna fila trae el campo "nombre_de_la_entidad"`)
  }
  return filas.map(contratoDe)
}

const contratos = async (consulta: Consulta): Promise<ReadonlyArray<Contrato>> => contratosDe(await filasDe(RECURSO, consulta, QUE))

// Un proceso publica una fila por contrato con el mismo número: no son repetidas.
async function buscar(filtro: FiltroContratos): Promise<PaginaContratos> {
  try {
    const filas = await contratos(consultaDe(filtro))
    return { contratos: filas.slice(0, filtro.limite), hayMas: filas.length > filtro.limite, repetidos: 0 }
  } catch (e) {
    const textoError = mensajeDe(e)
    const sinAcote = !filtro.entidad && !filtro.contratista && !filtro.palabras
    if (sinAcote && /tiempo de espera|503|504/i.test(textoError)) {
      throw new Error(`${textoError} En SECOP I (14,6 M de filas) filtrar sin entidad, contratista ni palabras suele agotar el plazo; acota por entidad o por un rango de fechas más corto (desde/hasta).`, { cause: e })
    }
    throw e
  }
}

const resumenDe = (c: Contrato): string => [c.contratista ?? 'sin contratista publicado', c.valor && `valor ${valorLegible(c.valor)}`, c.fechaFirma && `firma ${c.fechaFirma}`].filter(Boolean).join('; ')

/** Qué se muestra cuando una ref sin huella no elige entre varias filas; solo se nombran las sociedades. */
function avisoDeVarias(filas: ReadonlyArray<Contrato>): string | undefined {
  if (new Set(filas.map((c) => c.fila)).size < 2) return undefined
  const sociedades = [...new Set(filas.flatMap((c) => (c.nitContratista && c.contratista ? [c.contratista] : [])))]
  const nombres = sociedades.length ? ` Sociedades contratistas publicadas: ${sociedades.join('; ').replace(/\.$/, '')}.` : ''
  return `Este número reúne ${filas.length} filas de contrato y aquí se muestra la primera.${nombres} Para otra, usa la ref de su fila en un listado.`
}

async function leer(pedido: string): Promise<Contrato | undefined> {
  const [id = '', huella] = pedido.split('~')
  const consulta = { $select: COLUMNAS, $where: `numero_del_contrato=${literal(id)} AND ${ES_SECOP_I}`, $order: 'fecha_de_firma_del_contrato, nom_raz_social_contratista, valor_contrato', $limit: String(FILAS_DE_UNA_FICHA) }
  const filas = await contratos(consulta)
  if (!filas.length) return undefined
  const primero = huella ? filas.find((c) => c.fila === huella) : filas[0]
  // Con la huella perdida, otra fila del mismo número puede ser el contrato de otra empresa.
  exigir(primero, `La fila de tu ref ya no se publica igual en SECOP I: el número ${id} sigue ahí, pero cambió el contratista, el objeto, el valor o la fecha de firma. No se muestra otra fila porque puede ser otro contrato. Búscalo de nuevo con fuente="secop_i" y la entidad, el contratista o palabras del objeto, y usa la ref nueva.`)
  const resto = filas.filter((c) => c !== primero)
  if (!resto.length) return primero
  const mas = resto.length >= FILAS_DE_UN_PROCESO ? `\n… y más: el proceso completo está en ${primero.enlace ?? URL_CONJUNTO}` : ''
  return { ...primero, aviso: huella ? undefined : avisoDeVarias(filas), otros: `${resto.slice(0, FILAS_DE_UN_PROCESO - 1).map(resumenDe).join('\n')}${mas}` }
}

export const SECOP_I: FuenteContratos = {
  descriptor: {
    clave: 'secop_i',
    dominio: 'contratacion',
    nombre: 'SECOP I (Colombia Compra Eficiente)',
    portal: URL_CONJUNTO,
    cobertura: 'Contratos y procesos publicados en SECOP I, la plataforma anterior que muchas entidades aún usan, en el conjunto «SECOP Integrado» de datos.gov.co (recurso rpmr-utcd): entidad, contratista, objeto, fechas, valor y estado del proceso.',
    limitaciones: 'Sin documentos ni pagos: están en el enlace del proceso. Las fechas salen como las digitó la entidad, con errores evidentes en algunas. Por número solo halla contratistas que son persona jurídica; el documento de una persona natural no se muestra. No es certificado ni prueba estado procesal o de ejecución.',
    capacidades: ['buscar', 'ficha', 'contratos'],
  },
  conjunto: URL_CONJUNTO,
  ejemploId: '15-4-4116838',
  advertencia:
    'Datos publicados por SECOP I (ANCP - Colombia Compra Eficiente) en datos.gov.co: pueden estar incompletos o haberse actualizado después de esta consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato; verifica en el enlace oficial. Valores tal como los publica SECOP, sin columna de moneda.',
  sobreVacio: 'Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado: SECOP I no cubre SECOP II (repite sin fuente) ni la Tienda Virtual.',
  esId: (id) => ID_FICHA.test(id),
  buscar,
  leer,
  relacionados: relacionadosSecopI,
}
