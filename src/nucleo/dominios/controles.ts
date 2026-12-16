/**
 * `DOMINIOS` y la regla que decide si una herramienta se registra: dominio activo y al menos una de sus
 * fuentes activa en `FUENTES`. Una herramienta apagada no se registra: el cliente no carga su esquema.
 */
import { activa } from '../respuesta/alcance.ts'
import { leerLista, type DefinicionLista } from './lista.ts'
import { DOMINIOS_REGISTRADOS, HERRAMIENTA_DE_DOMINIO, type DominioRegistrado } from './tipos.ts'

const DOMINIO_FIJO = 'norma'
const ELEGIBLES = DOMINIOS_REGISTRADOS.filter((d) => d !== DOMINIO_FIJO)

const DEFINICION_DOMINIOS: DefinicionLista = {
  variable: 'DOMINIOS',
  elegibles: ELEGIBLES,
  fija: { clave: DOMINIO_FIJO, motivo: 'El dominio norma no se puede apagar: es el corpus principal.' },
  ejemplos: { positivo: 'jurisprudencia,contratacion', negado: '-contratacion' },
}

const CACHE_DOMINIOS = new Map<string, ReadonlySet<DominioRegistrado>>()

export function leerDominios(valor = process.env['DOMINIOS'] ?? ''): ReadonlySet<DominioRegistrado> {
  const cacheado = CACHE_DOMINIOS.get(valor)
  if (cacheado) return cacheado
  const lista = leerLista(valor, DEFINICION_DOMINIOS)
  const elegidos = lista
    ? ELEGIBLES.filter((d) => lista.claves.includes(d) !== lista.negada)
    : ELEGIBLES
  const resultado: ReadonlySet<DominioRegistrado> = new Set([DOMINIO_FIJO, ...elegidos])
  CACHE_DOMINIOS.set(valor, resultado)
  return resultado
}

/** Por qué una herramienta no está: el operador apagó el dominio o apagó todas sus fuentes. */
export type Omision = { readonly herramienta: string; readonly dominio: DominioRegistrado; readonly motivo: 'DOMINIOS' | 'FUENTES' }

/** `fuentes` son las claves del catálogo del dominio; `norma` nunca se omite porque el Gestor es fijo. */
export function omisionDe(dominio: DominioRegistrado, fuentes: ReadonlyArray<string>): Omision | undefined {
  const herramienta = HERRAMIENTA_DE_DOMINIO[dominio]
  if (dominio === DOMINIO_FIJO) return undefined
  if (!leerDominios().has(dominio)) return { herramienta, dominio, motivo: 'DOMINIOS' }
  return fuentes.some(activa) ? undefined : { herramienta, dominio, motivo: 'FUENTES' }
}

export function lineaDeOmision(o: Omision): string {
  return o.motivo === 'DOMINIOS'
    ? `${o.herramienta} (dominio ${o.dominio} apagado con DOMINIOS)`
    : `${o.herramienta} (dominio ${o.dominio} sin fuentes activas en FUENTES)`
}
