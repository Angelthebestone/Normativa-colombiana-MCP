/**
 * Funciones de src/ que repiten la misma lógica en ficheros distintos.
 * Compara la secuencia de tokens con identificadores y literales anonimizados:
 * igual = misma estructura con otros nombres; parecida = similitud de Jaccard
 * sobre 5-gramas de tokens ≥ UMBRAL. Solo funciones de MIN_LINEAS o más.
 *
 * Con --bloques N cuenta además los bloques de N tokens que se repiten entre ficheros
 * aunque estén dentro de funciones distintas (estilo jscpd).
 *
 *   node scripts/duplicados.ts [umbral]
 *   node scripts/duplicados.ts --bloques 40
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const modoBloques = process.argv[2] === '--bloques'
const UMBRAL = modoBloques ? 1 : Number(process.argv[2] ?? 0.8)
const VENTANA = Number(process.argv[3] ?? 40)
const MIN_LINEAS = 5

type Funcion = { readonly donde: string; readonly lineas: number; readonly tokens: ReadonlyArray<string> }
type Token = { readonly clase: string; readonly linea: number }

function tokensConLinea(texto: string): Token[] {
  const escaner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, texto)
  const salida: Token[] = []
  let linea = 1
  let visto = 0
  for (let t = escaner.scan(); t !== ts.SyntaxKind.EndOfFileToken; t = escaner.scan()) {
    for (const c of texto.slice(visto, escaner.getTokenStart())) if (c === '\n') linea++
    visto = escaner.getTokenStart()
    const literal = t === ts.SyntaxKind.StringLiteral || t === ts.SyntaxKind.NumericLiteral || t === ts.SyntaxKind.NoSubstitutionTemplateLiteral
    salida.push({ clase: t === ts.SyntaxKind.Identifier ? 'ID' : literal ? 'LIT' : escaner.getTokenText(), linea })
  }
  return salida
}

const tokensDe = (texto: string): string[] => tokensConLinea(texto).map((t) => t.clase)

function funcionesDe(fichero: string): Funcion[] {
  const fuente = ts.createSourceFile(fichero, readFileSync(fichero, 'utf8'), ts.ScriptTarget.Latest, true)
  const halladas: Funcion[] = []
  const visitar = (n: ts.Node): void => {
    const cuerpo = ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n) ? n.body : undefined
    if (cuerpo) {
      const inicio = fuente.getLineAndCharacterOfPosition(n.getStart()).line
      const lineas = fuente.getLineAndCharacterOfPosition(n.getEnd()).line - inicio + 1
      if (lineas >= MIN_LINEAS) halladas.push({ donde: `${fichero}:${inicio + 1}`, lineas, tokens: tokensDe(n.getText()) })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(fuente)
  return halladas
}

const gramas = (t: ReadonlyArray<string>): Set<string> => {
  const g = new Set<string>()
  for (let i = 0; i + 5 <= t.length; i++) g.add(t.slice(i, i + 5).join(' '))
  return g
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let comunes = 0
  for (const x of a) if (b.has(x)) comunes++
  return comunes / (a.size + b.size - comunes || 1)
}

const ficheros = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => join('src', f).replace(/\\/g, '/'))
if (modoBloques) {
  // Cada ventana de VENTANA tokens se indexa por su texto: O(tokens totales).
  const porVentana = new Map<string, Array<{ fichero: string; desde: number; hasta: number }>>()
  for (const f of ficheros) {
    const t = tokensConLinea(readFileSync(f, 'utf8'))
    for (let i = 0; i + VENTANA <= t.length; i++) {
      const clave = t.slice(i, i + VENTANA).map((x) => x.clase).join(' ')
      porVentana.set(clave, [...(porVentana.get(clave) ?? []), { fichero: f, desde: t[i]?.linea ?? 0, hasta: t[i + VENTANA - 1]?.linea ?? 0 }])
    }
  }
  const repetidas = new Map<string, Set<number>>()
  for (const apariciones of porVentana.values()) {
    if (new Set(apariciones.map((a) => a.fichero)).size < 2) continue
    for (const a of apariciones) {
      const lineas = repetidas.get(a.fichero) ?? new Set<number>()
      for (let l = a.desde; l <= a.hasta; l++) lineas.add(l)
      repetidas.set(a.fichero, lineas)
    }
  }
  const total = [...repetidas.values()].reduce((n, l) => n + l.size, 0)
  for (const [f, l] of [...repetidas].sort((a, b) => b[1].size - a[1].size)) process.stdout.write(`${String(l.size).padStart(4)}  ${f}\n`)
  process.stdout.write(`${total} líneas en bloques de ${VENTANA} tokens repetidos entre ficheros\n`)
  process.exit(0)
}

const funciones = ficheros.flatMap(funcionesDe)
const conGramas = funciones.map((f) => ({ ...f, g: gramas(f.tokens) }))
const fichero = (donde: string): string => donde.slice(0, donde.lastIndexOf(':'))

// O(n²) sobre ~600 funciones: unas 180.000 comparaciones de conjuntos pequeños, menos de un segundo.
const pares: Array<{ a: string; b: string; s: number; lineas: number }> = []
for (let i = 0; i < conGramas.length; i++) {
  for (let j = i + 1; j < conGramas.length; j++) {
    const a = conGramas[i]!
    const b = conGramas[j]!
    if (fichero(a.donde) === fichero(b.donde)) continue
    const s = jaccard(a.g, b.g)
    if (s >= UMBRAL) pares.push({ a: a.donde, b: b.donde, s, lineas: Math.min(a.lineas, b.lineas) })
  }
}
pares.sort((x, y) => y.s * y.lineas - x.s * x.lineas)
for (const p of pares) process.stdout.write(`${p.s.toFixed(2)}  ${String(p.lineas).padStart(3)} líneas  ${p.a}  ↔  ${p.b}\n`)
process.stdout.write(`${pares.length} pares entre ${funciones.length} funciones\n`)
