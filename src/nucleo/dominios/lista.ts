type Definicion = {
  readonly elegibles: ReadonlyArray<string>
  readonly fija: string
  readonly motivo: string
  readonly ejemplos: readonly [positivo: string, negado: string]
  // Las claves que una clave de grupo arrastra consigo.
  readonly grupos?: Readonly<Record<string, ReadonlyArray<string>>>
}

/** Las claves que deja activas una variable de entorno, con la fija siempre dentro: «a,b» solo esas y «-a» todas menos esa. */
export function elegidasDe(variable: string, { elegibles, fija, motivo, ejemplos, grupos = {} }: Definicion): ReadonlySet<string> {
  const valor = process.env[variable] ?? ''
  const fichas = valor.toLowerCase().split(/[\s,;]+/).filter(Boolean)
  if (!fichas.length) return new Set([fija, ...elegibles])
  const negativas = fichas.filter((t) => t.startsWith('-')).length
  if (negativas && negativas !== fichas.length) {
    throw new Error(
      `${variable}="${valor}" mezcla claves que se quieren con claves que se quitan (-clave). Usa una forma: "${ejemplos[0]}" (solo esas) o "${ejemplos[1]}" (todas menos esas).`,
    )
  }
  const claves = fichas.map((t) => t.replace(/^-/, ''))
  const malas = claves.filter((c) => !elegibles.includes(c))
  if (malas.length) {
    throw new Error(
      `${variable}="${valor}": ${malas.map((m) => `"${m}"`).join(', ')} no es una clave que se pueda elegir.${malas.includes(fija) ? ` ${motivo}` : ''} Las claves son: ${elegibles.join(', ')}.`,
    )
  }
  const dichas = new Set(claves.flatMap((c) => [c, ...(grupos[c] ?? [])]))
  return new Set([fija, ...(negativas ? elegibles.filter((k) => !dichas.has(k)) : dichas)])
}
