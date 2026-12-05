/**
 * Diferencial del lector de PDF: el texto que devuelve `src/nucleo/pdf/` contra el
 * que devolvía `unpdf` para el mismo fichero. La reescritura del lector no puede
 * cambiar lo que lee el usuario, así que cada diferencia se revisa una a una.
 *
 * El corpus son PDF reales de los portales (no se versiona): `CORPUS_PDF` apunta
 * a su carpeta, con `corpus.json` (nombre, fuente y URL de cada uno). La primera
 * pasada con `unpdf` instalado deja su texto congelado en `<nombre>.unpdf.txt` y
 * sus medidas en `<nombre>.unpdf.json`; las siguientes comparan contra eso, así
 * que el diferencial sigue corriendo cuando `unpdf` ya no es dependencia.
 *
 * Uso:
 *   node scripts/diferencial-pdf.ts             # compara y resume
 *   node scripts/diferencial-pdf.ts --regrabar  # rehace la base con unpdf (si está instalado)
 *   node scripts/diferencial-pdf.ts --bajar     # descarga los PDF del manifiesto que falten
 *   node scripts/diferencial-pdf.ts --json      # la tabla en JSON, para pegar en un informe
 *
 * Sale con 1 si el lector propio falla donde unpdf leía, o si devuelve menos
 * caracteres que él en algún PDF: «igual o mejor», nunca menos.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { textoDePdf } from '../src/nucleo/pdf/texto/index.ts'
import { pedirBytes, redResumen } from '../src/nucleo/http/index.ts'

const CORPUS = process.env['CORPUS_PDF'] ?? 'C:\\Users\\Lenovo\\Desktop\\normativa mcp\\.sonda\\pdf-corpus'
const args = new Set(process.argv.slice(2))
const JSON_SALIDA = args.has('--json')
const REGRABAR = args.has('--regrabar')

type Entrada = { readonly nombre: string; readonly fuente: string; readonly url?: string }
type Base = { readonly caracteres: number; readonly ms: number }
type Medida = {
  readonly nombre: string
  readonly fuente: string
  readonly bytes: number
  readonly paginas: number
  readonly caracteres: number
  /** Caracteres sin espacios: lo que se pierde de verdad si un lector se salta texto. */
  readonly visibles: number
  readonly ms: number
}
/** Texto de unpdf con lo que costó leerlo: se congela para no necesitar el paquete después. */
type Leida = { readonly texto: string; readonly paginas: number; readonly caracteres: number; readonly ms: number }
type Fila = {
  readonly nombre: string
  readonly fuente: string
  readonly bytes: number
  readonly paginas: number
  readonly unpdf: Medida | null
  readonly propio: Medida
  readonly iguales: number
  readonly diferencias: ReadonlyArray<Diferencia>
}
type Diferencia = { readonly posicion: number; readonly unpdf: string; readonly propio: string }

/** La normalización de los dos llamadores (`sectorial/documentos/pdf.ts`, `consejoestado/texto.ts`). */
const normalizar = (s: string): string => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()

const ruta = (nombre: string, extension: string): string => join(CORPUS, `${nombre}.${extension}`)
const leerJson = <T>(f: string): T | null => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null)

async function bajarFaltantes(): Promise<void> {
  const manifiesto = leerJson<ReadonlyArray<Entrada>>(join(CORPUS, 'corpus.json'))
  if (!manifiesto) throw new Error(`falta ${join(CORPUS, 'corpus.json')}`)
  let descargados = 0
  for (const e of manifiesto) {
    const destino = ruta(e.nombre, 'pdf')
    if (existsSync(destino) || !e.url) continue
    const r = await pedirBytes(e.url, 120_000)
    if (r.status !== 200) throw new Error(`${e.nombre}: el portal respondió ${r.status}`)
    writeFileSync(destino, r.datos)
    descargados++
    process.stdout.write(`${e.nombre}: ${r.datos.length} B\n`)
  }
  process.stdout.write(`Descargados ${descargados} de ${manifiesto.length}; ${JSON.stringify(redResumen())}\n`)
}

type ModuloUnpdf = {
  readonly extractText: (doc: unknown, opciones: { mergePages: boolean }) => Promise<{ totalPages: number; text: string }>
  readonly getDocumentProxy: (bytes: Uint8Array) => Promise<unknown>
}

/** El nombre va en una variable para que `tsc` no exija el paquete: ya no es dependencia. */
const PAQUETE = 'unpdf'

/** unpdf transfiere el ArrayBuffer que recibe: hay que darle una copia o el original queda vacío. */
async function textoUnpdf(bytes: Uint8Array): Promise<{ texto: string; paginas: number }> {
  const { extractText, getDocumentProxy } = (await import(PAQUETE)) as ModuloUnpdf
  const doc = await getDocumentProxy(new Uint8Array(bytes))
  const { totalPages, text } = await extractText(doc, { mergePages: true })
  return { texto: text, paginas: totalPages }
}

async function conUnpdf(nombre: string, bytes: Uint8Array, regrabar: boolean): Promise<Leida | null> {
  const guardado = leerJson<Base>(ruta(nombre, 'unpdf.json'))
  if (guardado && !regrabar) {
    return { texto: readFileSync(ruta(nombre, 'unpdf.txt'), 'utf8'), paginas: 0, caracteres: guardado.caracteres, ms: guardado.ms }
  }
  // Sin base congelada y sin unpdf no hay con qué comparar: se dice, no se inventa.
  if (!guardado && !regrabar) {
    try {
      const t0 = performance.now()
      const { texto, paginas } = await textoUnpdf(bytes)
      return { texto: normalizar(texto), paginas, caracteres: normalizar(texto).length, ms: Math.round(performance.now() - t0) }
    } catch {
      return null
    }
  }
  const t0 = performance.now()
  const { texto, paginas } = await textoUnpdf(bytes)
  const ms = Math.round(performance.now() - t0)
  const normalizado = normalizar(texto)
  writeFileSync(ruta(nombre, 'unpdf.txt'), normalizado)
  writeFileSync(ruta(nombre, 'unpdf.json'), `${JSON.stringify({ caracteres: normalizado.length, ms, paginas }, null, 2)}\n`)
  return { texto: normalizado, paginas, caracteres: normalizado.length, ms }
}

/** Las primeras diferencias con su contexto: sin el texto alrededor no se puede juzgar cuál está bien. */
function diferencias(a: string, b: string, cuantas = 3): Diferencia[] {
  const salida: Diferencia[] = []
  let i = 0
  while (i < Math.min(a.length, b.length) && salida.length < cuantas) {
    if (a[i] === b[i]) {
      i++
      continue
    }
    let fin = i
    while (fin < Math.min(a.length, b.length) && a[fin] !== b[fin] && fin - i < 40) fin++
    const desde = Math.max(0, i - 50)
    salida.push({ posicion: i, unpdf: a.slice(desde, fin + 50), propio: b.slice(desde, fin + 50) })
    i = fin
  }
  if (!salida.length && a.length !== b.length) {
    const desde = Math.min(a.length, b.length)
    const corte = Math.max(0, desde - 60)
    salida.push({ posicion: desde, unpdf: a.slice(corte, desde + 60), propio: b.slice(corte, desde + 60) })
  }
  return salida
}

const porcentajeIguales = (a: string, b: string): number => {
  const maximo = Math.max(a.length, b.length)
  if (!maximo) return 100
  let iguales = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) iguales++
  return (100 * iguales) / maximo
}

async function fila(nombre: string, fuente: string): Promise<Fila> {
  const bytes = new Uint8Array(readFileSync(ruta(nombre, 'pdf')))
  const base = await conUnpdf(nombre, bytes, REGRABAR)
  const t0 = performance.now()
  const r = textoDePdf(bytes)
  const ms = Math.round(performance.now() - t0)
  // El llamador normaliza también el texto propio: se compara lo que ve el usuario, no el intermedio.
  const textoPropio = normalizar(r.texto)
  const propio: Medida = {
    nombre,
    fuente,
    bytes: bytes.length,
    paginas: r.totalPaginas,
    caracteres: textoPropio.length,
    visibles: textoPropio.replace(/\s/g, '').length,
    ms,
  }
  const textoUnpdfNormalizado = base ? base.texto : ''
  const medidaUnpdf: Medida | null = base
    ? {
        nombre,
        fuente,
        bytes: bytes.length,
        paginas: base.paginas,
        caracteres: base.caracteres,
        visibles: base.texto.replace(/\s/g, '').length,
        ms: base.ms,
      }
    : null
  return {
    nombre,
    fuente,
    bytes: bytes.length,
    paginas: r.totalPaginas,
    unpdf: medidaUnpdf,
    propio,
    iguales: base ? porcentajeIguales(textoUnpdfNormalizado, textoPropio) : 100,
    diferencias: base ? diferencias(textoUnpdfNormalizado, textoPropio) : [],
  }
}

function fuentes(): Map<string, string> {
  const manifiesto = leerJson<ReadonlyArray<Entrada>>(join(CORPUS, 'corpus.json')) ?? []
  return new Map(manifiesto.map((e) => [e.nombre, e.fuente]))
}

const kb = (n: number): string => `${(n / 1024).toFixed(0)} KB`
const titulo = ['PDF', 'fuente', 'pág', 'unpdf car', 'propio car', 'iguales', 'unpdf ms', 'propio ms']

function imprimir(filas: ReadonlyArray<Fila>): void {
  const anchos = [
    Math.max(...filas.map((f) => f.nombre.length), titulo[0]!.length),
    Math.max(...filas.map((f) => f.fuente.length), titulo[1]!.length),
    3, 9, 10, 7, 8, 9,
  ]
  const linea = (c: ReadonlyArray<string>): string => c.map((v, i) => v.padEnd(anchos[i] ?? v.length)).join('  ')
  process.stdout.write(`${linea(titulo)}\n${linea(titulo.map((_, i) => '-'.repeat(anchos[i] ?? 3)))}\n`)
  for (const f of filas) {
    const u = f.unpdf
    process.stdout.write(
      `${linea([
        f.nombre,
        f.fuente,
        String(f.paginas),
        u ? String(u.caracteres) : 's/base',
        String(f.propio.caracteres),
        `${f.iguales.toFixed(1)}%`,
        u ? String(u.ms) : '-',
        String(f.propio.ms),
      ])}\n`,
    )
  }
  for (const f of filas) {
    if (!f.diferencias.length) continue
    process.stdout.write(`\n${f.nombre} · ${kb(f.bytes)} · primeras diferencias:\n`)
    for (const d of f.diferencias) {
      process.stdout.write(`  @${d.posicion} unpdf: ${JSON.stringify(d.unpdf)}\n`)
      process.stdout.write(`  @${d.posicion} propio: ${JSON.stringify(d.propio)}\n`)
    }
  }
}

await bajarFaltantes()
const manifiesto = fuentes()
const locales = readdirSync(CORPUS)
  .filter((f) => f.endsWith('.pdf'))
  .map((f) => f.slice(0, -4))
  .sort()
const filas: Fila[] = []
for (const nombre of locales) filas.push(await fila(nombre, manifiesto.get(nombre) ?? '(sin manifiesto)'))

if (JSON_SALIDA) {
  process.stdout.write(`${JSON.stringify(filas, null, 2)}\n`)
} else {
  imprimir(filas)
}

/**
 * Diferencias medidas y aceptadas: no son regresiones. Cada entrada dice qué pasa y por qué el
 * lector propio hace lo correcto; el diferencial las imprime aparte y no falla por ellas.
 */
const ACEPTADAS: ReadonlyMap<string, string> = new Map([
  [
    'creg-174-2021',
    'sus fuentes Type0 no traen /ToUnicode: el lector marca ilegibles 24 de 67 páginas y no inventa el ' +
      'código como letra; unpdf escribe 3.530 caracteres de basura («´3RU HILFLHQFLD»).',
  ],
])

const regresiones = filas.filter((f) => f.unpdf !== null && f.propio.visibles < f.unpdf.visibles)
const aceptadas = filas.filter((f) => f.diferencias.length > 0 && ACEPTADAS.has(f.nombre))
const fallos = regresiones.filter((f) => !ACEPTADAS.has(f.nombre))
const sobraAceptada = [...ACEPTADAS.keys()].filter((n) => !locales.includes(n))
const sinBase = filas.filter((f) => f.unpdf === null)
const distintas = filas.filter((f) => f.diferencias.length > 0)
const distintasNoAceptadas = distintas.length - aceptadas.length - fallos.length
process.stdout.write(
  `\n${filas.length} PDF: ${filas.length - distintas.length} idénticos, ${distintasNoAceptadas} con diferencias explicables, ` +
    `${aceptadas.length} con diferencia aceptada, ${fallos.length} con menos caracteres que unpdf, ${sinBase.length} sin base congelada.\n`,
)
for (const [nombre, motivo] of ACEPTADAS) {
  const fila = filas.find((f) => f.nombre === nombre)
  if (fila) process.stdout.write(`Aceptada ${nombre}: ${motivo}\n`)
}
if (fallos.length) process.stdout.write(`Revisar: ${fallos.map((f) => f.nombre).join(', ')}\n`)
if (sobraAceptada.length) process.stdout.write(`Aceptada que ya no está en el corpus: ${sobraAceptada.join(', ')}\n`)
process.exitCode = fallos.length || sobraAceptada.length ? 1 : 0
