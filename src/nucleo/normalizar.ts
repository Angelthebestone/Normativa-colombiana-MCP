// La peor llamada torcida no es la que el esquema rechaza, sino la que acepta y
// significa otra cosa: `articulo: "Art. 6º"` viaja tal cual al portal y no encuentra
// nada, sin avisar. Medido con `test/llamadas-torcidas.ts`: de 54, 11 se aceptaban
// mal.
import { z } from 'zod'

// Quita el rótulo («art.», «artículo») y el ordinal pegado («6º»). No toca los
// compuestos con puntos («2.4.1.2.44»), con guion («771-5») ni con letra final
// («13A»), y si no es texto lo devuelve intacto para que falle el esquema.
export function numeroDeArticulo(v: unknown): unknown {
  if (typeof v !== 'string') return v
  const limpio = v
    .trim()
    .replace(/^art[íi]?c?u?l?o?s?\s*\.?\s*/i, '')
    .replace(/[º°]\s*$/, '')
    .trim()
  // Si queda vacío no era un rótulo: que lo rechace el esquema con su mensaje.
  return limpio === '' ? v : limpio
}

// Zod descarta en silencio lo que no reconoce (`limit` por `limite`): el errorMap
// conserva el mensaje de zod y añade los campos válidos (medido: 4 llamadas torcidas
// entraban así). Un `invalid_type` por valor ausente lo levanta el esquema del CAMPO,
// no el del objeto: el `required_error` va en cada campo, clonando el `_def`.
function conAviso(campo: string, v: z.ZodTypeAny): z.ZodTypeAny {
  const sobre = v.description ? `: ${v.description.replace(/\.$/, '')}` : ''
  const mapa: z.ZodErrorMap = (issue, ctx) => {
    if (issue.code === z.ZodIssueCode.invalid_type && issue.received === z.ZodParsedType.undefined) {
      return { message: `Falta "${campo}", que es obligatorio${sobre}.` }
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

// El `errorMap` va en la HOJA: el de un envoltorio (`.optional()`, `.default()`,
// `z.preprocess`) no llega al esquema que valida por dentro (medido).
function conMapa(v: z.ZodTypeAny, mapa: z.ZodErrorMap): z.ZodTypeAny {
  const def = v._def as { innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny }
  const Tipo = v.constructor as new (def: unknown) => z.ZodTypeAny
  if (def.innerType) return new Tipo({ ...def, innerType: conMapa(def.innerType, mapa) })
  if (def.schema) return new Tipo({ ...def, schema: conMapa(def.schema, mapa) })
  return new Tipo({ ...def, errorMap: mapa })
}

export function estricto<S extends z.ZodRawShape>(shape: S): z.ZodObject<S, 'strict'> {
  const claves = Object.keys(shape).join(', ')
  const avisado = Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, conAviso(k, v)])) as S
  return z
    .object(avisado, {
      errorMap: (issue, ctx) =>
        issue.code === z.ZodIssueCode.unrecognized_keys
          ? { message: `${ctx.defaultError}. Los campos de esta herramienta son: ${claves}.` }
          : { message: ctx.defaultError },
    })
    .strict()
}
