import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import type { ConsultaDatos } from '../tipos.ts'
import { CAMPOS_OMITIDOS, type Campo } from './rest.ts'

const CAMPOS_ANIO = ['anio', 'ano', 'year', 'vigencia', 'periodo']
const DIA_MS = 86_400_000

type Filtro = { readonly clausula?: string; readonly nota?: string }

const diaSiguiente = (fecha: string): string => new Date(Date.parse(fecha) + DIA_MS).toISOString().slice(0, 10)

// «hasta» incluye el día entero: `<= DATE` dejaba fuera todo lo posterior a las 00:00.
const porFecha = ({ nombre }: Campo, { desde, hasta }: ConsultaDatos): Filtro => ({
  clausula: [desde && `${nombre} >= DATE '${desde}'`, hasta && `${nombre} < DATE '${diaSiguiente(hasta)}'`].filter(Boolean).join(' AND '),
})

function porAnio({ nombre, tipo }: Campo, { desde, hasta }: ConsultaDatos): Filtro {
  const [inicio, fin] = [desde?.slice(0, 4), hasta?.slice(0, 4)]
  // En texto se acota por los dos lados: «2022_s1» entra en 2022 y «Largo plazo» no es un año posterior a ninguno.
  const partes = tipo === 'esriFieldTypeString'
    ? [`${nombre} >= '${inicio ?? '1'}'`, `${nombre} < '${fin ? Number(fin) + 1 : '3'}'`]
    : [inicio && `${nombre} >= ${inicio}`, fin && `${nombre} <= ${fin}`]
  const rango = [inicio && `desde ${inicio}`, fin && `hasta ${fin}`].filter(Boolean).join(' ')
  return { clausula: partes.filter(Boolean).join(' AND '), nota: `La capa publica año (${nombre}) y no fecha completa: entran años enteros, ${rango}.` }
}

export const columnasUtiles = (campos: ReadonlyArray<Campo>): ReadonlyArray<Campo> => campos.filter((c) => !CAMPOS_OMITIDOS.has(c.nombre.toLowerCase()))

const columnaTemporal = (utiles: ReadonlyArray<Campo>): { readonly fecha?: Campo; readonly anio?: Campo } => ({
  fecha: utiles.find((c) => c.tipo === 'esriFieldTypeDate'),
  anio: utiles.find((c) => CAMPOS_ANIO.includes(c.nombre.toLowerCase())),
})

/** Con qué columna filtraría «desde»/«hasta», para la ficha. */
export function describirFecha(campos: ReadonlyArray<Campo>): string | undefined {
  const { fecha, anio } = columnaTemporal(columnasUtiles(campos))
  if (fecha) return `desde/hasta (${fecha.nombre})`
  return anio ? `desde/hasta por años enteros (${anio.nombre})` : undefined
}

export function filtroFecha(campos: ReadonlyArray<Campo>, extra: ConsultaDatos): Filtro {
  if (!extra.desde && !extra.hasta) return {}
  const utiles = columnasUtiles(campos)
  const { fecha, anio } = columnaTemporal(utiles)
  if (fecha) return porFecha(fecha, extra)
  if (anio) return porAnio(anio, extra)
  throw new ArgumentoInvalidoError(`Esta capa no publica dimensión temporal para «desde»/«hasta». Campos disponibles: ${utiles.map((c) => c.nombre).join(', ')}.`)
}
