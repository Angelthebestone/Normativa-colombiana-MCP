import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { enlaceVisor } from './enlace.ts'
import { objetoDe, textoDe, textoOpcional } from './lectura.ts'

// Medido el 2026-12-04: 1.820 documentos, todos con uno de estos cuatro procesos. Cada literal tiene
// nombre propio porque quien pide `tipo_proceso` por su clave corta los necesita sueltos.
export const PROCESO_CONSUMIDOR = 'Acción de protección al consumidor'
export const PROCESO_COMPETENCIA_DESLEAL = 'Proceso por competencia desleal'
export const PROCESO_PROPIEDAD_INDUSTRIAL = 'Proceso por infracción de derechos de propiedad industrial'
export const PROCESO_COMPETENCIA_Y_PROPIEDAD =
  'Proceso por competencia desleal e infracción a derechos de propiedad industrial'

const TIPOS_PROCESO = [
  PROCESO_CONSUMIDOR,
  PROCESO_COMPETENCIA_DESLEAL,
  PROCESO_PROPIEDAD_INDUSTRIAL,
  PROCESO_COMPETENCIA_Y_PROPIEDAD,
] as const
export type TipoProceso = (typeof TIPOS_PROCESO)[number]

// Medido el 2026-12-04: 1.601 sentencias y 219 autos; la suma es el total del índice.
const TIPOS_PROVIDENCIA = ['Sentencia', 'Auto'] as const
export type TipoProvidencia = (typeof TIPOS_PROVIDENCIA)[number]

export type TemaSic = {
  readonly categoria: string
  readonly descriptor: string
  // Medido el 2026-12-04: 69 de 1.820 providencias traen alguna entrada con restrictor.nombre vacío; la clave nunca falta.
  readonly restrictor: string | null
}

export type ProvidenciaSic = {
  readonly id: string
  readonly tipoProceso: TipoProceso
  readonly tipoProvidencia: TipoProvidencia
  readonly fecha: string
  readonly expediente: string
  readonly temas: readonly TemaSic[]
  readonly url: string
}

// Lo que identifica una providencia en cualquier respuesta; el tesauro y los archivos solo vienen si se piden.
type IdentidadSic = Pick<ProvidenciaSic, 'id' | 'tipoProceso' | 'tipoProvidencia' | 'fecha' | 'expediente'>

export type ArchivoSic = { readonly nombre: string; readonly texto: string }
export type TextoSic = IdentidadSic & { readonly archivos: readonly ArchivoSic[] }

const esTipoProceso = (valor: unknown): valor is TipoProceso => TIPOS_PROCESO.some((tipo) => tipo === valor)
const esTipoProvidencia = (valor: unknown): valor is TipoProvidencia =>
  TIPOS_PROVIDENCIA.some((tipo) => tipo === valor)

function tipoProcesoDe(valor: unknown): TipoProceso {
  if (esTipoProceso(valor)) return valor
  throw new CanarioError(
    `la relatoría de la SIC devolvió el tipo de proceso "${String(valor)}", que no es ninguno de los cuatro medidos`,
  )
}

function tipoProvidenciaDe(valor: unknown): TipoProvidencia {
  if (esTipoProvidencia(valor)) return valor
  throw new CanarioError(`la relatoría de la SIC devolvió el tipo de providencia "${String(valor)}"`)
}

// Medido el 2026-12-04: «2026-09-24». Si el índice empezara a mandar hora, se queda el día.
function fechaDe(informacion: Record<string, unknown>): string {
  const fecha = textoDe(informacion['fecha_providencia'], 'informacion.fecha_providencia')
  if (!/^\d{4}-\d{2}-\d{2}/.test(fecha)) {
    throw new CanarioError(`la relatoría de la SIC devolvió la fecha "${fecha}" sin la forma AAAA-MM-DD`)
  }
  return fecha.slice(0, 10)
}

// Medido el 2026-12-04: año «25» y número «170337» se publican juntos como «25-170337».
function expedienteDe(informacion: Record<string, unknown>): string {
  const anio = textoDe(informacion['ano_expediente'], 'informacion.ano_expediente')
  const numero = textoDe(informacion['numero_expediente'], 'informacion.numero_expediente')
  if (!/^\d{2}$/.test(anio) || !/^\d+$/.test(numero)) {
    throw new CanarioError(
      `la relatoría de la SIC devolvió un expediente con forma inesperada (año "${anio}", número "${numero}")`,
    )
  }
  return `${anio}-${numero}`
}

function nombreDe(valor: unknown, que: string): string {
  return textoDe(objetoDe(valor, que)['nombre'], que)
}

function temaDe(entrada: unknown): TemaSic {
  const tema = objetoDe(entrada, 'una entrada del tesauro')
  return {
    categoria: nombreDe(tema['categoria'], 'tesauro[].categoria.nombre'),
    descriptor: nombreDe(tema['descriptor'], 'tesauro[].descriptor.nombre'),
    restrictor: textoOpcional(objetoDe(tema['restrictor'], 'tesauro[].restrictor')['nombre']),
  }
}

function temasDe(valor: unknown): readonly TemaSic[] {
  if (!Array.isArray(valor)) throw new CanarioError('la relatoría de la SIC no trae tesauro como lista')
  // Conjunto y no `find` por entrada: el tesauro repite categoría y descriptor con otros restrictors.
  const vistos = new Set<string>()
  const temas: TemaSic[] = []
  for (const entrada of valor) {
    const tema = temaDe(entrada)
    const clave = `${tema.categoria}\u0000${tema.descriptor}\u0000${tema.restrictor ?? ''}`
    if (vistos.has(clave)) continue
    vistos.add(clave)
    temas.push(tema)
  }
  return temas
}

type RegistroSic = {
  readonly id: string
  readonly fuente: Record<string, unknown>
  readonly informacion: Record<string, unknown>
}

function registroDe(hit: unknown): RegistroSic {
  const registro = objetoDe(hit, 'una coincidencia')
  const id = textoDe(registro['_id'], 'el _id de una providencia')
  const fuente = objetoDe(registro['_source'], 'el _source de una providencia')
  const informacion = objetoDe(fuente['informacion'], 'informacion de una providencia')
  return { id, fuente, informacion }
}

function identidadDe({ id, informacion }: RegistroSic): IdentidadSic {
  return {
    id,
    tipoProceso: tipoProcesoDe(informacion['tipo_proceso']),
    tipoProvidencia: tipoProvidenciaDe(informacion['tipo_providencia']),
    fecha: fechaDe(informacion),
    expediente: expedienteDe(informacion),
  }
}

export function providenciaDe(hit: unknown): ProvidenciaSic {
  const registro = registroDe(hit)
  return { ...identidadDe(registro), temas: temasDe(registro.fuente['tesauro']), url: enlaceVisor(registro.id) }
}

function archivoDe(entrada: unknown): ArchivoSic {
  const archivo = objetoDe(entrada, 'un archivo de la providencia')
  const nombre = textoOpcional(archivo['nombre_original']) ?? textoOpcional(archivo['nombre_archivo'])
  if (!nombre) throw new CanarioError('la relatoría de la SIC no trae el nombre de un archivo de la providencia')
  // El texto llega ya extraído en `contenido_archivo`; un archivo sin él se devuelve sin texto, no se descarta.
  return { nombre, texto: textoOpcional(archivo['contenido_archivo']) ?? '' }
}

export function textoDeHit(hit: unknown): TextoSic {
  const registro = registroDe(hit)
  const archivos = registro.fuente['archivos']
  if (!Array.isArray(archivos)) throw new CanarioError('la relatoría de la SIC no trae archivos como lista')
  return { ...identidadDe(registro), archivos: archivos.map(archivoDe) }
}
