import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const BARRA = String.fromCharCode(92)
const ficheros = (readdirSync('src', { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts'))
  .map((f) => join('src', f).split(BARRA).join('/'))
const VENTANA = 20
const objetivo = process.argv[2] ?? ''

type Token = { clase: string; linea: number }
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
const porVentana = new Map<string, Array<{ fichero: string; desde: number; hasta: number }>>()
for (const f of ficheros) {
  const t = tokensConLinea(readFileSync(f, 'utf8'))
  for (let i = 0; i + VENTANA <= t.length; i++) {
    const clave = t.slice(i, i + VENTANA).map((x) => x.clase).join(' ')
    porVentana.set(clave, [...(porVentana.get(clave) ?? []), { fichero: f, desde: t[i]?.linea ?? 0, hasta: t[i + VENTANA - 1]?.linea ?? 0 }])
  }
}
const lineas = new Map<string, Set<number>>()
for (const apariciones of porVentana.values()) {
  const fs = [...new Set(apariciones.map((a) => a.fichero))]
  if (fs.length < 2) continue
  for (const a of apariciones) {
    if (objetivo && a.fichero !== objetivo) continue
    const set = lineas.get(a.fichero) ?? new Set<number>()
    for (let l = a.desde; l <= a.hasta; l++) set.add(l)
    lineas.set(a.fichero, set)
  }
}
for (const [f, set] of lineas) {
  const texto = readFileSync(f, 'utf8').split('\n')
  process.stdout.write(`\n=== ${f} (${set.size} líneas)\n`)
  for (const l of [...set].sort((a, b) => a - b)) process.stdout.write(`${String(l).padStart(4)}  ${texto[l - 1]}\n`)
}
