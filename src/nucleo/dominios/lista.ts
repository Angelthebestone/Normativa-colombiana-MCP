/** Sintaxis común de `FUENTES` y `DOMINIOS`: una lista de claves que se quieren o una de claves que se quitan. */

export type Lista = { readonly negada: boolean; readonly claves: ReadonlyArray<string> }

export type DefinicionLista = {
  readonly variable: string
  readonly elegibles: ReadonlyArray<string>
  /** Lo que nunca se apaga y por qué; si aparece en la lista, el arranque lo explica. */
  readonly fija: { readonly clave: string; readonly motivo: string }
  readonly ejemplos: { readonly positivo: string; readonly negado: string }
}

/** `undefined` si la variable está vacía: todo activo. Lanza si mezcla formas o nombra claves que no existen. */
export function leerLista(valor: string, def: DefinicionLista): Lista | undefined {
  const fichas = valor
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  if (!fichas.length) return undefined
  const negativas = fichas.filter((t) => t.startsWith('-')).length
  if (negativas && negativas !== fichas.length) {
    throw new Error(
      `${def.variable}="${valor}" mezcla claves que se quieren con claves que se quitan (-clave). Usa una forma: ` +
        `"${def.ejemplos.positivo}" (solo esas) o "${def.ejemplos.negado}" (todas menos esas).`,
    )
  }
  const claves = fichas.map((t) => t.replace(/^-/, ''))
  const malas = claves.filter((c) => !def.elegibles.includes(c))
  if (malas.length) {
    const fija = malas.includes(def.fija.clave) ? ` ${def.fija.motivo}` : ''
    throw new Error(
      `${def.variable}="${valor}": ${malas.map((m) => `"${m}"`).join(', ')} no es una clave que se pueda elegir.${fija} ` +
        `Las claves son: ${def.elegibles.join(', ')}.`,
    )
  }
  return { negada: negativas > 0, claves }
}
