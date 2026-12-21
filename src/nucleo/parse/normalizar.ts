import { z } from 'zod'

export const numeroDeNorma = (v: unknown): unknown =>
  typeof v === 'string' && /^\s*\d{1,3}(?:\.\d{3})+\s*$/.test(v) ? v.trim().replace(/\./g, '') : v

export function numeroDeArticulo(v: unknown): unknown {
  if (typeof v !== 'string') return v
  const limpio = v
    .trim()
    .replace(/^art[íi]?c?u?l?o?s?\s*\.?\s*/i, '')
    .replace(/[º°]\s*$/, '')
    .trim()
  return limpio === '' ? v.trim() : limpio
}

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
      if (ctx.data === 'undefined') return { message: `Falta "${campo}", que es obligatorio${sobre}.` }
      return { message: `Valor «${String(ctx.data)}» no válido para "${campo}"${sobre}.` }
    }
    return { message: ctx.defaultError }
  }
  return conMapa(v, mapa)
}

function conMapa(v: z.ZodTypeAny, mapa: z.ZodErrorMap): z.ZodTypeAny {
  const def = v._def as { innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny }
  const Tipo = v.constructor as new (def: unknown) => z.ZodTypeAny
  if (def.innerType) return new Tipo({ ...def, innerType: conMapa(def.innerType, mapa) })
  if (def.schema) return new Tipo({ ...def, schema: conMapa(def.schema, mapa) })
  return new Tipo({ ...def, errorMap: mapa })
}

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

export const textoNoVacio = (campo: string): z.ZodString => {
  const mensaje = `«${campo}» llegó sin ninguna palabra: escribe al menos una palabra o quita el parámetro.`
  return z.string().trim().regex(/[\p{L}\p{N}]/u, mensaje)
}
