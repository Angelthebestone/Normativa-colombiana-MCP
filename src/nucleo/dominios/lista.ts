type Definicion = {
  readonly elegibles: ReadonlyArray<string>
  // La que sigue activa en una lista «solo estas» aunque no se nombre; solo se quita con «-clave».
  readonly implicita: string
  readonly ejemplos: readonly [positivo: string, negado: string]
  // Las claves que una clave de grupo arrastra consigo.
  readonly grupos?: Readonly<Record<string, ReadonlyArray<string>>>
}

export type Eleccion = { readonly activas: ReadonlySet<string>; readonly aviso?: string }

const PREFIJO_PARECIDO = 4
const MAXIMO_PARECIDAS = 3

const parecidasA = (clave: string, claves: ReadonlyArray<string>): string => {
  const p = claves.filter((c) => c.includes(clave) || clave.includes(c) || c.slice(0, PREFIJO_PARECIDO) === clave.slice(0, PREFIJO_PARECIDO)).slice(0, MAXIMO_PARECIDAS)
  return p.length ? ` (¿${new Intl.ListFormat('es', { type: 'disjunction' }).format(p)}?)` : ''
}

/** Las claves que deja activas una variable de entorno: «a,b» solo esas y «-a» todas menos esa. Lo que no conoce lo ignora y lo dice. */
export function elegidasDe(variable: string, { elegibles, implicita, ejemplos, grupos = {} }: Definicion): Eleccion {
  const valor = process.env[variable] ?? ''
  const fichas = valor.toLowerCase().split(/[\s,;]+/).filter(Boolean)
  if (!fichas.length) return { activas: new Set(elegibles) }
  const negativas = fichas.filter((t) => t.startsWith('-')).length
  if (negativas && negativas !== fichas.length) {
    throw new Error(
      `${variable}="${valor}" mezcla claves que se quieren con claves que se quitan (-clave). Usa una forma: "${ejemplos[0]}" (solo esas) o "${ejemplos[1]}" (todas menos esas).`,
    )
  }
  const conocidas = [...new Set([...elegibles, ...Object.keys(grupos)])]
  const claves = fichas.map((t) => t.replace(/^-/, ''))
  const malas = claves.filter((c) => !conocidas.includes(c))
  const queja = `${variable}="${valor}": no conozco ${malas.map((m) => `"${m}"${parecidasA(m, conocidas)}`).join(', ')}`
  // Sin ninguna clave válida, «solo estas» dejaría activo lo que el operador no pidió.
  if (!negativas && malas.length === claves.length) throw new Error(`${queja}. Las claves son: ${conocidas.join(', ')}.`)
  const dichas = new Set(claves.filter((c) => conocidas.includes(c)).flatMap((c) => grupos[c] ?? [c]))
  return {
    activas: new Set(elegibles.filter((k) => (negativas ? !dichas.has(k) : dichas.has(k) || k === implicita))),
    aviso: malas.length ? `${queja}; se ignoró y el resto se aplicó.` : undefined,
  }
}
