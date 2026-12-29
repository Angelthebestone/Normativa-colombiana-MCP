import { z } from 'zod'
import { PROCESOS } from '../../fuentes/jurisprudencia/sic/index.ts'
import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { elementoPublicado, MAXIMO_POR_LOTE, sinFormato } from '../lote.ts'
import { esFechaIso } from '../../nucleo/fecha.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { enteroOpcional, estricto, textoNoVacio, textoOpcional } from '../../nucleo/parse/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'
import { NOTAS } from '../../nucleo/respuesta/compacta.ts'
import { CARACTERES_MAXIMOS, CARACTERES_MINIMOS } from '../../nucleo/respuesta/lectura.ts'

export const TITULO = 'Leer una providencia o buscar jurisprudencia'

export const DESCRIPCION = 'Lista o lee providencias de las altas cortes, SIC, JEP, Supersociedades y laudos CCB; normas van en norma y Diario Oficial en buscar_diario_oficial. corte es obligatoria (salvo en providencias). Lee por tipo+numero+anio o ruta (Constitucional), ruta (JEP; Suprema añade sala), id o radicado (Consejo), id o expediente (SIC), id (CCB, Supersociedades); palabras o tema solo listan. seccion, buscar y desde acotan lectura; seccion="citada_por" (Constitucional) lista citantes; providencias (hasta 10) lee en lote. Texto con enlace y fecha; no afirma vigencia. Más en guia://jurisprudencia.'

const CORTES = ['constitucional', 'suprema', 'consejo_estado', 'sic', 'jep', 'ccb', 'supersociedades'] as const
export type Corte = (typeof CORTES)[number]

const SECCIONES = [...CLAVES_TRAMO, 'citada_por'] as const

const SINONIMOS: Readonly<Record<string, string>> = { resuelve: 'decision', 'decisión': 'decision', resolutiva: 'decision', anexo: 'anexos', considerandos: 'consideraciones' }
const seccionCanonica = (v: unknown): unknown => (typeof v === 'string' ? (SINONIMOS[v.trim().toLowerCase()] ?? v) : v)

export const EJEMPLO_LOTE = '{providencias:[{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"sic", expediente:"21-266213"}]}'

const SECCION = z.preprocess(seccionCanonica, z.enum(SECCIONES).optional()).describe('Parte de la providencia (salvamentos/aclaraciones son votos particulares); "citada_por" solo Constitucional')
const BUSCAR = textoNoVacio('buscar').optional().describe('Solo en lectura: bloques con todas estas palabras (ignora seccion)')

const CAMPOS_DE_IDENTIDAD = {
  tipo: textoOpcional('Constitucional: C, T, SU, A (o "C,T,SU" sin numero). SIC: sentencia o auto. Supersociedades: sentencia o concepto'),
  numero: textoOpcional('Constitucional: número de la sentencia ("337", "099")'),
  anio: z.coerce.string().regex(/^\d{4}$/).optional().describe('Año de 4 dígitos (identificación Constitucional; filtro Suprema)'),
  ruta: textoOpcional('Constitucional, Suprema (exige sala) o JEP: ruta de una lista'),
  sala: z.enum(SALAS).optional().describe('Suprema: obligatoria para buscar y leer; misma sala de la lista'),
  radicado: textoOpcional('Consejo de Estado: radicado de 23 dígitos; lista providencias tituladas del proceso'),
  id: textoOpcional('Consejo de Estado, SIC, CCB o Supersociedades: id de una lista'),
  expediente: textoOpcional('SIC: expediente ("21-266213"); lee si hay una o lista si hay varias'),
} as const

const ELEMENTO = { corte: z.enum(CORTES).describe('Corte de ESTA providencia'), ...CAMPOS_DE_IDENTIDAD, seccion: SECCION, buscar: BUSCAR }

export const schema = estricto({
  corte: z.enum(CORTES).optional().describe('Obligatoria salvo en providencias'),
  ...CAMPOS_DE_IDENTIDAD,
  palabras: textoNoVacio('palabras').optional().describe('Texto libre. Solo lista; no se combina con identificación ni tema'),
  tema: textoNoVacio('tema').optional().describe('Tesauro en SIC; palabras en las demás. Solo lista; no se combina con palabras'),
  tipo_proceso: z.enum(Object.keys(PROCESOS) as [keyof typeof PROCESOS]).optional().describe('Solo SIC: tipo de proceso'),
  magistrado: textoOpcional('Solo Suprema: magistrado ponente'),
  exacto: z.boolean().optional().describe('Suprema y Consejo: frase exacta (activa por defecto)'),
  seccion: SECCION,
  buscar: BUSCAR,
  desde: z.coerce.string().optional().describe('Lista: fecha AAAA-MM-DD o año AAAA. Lectura: índice de bloque inicial'),
  hasta: z.coerce.string().optional().describe('Solo lista: fecha final AAAA-MM-DD o año AAAA'),
  pagina: enteroOpcional('Solo lista: página desde 1 (Constitucional en bloques de 100)', 1),
  limite: enteroOpcional('Solo lista: máximo por corte (Constitucional 100, Suprema 10, Consejo 10, SIC 20)', 1, 100),
  limite_caracteres: enteroOpcional('Solo lectura: tope orientativo de texto (200-40.000, defecto 8000)', CARACTERES_MINIMOS, CARACTERES_MAXIMOS),
  notas: z.enum(NOTAS as [string, ...string[]]).optional().describe('Solo lectura: "resumen" (defecto, línea Ver:), "completas" o "ninguna"'),
  cabecera: z.boolean().optional().describe('Solo lectura: true añade la cabecera y la estructura de partes'),
  providencias: z.array(estricto(ELEMENTO)).optional().describe(`Hasta ${MAXIMO_POR_LOTE} providencias con corte e identificación; fuera solo limite, limite_caracteres, notas y cabecera, que valen para todas`),
})

const ELEMENTO_PUBLICADO = elementoPublicado(ELEMENTO, { anio: z.coerce.string().optional() })

export const esquemaPublicado = estricto({
  ...schema.shape,
  providencias: sinFormato(schema.shape.providencias, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type Elemento = { readonly [K in keyof typeof ELEMENTO]?: string }
export type Crudo = z.infer<typeof schema>

/** Un pedido ya validado: qué modo anuncia y cómo se escribe. Una lista que acaba leyendo la única devuelve su lectura. */
export type Pedido = {
  readonly clase: 'lista' | 'lectura' | 'citada_por'
  readonly cabecera?: boolean
  readonly escribir: () => Promise<string | { readonly lectura: string }>
}

type Campo = keyof Crudo

export const CAMPOS_DE_LECTURA: ReadonlyArray<Campo> = ['seccion', 'buscar', 'desde', 'limite_caracteres', 'notas', 'cabecera', 'exacto']

export const puestos = (r: Crudo, campos: ReadonlyArray<Campo>): Campo[] => campos.filter((k) => r[k] !== undefined)

type Admitidos = { readonly corte: Corte; readonly modo: string; readonly permitidos: ReadonlyArray<Campo>; readonly alternativa: string }

/** Rechaza los campos que ese modo no usa, con la alternativa. */
export function soloAdmite(r: Crudo, { corte, modo, permitidos, alternativa }: Admitidos): void {
  const sobran = (Object.keys(r) as Campo[]).filter((k) => r[k] !== undefined && k !== 'corte' && !permitidos.includes(k))
  exigir(!sobran.length, `«${sobran.join('», «')}» no ${sobran.length === 1 ? 'aplica' : 'aplican'} a ${modo} con corte="${corte}". ${alternativa}`)
}

export function anioDe(valor: string, campo: string): string {
  const anio = valor.trim()
  exigir(/^\d{4}$/.test(anio), `«${campo}» va como año de cuatro dígitos (por ejemplo 2015): recibí «${valor}».`)
  return anio
}

export function fechaDe(valor: string | undefined, campo: 'desde' | 'hasta'): string | undefined {
  const fecha = valor?.trim()
  if (fecha === undefined || /^\d{4}$/.test(fecha)) return fecha && `${fecha}-${campo === 'desde' ? '01-01' : '12-31'}`
  exigir(esFechaIso(fecha), `«${campo}» va como fecha AAAA-MM-DD que exista o año AAAA (por ejemplo 2024-01-31 o 2024): recibí «${valor}».`)
  return fecha
}

export function rangoDe(r: Crudo): { readonly desde?: string; readonly hasta?: string } {
  const [desde, hasta] = [fechaDe(r.desde, 'desde'), fechaDe(r.hasta, 'hasta')]
  exigir(!desde || !hasta || desde <= hasta, `El rango de fechas está invertido: desde ${desde} es posterior a hasta ${hasta}.`)
  return { desde, hasta }
}

/** Las palabras sin las comillas que piden frase exacta. */
export function palabrasDe(palabras: string): { readonly texto: string; readonly comillas: boolean } {
  const entre = /^["«“](.+)["»”]$/s.exec(palabras.trim())?.[1]
  return { texto: (entre ?? palabras).trim(), comillas: entre !== undefined }
}

export const conAvisos = (avisos: ReadonlyArray<string>, texto: string): string => (avisos.length ? `${avisos.join('\n')}\n\n${texto}` : texto)
