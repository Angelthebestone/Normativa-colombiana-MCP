import type { Portal, Registro, Tramo } from '../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { sinVacias } from '../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, paraComparar } from '../../nucleo/parse/texto.ts'

export type FiltroPersona = { readonly nombre?: string; readonly registro?: string; readonly profesion?: string }

/** Texto visible de un nodo, colapsado; `undefined` si queda vacío. */
export const textoNodo = (n: Nodo): string | undefined => colapsarEspacios(n.textoConSaltos(' ')) || undefined

/** Resume una lista con tope e indica cuántos elementos quedaron fuera. */
export const resumir = (items: ReadonlyArray<string>, max: number, sep: string): string | undefined =>
  items.length ? `${items.slice(0, max).join(sep)}${items.length > max ? ` (+${items.length - max} más)` : ''}` : undefined

/** Recorre las páginas del portal que cubren `tramo` y devuelve el recorte exacto. */
export async function paginarPorTramo(
  tramo: Tramo,
  porPagina: number,
  pedirPagina: (paginaCero: number) => Promise<{ readonly registros: ReadonlyArray<Registro>; readonly total: number }>,
): Promise<{ readonly registros: ReadonlyArray<Registro>; readonly hayMas: boolean }> {
  const primera = Math.floor(tramo.desde / porPagina)
  const fin = tramo.desde + tramo.cuantos
  const acumulados: Registro[] = []
  let total = fin
  for (let p = primera; p * porPagina < fin && p * porPagina < total; p++) {
    const r = await pedirPagina(p)
    acumulados.push(...r.registros)
    total = r.total
  }
  const base = primera * porPagina
  return { registros: acumulados.slice(tramo.desde - base, fin - base), hayMas: fin < total }
}

/** Las palabras de un nombre, sin tildes, para compararlas enteras: por trozos, «Roa» casaba con otros apellidos. */
export const palabrasDeNombre = (nombre: string): ReadonlyArray<string> => sinVacias(paraComparar(nombre).split(/[^\p{L}\p{N}]+/u).filter(Boolean))

/** Por qué una fuente que solo busca por nombre no se consulta. */
export const sinNombre = (fuente: string, { nombre }: FiltroPersona): string | undefined =>
  nombre === undefined ? `${fuente} no busca por número de registro profesional, solo por nombre: no se consultó.` : undefined

/** Lo que llegó y esa fuente no usa; se dice para que nadie crea que filtró. */
export function notaPorNombre({ registro, profesion }: FiltroPersona): string | undefined {
  const sueltos = [registro !== undefined && 'registro', profesion !== undefined && 'profesión'].filter(Boolean)
  return sueltos.length ? `No filtra por ${sueltos.join(' ni ')}: se buscó solo por el nombre.` : undefined
}

type ConsultaPorNumero = {
  readonly descriptor: DescriptorFuente
  readonly ejemploId: string
  /** Las profesiones que registra, sin tildes y en minúsculas. */
  readonly profesiones: RegExp
  readonly numero: string
  /** La forma del número en el portal; lo que no la tiene puede ser una cédula y no sale de aquí. */
  readonly forma: RegExp
  /** Lo que se escribe tras el número y no va en la consulta. */
  readonly cola?: RegExp
  leer(numero: string): Promise<Registro | undefined>
}

/** Un registro profesional que solo busca por su número: no se consulta por nombre ni para otra profesión. */
export function portalPorNumero({ descriptor, ejemploId, profesiones, numero, forma, cola = /$/, leer }: ConsultaPorNumero): Portal<FiltroPersona> {
  const { nombre } = descriptor
  const normalizar = (registro: string): string | undefined => forma.exec(registro.replace(/[.\s]/g, '').replace(cola, ''))?.[0]
  return {
    descriptor,
    ejemploId,
    esId: (id) => normalizar(id) === id,
    noAplica({ registro, profesion }) {
      if (profesion !== undefined && !profesiones.test(paraComparar(profesion))) return `${nombre} no registra la profesión «${profesion}»: no se consultó. Si es otra forma de nombrarla, repite sin profesion.`
      if (registro === undefined) return `${nombre} no busca por nombre, solo por ${numero}: no se consultó.`
      return normalizar(registro) === undefined ? `${nombre} busca por ${numero} y el registro pedido no tiene esa forma: no se consultó.` : undefined
    },
    async buscar(filtro, { desde }) {
      const id = normalizar(filtro.registro ?? '')
      const r = id === undefined ? undefined : await leer(id)
      return { registros: r && !desde ? [r] : [], hayMas: false, nota: filtro.nombre === undefined ? undefined : 'El nombre no filtra en esta fuente: se buscó solo por el número; compáralo tú.' }
    },
    leer,
  }
}
