// Medido con test/llamadas-torcidas.ts (11/54 aceptaban texto inválido silenciosamente).
import { z } from 'zod'

/** «1.083» → «1083»: el número de una norma se cita con punto de miles; «2.2.1» no es de miles y se deja. */
export const numeroDeNorma = (v: unknown): unknown =>
  typeof v === 'string' && /^\s*\d{1,3}(?:\.\d{3})+\s*$/.test(v) ? v.trim().replace(/\./g, '') : v

// Quita rótulo («art.», «artículo») y ordinal («6º»); conserva compuestos («2.4.1.2.44», «771-5», «13A»).
export function numeroDeArticulo(v: unknown): unknown {
  if (typeof v !== 'string') return v
  const limpio = v
    .trim()
    .replace(/^art[íi]?c?u?l?o?s?\s*\.?\s*/i, '')
    .replace(/[º°]\s*$/, '')
    .trim()
  // Si queda vacío no era un rótulo: que lo rechace el esquema con su mensaje.
  return limpio === '' ? v.trim() : limpio
}

// Zod descarta claves desconocidas en silencio; `required_error` va en el campo clonando `_def`.
function conAviso(campo: string, v: z.ZodTypeAny): z.ZodTypeAny {
  const sobre = v.description ? `: ${v.description.replace(/\.$/, '')}` : ''
  const mapa: z.ZodErrorMap = (issue, ctx) => {
    if (issue.code === z.ZodIssueCode.invalid_type && issue.received === z.ZodParsedType.undefined) {
      return { message: `Falta "${campo}", que es obligatorio${sobre}.` }
    }
    if (issue.code === z.ZodIssueCode.invalid_enum_value) {
      return { message: `"${campo}" no admite «${String(issue.received)}»; usa uno de: ${issue.options.join(', ')}.` }
    }
    if (issue.code === z.ZodIssueCode.invalid_type && issue.received === z.ZodParsedType.nan) {
      return { message: `"${campo}" va como número, en cifras${sobre}.` }
    }
    if (issue.code === z.ZodIssueCode.invalid_string && issue.validation === 'regex') {
      // `z.coerce.string()` convierte un campo ausente en la cadena "undefined".
      if (ctx.data === 'undefined') return { message: `Falta "${campo}", que es obligatorio${sobre}.` }
      return { message: `Valor «${String(ctx.data)}» no válido para "${campo}"${sobre}.` }
    }
    return { message: ctx.defaultError }
  }
  return conMapa(v, mapa)
}

// El `errorMap` va en la hoja: en envoltorios (.optional(), .default(), preprocess) no llega adentro.
function conMapa(v: z.ZodTypeAny, mapa: z.ZodErrorMap): z.ZodTypeAny {
  const def = v._def as { innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny }
  const Tipo = v.constructor as new (def: unknown) => z.ZodTypeAny
  if (def.innerType) return new Tipo({ ...def, innerType: conMapa(def.innerType, mapa) })
  if (def.schema) return new Tipo({ ...def, schema: conMapa(def.schema, mapa) })
  return new Tipo({ ...def, errorMap: mapa })
}

// Las búsquedas piden lo mismo: un tope de resultados con su descripción.
export const limiteDeResultados = (maximo: number, porDefecto: number, descripcion: string) =>
  z.coerce.number().int().min(1).max(maximo).default(porDefecto).describe(descripcion)

export function estricto<S extends z.ZodRawShape>(shape: S): z.ZodObject<S, 'strict'> {
  const claves = Object.keys(shape).join(', ')
  const avisado = Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, conAviso(k, v)])) as S
  return z
    .object(avisado, {
      errorMap: (issue, ctx) =>
        issue.code === z.ZodIssueCode.unrecognized_keys
          ? { message: `No conozco ${issue.keys.map((k) => `"${k}"`).join(', ')}. Los campos de esta herramienta son: ${claves}.` }
          : { message: ctx.defaultError },
    })
    .strict()
}

/** Texto libre con al menos una palabra: «   » o «???» salían al portal y volvían como un falso cambio de estructura. */
export const textoNoVacio = (campo: string): z.ZodString => {
  const mensaje = `«${campo}» llegó sin ninguna palabra: escribe al menos una palabra o quita el parámetro.`
  // Solo la expresión: con .min(1) también, «   » fallaba dos veces y el mensaje salía repetido.
  return z.string().trim().regex(/[\p{L}\p{N}]/u, mensaje)
}
