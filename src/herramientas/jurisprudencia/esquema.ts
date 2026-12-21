import { z } from 'zod'

import { PROCESOS } from '../../fuentes/jurisprudencia/sic/index.ts'
import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { CLAVES_TRAMO } from '../../nucleo/parse/secciones.ts'
import { NOTAS } from '../../nucleo/respuesta/compacta.ts'
import { CARACTERES_MAXIMOS, CARACTERES_MINIMOS } from '../../nucleo/respuesta/lectura.ts'
import { elementoPublicado, MAXIMO_POR_LOTE, sinFormato } from '../lote.ts'

export const TITULO = 'Leer una providencia o buscar jurisprudencia'

export const DESCRIPCION = 'Lista o lee providencias de Corte Constitucional, Suprema, Consejo de Estado y SIC; normas van en norma y Diario Oficial en buscar_diario_oficial. corte es obligatoria (salvo en providencias). Lee por tipo+numero+anio o ruta (Constitucional), ruta+sala (Suprema), id o radicado (Consejo), id o expediente (SIC); palabras o tema solo listan. seccion, buscar y desde/limite_caracteres acotan lectura; seccion="citada_por" (Constitucional) lista citantes; providencias (hasta 10) lee en lote. Devuelve texto con enlace y fecha sin afirmar vigencia. Más en guia://jurisprudencia.'

const CORTES = ['constitucional', 'suprema', 'consejo_estado', 'sic'] as const
export type Corte = (typeof CORTES)[number]

const SECCIONES = [...CLAVES_TRAMO, 'citada_por'] as const

const SINONIMOS: Readonly<Record<string, string>> = { resuelve: 'decision', 'decisión': 'decision', resolutiva: 'decision', considerandos: 'consideraciones' }
const seccionCanonica = (v: unknown): unknown => (typeof v === 'string' ? (SINONIMOS[v.trim().toLowerCase()] ?? v) : v)

export const EJEMPLO_LOTE = '{providencias:[{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"sic", expediente:"21-266213"}]}'

const SECCION = z
  .preprocess(seccionCanonica, z.enum(SECCIONES).optional())
  .describe('Parte de la providencia (salvamentos/aclaraciones son votos particulares); "citada_por" solo Constitucional')
const BUSCAR = textoNoVacio('buscar').optional().describe('Solo en lectura: bloques con todas estas palabras (ignora seccion)')

const CAMPOS_DE_IDENTIDAD = {
  tipo: z
    .string()
    .optional()
    .describe('Constitucional: C, T, SU, A (o "C,T,SU" sin numero). SIC: sentencia o auto'),
  numero: z
    .string()
    .optional()
    .describe('Constitucional: número de la sentencia ("337", "099")'),
  anio: z.coerce
    .string()
    .regex(/^\d{4}$/)
    .optional()
    .describe('Año de 4 dígitos (identificación Constitucional; filtro Suprema)'),
  ruta: z
    .string()
    .optional()
    .describe('Constitucional y Suprema (exige sala): ruta de una lista'),
  sala: z
    .enum(SALAS)
    .optional()
    .describe('Suprema: obligatoria para buscar y leer; misma sala de la lista'),
  radicado: z
    .string()
    .optional()
    .describe('Consejo de Estado: radicado de 23 dígitos; lista providencias tituladas del proceso'),
  id: z
    .string()
    .optional()
    .describe('Consejo de Estado o SIC: id de una lista para leer esa providencia'),
  expediente: z
    .string()
    .optional()
    .describe('SIC: expediente ("21-266213"); lee si hay una o lista si hay varias'),
} as const

const ELEMENTO = { corte: z.enum(CORTES).describe('Corte de ESTA providencia'), ...CAMPOS_DE_IDENTIDAD, seccion: SECCION, buscar: BUSCAR }

export const schema = estricto({
  corte: z
    .enum(CORTES)
    .optional()
    .describe('Obligatoria salvo en providencias'),
  ...CAMPOS_DE_IDENTIDAD,
  palabras: textoNoVacio('palabras')
    .optional()
    .describe('Texto libre. Solo lista; no se combina con identificación ni tema'),
  tema: textoNoVacio('tema')
    .optional()
    .describe('Tesauro en SIC; palabras en las demás. Solo lista; no se combina con palabras'),
  tipo_proceso: z
    .enum(Object.keys(PROCESOS) as [keyof typeof PROCESOS])
    .optional()
    .describe('Solo SIC: tipo de proceso'),
  magistrado: z.string().optional().describe('Solo Suprema: magistrado ponente'),
  exacto: z
    .boolean()
    .optional()
    .describe('Suprema y Consejo: frase exacta (activa por defecto)'),
  seccion: SECCION,
  buscar: BUSCAR,
  desde: z.coerce
    .string()
    .optional()
    .describe('Lista: fecha AAAA-MM-DD o año AAAA. Lectura: índice de bloque inicial'),
  hasta: z.coerce
    .string()
    .optional()
    .describe('Solo lista: fecha final AAAA-MM-DD o año AAAA'),
  pagina: z.coerce
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Solo lista: página desde 1 (Constitucional en bloques de 100)'),
  limite: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Solo lista: máximo por corte (Constitucional 100, Suprema 10, Consejo 10, SIC 20)'),
  limite_caracteres: z.coerce
    .number()
    .int()
    .min(CARACTERES_MINIMOS)
    .max(CARACTERES_MAXIMOS)
    .optional()
    .describe('Solo lectura: tope orientativo de texto (200-40.000, defecto 8000)'),
  notas: z
    .enum(NOTAS as [string, ...string[]])
    .optional()
    .describe('Solo lectura: "resumen" (defecto, línea Ver:), "completas" o "ninguna"'),
  cabecera: z.boolean().optional().describe('Solo lectura: true añade la cabecera y la estructura de partes'),
  providencias: z
    .array(estricto(ELEMENTO))
    .optional()
    .describe(`Hasta ${MAXIMO_POR_LOTE} providencias con corte e identificación; fuera solo limite, limite_caracteres, notas y cabecera, que valen para todas`),
})

const ELEMENTO_PUBLICADO = elementoPublicado(ELEMENTO, { anio: z.coerce.string().optional() })

export const esquemaPublicado = estricto({
  ...schema.shape,
  providencias: sinFormato(schema.shape.providencias, z.array(ELEMENTO_PUBLICADO).optional()),
})

export type Parametros = z.infer<typeof esquemaPublicado>
export type Elemento = { readonly [K in keyof typeof ELEMENTO]?: string }
export type Crudo = z.infer<typeof schema>
