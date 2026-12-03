/**
 * Inspector de salidas de las herramientas MCP: arranca el servidor compilado y
 * le habla por stdio (JSON-RPC, igual que un cliente real), dispara cada
 * herramienta con casos de ejemplo y vuelca el texto que devuelve. Sirve para
 * COMPROBAR A OJO los outputs sin pasar por node --test.
 *
 * Uso:
 *   node scripts/probar-tools.ts [filtro]        # filtro por nombre (subcadena)
 *   SIN_RED=1 node scripts/probar-tools.ts       # salta las que tocan portales
 *   node scripts/probar-tools.ts leer_norma      # solo las que contengan eso
 *
 * Prerequisito: npm run build (el servidor vive en server/index.js).
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SERVIDOR = fileURLToPath(new URL('../server/index.js', import.meta.url))
const SIN_RED = process.env['SIN_RED'] === '1'
const filtro = process.argv[2]?.toLowerCase() ?? ''

type Tool = { name: string; description: string; inputSchema: { properties?: Record<string, unknown>; required?: string[] } }

/** Un caso = la herramienta y los argumentos con que se prueba. */
const REF_CREG = 'creg:docs/resolucion_creg_0174_2021.htm'
const CASOS: { tool: string; args: Record<string, unknown>; red: boolean; nota?: string }[] = [
  { tool: 'buscar_normas', args: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg' }, red: true },
  { tool: 'leer_norma', args: { cita: 'Resolución CREG 174 de 2021', limite_caracteres: 1500 }, red: true },
  { tool: 'leer_norma', args: { ref: REF_CREG, buscar: 'excedentes', limite_caracteres: 1500 }, red: true, nota: 'sin peticiones nuevas' },
  { tool: 'leer_norma', args: { tipo: 'ley', numero: '909', anio: '2004', articulo: '5' }, red: true },
  { tool: 'leer_norma', args: { cita: 'art. 191 del Código de Comercio' }, red: true },
  { tool: 'buscar_normas', args: { palabras: 'teletrabajo' }, red: true },
  { tool: 'leer_norma', args: { tipo: 'decreto', numero: '1625', anio: '2016', institucion: 'dian', limite_caracteres: 1500 }, red: true },
  { tool: 'leer_norma', args: { cita: 'art. 946 del Código Civil' }, red: true, nota: 'Secretaría del Senado' },
  { tool: 'leer_norma', args: { cita: 'C-337/11' }, red: false, nota: 'una sentencia no es una norma' },
  { tool: 'buscar_normas', args: { tipo: 'ley', institucion: 'creg' }, red: false, nota: 'sin numero ni palabras: error' },
]

// --- cliente JSON-RPC mínimo ---------------------------------------------

class Cliente {
  private proc = spawn(process.execPath, [SERVIDOR], { stdio: ['pipe', 'pipe', 'pipe'] })
  private buffer = ''
  private siguiente = 1
  private pendientes = new Map<number, (v: any) => void>()

  constructor() {
    // El log JSON del servidor: cuántas peticiones llevaba al terminar cada llamada.
    this.proc.stderr.on('data', (d: Buffer) => process.stdout.write(`
[stderr] ${d.toString('utf8').trim()}
`))
    this.proc.stdout.on('data', (d: Buffer) => {
      this.buffer += d.toString('utf8')
      let corte: number
      while ((corte = this.buffer.indexOf('\n')) !== -1) {
        const linea = this.buffer.slice(0, corte).trim()
        this.buffer = this.buffer.slice(corte + 1)
        if (!linea) continue
        const msg = JSON.parse(linea) as { id?: number }
        const p = this.pendientes.get(msg.id ?? -1)
        if (p) {
          this.pendientes.delete(msg.id!)
          p(msg)
        }
      }
    })
  }

  peticion(method: string, params?: unknown): Promise<any> {
    const id = this.siguiente++
    return new Promise((ok) => {
      this.pendientes.set(id, ok)
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
      setTimeout(() => {
        if (this.pendientes.delete(id)) ok({ timeout: true })
      }, 120_000)
    })
  }

  /** Devuelve el `result` de la respuesta, o el mensaje entero si fue un error/timeout. */
  async resultado(method: string, params?: unknown): Promise<any> {
    const msg = await this.peticion(method, params)
    return msg?.result ?? msg
  }

  cerrar() {
    this.proc.kill()
  }
}

// --- ejecución -----------------------------------------------------------

const c = new Cliente()
await c.resultado('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'inspector', version: '1' } })
await c.resultado('notifications/initialized')

const { tools } = (await c.resultado('tools/list')) as { tools: Tool[] }
const disponibles = tools.map((t) => t.name)

let corridos = 0
let omitidos = 0

for (const caso of CASOS) {
  if (!disponibles.includes(caso.tool)) {
    console.log(`\n### ${caso.tool} — NO EXISTE en el servidor`)
    continue
  }
  if (filtro && !caso.tool.toLowerCase().includes(filtro)) continue
  if (SIN_RED && caso.red) {
    omitidos++
    console.log(`\n### ${caso.tool} ${JSON.stringify(caso.args)} — [omitida, requiere red]${caso.nota ? ` (${caso.nota})` : ''}`)
    continue
  }
  corridos++
  const t0 = performance.now()
  const r = await c.peticion('tools/call', { name: caso.tool, arguments: caso.args })
  const ms = Math.round(performance.now() - t0)
  // tools/call responde { result: { content: [{ type:'text', text }], isError? } }
  const res = r?.result ?? r
  const texto = res?.content?.[0]?.text ?? `(sin content: ${JSON.stringify(r).slice(0, 200)})`
  const esError = res?.isError === true
  console.log(
    `\n### ${caso.tool} ${JSON.stringify(caso.args)} — ${ms} ms${esError ? ' [isError]' : ''}${caso.nota ? ` (${caso.nota})` : ''}\n${texto}`,
  )
}

c.cerrar()
console.log(`\n---\n${corridos} herramienta(s) ejecutadas, ${omitidos} omitida(s) por SIN_RED${filtro ? `, filtro "${filtro}"` : ''}`)
// El proceso hijo queda con stdout abierto; salir explícito evita colgar el script.
process.exit(0)
