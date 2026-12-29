/** Ciclos de ejecución, dirección de dependencias y tamaño de los ficheros de `src/`. */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import { ficherosTs } from './ficheros.ts'

const FICHEROS = ficherosTs('src')
const MAXIMO_LINEAS = 500

const lineasDe = (fichero: string): number => readFileSync(fichero, 'utf8').trimEnd().split('\n').length

/** Lo que monta el servidor: puede importar de todo, porque ese es su trabajo. */
const NUCLEO = 'nucleo'
const HERRAMIENTAS = 'herramientas'
const SERVIDOR = 'servidor'
const FACETA = 'faceta'
const FUENTE = 'fuente:'
const DOMINIO = 'dominio:'
/** Dominios con carpeta propia que agrupa varios portales: `fuentes/<dominio>/<portal>/`. */
const DOMINIOS_CON_PORTALES: ReadonlySet<string> = new Set(['contratacion', 'empresa', 'persona', 'datos', 'comercio'])

/** La familia de un fichero: es lo que decide qué puede importar. */
function familia(fichero: string): string {
  const partes = fichero.split('/')
  const capa = partes[1]
  if (capa === NUCLEO) return NUCLEO
  if (capa === HERRAMIENTAS) return HERRAMIENTAS
  if (capa === SERVIDOR) return SERVIDOR
  if (capa === 'fuentes' && partes[2] === 'normas') return FACETA
  if (capa === 'fuentes' && DOMINIOS_CON_PORTALES.has(partes[2] ?? '')) {
    // Lo suelto en la carpeta del dominio (catálogo y tipos) es del dominio; cada subcarpeta, un portal.
    return partes.length > 4 ? `${FUENTE}${partes[2]}/${partes[3]}` : `${DOMINIO}${partes[2]}`
  }
  if (capa === 'fuentes') return `${FUENTE}${partes[2]}`
  return 'borde'
}

const esEntrada = (fichero: string): boolean => fichero.endsWith('/index.ts')
const esCatalogo = (fichero: string): boolean => fichero.endsWith('/catalogo.ts')
const dominioDePortal = (fam: string): string => `${DOMINIO}${fam.slice(FUENTE.length).split('/')[0]}`

/** Las fuentes que la faceta puede tocar, con el motivo de cada una. */
const FACETA_TOCA: Readonly<Record<string, string>> = {
  gestor: 'la cascada de normas pide el corpus principal sin pasar por una herramienta',
  suin: 'la ficha de vigencia se consulta desde la cascada',
  senado: 'las colecciones parlamentarias del Senado responden por institución sin abrir nueva herramienta',
  creg: 'la CREG responde por institución desde su gestor normativo',
  dian: 'el normograma de la DIAN respalda a la cascada y responde por institución',
  sectorial: 'cada portal sectorial expone un buscador propio que no cabe en Adaptador',
}

type Arista = { readonly desde: string; readonly hacia: string; readonly soloTipo: boolean }

const aristas: Arista[] = []
for (const fichero of FICHEROS) {
  const fuente = ts.createSourceFile(fichero, readFileSync(fichero, 'utf8'), ts.ScriptTarget.Latest, true)
  for (const sentencia of fuente.statements) {
    if (!ts.isImportDeclaration(sentencia)) continue
    const modulo = sentencia.moduleSpecifier
    if (!ts.isStringLiteral(modulo)) continue
    const hacia = resolver(fichero, modulo.text)
    if (hacia) aristas.push({ desde: fichero, hacia, soloTipo: esSoloTipo(sentencia) })
  }
}

function esSoloTipo(sentencia: ts.ImportDeclaration): boolean {
  const clausula = sentencia.importClause
  if (!clausula) return false
  if (clausula.isTypeOnly) return true
  const enlaces = clausula.namedBindings
  if (!enlaces || !ts.isNamedImports(enlaces)) return false
  // `import { type A, type B }` no ejecuta el módulo; `import { A }` sí.
  return enlaces.elements.length > 0 && enlaces.elements.every((e) => e.isTypeOnly)
}

function resolver(desde: string, especificador: string): string | undefined {
  const ruta = especificador.startsWith('.') ? join(dirname(desde), especificador).replace(/\\/g, '/') : especificador
  if (!ruta.startsWith('src/')) return undefined
  // Estos imports escriben la extensión; el índice de carpeta se acepta por si alguno no.
  const candidatos = ruta.endsWith('.ts') ? [ruta] : [`${ruta}.ts`, `${ruta}/index.ts`]
  return candidatos.find((c) => FICHEROS.includes(c))
}

/** Las aristas que la arquitectura no admite, con el motivo. */
function prohibida({ desde, hacia }: Arista): string | undefined {
  const de = familia(desde)
  const a = familia(hacia)
  if (de === 'borde' || de === a) return undefined
  if (de === NUCLEO && a !== NUCLEO) return 'nucleo/ no puede importar de fuera de nucleo/'
  if (de === HERRAMIENTAS && a === SERVIDOR) return 'una herramienta no puede importar servidor/'
  const reglaDominio = prohibidaPorDominio(de, a, hacia)
  if (reglaDominio !== null) return reglaDominio
  if (de === HERRAMIENTAS && a.startsWith(FUENTE) && !esEntrada(hacia)) {
    return 'una herramienta no importa el interior de una fuente: solo su index.ts'
  }
  if (de === SERVIDOR && a !== NUCLEO) return 'servidor/ solo compone el arranque'
  if (de.startsWith(FUENTE) && a === HERRAMIENTAS) return 'una fuente no puede importar una herramienta'
  if (de.startsWith(FUENTE) && (a.startsWith(FUENTE) || a === FACETA)) {
    return 'una fuente no puede importar otra fuente: lo compartido vive en nucleo/'
  }
  if (de === FACETA && a.startsWith(FUENTE) && !(a.slice(FUENTE.length) in FACETA_TOCA)) {
    return `fuentes/normas/ no toca la fuente "${a.slice(FUENTE.length)}": añádela aquí con su motivo`
  }
  return undefined
}

/**
 * Reglas de los dominios con portales; `null` si la arista no es de un dominio así.
 * El catálogo del dominio es la única puerta de la herramienta a sus portales.
 */
function prohibidaPorDominio(de: string, a: string, hacia: string): string | undefined | null {
  if (a.startsWith(DOMINIO)) {
    if (de === HERRAMIENTAS) return esCatalogo(hacia) ? undefined : 'una herramienta entra a un dominio solo por su catalogo.ts'
    if (de.startsWith(FUENTE) && dominioDePortal(de) === a) {
      return esCatalogo(hacia) ? 'un portal no importa el catálogo de su dominio: cerraría un ciclo' : undefined
    }
    return 'a un dominio solo entran su herramienta, el borde y sus propios portales'
  }
  if (de.startsWith(DOMINIO) && a.startsWith(FUENTE)) {
    if (dominioDePortal(a) !== de) return 'el catálogo de un dominio solo registra sus propios portales'
    return esEntrada(hacia) ? undefined : 'el catálogo de un dominio importa solo el index.ts de cada portal'
  }
  if (de === HERRAMIENTAS && a.startsWith(FUENTE) && a.includes('/')) {
    return 'una herramienta no importa un portal de un dominio: pasa por su catalogo.ts'
  }
  return null
}

function ciclos(): string[] {
  // Solo las aristas de ejecución: un ciclo que el compilador borra no cierra nada.
  const siguiente = new Map<string, string[]>()
  for (const a of aristas) {
    if (a.soloTipo) continue
    siguiente.set(a.desde, [...(siguiente.get(a.desde) ?? []), a.hacia])
  }
  const estado = new Map<string, 1 | 2>()
  const hallados = new Set<string>()
  const visitar = (nodo: string, camino: readonly string[]): void => {
    if (estado.get(nodo) === 1) {
      hallados.add([...camino.slice(camino.indexOf(nodo)), nodo].join(' -> '))
      return
    }
    if (estado.get(nodo) === 2) return
    estado.set(nodo, 1)
    for (const m of siguiente.get(nodo) ?? []) visitar(m, [...camino, nodo])
    estado.set(nodo, 2)
  }
  for (const fichero of FICHEROS) visitar(fichero, [])
  return [...hallados]
}

const problemas = [
  ...aristas.map((a) => {
    const motivo = prohibida(a)
    return motivo ? `${a.desde} -> ${a.hacia}: ${motivo}` : ''
  }),
  ...ciclos().map((ciclo) => `ciclo de ejecución: ${ciclo}`),
  ...FICHEROS.flatMap((f) => {
    const n = lineasDe(f)
    return n > MAXIMO_LINEAS ? [`${f}: ${n} líneas; el máximo por fichero es ${MAXIMO_LINEAS}`] : []
  }),
].filter(Boolean)

for (const problema of [...new Set(problemas)].sort()) process.stdout.write(`${problema}\n`)
process.stdout.write(`${aristas.length} importaciones en ${FICHEROS.length} ficheros\n`)
process.exitCode = problemas.length ? 1 : 0
