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
import { textoDePdf } from '../src/nucleo/pdf/texto/index.ts'

const PDF = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/P020261228406015643980.pdf'
const ANUNCIO = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/t20261228_4007458.htm'
const SALIDA = 'src/fuentes/comercio/china/tabla.ts'
// Medido el 2026-12-29: 8.971 líneas de 8 dígitos en el arancel de importación 2027.
const MINIMO = 8_000

const CABECERA = /^序号 税则号列/
const FIN = /^中华人民共和国出口税则$/
const FILA = /^\d{1,4} (\d{4})\.(\d{4}) (.*)$/
// Lo que corta una fila: otra fila, una partida, un nivel de la descripción o una nota de capítulo.
const CORTE = /^(?:\d{1,4} \d{4}\.\d{4} |\d\d\.\d\d |第.{1,4}[章类](?: |$)|(?:注|注释|子目注释|本国子目注释|章注)[：:]?$|ex\d)/
// Un arancel publicado: porcentaje, nota «①» o específico, con su marca «∆N» si la tiene.
const TASA = String.raw`(?:\d+(?:\.\d+)?[①-⑳]?|[①-⑳]|\d+(?:\.\d+)?元\S*)(?:∆(?:\d+|[①-⑳]))?`
const SOLO_TASA = new RegExp(`^${TASA}$`)

/** Las líneas sin el número de página que precede a cada cabecera repetida ni las cabeceras. */
function limpiar(texto: string): ReadonlyArray<string> {
  const todas = texto.split('\n').map((l) => l.trim())
  const desde = todas.findIndex((l) => CABECERA.test(l))
  const hasta = todas.findIndex((l, i) => i > desde && FIN.test(l))
  if (desde < 0 || hasta < 0) throw new Error('el PDF ya no trae la tabla de importación y el arancel de exportación')
  const cuerpo = todas.slice(desde, hasta)
  return cuerpo.filter((l, i) => !CABECERA.test(l) && !(/^\d{1,4}$/.test(l) && CABECERA.test(cuerpo[i + 1] ?? '')) && l)
}

type Fila = { readonly codigo: string; readonly nmf: string; readonly general: string; readonly nombre: string }

// El nombre ocupa hasta la primera tasa suelta; la primera tasa es la NMF y la general es la primera línea que es solo una tasa.
function filaDe(codigo: string, bloque: ReadonlyArray<string>): Fila {
  const unido = bloque.join('\n')
  // La NMF precede a la columna convencional («7 0 东盟AS») o abre línea; un número dentro del nombre («ISO 3405») no.
  const nmf = new RegExp(`(?<=^|\\s)(${TASA})(?=\\s+${TASA}\\s+\\S{0,4}[\\u4e00-\\u9fff][A-Z]{2})`).exec(unido) ?? new RegExp(`(?<=^|\\n)(${TASA})(?= )`).exec(unido)
  if (!nmf) throw new Error(`sin tasa NMF en ${codigo}: ${unido.slice(0, 120)}`)
  const resto = unido.slice(nmf.index + nmf[0].length).split('\n')
  // La general va sola en su línea o, a veces, al final de la de preferencias («0 惠LD 80»).
  const general = resto.slice(1).map((l) => (SOLO_TASA.test(l) ? l : new RegExp(`惠[A-Z]{2}[,，]? (${TASA})$`).exec(l)?.[1])).find(Boolean) ?? ''
  if (!SOLO_TASA.test(general)) throw new Error(`sin tasa general en ${codigo}: ${unido.slice(0, 200)}`)
  return { codigo, nmf: nmf[1]!, general, nombre: unido.slice(0, nmf.index).replace(/\n/g, '').trim() }
}

function leer(lineas: ReadonlyArray<string>): { filas: ReadonlyArray<Fila>; partidas: ReadonlyMap<string, string> } {
  const filas: Fila[] = []
  const partidas = new Map<string, string>()
  for (let i = 0; i < lineas.length; i++) {
    const partida = /^(\d\d)\.(\d\d) (.*)$/.exec(lineas[i]!)
    if (partida) {
      let titulo = partida[3]!
      while (lineas[i + 1] && !CORTE.test(lineas[i + 1]!) && !FILA.test(lineas[i + 1]!) && !lineas[i + 1]!.startsWith('-')) titulo += lineas[++i]!
      partidas.set(partida[1]! + partida[2]!, titulo)
      continue
    }
    const fila = FILA.exec(lineas[i]!)
    if (!fila) continue
    const bloque = [fila[3]!]
    // Un guion también abre una línea del nombre: solo corta la fila cuando ya salió su tasa general.
    while (lineas[i + 1] && !CORTE.test(lineas[i + 1]!) && !(lineas[i + 1]!.startsWith('-') && bloque.some((l) => SOLO_TASA.test(l)))) bloque.push(lineas[++i]!)
    filas.push(filaDe(fila[1]! + fila[2]!, bloque))
  }
  return { filas, partidas }
}

async function pdfDe(origen: string): Promise<Buffer> {
  if (existsSync(origen)) return readFileSync(origen)
  const { status, datos } = await pedirBytes(origen, { plazo: 300_000, efimero: true })
  if (status !== 200) throw new Error(`el MOF respondió ${status}`)
  return datos
}

const [origen = PDF, enlace = ANUNCIO] = process.argv.slice(2)
const datos = await pdfDe(origen)
const texto = textoDePdf(datos).texto
const anio = /进出口税则\s*\n?\s*[(（](20\d\d)[)）]/.exec(texto)?.[1]
if (!anio) throw new Error('el PDF no declara el año del arancel en su portada')
const { filas, partidas } = leer(limpiar(texto))
const codigos = new Set(filas.map((f) => f.codigo))
if (filas.length < MINIMO || codigos.size !== filas.length || !codigos.has('09011100')) {
  throw new Error(`lectura incompleta: ${filas.length} filas, ${codigos.size} códigos distintos`)
}
const cuerpo = [
  ...[...partidas].map(([c, n]) => `P\t${c}\t${n}`),
  ...[...filas].sort((a, b) => (a.codigo < b.codigo ? -1 : 1)).map((f) => `${f.codigo}\t${f.nmf}\t${f.general}\t${f.nombre}`),
].join('\n')
const sha = createHash('sha256').update(datos).digest('hex')
writeFileSync(
  SALIDA,
  `// Generado por scripts/tabla-china.ts: no editar a mano.\nexport const ORIGEN = { anio: ${anio}, enlace: ${JSON.stringify(enlace)}, pdf: ${JSON.stringify(existsSync(origen) ? PDF : origen)}, sha256: ${JSON.stringify(sha)} } as const\n// gzip en base64: en texto plano el bundle escaparía cada carácter chino y pesaría cinco veces más.\nexport const TABLA_GZ = ${JSON.stringify(gzipSync(cuerpo, { level: 9 }).toString('base64'))}\n`,
)
process.stdout.write(`${filas.length} líneas y ${partidas.size} partidas del arancel ${anio}; ${cuerpo.length} caracteres; SHA-256 ${sha}\n`)
