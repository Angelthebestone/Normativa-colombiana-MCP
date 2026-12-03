/**
 * Banco de medición del MCP. Solo mide lo que el usuario paga:
 * arranque en frío, primera respuesta útil, memoria y las funciones puras que
 * corren sobre documentos grandes. Lo que domina la red no se mide aquí porque
 * no lo controlamos (y el limitador de 1/s es deliberado).
 *
 * La sección `herramientas` mide de extremo a extremo cada herramienta que
 * consulta portales: una consulta representativa por tool, N veces (5 por
 * defecto, `N=3 npm run medir` para una corrida corta), p50/p95, nº de
 * peticiones HTTP y bytes de cuerpo, y la misma consulta en un proceso nuevo
 * con la copia en disco. Los contadores de red vienen de `redResumen()`.
 */
import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '')
const N = Number(process.env['N'] ?? 5)

const mediana = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? 0
}
const ms = (x: number): string => `${x.toFixed(1)} ms`

/** Percentil por rango más cercano: con pocas muestras, promediar dos inventa un dato. */
const percentil = (xs: number[], p: number): number => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]!
}

/**
 * `--recorridos [ids…] [--repeticiones N]` corre SOLO los ocho recorridos de
 * `test/recorridos.ts` y saca la tabla comparable entre ejecuciones.
 *
 * La latencia de una llamada suelta no dice nada útil: lo que sufre quien usa
 * esto es CUÁNTAS LLAMADAS le cuesta contestar una pregunta. Se miden de punta a
 * punta —llamadas, peticiones HTTP, bytes de cuerpo, caracteres, ~tokens, p50/p95
 * de la latencia y si se llegó— y se sale antes del banco de herramientas de
 * abajo, que son 25 consultas × N contra portales públicos.
 *
 * Con `--repeticiones 1` (por defecto) p50 = p95 = la corrida, y así es como se
 * comparan el antes y el después: contra el mismo número de corridas. El p95
 * solo significa algo con N>1.
 */
async function medirRecorridos(ids: number[], repeticiones: number): Promise<void> {
  const { correrTodos, tokens } = await import('../test/recorridos.ts')
  const { abrirCliente } = await import('../test/red.ts')
  const cliente = await abrirCliente()
  console.log(`recorridos (camino real, ${repeticiones} corrida(s) por recorrido):`)
  try {
    const corridas = []
    for (let i = 0; i < repeticiones; i++) corridas.push(await correrTodos(cliente, ids.length ? ids : undefined))
    const ultima = corridas[corridas.length - 1]!

    console.log(
      'rec  pregunta (recortada)                            llamadas  http     bytes   rep   cop  caracteres  ~tokens   ms p50   ms p95  ¿llegó?',
    )
    console.log(
      '---  ---------------------------------------------  --------  ----  --------  ----  ----  ----------  -------  -------  -------  --------',
    )
    for (const [i, r] of ultima.entries()) {
      const muestras = corridas.map((c) => c[i]!.ms).filter((m) => m > 0)
      console.log(
        `${String(r.recorrido.id).padStart(3)}  ${r.recorrido.pregunta.slice(0, 45).padEnd(45)}  ` +
          `${String(r.llamadas).padStart(8)}  ${String(r.http).padStart(4)}  ${String(Math.round(r.bytes / 1024)).padStart(6)}KB  ` +
          `${String(r.repetidas).padStart(4)}  ${String(r.copias).padStart(4)}  ` +
          `${String(r.caracteres).padStart(10)}  ${String(tokens(r.caracteres)).padStart(7)}  ` +
          `${String(Math.round(percentil(muestras, 0.5))).padStart(7)}  ${String(Math.round(percentil(muestras, 0.95))).padStart(7)}  ` +
          `${r.llego ? `sí (paso ${r.llegoEn})` : 'NO'}`,
      )
    }

    console.log('\ndetalle por paso (última corrida):')
    for (const r of ultima) {
      console.log(`\n#${r.recorrido.id} ${r.recorrido.pregunta}`)
      for (const p of r.pasos) {
        console.log(
          `   ${p.tool.padEnd(34)} ${String(Math.round(p.ms)).padStart(6)} ms  http=${p.http}  rep=${p.repetidas}  cop=${p.copias}  ` +
            `${String(p.caracteres).padStart(6)} car  ~${String(tokens(p.caracteres)).padStart(5)} tok  ` +
            `${p.esError ? 'ERROR ' : ''}${p.acierta ? '✓ llegó' : ''}  (${p.por})`,
        )
      }
    }

    const suma = (c: 'llamadas' | 'http' | 'caracteres' | 'repetidas' | 'copias') => ultima.reduce((a, r) => a + r[c], 0)
    const sinLlegar = ultima.filter((r) => !r.llego).map((r) => r.recorrido.id)
    const totalCar = suma('caracteres')
    console.log(
      `\nresumen: ${ultima.length} recorridos, ${suma('llamadas')} llamadas, ${suma('http')} peticiones HTTP, ` +
        `${suma('repetidas')} repetidas, ${suma('copias')} copias, ` +
        `${totalCar} caracteres (~${tokens(totalCar)} tokens). Sin llegar: ${sinLlegar.length ? sinLlegar.join(', ') : 'ninguno'}.`,
    )
    if (repeticiones > 1) {
      const todas = corridas.flatMap((c) => c.map((r) => r.ms))
      console.log(
        `todas las corridas: p50 ${Math.round(percentil(todas, 0.5))} ms · p95 ${Math.round(percentil(todas, 0.95))} ms ` +
          `(sobre ${todas.length} recorridos)`,
      )
    }
  } finally {
    cliente.cerrar()
  }
}

const ARGS = process.argv.slice(2)

/**
 * `--tools nombre[,nombre]` limita la tabla de herramientas a esas filas. Una
 * corrida completa son 13 consultas × N procesos contra portales públicos; para
 * comparar un cambio en el transporte basta con las que lo tocan.
 */
const TOOLS = (() => {
  const i = ARGS.indexOf('--tools')
  if (i < 0) return null
  const nombres = (ARGS[i + 1] ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
  return nombres.length ? nombres : null
})()

if (ARGS.includes('--recorridos')) {
  let repeticiones = Number(process.env['REP'] ?? 1)
  const ids: number[] = []
  for (let i = 0; i < ARGS.length; i++) {
    const a = ARGS[i]!
    if (a === '--repeticiones') {
      repeticiones = Number(ARGS[i + 1] ?? 1)
      i++
      continue
    }
    if (/^\d+$/.test(a)) ids.push(Number(a))
  }
  await medirRecorridos(ids, Number.isFinite(repeticiones) && repeticiones >= 1 ? repeticiones : 1)
  process.exit(0)
}

// --- 1. arranque en frío: spawn → respuesta a initialize -------------------

function arranque(peticionExtra: object | null): Promise<{ init: number; extra: number }> {
  return new Promise((resolve) => {
    const t0 = performance.now()
    const p = spawn('node', [`${RAIZ}/server/index.js`], { stdio: ['pipe', 'pipe', 'ignore'] })
    let buf = ''
    let tInit = 0
    p.stdout.on('data', (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const linea = buf.slice(0, i)
        buf = buf.slice(i + 1)
        if (!linea.trim()) continue
        const m = JSON.parse(linea) as { id?: number }
        if (m.id === 1) {
          tInit = performance.now() - t0
          p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
          if (!peticionExtra) {
            p.kill()
            return resolve({ init: tInit, extra: 0 })
          }
          p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, ...peticionExtra }) + '\n')
        }
        if (m.id === 2) {
          const extra = performance.now() - t0 - tInit
          p.kill()
          return resolve({ init: tInit, extra })
        }
      }
    })
    p.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'bench', version: '1' } },
      }) + '\n',
    )
  })
}

// --- 2. funciones puras sobre un documento grande -------------------------

async function puras() {
  const rutaParse = (m: string) => `file:///${RAIZ}/src/nucleo/parse/${m}.ts`
  const P = {
    ...((await import(rutaParse('texto'))) as typeof import('../src/nucleo/parse/texto.ts')),
    ...((await import(rutaParse('fragmentos'))) as typeof import('../src/nucleo/parse/fragmentos.ts')),
    ...((await import(rutaParse('articulos'))) as typeof import('../src/nucleo/parse/articulos.ts')),
    ...((await import(rutaParse('vigencia'))) as typeof import('../src/nucleo/parse/vigencia.ts')),
  }
  // Un documento del tamaño del Decreto 1083 (925k) para medir el caso peor real.
  const base = readFileSync(`${RAIZ}/src/index.ts`, 'utf8')
  const texto = base.repeat(Math.ceil(925_000 / base.length)).slice(0, 925_000)

  const medir = (nombre: string, fn: () => unknown) => {
    const t: number[] = []
    for (let i = 0; i < N; i++) {
      const t0 = performance.now()
      fn()
      t.push(performance.now() - t0)
    }
    return { nombre, ms: mediana(t) }
  }

  return [
    medir('sinTildes(925k)', () => P.sinTildes(texto)),
    medir('fragmentos(925k, "norma")', () => P.fragmentos(texto, 'norma', 400, 10, 8000)),
    medir('indiceArticulos(925k)', () => P.indiceArticulos(texto)),
    medir('trocear(925k)', () => P.trocear(texto, 0, 8000)),
    medir('advertenciasVigencia(925k)', () => P.advertenciasVigencia(texto)),
  ]
}

// --- salida ----------------------------------------------------------------

// El lanzador `index.js` y `servidor.js` son lo que se lee al arrancar; el resto de `server/` (unpdf) se carga solo al leer un PDF.
const enServer = readdirSync(`${RAIZ}/server`).map((f) => statSync(`${RAIZ}/server/${f}`).size)
console.log(
  'bundle al arrancar (index.js + servidor.js):',
  ((statSync(`${RAIZ}/server/index.js`).size + statSync(`${RAIZ}/server/servidor.js`).size) / 1024).toFixed(0),
  'KB · server/ entero:',
  (enServer.reduce((a, b) => a + b, 0) / 1024).toFixed(0),
  'KB',
)

const fríos: number[] = []
for (let i = 0; i < N; i++) fríos.push((await arranque(null)).init)
console.log(`\narranque → initialize        mediana ${ms(mediana(fríos))}`)

const conLista: number[] = []
for (let i = 0; i < N; i++) conLista.push((await arranque({ method: 'tools/list' })).extra)
console.log(`tools/list                  mediana ${ms(mediana(conLista))}`)

console.log('\nfunciones puras sobre 925.000 caracteres:')
for (const r of await puras()) console.log(`  ${r.nombre.padEnd(30)} ${ms(r.ms)}`)

// --- 3. herramientas, de extremo a extremo --------------------------------

/** Consulta representativa por herramienta registrada en `src/index.ts`. */
const CONSULTAS: Record<string, Record<string, unknown>> = {
  resolver_cita: { cita: 'Ley 909 de 2004' },
  buscar_normas: { tipo_documento: 'Ley', numero: 909, anio: 2004 },
  buscar_jurisprudencia: { termino: 'prima de servicios', limite: 5 },
  buscar_normativa_tributaria: { texto: 'retención' },
  buscar_jurisprudencia_suprema: { texto: 'despido sin justa causa', sala: 'Laboral', limite: 3 },
  buscar_jurisprudencia_consejo_estado: { texto: 'nulidad electoral', limite: 3 },
  buscar_en_suin: { texto: 'Buenaventura', limite: 3 },
  buscar_normativa_anh: { texto: 'regalías' },
  buscar_normativa_upme: { texto: 'transmisión' },
  buscar_resoluciones_creg: { anio: '2024' },
  listar_normativa_ambiental_anla: { seccion: 'leyes', texto: 'licencia' },
  buscar_normativa_sectorial: { entidad: 'supertransporte', limite: 3 },
  obtener_documento: { fuente: 'gestor', id: '31431', articulo: '6' },
}

/**
 * Arranca el server compilado y hace una llamada `tools/call`, devolviendo la
 * latencia y el resumen de red que el propio server escribió en su stderr
 * (el contador de `http.ts` vive en el proceso del server, no en este script).
 */
function llamadaTool(
  nombre: string,
  args: Record<string, unknown>,
): Promise<{ ms: number; peticiones: number; bytes: number }> {
  return new Promise((resolve) => {
    const p = spawn('node', [`${RAIZ}/server/index.js`], { stdio: ['pipe', 'pipe', 'pipe'] })
    let buf = ''
    let errBuf = ''
    const t0 = performance.now()
    p.stdout.on('data', (d) => {
      buf += d.toString('utf8')
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const linea = buf.slice(0, i)
        buf = buf.slice(i + 1)
        if (!linea.trim()) continue
        const m = JSON.parse(linea) as { id?: number }
        if (m.id === 1) {
          p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
          p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: nombre, arguments: args } })}\n`)
        }
        if (m.id === 2) {
          const ms = performance.now() - t0
          // El stderr del server lleva la línea de la herramienta con peticiones/bytes.
          const lineaErr = errBuf
            .split('\n')
            .filter(Boolean)
            .map((l) => {
              try {
                return JSON.parse(l) as { herramienta?: string; peticiones?: number; bytes?: number }
              } catch {
                return {}
              }
            })
            .find((x) => x.herramienta === nombre)
          p.kill()
          resolve({
            ms,
            peticiones: lineaErr?.peticiones ?? 0,
            bytes: lineaErr?.bytes ?? 0,
          })
        }
      }
    })
    p.stderr.on('data', (d: Buffer) => {
      errBuf += d.toString('utf8')
    })
    p.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'medir', version: '1' } },
      })}\n`,
    )
  })
}

const filaTool = async (nombre: string, args: Record<string, unknown>) => {
  const tiempos: number[] = []
  let peticiones = 0
  let bytes = 0
  for (let i = 0; i < N; i++) {
    const r = await llamadaTool(nombre, args)
    tiempos.push(r.ms)
    peticiones += r.peticiones
    bytes += r.bytes
  }
  const s = [...tiempos].sort((a, b) => a - b)
  const p95 = s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] ?? 0
  return { p50: mediana(tiempos), p95, peticiones, bytes }
}

/**
 * Misma consulta, un proceso nuevo por llamada: la primera baja el documento y
 * las siguientes deberían servirlo de la copia en disco. La tabla de abajo las
 * mezcla (con la caché por defecto, de la segunda en adelante ya es tibia), así
 * que esta fila separa los dos casos. Antes de este cambio el espejo en disco
 * solo se activaba con `CACHE_DIR`, de modo que cada reinicio del cliente
 * repetía la primera fila; para que la comparación sea honesta, la primera
 * llamada tiene que correr con el directorio del sistema vacío.
 */
async function medirCopiaDeDisco(): Promise<void> {
  const nombre = 'obtener_documento'
  const args = CONSULTAS[nombre]!
  const primera = await llamadaTool(nombre, args)
  const siguientes: { ms: number; peticiones: number; bytes: number }[] = []
  for (let i = 0; i < N; i++) siguientes.push(await llamadaTool(nombre, args))

  console.log(`\ncaché en disco (${nombre} ${JSON.stringify(args)}, un proceso nuevo por llamada):`)
  console.log('  llamada                  p50   peticiones   bytes')
  console.log(
    `  1.ª (sin copia)    ${ms(primera.ms).padStart(8)}  ${String(primera.peticiones).padStart(10)}  ${(primera.bytes / 1024).toFixed(0).padStart(6)} KB`,
  )
  console.log(
    `  2.ª y siguientes   ${ms(mediana(siguientes.map((r) => r.ms))).padStart(8)}  ` +
      `${String(mediana(siguientes.map((r) => r.peticiones))).padStart(10)}  ` +
      `${(mediana(siguientes.map((r) => r.bytes)) / 1024).toFixed(0).padStart(6)} KB`,
  )
}

const seleccion = Object.entries(CONSULTAS).filter(([nombre]) => !TOOLS || TOOLS.includes(nombre))
if (TOOLS) {
  const desconocidas = TOOLS.filter((n) => !(n in CONSULTAS))
  if (desconocidas.length) {
    process.stderr.write(`--tools: no conozco ${desconocidas.join(', ')}. Están: ${Object.keys(CONSULTAS).join(', ')}\n`)
    process.exit(1)
  }
}

// La fila de la copia en disco va siempre: es la que mide el efecto del
// directorio por defecto, y las llamadas tibias no gastan red.
await medirCopiaDeDisco()

console.log('\nherramientas (e2e, un proceso nuevo por llamada, consulta representativa):')
console.log('  tool                          p50       p95   peticiones  bytes')
for (const [nombre, args] of seleccion) {
  const r = await filaTool(nombre, args)
  console.log(
    `  ${nombre.padEnd(28)} ${ms(r.p50).padStart(8)}  ${ms(r.p95).padStart(8)}  ${String(r.peticiones).padStart(6)}  ${(r.bytes / 1024).toFixed(0).padStart(6)} KB`,
  )
}
