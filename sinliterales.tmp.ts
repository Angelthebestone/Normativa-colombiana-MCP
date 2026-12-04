import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const BARRA = String.fromCharCode(92)
const ficheros = (readdirSync('src', { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts'))
  .map((f) => join('src', f).split(BARRA).join('/'))
const VENTANA = Number(process.argv[2] ?? 25)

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
    const plantilla =
      t === ts.SyntaxKind.TemplateHead || t === ts.SyntaxKind.TemplateMiddle || t === ts.SyntaxKind.TemplateTail || t === ts.SyntaxKind.TemplateExpression
    if (literal || plantilla) continue
    salida.push({ clase: t === ts.SyntaxKind.Identifier ? 'ID' : escaner.getTokenText(), linea })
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
const repetidas = new Map<string, Set<number>>()
const pares = new Map<string, Set<number>>()
for (const apariciones of porVentana.values()) {
  const fs = [...new Set(apariciones.map((a) => a.fichero))]
  if (fs.length < 2) continue
  for (const a of apariciones) {
    const lineas = repetidas.get(a.fichero) ?? new Set<number>()
    for (let l = a.desde; l <= a.hasta; l++) lineas.add(l)
    repetidas.set(a.fichero, lineas)
    const con = pares.get(a.fichero) ?? new Set<string>()
    for (const otro of fs) if (otro !== a.fichero) con.add(otro)
    pares.set(a.fichero, con)
  }
}
const total = [...repetidas.values()].reduce((n, l) => n + l.size, 0)
for (const [f, l] of [...repetidas].sort((a, b) => b[1].size - a[1].size)) {
  process.stdout.write(`${String(l.size).padStart(4)}  ${f}  <-> ${[...(pares.get(f) ?? [])].join(', ')}\n`)
}
process.stdout.write(`${total} líneas en bloques de ${VENTANA} tokens de código repetidos entre ficheros\n`)
