import { diaDe, fechaBogota } from '../../../nucleo/fecha.ts'
import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { literal } from '../../../nucleo/parse/soql.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { conjuntoDe, consultaPaginada, filasDe, type Fila, rotuloDe } from '../../../nucleo/socrata.ts'
import { leerUrl } from '../../../nucleo/url.ts'
import { notaPorNombre, palabrasDeNombre, sinNombre, type FiltroPersona } from '../seleccion.ts'

const RECURSO = '3qxn-uc22'
const URL_CONJUNTO = conjuntoDe(RECURSO)
const QUE = rotuloDe('PEP Función Pública', RECURSO)
// Nunca se selecciona ni expone numero_documento.
const COLUMNAS = [':id', ':updated_at', 'nombre_pep', 'denominacion_cargo', 'nombre_entidad', 'fecha_vinculacion', 'fecha_desvinculacion', 'enlace_hoja_vida_sigep'] as const
const ORDEN = 'fecha_vinculacion DESC NULL LAST, :id'
const ID_PEP = /^row-[a-z0-9._~-]{4,40}$/i
const SIN_FECHA = /no\s*disponible/i

const texto = (v: unknown): string | undefined => {
  const limpio = textoONada(v)
  return limpio && !SIN_FECHA.test(limpio) ? limpio : undefined
}

const enlaceSigepDe = (v: unknown): string | undefined => {
  const crudo = typeof v === 'object' && v !== null && 'url' in v && typeof v.url === 'string' ? v.url : undefined
  const u = crudo ? leerUrl(crudo) : undefined
  if (!u || u.protocol !== 'https:' || !u.hostname.endsWith('funcionpublica.gov.co')) return undefined
  return u.pathname.endsWith('/0-0-0') ? undefined : u.toString()
}

// unaccent() quita tildes y la virgulilla de la ñ (medido el 2026-12-24); los espacios hacen que case la palabra entera.
const clausulaNombre = (nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `' ' || upper(unaccent(nombre_pep)) || ' ' like ${literal(`% ${p.toUpperCase()} %`)}`)
    .join(' AND ')

function registroDe(fila: Fila): Registro {
  const id = texto(fila[':id'])
  const nombre = texto(fila['nombre_pep'])
  if (!id || !ID_PEP.test(id)) throw new CanarioError(`${QUE}: ":id" ausente o con otra forma`)
  if (!nombre) throw new CanarioError(`${QUE}: una fila llegó sin el campo "nombre_pep"`)
  const vinculacion = diaDe(fila['fecha_vinculacion'])
  const datos: ReadonlyArray<Dato> = [
    ['Entidad', texto(fila['nombre_entidad'])],
    ['Cargo', texto(fila['denominacion_cargo'])],
    // El conjunto trae años como 2032 o 2109 (medido el 2026-12-24): se trasladan, avisados.
    ['Fecha de vinculación', vinculacion && vinculacion > fechaBogota() ? `${vinculacion} (futura: así la publica la fuente)` : vinculacion],
    ['Fecha de desvinculación', diaDe(fila['fecha_desvinculacion'])],
  ]
  // Es la fecha de la fila, no el corte trimestral: hay vinculaciones posteriores a ella (medido el 2026-12-29).
  const actualizada = diaDe(fila[':updated_at'])
  return { id, titulo: nombre, datos, enlace: enlaceSigepDe(fila['enlace_hoja_vida_sigep']) ?? URL_CONJUNTO, notas: actualizada ? [`Fila actualizada en datos.gov.co: ${actualizada}.`] : undefined }
}

const consultar = (consulta: Readonly<Record<string, string>>): Promise<ReadonlyArray<Fila>> => filasDe(RECURSO, consulta, QUE)

async function buscar(filtro: FiltroPersona, tramo: Tramo): Promise<Pagina> {
  const filas = await consultar(consultaPaginada({ columnas: COLUMNAS.join(','), orden: ORDEN, donde: [clausulaNombre(filtro.nombre ?? '')] }, tramo))
  return paginaDe(filas, tramo.cuantos, registroDe, notaPorNombre(filtro))
}

async function leer(id: string): Promise<Registro> {
  const [fila] = await consultar({ $select: COLUMNAS.join(','), $where: `:id = ${literal(id)}`, $limit: '2' })
  // Cada recarga del conjunto cambia todos los :id; responder «vacío» se leería como que ya no es PEP.
  if (!fila) throw new ArgumentoInvalidoError('Esa ref de PEP ya no existe: los identificadores cambian cuando Función Pública recarga el conjunto. Vuelve a buscar por nombre; no significa que la persona haya dejado de ser PEP.')
  return registroDe(fila)
}

export const PEP: Portal<FiltroPersona> = {
  descriptor: {
    clave: 'pep',
    dominio: 'persona',
    nombre: 'Personas Expuestas Políticamente (PEP)',
    portal: URL_CONJUNTO,
    cobertura: 'Listado oficial de Personas Expuestas Políticamente (PEP) publicado por Función Pública en datos.gov.co (recurso 3qxn-uc22): nombre, cargo, entidad, fechas de vinculación y desvinculación y enlace a hoja de vida SIGEP.',
    limitaciones: 'La condición PEP se conserva durante el cargo y dos años tras la desvinculación (Decreto 1081 de 2015); el corte puede estar desactualizado. Un vacío no prueba que la persona no sea PEP. No se expone el documento ni busca por registro profesional.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: 'row-pekf.7duu-zhkk',
  esId: (id: string): boolean => ID_PEP.test(id),
  noAplica: (filtro) => sinNombre('PEP', filtro),
  buscar,
  leer,
}
