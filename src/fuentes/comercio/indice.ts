import { escribirEnDisco, leerDeDisco } from '../../nucleo/cache/disco.ts'
import { Memoria } from '../../nucleo/cache/memoria.ts'

// El índice de un fichero grande, por su revisión: se arma una vez y sobrevive a la sesión salvo con CACHE_DIR=off.
// Caben todos los índices: desalojar uno obliga a bajar otra vez el fichero, y Siscomex limita a 10 descargas por hora.
const enMemoria = new Memoria<{ readonly valor: unknown }>({ entradas: 16 })

type Sobre<T> = { readonly valor: T }

export async function indiceDe<T>(clave: string, esValido: (x: unknown) => x is T, armar: () => Promise<T>): Promise<T> {
  const recordado = enMemoria.obtener(clave)
  if (recordado) return recordado.valor as T
  const esSobre = (x: unknown): x is Sobre<T> => typeof x === 'object' && x !== null && 'valor' in x && esValido(x.valor)
  const guardado = leerDeDisco(`comercio-indice:${clave}`, esSobre)
  const valor = guardado ? guardado.valor : await armar()
  if (!guardado) escribirEnDisco(`comercio-indice:${clave}`, { valor })
  enMemoria.poner(clave, { valor })
  return valor
}

/** Las filas cuyo código empieza por el pedido, en un índice ordenado por código: O(log n + k). */
export function porPrefijo<F extends { readonly c: string }>(filas: ReadonlyArray<F>, codigo: string): ReadonlyArray<F> {
  let [bajo, alto] = [0, filas.length]
  while (bajo < alto) {
    const medio = (bajo + alto) >> 1
    if (filas[medio]!.c < codigo) bajo = medio + 1
    else alto = medio
  }
  let fin = bajo
  while (fin < filas.length && filas[fin]!.c.startsWith(codigo)) fin++
  return filas.slice(bajo, fin)
}
