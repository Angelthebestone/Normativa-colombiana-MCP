import { z } from 'zod'
import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL, CIFRA_OPCIONAL } from '../../../nucleo/parse/json.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { consultaPaginada, filasDe, type Fila, rotuloDe } from '../../../nucleo/socrata.ts'
import { exigirSinFiltros, terminosDe, type ConsultaDatos, type FiltroDatos, JSON_ACEPTADO } from '../filtros.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'

const VISOR = 'https://visorsuit.funcionpublica.gov.co'
// El visor no busca: el inventario sale del conjunto que Función Pública publica, con cortes de 2014 a 2023 (medido el 2026-12-25).
const INVENTARIO = 'k7xp-z2d2'
const COLUMNAS_INVENTARIO = 'codigo_id_tramite,max(fuente) as tramite,max(nombre_entidad) as entidad,max(municipio) as lugar,max(fecha_vigencia) as anio'
const QUE_INVENTARIO = rotuloDe('SUIT', INVENTARIO)
const QUE = 'SUIT (visor de Función Pública)'
const CON_TILDE: Readonly<Record<string, string>> = { A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú', N: 'Ñ' }
const MAX_REQUISITOS_POR_PASO = 12
const UNIDADES: Readonly<Record<string, string>> = { HORA: 'hora(s)', DIA: 'día(s)', MES: 'mes(es)', HABIL: 'hábil(es)', CALENDARIO: 'calendario' }

const NOMBRADO = z.object({ nombre: TEXTO_OPCIONAL }).nullish()
const PAGO = z.object({ descripcion: TEXTO_OPCIONAL, valor: CIFRA_OPCIONAL, tipoMoneda: NOMBRADO })
const REQUISITO = z.object({ tipoRequisito: TEXTO_OPCIONAL, nombreDocumento: TEXTO_OPCIONAL, anotacionAdicional: TEXTO_OPCIONAL, descripcionSolicitud: TEXTO_OPCIONAL, descripcionVerificado: TEXTO_OPCIONAL, valoresPago: z.array(PAGO).nullish() })
const NORMA = z.object({ tipoNorma: NOMBRADO, numero: CIFRA_OPCIONAL, ano: CIFRA_OPCIONAL, articulos: TEXTO_OPCIONAL })
const TRAMITE = z.object({
  nombre: z.string(),
  estadoNombre: TEXTO_OPCIONAL,
  proposito: TEXTO_OPCIONAL,
  productoFinal: TEXTO_OPCIONAL,
  obtencionInmediata: z.boolean().nullish(),
  tiempoObtencion: CIFRA_OPCIONAL,
  tiempoObtencionTipo: TEXTO_OPCIONAL,
  habilCalendario: TEXTO_OPCIONAL,
  tipoMedioElectronico: TEXTO_OPCIONAL,
  urlTramiteEnLinea: TEXTO_OPCIONAL,
  fechaModificacion: z.number().nullish(),
  institucion: z.object({ nombre: z.string(), nombreMunicipio: TEXTO_OPCIONAL, nombreDepartamento: TEXTO_OPCIONAL }),
  momentos: z.array(z.object({ descripcion: TEXTO_OPCIONAL, requisitos: z.array(REQUISITO).nullish() })),
  fundamentoLegalList: z.array(NORMA).nullish(),
})
type Tramite = z.output<typeof TRAMITE>
const RESPUESTA = z.object({ tramite: z.object({ json: TRAMITE }) })

const enlaceDe = (id: string): string => `${VISOR}/auth/visor?fi=${id}`

/** El término con cada letra que puede llevar tilde: el portal las distingue y una palabra solo lleva una. */
const grafiasDe = (termino: string): ReadonlyArray<string> => {
  const t = termino.toUpperCase()
  return [t, ...[...t].flatMap((letra, i) => (CON_TILDE[letra] ? [`${t.slice(0, i)}${CON_TILDE[letra]}${t.slice(i + 1)}`] : []))]
}

const contiene = (termino: string): string => `(${grafiasDe(termino).map((g) => `upper(fuente || ' ' || nombre_entidad || ' ' || municipio) like ${literal(`%${g}%`)}`).join(' OR ')})`

function registroDeInventario(fila: Fila): Registro {
  // El conjunto publica el nombre del trámite en la columna «fuente».
  const [id, tramite] = [textoONada(fila['codigo_id_tramite']), textoONada(fila['tramite'])]
  if (!id || !tramite) throw new CanarioError(`${QUE_INVENTARIO}: una fila llegó sin el número o el nombre del trámite`)
  return {
    id,
    titulo: tramite,
    datos: [['Entidad', textoONada(fila['entidad'])], ['Municipio', textoONada(fila['lugar'])], ['Último año en el inventario', textoONada(fila['anio'])]],
    enlace: enlaceDe(id),
  }
}

async function buscar(filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const consulta = consultaPaginada({ columnas: COLUMNAS_INVENTARIO, agrupar: 'codigo_id_tramite', orden: 'anio DESC, codigo_id_tramite', donde: terminosDe(filtro).map(contiene) }, tramo)
  const filas = await filasDe(INVENTARIO, consulta, QUE_INVENTARIO)
  return paginaDe(filas, tramo.cuantos, registroDeInventario, filas.length ? 'El inventario llega hasta 2023; la ficha de cada trámite se lee en vivo.' : undefined)
}

const unidas = (partes: ReadonlyArray<string | undefined | null>, sep: string): string | undefined => partes.map(textoONada).filter(Boolean).join(sep) || undefined

function requisitoDe(r: z.output<typeof REQUISITO>): string | undefined {
  const pagos = (r.valoresPago ?? []).map((p) => unidas([p.descripcion, p.valor == null ? 'valor no publicado' : `${p.valor} ${p.tipoMoneda?.nombre ?? ''}`], ': '))
  const que = r.nombreDocumento ?? r.descripcionVerificado ?? r.descripcionSolicitud ?? (pagos.length ? `Pago (${pagos.join('; ')})` : undefined)
  return unidas([que, r.anotacionAdicional], ' — ')
}

function pasosDe({ momentos }: Tramite): ReadonlyArray<Dato> {
  return momentos.map(({ descripcion, requisitos }, i) => {
    // Un requisito se inscribe una vez por cada tipo de solicitante.
    const textos = [...new Set((requisitos ?? []).map(requisitoDe).filter((x) => x !== undefined))]
    const fuera = textos.length - MAX_REQUISITOS_POR_PASO
    const lista = [...textos.slice(0, MAX_REQUISITOS_POR_PASO), ...(fuera > 0 ? [`(+${fuera} más en el enlace)`] : [])]
    return [`Paso ${i + 1}`, sinDatosPersonales([textoONada(descripcion) ?? 'sin descripción', ...lista].join('\n- '))]
  })
}

function tiempoDe({ obtencionInmediata, tiempoObtencion, tiempoObtencionTipo, habilCalendario }: Tramite): string | undefined {
  if (obtencionInmediata) return 'inmediato'
  const legible = (v: string | null | undefined): string | undefined => (v ? (UNIDADES[v] ?? v.toLowerCase()) : undefined)
  return tiempoObtencion == null ? undefined : unidas([String(tiempoObtencion), legible(tiempoObtencionTipo), legible(habilCalendario)], ' ')
}

const normaDe = (n: z.output<typeof NORMA>): string | undefined => unidas([unidas([n.tipoNorma?.nombre, n.numero == null ? undefined : String(n.numero), n.ano == null ? undefined : `de ${n.ano}`], ' '), n.articulos && `artículos: ${n.articulos}`], ', ')

async function leer(id: string, extra: ConsultaDatos): Promise<Registro> {
  exigirSinFiltros(extra, () => 'Un trámite del SUIT es una ficha, no filas: no admite palabras, territorio, desde ni hasta. Para buscar otro, usa palabras sin ref con fuente="suit".')
  const r = await pedir(`${VISOR}/api/tramite?fi=${id}`, JSON_ACEPTADO).catch((e: unknown) => {
    throw new Error(`${QUE} no entregó el trámite ${id}: ${e instanceof Error ? e.message : String(e)} El visor también responde así a un número retirado; ábrelo en ${enlaceDe(id)}.`)
  })
  const t = jsonConForma(RESPUESTA, cuerpoOk(r, QUE, `leer el trámite ${id}`), QUE).tramite.json
  const normas = (t.fundamentoLegalList ?? []).map(normaDe).filter((x) => x !== undefined)
  return {
    id,
    titulo: t.nombre,
    datos: [
      ['Entidad', t.institucion.nombre],
      ['Lugar', unidas([t.institucion.nombreMunicipio, t.institucion.nombreDepartamento], ', ')],
      ['Estado en el SUIT', textoONada(t.estadoNombre)],
      ['Propósito', textoONada(t.proposito)],
      ['Resultado', textoONada(t.productoFinal)],
      ['Tiempo de obtención', tiempoDe(t)],
      ['Medio electrónico', textoONada(t.tipoMedioElectronico)?.replaceAll('_', ' ').toLowerCase()],
      ['Trámite en línea', textoONada(t.urlTramiteEnLinea)],
      ...pasosDe(t),
      ['Fundamento legal', normas.join('\n') || undefined],
      ['Modificado en el SUIT', t.fechaModificacion ? fechaBogota(new Date(t.fechaModificacion)) : undefined],
    ],
    enlace: enlaceDe(id),
    notas: ['Requisitos, costos y normas como los inscribió la entidad: pueden estar desactualizados. No se afirma que las normas citadas sigan vigentes.'],
  }
}

export const SUIT: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'suit',
    dominio: 'datos',
    nombre: 'SUIT — trámites del Estado',
    portal: 'https://www.funcionpublica.gov.co/es/suit/buscador-de-tramites',
    cobertura: 'Trámites y otros procedimientos inscritos por entidades nacionales y territoriales: pasos, documentos, costos, tiempo de respuesta y fundamento legal.',
    limitaciones: 'Se busca en el inventario publicado, que llega hasta 2023: un trámite posterior no aparece. No trae puntos de atención, teléfonos, correos ni cuentas bancarias. No consulta el estado de una solicitud.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '7603',
  esId: (id) => /^\d{1,7}$/.test(id),
  buscar,
  leer,
}
