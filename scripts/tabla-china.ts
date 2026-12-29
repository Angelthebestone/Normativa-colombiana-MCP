/**
 * Genera `src/fuentes/comercio/china/tabla.ts` desde el arancel de importación que publica el MOF en PDF.
 *
 *   node scripts/tabla-china.ts [ruta-o-URL-del-PDF] [enlace-del-anuncio]
 *
 * Usa el lector de PDF del repositorio. Verificar contra el PDF tras regenerar (30 códigos al azar).
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { pedirBytes } from '../src/nucleo/http/index.ts'
import { DocumentoPdf } from '../src/nucleo/pdf/documento.ts'
import { textoDePagina } from '../src/nucleo/pdf/texto/index.ts'

const PDF = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/P020261228406015643980.pdf'
const ANUNCIO = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/t20261228_4007458.htm'
const SALIDA = 'src/fuentes/comercio/china/tabla.ts'
// Medido el 2026-12-29: 8.946 líneas de 8 dígitos con texto; el PDF numera 8.982 (el capítulo 10 no viene como texto).
const MINIMO = 8_000

const CABECERA = /^序号 税则号列/
const FIN = /^中华人民共和国出口税则$/
const FILA = /^(\d{1,4}) (\d{4})\.(\d{4}) (.*)$/
// Lo que corta una fila: otra fila, una partida, un nivel de la descripción o una nota de capítulo.
const CORTE = /^(?:\d{1,4} \d{4}\.\d{4} |\d\d\.\d\d |第.{1,4}[章类](?: |$)|(?:注|注释|子目注释|本国子目注释|章注)[：:]?$|ex\d)/
// Un arancel publicado: porcentaje, nota «①» o específico, y tras «∆» la tasa provisional («△» en la leyenda del PDF).
const TASA = String.raw`(?:\d+(?:\.\d+)?[①-⑳]?|[①-⑳]|\d+(?:\.\d+)?元\S*)(?:∆(?:\d+(?:\.\d+)?|[①-⑳]))?`
const SOLO_TASA = new RegExp(`^${TASA}$`)
// Una línea «ex» vale solo para la mercancía que nombra: con «∆» es provisional; sin él, la NMF de un producto informático.
const EX = /^ex ?(\d{8}) ?(.*)$/
const FIN_DE_EX = /(?:∆ ?|(?<=^|[ \n])(?=\d))(\d+(?:\.\d+)?|[①-⑳])$/
const NOTA_AL_PIE = /^([①-⑳]) ?(.*)$/

type Linea = { readonly t: string; readonly p: number }
type Notas = ReadonlyArray<ReadonlyMap<string, string>>

// Las notas al pie van al final de cada página, numeradas desde ① en cada una.
function partirPagina(lineas: ReadonlyArray<string>): { cuerpo: ReadonlyArray<string>; notas: ReadonlyMap<string, string> } {
  const desde = lineas.findLastIndex((l) => /^① .*(?:税|。)/.test(l))
  const notas = new Map<string, string>()
  if (desde < 0) return { cuerpo: lineas, notas }
  let marca = ''
  for (const l of lineas.slice(desde)) {
    const nota = NOTA_AL_PIE.exec(l)
    if (nota) marca = nota[1]!
    notas.set(marca, nota ? nota[2]! : `${notas.get(marca) ?? ''}${l}`)
  }
  return { cuerpo: lineas.slice(0, desde), notas }
}

function paginasDe(datos: Buffer): { lineas: ReadonlyArray<Linea>; notas: Notas; texto: string } {
  const doc = new DocumentoPdf(datos)
  const paginas = doc.paginas.map((pagina) => textoDePagina(doc, pagina).texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n'))
  const partidas = paginas.map((texto) => partirPagina(texto.split('\n').map((l) => l.trim()).filter(Boolean)))
  return { lineas: partidas.flatMap((x, p) => x.cuerpo.map((t) => ({ t, p }))), notas: partidas.map((x) => x.notas), texto: paginas.join('\n') }
}

/** La tabla de importación, sin el número de página que precede a cada cabecera repetida ni las cabeceras. */
function limpiar(todas: ReadonlyArray<Linea>): ReadonlyArray<Linea> {
  const desde = todas.findIndex((l) => CABECERA.test(l.t))
  const hasta = todas.findIndex((l, i) => i > desde && FIN.test(l.t))
  if (desde < 0 || hasta < 0) throw new Error('el PDF ya no trae la tabla de importación y el arancel de exportación')
  const cuerpo = todas.slice(desde, hasta)
  return cuerpo.filter((l, i) => !CABECERA.test(l.t) && !(/^\d{1,4}$/.test(l.t) && CABECERA.test(cuerpo[i + 1]?.t ?? '')))
}

// El texto literal de cada nota que cita una tasa, tomado de la página donde está la cita.
function notasDe(citas: ReadonlyArray<readonly [string, number]>, notas: Notas): ReadonlyArray<string> {
  const halladas = citas.flatMap(([tasa, pagina]) =>
    (tasa.match(/[①-⑳]/g) ?? []).map((marca) => {
      const texto = notas[pagina]?.get(marca)
      if (!texto) throw new Error(`la página ${pagina + 1} cita la nota ${marca} y no la trae`)
      return `${marca} ${texto}`
    }),
  )
  return [...new Set(halladas)]
}

type Fila = { readonly secuencia: number; readonly codigo: string; readonly nmf: string; readonly provisional: string; readonly general: string; readonly nombre: string; readonly notas: ReadonlyArray<string> }
type Inicio = { readonly secuencia: number; readonly codigo: string }

// El nombre ocupa hasta la primera tasa suelta; la primera tasa es la NMF y la general es la primera línea que es solo una tasa.
function filaDe(inicio: Inicio, bloque: ReadonlyArray<Linea>, notas: Notas): Fila {
  const unido = bloque.map((l) => l.t).join('\n')
  // La NMF precede a la columna convencional («7 0 东盟AS») o abre línea; un número dentro del nombre («ISO 3405») no.
  const nmf = new RegExp(`(?<=^|\\s)(${TASA})(?=\\s+${TASA}\\s+\\S{0,4}[\\u4e00-\\u9fff][A-Z]{2})`).exec(unido) ?? new RegExp(`(?<=^|\\n)(${TASA})(?= )`).exec(unido)
  if (!nmf) throw new Error(`sin tasa NMF en ${inicio.codigo}: ${unido.slice(0, 120)}`)
  const primera = unido.slice(0, nmf.index).split('\n').length - 1
  const resto = unido.slice(nmf.index + nmf[0].length).split('\n')
  // La general va sola en su línea o, a veces, al final de la de preferencias («0 惠LD 80»).
  const tasas = resto.map((l, i) => (i === 0 ? undefined : SOLO_TASA.test(l) ? l : new RegExp(`惠[A-Z]{2}[,，]? (${TASA})$`).exec(l)?.[1]))
  const donde = tasas.findIndex(Boolean)
  const general = tasas[donde] ?? ''
  if (!SOLO_TASA.test(general)) throw new Error(`sin tasa general en ${inicio.codigo}: ${unido.slice(0, 200)}`)
  const [base = '', provisional = ''] = nmf[1]!.split('∆')
  const citas: ReadonlyArray<readonly [string, number]> = [[nmf[1]!, bloque[primera]!.p], [general, bloque[primera + donde]!.p]]
  return { ...inicio, nmf: base, provisional, general, nombre: unido.slice(0, nmf.index).replace(/\n/g, '').trim(), notas: notasDe(citas, notas) }
}

type Ex = { readonly codigo: string; readonly descripcion: string; readonly tasa: string; readonly provisional: boolean; readonly notas: ReadonlyArray<string> }

function exDe(lineas: ReadonlyArray<Linea>, i: number, notas: Notas): Ex {
  const [, codigo = '', resto = ''] = EX.exec(lineas[i]!.t)!
  let texto = resto
  for (let j = i + 1; !FIN_DE_EX.test(texto) && j < i + 25 && lineas[j] && !CORTE.test(lineas[j]!.t); j++) texto += `\n${lineas[j]!.t}`
  const fin = FIN_DE_EX.exec(texto)
  if (!fin) throw new Error(`la línea ex ${codigo} no termina en una tasa: ${texto.slice(0, 160)}`)
  const descripcion = texto.slice(0, fin.index).replaceAll('\n', '').trim()
  return { codigo, descripcion, tasa: fin[1]!, provisional: fin[0].startsWith('∆'), notas: notasDe([[`${descripcion}${fin[1]!}`, lineas[i]!.p]], notas) }
}

function tituloDe(lineas: ReadonlyArray<Linea>, i: number, inicial: string): string {
  let titulo = inicial
  for (let j = i + 1; lineas[j] && !CORTE.test(lineas[j]!.t) && !FILA.test(lineas[j]!.t) && !lineas[j]!.t.startsWith('-'); j++) titulo += lineas[j]!.t
  return titulo
}

// Un guion también abre una línea del nombre: solo corta la fila cuando ya salió su tasa general.
function bloqueDe(lineas: ReadonlyArray<Linea>, i: number, resto: string): ReadonlyArray<Linea> {
  const bloque: Linea[] = [{ t: resto, p: lineas[i]!.p }]
  for (let j = i + 1; lineas[j] && !CORTE.test(lineas[j]!.t) && !(lineas[j]!.t.startsWith('-') && bloque.some((l) => SOLO_TASA.test(l.t))); j++) bloque.push(lineas[j]!)
  return bloque
}

function leer(lineas: ReadonlyArray<Linea>, notas: Notas): { filas: ReadonlyArray<Fila>; partidas: ReadonlyMap<string, string>; ex: ReadonlyArray<Ex> } {
  const filas: Fila[] = []
  const partidas = new Map<string, string>()
  const ex: Ex[] = []
  lineas.forEach(({ t }, i) => {
    const partida = /^(\d\d)\.(\d\d) (.*)$/.exec(t)
    if (partida) partidas.set(partida[1]! + partida[2]!, tituloDe(lineas, i, partida[3]!))
    if (EX.test(t)) ex.push(exDe(lineas, i, notas))
    const fila = FILA.exec(t)
    if (fila) filas.push(filaDe({ secuencia: Number(fila[1]), codigo: fila[2]! + fila[3]! }, bloqueDe(lineas, i, fila[4]!), notas))
  })
  return { filas, partidas, ex }
}

// El PDF numera las filas: un salto son líneas que no vienen como texto, y el capítulo que cae entero en él se declara.
function capitulosSinTexto(filas: ReadonlyArray<Fila>): ReadonlyArray<string> {
  const presentes = new Set(filas.map((f) => f.codigo.slice(0, 2)))
  const faltan = Array.from({ length: 97 }, (_, i) => String(i + 1).padStart(2, '0')).filter((c) => c !== '77' && !presentes.has(c))
  const saltadas = filas.reduce((n, f, i) => n + f.secuencia - (filas[i - 1]?.secuencia ?? 0) - 1, 0)
  if (saltadas > 0 !== faltan.length > 0) throw new Error(`faltan ${saltadas} filas y ${faltan.length} capítulos: la lectura no cuadra`)
  process.stdout.write(`${saltadas} filas sin texto en el PDF; capítulos ausentes: ${faltan.join(', ') || 'ninguno'}\n`)
  return faltan
}

async function pdfDe(origen: string): Promise<Buffer> {
  if (existsSync(origen)) return readFileSync(origen)
  const { status, datos } = await pedirBytes(origen, { plazo: 300_000, efimero: true })
  if (status !== 200) throw new Error(`el MOF respondió ${status}`)
  return datos
}

const [origen = PDF, enlace = ANUNCIO] = process.argv.slice(2)
const datos = await pdfDe(origen)
const { lineas, notas, texto } = paginasDe(datos)
const anio = /进出口税则\s*\n?\s*[(（](20\d\d)[)）]/.exec(texto)?.[1]
if (!anio) throw new Error('el PDF no declara el año del arancel en su portada')
const { filas, partidas, ex } = leer(limpiar(lineas), notas)
const codigos = new Set(filas.map((f) => f.codigo))
if (filas.length < MINIMO || codigos.size !== filas.length || !codigos.has('09011100')) {
  throw new Error(`lectura incompleta: ${filas.length} filas, ${codigos.size} códigos distintos`)
}
const sinTexto = capitulosSinTexto(filas)
const cuerpo = [
  ...[...partidas].map(([c, n]) => `P\t${c}\t${n}`),
  ...ex.map((e) => `E\t${e.codigo}\t${e.tasa}\t${e.provisional ? 'p' : ''}\t${e.descripcion}\t${e.notas.join('¶')}`),
  ...[...filas].sort((a, b) => (a.codigo < b.codigo ? -1 : 1)).map((f) => `${f.codigo}\t${f.nmf}\t${f.provisional}\t${f.general}\t${f.nombre}\t${f.notas.join('¶')}`),
].join('\n')
const sha = createHash('sha256').update(datos).digest('hex')
writeFileSync(
  SALIDA,
  `// Generado por scripts/tabla-china.ts: no editar a mano.\nexport const ORIGEN = { anio: ${anio}, enlace: ${JSON.stringify(enlace)}, pdf: ${JSON.stringify(existsSync(origen) ? PDF : origen)}, sha256: ${JSON.stringify(sha)}, capitulosSinTexto: ${JSON.stringify(sinTexto)} as ReadonlyArray<string> } as const\n// gzip en base64: en texto plano el bundle escaparía cada carácter chino y pesaría cinco veces más.\nexport const TABLA_GZ = ${JSON.stringify(gzipSync(cuerpo, { level: 9 }).toString('base64'))}\n`,
)
process.stdout.write(`${filas.length} líneas, ${ex.length} líneas ex y ${partidas.size} partidas del arancel ${anio}; ${cuerpo.length} caracteres; SHA-256 ${sha}\n`)
