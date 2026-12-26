import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad, type Nit } from '../../nucleo/dominios/nit.ts'
import { entreFechas, literal, palabrasDeNombre } from '../../nucleo/parse/soql.ts'
import type { FiltroContratos } from './tipos.ts'

const LETRAS_COMODIN = 3

const patronLike = (palabra: string): string => {
  const limpia = palabra.replace(/[%_]/g, '')
  return limpia.length >= LETRAS_COMODIN ? limpia.replace(/[AEIOUÁÉÍÓÚÜNÑ]/g, '_') : limpia
}

/** La cláusula que exige cada palabra del nombre en la columna, sin importar tildes. */
export const contiene = (columna: string, nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `upper(${columna}) like ${literal(`%${patronLike(p)}%`)}`)
    .join(' AND ')

// El nombre con que casa en todas las plataformas: el oficial de San Andrés lleva una coma que SECOP I no escribe.
const NOMBRES_CORTOS = [[/bogot/i, 'Bogotá'], [/san andr[eé]s/i, 'San Andrés']] as const
const sinArticulo = (nombre: string): string => nombre.trim().toUpperCase().replace(/^LA\s+/, '')
const sinVocales = (texto: string): string => texto.replace(/[%_]/g, '').replace(/[AEIOUÁÉÍÓÚÜÑ]/g, '_')

// «Santander» no debe traer «Norte de Santander» ni «Cauca», «Valle del Cauca»; Bogotá se escribe distinto en cada plataforma.
function delDepartamento(columna: string, departamento: string): string {
  const corto = NOMBRES_CORTOS.find(([forma]) => forma.test(departamento))?.[1]
  if (corto) return contiene(columna, corto)
  const patron = sinVocales(sinArticulo(departamento))
  return `(upper(${columna}) like ${literal(`${patron}%`)} OR upper(${columna}) like ${literal(`LA ${patron}%`)})`
}

export type ColumnasDeFiltros = Readonly<Partial<Record<'fecha' | 'valor' | 'modalidad' | 'tipo' | 'estado' | 'departamento', string>>>

/** Las cláusulas SoQL de los filtros que ese conjunto publica; de los demás se avisa en `motivoDeOmision`. */
export function clausulasDeFiltros(f: FiltroContratos, c: ColumnasDeFiltros): ReadonlyArray<string> {
  const si = <T>(columna: string | undefined, valor: T | undefined, clausula: (columna: string, valor: T) => string): ReadonlyArray<string> =>
    columna === undefined || valor === undefined ? [] : [clausula(columna, valor)]
  return [
    ...(c.fecha ? entreFechas(c.fecha, f) : []),
    ...si(c.valor, f.valorMin, (k, v) => `${k} >= ${v}`),
    ...si(c.valor, f.valorMax, (k, v) => `${k} <= ${v}`),
    ...si(c.modalidad, f.modalidad, contiene),
    ...si(c.tipo, f.tipo, contiene),
    ...si(c.estado, f.estado, contiene),
    ...si(c.departamento, f.departamento, delDepartamento),
  ]
}

/** La base y la base con su dígito de verificación pegado: SECOP guarda ambas. */
export function formasDeNit(nit: Nit): ReadonlyArray<string> {
  const base = baseDeNit(nit)
  const escrito = dvEscrito(nit)
  const dvs = new Set([digitoDeVerificacion(base), ...(escrito === undefined ? [] : [escrito])])
  return [base, ...[...dvs].map((dv) => `${base}${dv}`)]
}

/** Las formas de un NIT en una columna de texto, con el dígito de verificación pegado o tras un guion, ya citadas. */
function formasEscritas(nit: Nit): string {
  const [base, ...conDv] = formasDeNit(nit)
  return [base!, ...conDv, ...conDv.map((x) => `${base}-${x.slice(-1)}`)].map(literal).join(', ')
}

export type ClausulaDeIdentidad = (f: FiltroIdentidad) => string

/** La cláusula que busca una entidad o un contratista por su nombre o por su NIT escrito como texto. */
export const porNombreONit = (nombre: string, nit: string): ClausulaDeIdentidad => (f) => (f.clase === 'nombre' ? contiene(nombre, f.nombre) : `${nit} in (${formasEscritas(f.nit)})`)
