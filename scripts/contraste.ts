// Compara lo que devuelve `norma` con la página oficial del Gestor, norma por norma, sin importar nada de src/; sin argumentos dice su uso.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const USO = `Uso: node scripts/contraste.ts <muestra.json | gestor:1,gestor:2> <carpeta con los <id>.html>
Variables: SERVIDOR (server/index.js), CACHE_DIR (cache-contraste), FUENTES (-suin,-senado,-dian), DETALLE (contraste-detalle.txt)
`

type Elemento = { readonly ref: string; titulo?: string; readonly tipo?: string; readonly numero?: string; readonly anio?: string }
type Tramo = { readonly falta: boolean; readonly desde: number; readonly texto: string; readonly largo: number }
type Diferencia = { readonly tramos: ReadonlyArray<Tramo>; readonly conservado: number }
type Encabezado = { readonly id: string; readonly linea: number; readonly citado: boolean }
type Rango = { readonly a0: number; readonly a1: number; readonly b0: number; readonly b1: number }
type Par = [number, number]

// ---------- Original: la columna de contenido de la página, como la ve un navegador ----------

const LATINAS = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest ' +
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
  'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml').split(' ')
const ENTIDADES = new Map<string, string>([
  ...LATINAS.map((n, i): [string, string] => [n, String.fromCharCode(160 + i)]),
  ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['ldquo', '“'], ['rdquo', '”'], ['lsquo', '‘'], ['rsquo', '’'],
  ['ndash', '–'], ['mdash', '—'], ['hellip', '…'], ['bull', '•'], ['euro', '€'], ['trade', '™'],
])
// Las referencias numéricas 128-159 del HTML de Word son de Windows-1252.
const CP1252 = new TextDecoder('windows-1252')

function descodificar(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z0-9]+);/gi, (todo, cuerpo: string) => {
    if (cuerpo[0] !== '#') return ENTIDADES.get(cuerpo) ?? todo
    const n = /^#x/i.test(cuerpo) ? parseInt(cuerpo.slice(2), 16) : parseInt(cuerpo.slice(1), 10)
    return n >= 128 && n <= 159 ? CP1252.decode(new Uint8Array([n])) : String.fromCodePoint(n)
  })
}

const ROMANOS: ReadonlyArray<readonly [number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]

function marcaDeLista(n: number, clase: string): string {
  if (clase.toLowerCase() === 'a') {
    const letra = String.fromCharCode(97 + ((n - 1) % 26))
    return clase === 'A' ? letra.toUpperCase() : letra
  }
  if (clase.toLowerCase() !== 'i') return String(n)
  let romano = ''
  let resta = n
  for (const [valor, signo] of ROMANOS) while (resta >= valor) { romano += signo; resta -= valor }
  return clase === 'I' ? romano.toUpperCase() : romano
}

const BLOQUE = /^(p|div|br|tr|li|h[1-6]|table|ol|ul|blockquote|caption)$/
const ETIQUETA = /<(\/?)([a-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi

// Cambia las etiquetas por saltos y pone delante de cada <li> el número que pinta el navegador.
function sinEtiquetas(html: string): { texto: string; imagenes: number } {
  const listas: { n: number; clase: string }[] = []
  let imagenes = 0
  const texto = html.replace(ETIQUETA, (_t, cierra: string, nombre: string, atributos: string) => {
    const etiqueta = nombre.toLowerCase()
    if (etiqueta === 'img') imagenes++
    if (etiqueta === 'ol' || etiqueta === 'ul') {
      const inicio = /\bstart\s*=\s*["']?(\d+)/i.exec(atributos)?.[1]
      if (cierra) listas.pop()
      else listas.push({ n: Number(inicio ?? 1) - 1, clase: etiqueta === 'ul' ? '•' : (/\btype\s*=\s*["']?([1aAiI])/.exec(atributos)?.[1] ?? '1') })
    }
    const lista = listas.at(-1)
    if (etiqueta === 'li' && !cierra && lista) {
      lista.n = Number(/\bvalue\s*=\s*["']?(\d+)/i.exec(atributos)?.[1] ?? lista.n + 1)
      return lista.clase === '•' ? '\n' : `\n${marcaDeLista(lista.n, lista.clase)}. `
    }
    if (etiqueta === 'td' || etiqueta === 'th') return ' '
    return BLOQUE.test(etiqueta) ? '\n' : ''
  })
  return { texto, imagenes }
}

// Un ítem que ya trae su «a)» o su «1.» no repite el número automático: el servidor tampoco lo hace.
const NUMERO_REPETIDO = /^(?:\d+|[a-zA-Z]|[ivxIVX]+)\. +(?=(?:\d{1,3}|[a-zñ]|[ivxl]+) ?[.)])/

function textoOriginal(html: string): { lineas: string[]; imagenes: number } {
  const desde = html.indexOf('<div class="descripcion-contenido">')
  const hasta = html.indexOf('<!--end col right-->')
  if (desde < 0 || hasta < 0) throw new Error('el original no trae la columna de contenido')
  const limpio = html.slice(desde, hasta)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(style|script|xml|head)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!\[(if[^\]]*|endif)\]>/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
  const { texto, imagenes } = sinEtiquetas(limpio)
  let lineas = descodificar(texto).split('\n').map((l) => l.replace(/[\s\u00a0]+/g, ' ').trim().replace(NUMERO_REPETIDO, '')).filter(Boolean)
  // Metadatos de Word que el portal deja como texto suelto antes del documento: no son de la norma.
  const css = lineas.findLastIndex((l) => l.includes('Style Definitions */'))
  if (css >= 0) {
    const resto = (lineas[css] ?? '').replace(/^.*Style Definitions \*\/(?:[^{}]*\{[^{}]*\})*/, '').trim()
    lineas = [resto, ...lineas.slice(css + 1)].filter(Boolean)
  }
  return { lineas, imagenes }
}

// ---------- Cliente MCP ----------

type Respuesta = { readonly id?: number; readonly result?: { readonly content?: ReadonlyArray<{ readonly text?: string }> }; readonly error?: unknown }

let proceso: ChildProcessWithoutNullStreams | undefined
const esperas = new Map<number, (r: Respuesta) => void>()
let consecutivo = 0

function pedir(method: string, params: unknown): Promise<Respuesta> {
  return new Promise((resolver, fallar) => {
    const id = ++consecutivo
    const plazo = setTimeout(() => fallar(new Error(`sin respuesta en 120 s: ${JSON.stringify(params).slice(0, 200)}`)), 120_000)
    esperas.set(id, (r) => { clearTimeout(plazo); resolver(r) })
    proceso?.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  })
}

async function arrancar(): Promise<void> {
  const env = { ...process.env, CACHE_DIR: process.env['CACHE_DIR'] ?? 'cache-contraste', FUENTES: process.env['FUENTES'] ?? '-suin,-senado,-dian' }
  const hijo = spawn(process.execPath, [process.env['SERVIDOR'] ?? 'server/index.js'], { env, stdio: 'pipe' })
  proceso = hijo
  hijo.stderr.resume()
  let resto = ''
  hijo.stdout.setEncoding('utf8').on('data', (d: string) => {
    resto += d
    for (let i = resto.indexOf('\n'); i >= 0; i = resto.indexOf('\n')) {
      const r = JSON.parse(resto.slice(0, i)) as Respuesta
      resto = resto.slice(i + 1)
      esperas.get(r.id ?? 0)?.(r)
    }
  })
  await pedir('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'comparador', version: '1' } })
}

async function norma(args: Record<string, unknown>): Promise<string> {
  const r = await pedir('tools/call', { name: 'norma', arguments: args })
  return r.result?.content?.map((c) => c.text ?? '').join('\n') ?? `ERROR ${JSON.stringify(r.error)}`
}

// ---------- Lectura entera: solo el texto de la norma, sin las líneas que pone el servidor ----------

const RANGO = /^.+ \(\d+ de \d+ bloques\)$/
const FIN = /^(No quedan más\.|Trozo siguiente:)/
const AVISOS = /^(Vigencia: |Estado de vigencia|Contiene \d+ nota|El texto mostrado contiene \d+ marca|Este artículo remite a un documento externo|\[Imagen no reproducida|OJO|AÚN NO RIGE|PARTE DE ESTA NORMA|ATENCIÓN: |Del encabezado: |Este documento trae \d+ artículos|Lo que va entre |Artículo \S+ — |El .+ mide \d+ caracteres|El texto del Gestor puede)/

type Lectura = { readonly lineas: string[]; readonly avisos: string[]; llamadas: number; error?: string }

async function leerEntera(base: Record<string, unknown>, acumulado: Lectura = { lineas: [], avisos: [], llamadas: 0 }): Promise<Lectura> {
  for (let desde = 0; ;) {
    const texto = await norma({ ...base, desde, limite_caracteres: 8000 })
    acumulado.llamadas++
    const todas = texto.split('\n').map((l) => l.trim()).filter(Boolean)
    const rango = todas.findIndex((l) => RANGO.test(l))
    const fin = todas.findLastIndex((l) => FIN.test(l))
    if (rango < 0 || fin < 0) return Object.assign(acumulado, { error: texto.slice(0, 300) })
    for (const l of [...(desde ? [] : todas.slice(0, rango)), ...todas.slice(rango + 1, fin)]) {
      if (AVISOS.test(l)) acumulado.avisos.push(l)
      else if (l.startsWith('Considerandos: ') && l.includes('no incluidos')) await leerEntera({ ...base, seccion: 'considerandos' }, acumulado)
      else acumulado.lineas.push(l)
    }
    const siguiente = Number(/^Trozo siguiente:.*\bdesde=(\d+)/.exec(todas[fin] ?? '')?.[1])
    if (!siguiente) return acumulado
    if (siguiente <= desde) return Object.assign(acumulado, { error: `el trozo siguiente no avanza (desde=${siguiente})` })
    desde = siguiente
  }
}

// ---------- Diferencia por palabras ----------

function palabras(texto: string): string[] {
  return texto.normalize('NFC').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/[º°]/g, ' ').replace(/ª/g, 'a').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

// Pares de palabras comunes en orden: anclas de palabras únicas y, entre anclas, subsecuencia común.
function comunes(a: string[], b: string[]): Par[] {
  const pares: Par[] = []
  const pila: Rango[] = [{ a0: 0, a1: a.length, b0: 0, b1: b.length }]
  for (let tramo = pila.pop(); tramo; tramo = pila.pop()) {
    let { a0, a1, b0, b1 } = tramo
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) pares.push([a0++, b0++])
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) pares.push([--a1, --b1])
    if (a0 >= a1 || b0 >= b1) continue
    const rango = { a0, a1, b0, b1 }
    const anclas = [4, 2, 1].reduce<Par[]>((halladas, k) => (halladas.length ? halladas : anclasUnicas([a, b], rango, k)), [])
    if (!anclas.length) {
      if ((a1 - a0) * (b1 - b0) <= 4_000_000) pares.push(...subsecuencia(a, b, rango))
      continue
    }
    let i = a0
    let j = b0
    for (const [x, y] of anclas) {
      if (x < i || y < j) continue
      pila.push({ a0: i, a1: x, b0: j, b1: y })
      pares.push([x, y])
      i = x + 1
      j = y + 1
    }
    pila.push({ a0: i, a1, b0: j, b1 })
  }
  return pares.sort((x, y) => x[0] - y[0])
}

function anclasUnicas([a, b]: [string[], string[]], { a0, a1, b0, b1 }: Rango, k: number): Par[] {
  const contar = (s: string[], x0: number, x1: number): Map<string, number> => {
    const m = new Map<string, number>()
    for (let i = x0; i + k <= x1; i++) {
      const clave = s.slice(i, i + k).join(' ')
      m.set(clave, m.has(clave) ? -1 : i)
    }
    return m
  }
  const enB = contar(b, b0, b1)
  const candidatas: Par[] = []
  for (const [clave, i] of contar(a, a0, a1)) {
    const j = enB.get(clave) ?? -1
    if (i >= 0 && j >= 0) candidatas.push([i, j])
  }
  return crecientes(candidatas.sort((x, y) => x[0] - y[0]))
}

// La subsecuencia creciente más larga en la segunda coordenada: O(n log n).
function crecientes(pares: Par[]): Par[] {
  const colas: number[] = []
  const previo: number[] = []
  pares.forEach(([, j], n) => {
    let lo = 0
    let hi = colas.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if ((pares[colas[m] ?? 0]?.[1] ?? 0) < j) lo = m + 1
      else hi = m
    }
    previo[n] = lo ? (colas[lo - 1] ?? -1) : -1
    colas[lo] = n
  })
  const cadena: Par[] = []
  for (let n = colas.at(-1) ?? -1, par = pares[n]; par; n = previo[n] ?? -1, par = pares[n]) cadena.push(par)
  return cadena.reverse()
}

function subsecuencia(a: string[], b: string[], { a0, a1, b0, b1 }: Rango): Par[] {
  const n = a1 - a0
  const m = b1 - b0
  const t = new Int32Array((n + 1) * (m + 1))
  const celda = (i: number, j: number): number => t[i * (m + 1) + j] ?? 0
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) t[i * (m + 1) + j] = a[a0 + i] === b[b0 + j] ? celda(i + 1, j + 1) + 1 : Math.max(celda(i + 1, j), celda(i, j + 1))
  const r: Par[] = []
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[a0 + i] === b[b0 + j]) r.push([a0 + i++, b0 + j++])
    else if (celda(i + 1, j) >= celda(i, j + 1)) i++
    else j++
  }
  return r
}

function diferencias(a: string[], b: string[]): Diferencia {
  const pares = comunes(a, b)
  const tramos: Tramo[] = []
  let i = 0
  let j = 0
  for (const [x, y] of [...pares, [a.length, b.length] as Par]) {
    if (x > i) tramos.push({ falta: true, desde: i, largo: x - i, texto: a.slice(i, x).join(' ') })
    if (y > j) tramos.push({ falta: false, desde: j, largo: y - j, texto: b.slice(j, y).join(' ') })
    i = x + 1
    j = y + 1
  }
  return { tramos, conservado: a.length ? pares.length / a.length : 1 }
}

// ---------- Artículos ----------

const ORDINALES = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'septimo', 'octavo', 'noveno', 'decimo']
const ENCABEZADO = /^(["“”'«¿(]*)\s*(?:art[íi]culo|art\.)\s*(\d+(?:\.\d+)*|primero|segundo|tercero|cuarto|quinto|sexto|s[eé]ptimo|octavo|noveno|d[eé]cimo|[úu]nico|transitorio)(?![0-9])/iu
// «artículo 1.059 del Código» a principio de renglón es una mención, no un encabezado.
const MENCION = /^art[íi]culo (?!\S+[.º°:-](\s|$))/

function encabezados(lineas: ReadonlyArray<string>): Encabezado[] {
  return lineas.flatMap((l, linea) => {
    const m = ENCABEZADO.exec(l)
    if (!m || MENCION.test(l)) return []
    const crudo = (m[2] ?? '').toLowerCase()
    const orden = ORDINALES.indexOf(crudo.normalize('NFD').replace(/\p{M}/gu, ''))
    const resto = l.slice(m[0].length)
    const pegada = /^([A-Z])(?![\p{L}])/u.exec(resto)?.[1]
    const aparte = /^\s*[º°]?\s*(bis|ter)\b/i.exec(resto)?.[1]
    const sufijo = pegada ?? (aparte ? ` ${aparte.toLowerCase()}` : '')
    return [{ id: `${orden >= 0 ? orden + 1 : crudo}${sufijo}`, linea, citado: m[1] !== '' }]
  })
}

const numeros = (id: string): number[] => id.split(/[. ]/).map((x) => parseInt(x, 10) || 0)

function menor(a: string, b: string): boolean {
  const x = numeros(a)
  const y = numeros(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0)
  return a < b
}

// Los artículos propios (no los citados dentro de otro): la cadena creciente con menos saltos.
function propios(todos: ReadonlyArray<Encabezado>): Encabezado[] {
  // Si el primero es el 1, los de numeración compuesta son de un decreto único que la norma inserta, no suyos.
  const sueltos = todos[0]?.id === '1'
  const c = todos.filter((e) => !e.citado && /^\d/.test(e.id) && !(sueltos && e.id.includes('.')))
  const valor: number[] = []
  const previo: number[] = []
  c.forEach((e, i) => {
    const salto = (desde: number): number => Math.min(Math.abs((numeros(e.id).at(-1) ?? 0) - desde), 50)
    let mejor = 1 - 0.01 * salto(1)
    previo[i] = -1
    c.slice(0, i).forEach((anterior, j) => {
      if (!menor(anterior.id, e.id)) return
      const v = (valor[j] ?? 0) + 1 - 0.01 * (salto(numeros(anterior.id).at(-1) ?? 0) - 1) - 0.00001 * (i - j)
      if (v > mejor) { mejor = v; previo[i] = j }
    })
    valor[i] = mejor
  })
  const r: Encabezado[] = []
  for (let i = valor.indexOf(Math.max(...valor)), e = c[i]; e; i = previo[i] ?? -1, e = c[i]) r.push(e)
  return r.reverse()
}

const EPIGRAFE_DE_PARTE = /^(t[íi]tulo|cap[íi]tulo|secci[óo]n|libro|parte|anexo)\b/i

function segmento(lineas: ReadonlyArray<string>, lista: ReadonlyArray<Encabezado>, k: number): string[] {
  const actual = lista[k]
  if (!actual) return []
  const desde = actual.linea
  const siguiente = lista[k + 1]
  // El último artículo llega hasta el final, firmas incluidas, salvo que después la numeración vuelva atrás.
  if (!siguiente) {
    const atras = encabezados(lineas).find((e) => e.linea > desde && !e.citado && menor(e.id, actual.id))
    return lineas.slice(desde, atras?.linea)
  }
  let hasta = siguiente.linea
  while (hasta > desde + 1) {
    const l = lineas[hasta - 1] ?? ''
    if (!EPIGRAFE_DE_PARTE.test(l) && !(l === l.toUpperCase() && l.length < 150)) break
    hasta--
  }
  return lineas.slice(desde, hasta)
}

// Tres artículos al azar, uno del último décimo, siempre los mismos para la misma ref.
function elegir(ref: string, n: number): number[] {
  if (n <= 3) return [...Array(n).keys()]
  let s = [...ref].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261)
  const azar = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const elegidos = new Set([n - 1 - Math.floor(azar() * Math.max(1, n / 10))])
  while (elegidos.size < 3) elegidos.add(Math.floor(azar() * n))
  return [...elegidos].sort((a, b) => a - b)
}

async function pedirArticulo(ref: string, id: string, esperadas: string[]): Promise<{ id: string; bien: boolean; nota: string }> {
  const salida = await norma({ ref, articulos: [id], notas: 'completas' })
  const todas = salida.split('\n').map((l) => l.trim()).filter(Boolean)
  const cierre = todas.findIndex((l) => / — ref: gestor:\d+$/.test(l))
  const cuerpo = todas.slice(0, cierre < 0 ? todas.length : cierre).filter((l) => !AVISOS.test(l))
  const esperado = palabras(esperadas.join('\n'))
  const { tramos, conservado } = diferencias(esperado, palabras(cuerpo.join('\n')))
  const sobra = tramos.filter((t) => !t.falta).reduce((s, t) => s + t.largo, 0)
  // Con dos artículos del mismo número el servidor entrega los dos y lo dice: lo que sobra no es un fallo.
  if (conservado > 0.995 && (sobra <= 30 || salida.includes('Este documento trae '))) return { id, bien: true, nota: '' }
  const donde = tramos.filter((t) => t.largo > 3).slice(0, 4).map((t) => `${t.falta ? 'FALTA' : 'SOBRA'}(${t.largo}) ${t.texto.slice(0, 120)}`).join(' | ')
  return { id, bien: false, nota: `art. ${id}: ${(conservado * 100).toFixed(1)} % de ${esperado.length} palabras, sobran ${sobra}; empieza «${cuerpo.slice(0, 2).join(' / ').slice(0, 160)}»; ${donde}` }
}

// El aviso de numeral ausente es falso si la página sí lo trae dentro de ese artículo.
function avisosFalsos(avisos: ReadonlyArray<string>, lineas: ReadonlyArray<string>, lista: ReadonlyArray<Encabezado>): string[] {
  return [...new Set(avisos)].filter((a) => {
    const m = /en el Artículo (\S+) la numeración salta y falta el numeral (\d+)/.exec(a)
    const k = m ? lista.findIndex((e) => e.id === m[1]) : -1
    return k >= 0 && segmento(lineas, lista, k).some((l) => new RegExp(`^${m?.[2]}\\s*[.)-]`).test(l))
  })
}

// ---------- Por tipo, número y año ----------

async function porNumero(e: Elemento): Promise<string> {
  const m = /^(.*?)\s+(\d+) de (\d{4})/.exec(e.titulo ?? '')
  const tipo = (e.tipo ?? m?.[1] ?? '').toLowerCase().replace('resolucion', 'resolución')
  const salida = await norma({ tipo, numero: e.numero ?? m?.[2], anio: e.anio ?? m?.[3], limite_caracteres: 200 })
  const leida = / — ref: (\S+)\n/.exec(salida)?.[1]
  if (leida) return leida === e.ref ? 'sí' : `OTRA: ${leida}`
  if (salida.includes(`ref: ${e.ref}`)) return `lista de ${salida.match(/^ {2}ref: /gm)?.length ?? '?'}, con ella`
  return `NO: ${salida.replace(/\s+/g, ' ').slice(0, 200)}`
}

// ---------- Todo ----------

type Medida = {
  readonly original: string[]
  readonly salida: string[]
  readonly cruce: Diferencia
  readonly texto: Diferencia
  readonly perdidoEnResumen: ReadonlyArray<Tramo>
  readonly encabezados: readonly [number, number]
  readonly pedidos: ReadonlyArray<{ id: string; bien: boolean; nota: string }>
  readonly falsos: ReadonlyArray<string>
  readonly hallada: string
  readonly completa: Lectura
  readonly imagenes: number
}

async function medir(e: Elemento, carpeta: string): Promise<Medida> {
  const { lineas, imagenes } = textoOriginal(readFileSync(`${carpeta}/${e.ref.split(':')[1]}.html`, 'utf8'))
  const completa = await leerEntera({ ref: e.ref, notas: 'completas' })
  const resumen = await leerEntera({ ref: e.ref })
  const original = palabras(lineas.join('\n'))
  const salida = palabras(completa.lineas.join('\n'))
  // El modo por defecto solo puede quitar las remisiones «(Ver …)».
  const recorte = diferencias(salida, palabras(resumen.lineas.filter((l) => !l.startsWith('Ver: ')).join('\n')))
  const perdidoEnResumen = recorte.tramos.filter((t) => t.falta && t.largo > 3 && !/\bver\b/.test(t.texto.slice(0, 40)))
  const enOriginal = encabezados(lineas)
  const enSalida = encabezados(completa.lineas)
  const lista = propios(enOriginal)
  const pedidos = []
  for (const k of elegir(e.ref, lista.length)) pedidos.push(await pedirArticulo(e.ref, lista[k]?.id ?? '', segmento(lineas, lista, k)))
  return {
    original, salida, completa, imagenes, perdidoEnResumen, pedidos,
    texto: diferencias(original, salida),
    cruce: diferencias(enOriginal.map((x) => x.id), enSalida.map((x) => x.id)),
    encabezados: [enOriginal.length, enSalida.length],
    falsos: avisosFalsos(completa.avisos, lineas, lista),
    hallada: await porNumero(e),
  }
}

const largos = (m: Medida, falta: boolean): number => m.texto.tramos.filter((t) => t.falta === falta && t.largo > 5).length
const sueltas = (m: Medida, falta: boolean): number => m.texto.tramos.filter((t) => t.falta === falta).reduce((s, t) => s + t.largo, 0)

function fila(e: Elemento, m: Medida): string {
  const malos = m.pedidos.filter((p) => !p.bien).length
  const revisar = m.completa.error || largos(m, true) || largos(m, false) || m.cruce.tramos.length || malos || m.perdidoEnResumen.length || m.falsos.length || m.hallada !== 'sí'
  const estado = revisar ? 'revisar' : m.texto.tramos.length ? 'menor' : 'limpio'
  return `| ${e.ref} | ${e.titulo?.replace(/ - Gestor Normativo.*/, '')} | ${m.encabezados.join(' / ')} | ${(m.texto.conservado * 100).toFixed(2)} % | ` +
    `${sueltas(m, true)} / ${sueltas(m, false)} | ${largos(m, true)} / ${largos(m, false)} | ${m.pedidos.length - malos}/${m.pedidos.length} | ${m.hallada.split(':')[0]} | ${estado} |`
}

function detalle(e: Elemento, m: Medida): string {
  const faltan = m.cruce.tramos.filter((t) => t.falta).map((t) => t.texto)
  const sobran = m.cruce.tramos.filter((t) => !t.falta).map((t) => t.texto)
  return [
    `\n=== ${e.ref} ${e.titulo} (${m.original.length} palabras; ${m.completa.llamadas} llamadas; imágenes ${m.imagenes})`,
    m.completa.error && `ERROR DE LECTURA: ${m.completa.error}`,
    ...[...new Set(m.completa.avisos)].map((a) => `aviso: ${a.slice(0, 220)}`),
    ...m.falsos.map((a) => `AVISO FALSO: ${a.slice(0, 160)}`),
    ...m.texto.tramos.slice(0, 60).map((t) => `${t.falta ? 'FALTA' : 'SOBRA'} (${t.largo}) […${(t.falta ? m.original : m.salida).slice(Math.max(0, t.desde - 6), t.desde).join(' ')}] ${t.texto.slice(0, 500)}`),
    ...m.perdidoEnResumen.slice(0, 10).map((t) => `RESUMEN PIERDE (${t.largo}) ${t.texto.slice(0, 300)}`),
    faltan.length && `encabezados que faltan: ${faltan.join(' ; ').slice(0, 400)}`,
    sobran.length && `encabezados que sobran: ${sobran.join(' ; ').slice(0, 400)}`,
    `artículos pedidos: ${m.pedidos.map((p) => p.id).join(', ') || 'ninguno (sin artículos propios)'}`,
    ...m.pedidos.filter((p) => !p.bien).map((p) => `ARTÍCULO MAL ${p.nota}`),
    m.hallada !== 'sí' && `tipo+numero+anio: ${m.hallada}`,
  ].filter(Boolean).join('\n')
}

const [quienes, carpeta] = process.argv.slice(2)
if (!quienes || !carpeta) {
  process.stderr.write(USO)
  process.exit(2)
}
const muestra: Elemento[] = existsSync(quienes) ? JSON.parse(readFileSync(quienes, 'utf8')) : quienes.split(',').map((ref) => ({ ref }))
await arrancar()
const inicio = Date.now()
const filas: string[] = []
const detalles: string[] = []
for (const e of muestra) {
  try {
    e.titulo ??= /<title>([^<]*)/.exec(readFileSync(`${carpeta}/${e.ref.split(':')[1]}.html`, 'utf8'))?.[1]?.trim()
    const m = await medir(e, carpeta)
    filas.push(fila(e, m))
    detalles.push(detalle(e, m))
  } catch (error) {
    filas.push(`| ${e.ref} | ${e.titulo} | ERROR: ${error instanceof Error ? error.message : String(error)} |`)
    process.exitCode = 1
  }
}
proceso?.kill()
const destino = process.env['DETALLE'] ?? 'contraste-detalle.txt'
writeFileSync(destino, detalles.join('\n'))
process.stdout.write('| ref | título | encabezados orig./salida | % conservado | palabras falta/sobra | tramos >5 falta/sobra | artículos pedidos | por número | automático |\n|---|---|---|---|---|---|---|---|---|\n')
process.stdout.write(`${filas.join('\n')}\n`)
process.stderr.write(`${muestra.length} normas en ${((Date.now() - inicio) / 1000).toFixed(1)} s; detalle en ${destino}\n`)
