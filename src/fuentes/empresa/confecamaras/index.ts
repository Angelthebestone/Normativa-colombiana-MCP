import { z } from 'zod'
import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { conForma } from '../../../nucleo/parse/json.ts'
import { literal, palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios, paraComparar, sinTildes } from '../../../nucleo/parse/texto.ts'
import { conjuntoDe, filasDe } from '../../../nucleo/socrata.ts'
import { formasDe } from '../nombre.ts'
import type { FiltroEmpresa } from '../tipos.ts'

const RECURSO = 'c82u-588k'
const URL_CONJUNTO = conjuntoDe(RECURSO)
const QUE = `Registro mercantil de Confecámaras (recurso ${RECURSO} de datos.gov.co)`
// El conjunto mezcla personas naturales, cuyo número es la cédula: solo se piden sociedades y entidades. Una fila traía organizacion_juridica = 'PERSONA NATURAL' dentro de esa categoría (medido el 2026-12-24).
const SOCIEDADES = "clase_identificacion = 'NIT' AND categoria_matricula like 'SOCIEDAD%' AND (organizacion_juridica IS NULL OR organizacion_juridica != 'PERSONA NATURAL')"
const MATRICULAS_POR_NIT = 20
const OTRAS_VISIBLES = 5

const FILA = z.object({
  numero_identificacion: z.string(),
  razon_social: z.string(),
  camara_comercio: z.string(),
  matricula: z.string(),
  // 3.873 sociedades no publican su estado (medido el 2026-12-26).
  estado_matricula: z.string().default('no publicado'),
  digito_verificacion: z.string().optional(),
  sigla: z.string().optional(),
  organizacion_juridica: z.string().optional(),
  cod_ciiu_act_econ_pri: z.string().optional(),
  fecha_matricula: z.string().optional(),
  ultimo_ano_renovado: z.string().optional(),
  fecha_cancelacion: z.string().optional(),
  fecha_actualizacion: z.string().optional(),
})

type Fila = z.infer<typeof FILA>

// Las vocales se buscan sin tilde en $q y la ñ se conserva: medido el 2026-12-24 en datos.gov.co, $q distingue ambos y la mayoría omite tildes (POSTOBON 8 vs POSTOBÓN 0; EXITO 661 vs ÉXITO 58) pero suele conservar la ñ (COMPAÑIA 13.815 vs COMPANIA 9.394).
const sinTildesEnVocales = (texto: string): string => texto.replace(/[ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛ]/g, sinTildes)
const tieneTildeOEnie = (texto: string): boolean => /[ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑáàäâéèëêíìïîóòöôúùüûñ]/.test(texto)

const contieneNombre = (nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `(${formasDe(p).map((v) => `upper(razon_social) like ${literal(`%${v.replace(/[%_]/g, '')}%`)}`).join(' OR ')})`)
    .join(' AND ')

async function filas(donde: string, parametros: Readonly<Record<string, string>>): Promise<ReadonlyArray<Fila>> {
  const halladas = await filasDe(RECURSO, { $select: Object.keys(FILA.shape).join(','), $where: `${SOCIEDADES} AND ${donde}`, ...parametros }, QUE)
  return halladas.map((f) => conForma(FILA, f, `${QUE}:`))
}

// «19720503» y «2026/10/16 17:55:11» son las dos formas en que el conjunto publica fechas.
const fecha = (v: string | undefined): string | undefined => v?.replace(/^(\d{4})\/?(\d{2})\/?(\d{2}).*$/, '$1-$2-$3')

const datosDe = (f: Fila): ReadonlyArray<Dato> => [
  ['NIT', f.digito_verificacion ? `${f.numero_identificacion}-${f.digito_verificacion}` : f.numero_identificacion],
  ['Estado', f.estado_matricula],
  ['Cámara de comercio', f.camara_comercio],
  ['Matrícula', f.matricula],
]

const registroDe = (f: Fila, datos: ReadonlyArray<Dato>, notas?: ReadonlyArray<string>): Registro => ({ id: f.numero_identificacion, titulo: colapsarEspacios(f.razon_social), datos, enlace: URL_CONJUNTO, notas })

// Primero las que empiezan por el nombre pedido y no están canceladas: por orden alfabético, «ECOPETROL S A» quedaba tras 40 asociaciones.
const ordenDe = (nombre: string): string => {
  const inicio = palabrasDeNombre(nombre)[0]?.replace(/[%_]/g, '') ?? ''
  return `case(upper(razon_social) like ${literal(`${inicio}%`)}, 0, true, 1), case(estado_matricula like '%CANCELADA%', 1, true, 0), razon_social, numero_identificacion, matricula`
}

async function buscar({ nombre }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  // $q acota por el índice de texto completo antes del $where sobre razon_social (sin $q, «Bavaria» tardó 43 s y «Falabella» superó 60 s; con $q, 0,18-0,22 s, medido el 2026-12-24).
  const q = palabrasDeNombre(nombre).map(sinTildesEnVocales).join(' ')
  const halladas = await filas(contieneNombre(nombre), { $q: q, $order: ordenDe(nombre), $limit: String(cuantos + 1), $offset: String(desde) })
  const nota = tieneTildeOEnie(nombre)
    ? 'El índice de datos.gov.co distingue tildes y ñ: se buscaron palabras completas sin tildes en vocales; si faltan coincidencias prueba la otra grafía.'
    : undefined
  return paginaDe(halladas, cuantos, (f) => registroDe(f, datosDe(f)), nota)
}

function resumenDeOtras(otras: ReadonlyArray<Fila>): string | undefined {
  if (!otras.length) return undefined
  const vistas = otras.slice(0, OTRAS_VISIBLES).map((f) => `${f.camara_comercio} ${f.matricula} (${f.estado_matricula})`)
  const quedan = otras.length - vistas.length
  return `${vistas.join('; ')}${quedan ? `; y al menos ${quedan} más` : ''}`
}

// Una sociedad que se traslada de cámara deja la matrícula vieja cancelada y sigue en la nueva, con la fecha de matrícula original.
const VIGENTE = /^(?:ACTIVA|MATR[IÍ]CULA NUEVA)/
const principalDe = (filas: ReadonlyArray<Fila>): Fila | undefined =>
  filas.find((f) => f.estado_matricula === 'ACTIVA') ?? [...filas].sort((a, b) => Number(VIGENTE.test(b.estado_matricula)) - Number(VIGENTE.test(a.estado_matricula)) || Number(b.ultimo_ano_renovado ?? 0) - Number(a.ultimo_ano_renovado ?? 0))[0]

const nombreClave = (texto: string): string => paraComparar(texto).replace(/[^\p{L}\p{N}]+/gu, '')

function avisoNitCompartido(principal: Fila, otras: ReadonlyArray<Fila>): ReadonlyArray<string> | undefined {
  const base = nombreClave(principal.razon_social)
  const distintas = new Set(otras.filter((f) => f.estado_matricula === 'ACTIVA' && nombreClave(f.razon_social) !== base).map((f) => nombreClave(f.razon_social)))
  if (!distintas.size) return undefined
  return [`Advertencia: este NIT aparece en al menos ${distintas.size + 1} matrículas ACTIVAS con distintas razones sociales; puede ser un NIT genérico o mal digitado y no debe atribuirse a una sola empresa.`]
}

async function leer(id: string): Promise<Registro | undefined> {
  const halladas = await filas(`numero_identificacion = ${literal(id)}`, { $order: 'fecha_matricula DESC', $limit: String(MATRICULAS_POR_NIT) })
  const principal = principalDe(halladas)
  if (!principal) return undefined
  const otras = halladas.filter((f) => f !== principal)
  const opcionales: ReadonlyArray<Dato> = [
    ['Sigla', principal.sigla],
    ['Organización jurídica', principal.organizacion_juridica],
    ['Actividad principal (CIIU)', principal.cod_ciiu_act_econ_pri],
    ['Matriculada el', fecha(principal.fecha_matricula)],
    ['Último año renovado', principal.ultimo_ano_renovado],
    ['Matrícula cancelada el', fecha(principal.fecha_cancelacion)],
    ['Registro actualizado el', fecha(principal.fecha_actualizacion)],
    ['Otras matrículas del mismo NIT', resumenDeOtras(otras)],
  ]
  // Lo que un registro no trae (una sigla, una cancelación) no es un vacío del portal: solo el domicilio falta siempre.
  // «Razón social» se repite en ficha para que la comparación entre fuentes la vea; en búsqueda ya está en el título.
  return registroDe(principal, [['Razón social', colapsarEspacios(principal.razon_social)], ...datosDe(principal), ...opcionales.filter(([, v]) => v !== undefined), ['Domicilio', undefined]], avisoNitCompartido(principal, otras))
}

export const CONFECAMARAS: Portal<FiltroEmpresa> = {
  descriptor: {
    clave: 'confecamaras',
    dominio: 'empresa',
    nombre: 'Registro mercantil RUES (Confecámaras)',
    portal: URL_CONJUNTO,
    cobertura: 'Extracción del registro mercantil de las cámaras de comercio (RUES) que Confecámaras publica en datos.gov.co: sociedades y entidades sin ánimo de lucro, con estado de matrícula y cámara.',
    limitaciones: 'Es una copia periódica, no el certificado en línea; sin domicilio, representantes ni socios; no incluye personas naturales ni establecimientos. La búsqueda usa el índice de texto completo de datos.gov.co (palabras completas; distingue tildes y ñ, por lo que las vocales van sin tilde).',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '860005224',
  esId: (id) => /^\d{6,15}$/.test(id),
  buscar,
  leer,
}
