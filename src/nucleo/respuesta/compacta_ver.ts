/**
 * La línea `Ver:` de la lectura compacta: remisiones agrupadas por tipo y año, sin repetir y en el orden en
 * que aparecen. «Leyes 1436, 1438 y 1474 de 2011; Ley 5 de 1992 (arts. 230, 231 y 232); Sentencias C-221/92».
 */

export type Remision =
  | { readonly clase: 'norma'; readonly tipo: string; readonly numero: string; readonly anio: string; readonly articulos: ReadonlyArray<string> }
  | { readonly clase: 'nombre'; readonly nombre: string; readonly articulos: ReadonlyArray<string> }
  | { readonly clase: 'sentencias'; readonly sentencias: ReadonlyArray<string> }
  | { readonly clase: 'literal'; readonly texto: string }

// Solo los tipos cuyo plural es seguro; otro tipo no se agrupa y sale una vez por norma.
const PLURAL: Readonly<Record<string, string>> = {
  Ley: 'Leyes',
  Decreto: 'Decretos',
  'Decreto Ley': 'Decretos Ley',
  'Acto Legislativo': 'Actos Legislativos',
  Resolución: 'Resoluciones',
  Circular: 'Circulares',
  Acuerdo: 'Acuerdos',
}

type Miembro = { readonly numero: string; readonly articulos: string[] }
type Grupo =
  | { readonly clase: 'normas'; readonly tipo: string; readonly anio: string; readonly miembros: Map<string, Miembro> }
  | { readonly clase: 'nombre'; readonly nombre: string; readonly articulos: string[] }
  | { readonly clase: 'sentencias'; readonly sentencias: string[] }
  | { readonly clase: 'literal'; readonly texto: string }

/** «a», «a y b», «a, b y c». */
const enumerar = (xs: ReadonlyArray<string>): string =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`

const articulos = (xs: ReadonlyArray<string>): string =>
  xs.length ? ` (${xs.length > 1 ? 'arts.' : 'art.'} ${enumerar(xs)})` : ''

const anadir = (destino: string[], nuevos: ReadonlyArray<string>): void => {
  for (const n of nuevos) if (!destino.includes(n)) destino.push(n)
}

// Clave de agrupación: tipo y año; un tipo sin plural conocido agrupa solo consigo mismo (misma norma).
function claveDe(r: Remision): string {
  switch (r.clase) {
    case 'norma':
      return PLURAL[r.tipo] ? `n|${r.tipo}|${r.anio}` : `n|${r.tipo}|${r.anio}|${r.numero}`
    case 'nombre':
      return `x|${r.nombre.toLowerCase()}`
    case 'sentencias':
      return 's'
    case 'literal':
      return `l|${r.texto.toLowerCase()}`
    default: {
      const nunca: never = r
      return nunca
    }
  }
}

function grupoNuevo(r: Remision): Grupo {
  switch (r.clase) {
    case 'norma':
      return { clase: 'normas', tipo: r.tipo, anio: r.anio, miembros: new Map() }
    case 'nombre':
      return { clase: 'nombre', nombre: r.nombre, articulos: [] }
    case 'sentencias':
      return { clase: 'sentencias', sentencias: [] }
    case 'literal':
      return { clase: 'literal', texto: r.texto }
    default: {
      const nunca: never = r
      return nunca
    }
  }
}

function sumar(g: Grupo, r: Remision): void {
  if (g.clase === 'normas' && r.clase === 'norma') {
    const m = g.miembros.get(r.numero) ?? { numero: r.numero, articulos: [] }
    anadir(m.articulos, r.articulos)
    g.miembros.set(r.numero, m)
  }
  if (g.clase === 'nombre' && r.clase === 'nombre') anadir(g.articulos, r.articulos)
  if (g.clase === 'sentencias' && r.clase === 'sentencias') anadir(g.sentencias, r.sentencias)
}

function textoDe(g: Grupo): string {
  switch (g.clase) {
    case 'normas': {
      const ms = [...g.miembros.values()]
      if (ms.length === 1) return `${g.tipo} ${ms[0]!.numero} de ${g.anio}${articulos(ms[0]!.articulos)}`
      return `${PLURAL[g.tipo] ?? g.tipo} ${enumerar(ms.map((m) => `${m.numero}${articulos(m.articulos)}`))} de ${g.anio}`
    }
    case 'nombre':
      return `${g.nombre}${articulos(g.articulos)}`
    case 'sentencias':
      return `${g.sentencias.length > 1 ? 'Sentencias' : 'Sentencia'} ${g.sentencias.join(', ')}`
    case 'literal':
      return g.texto
    default: {
      const nunca: never = g
      return nunca
    }
  }
}

/** La línea `Ver:` o `''` sin remisiones. O(n·k): el Map agrupa en O(1) y `anadir` deduplica con `includes`, k por grupo. */
export function lineaVer(remisiones: ReadonlyArray<Remision>): string {
  const grupos = new Map<string, Grupo>()
  for (const r of remisiones) {
    const clave = claveDe(r)
    const g = grupos.get(clave) ?? grupoNuevo(r)
    sumar(g, r)
    grupos.set(clave, g)
  }
  return grupos.size ? `Ver: ${[...grupos.values()].map(textoDe).join('; ')}.` : ''
}
