/** Mide el tamaño de la superficie pública del servidor (`server/index.js`) en caracteres. */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SERVIDOR = fileURLToPath(new URL('../server/index.js', import.meta.url))
const ESPERA_MS = 30_000
const LIMITE_TOOLS_LIST = 14_000
const LIMITE_DESCRIPCION = 600
const LIMITE_INSTRUCTIONS = 2_000

type Herramienta = { readonly name: string; readonly description?: string }
type Prompt = { readonly name: string; readonly description?: string }
type RespuestaJsonRpc = {
  readonly id?: number
  readonly result?: {
    readonly instructions?: string
    readonly tools?: ReadonlyArray<Herramienta>
    readonly prompts?: ReadonlyArray<Prompt>
  }
  readonly error?: unknown
}

type Medidas = {
  readonly instructions: number
  readonly toolsList: number
  readonly descripcionMaxima: number
  readonly porHerramienta: ReadonlyArray<{ readonly nombre: string; readonly total: number; readonly descripcion: number }>
  readonly promptsList: number
}

async function medirServidor(): Promise<Medidas> {
  const env: NodeJS.ProcessEnv = { ...process.env, CACHE_DIR: 'off' }
  delete env['FUENTES']

  const proc = spawn(process.execPath, [SERVIDOR], { stdio: ['pipe', 'pipe', 'pipe'], env })
  let buffer = ''
  const pendientes = new Map<number, (r: RespuestaJsonRpc) => void>()
  let siguiente = 1

  const pedir = (method: string, params: Record<string, unknown> = {}): Promise<RespuestaJsonRpc> => {
    const id = siguiente++
    return new Promise((resolve, reject) => {
      const reloj = setTimeout(() => reject(new Error(`sin respuesta a ${method} tras ${ESPERA_MS} ms`)), ESPERA_MS)
      pendientes.set(id, (r) => {
        clearTimeout(reloj)
        if (r.error) reject(new Error(`error en ${method}: ${JSON.stringify(r.error)}`))
        else resolve(r)
      })
      proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
  }

  proc.stderr.resume()
  proc.stdout.on('data', (d: Buffer) => {
    buffer += d.toString('utf8')
    for (let corte = buffer.indexOf('\n'); corte !== -1; corte = buffer.indexOf('\n')) {
      const linea = buffer.slice(0, corte).trim()
      buffer = buffer.slice(corte + 1)
      if (!linea) continue
      const msg = JSON.parse(linea) as RespuestaJsonRpc
      if (msg.id === undefined) continue
      pendientes.get(msg.id)?.(msg)
      pendientes.delete(msg.id)
    }
  })

  try {
    const init = await pedir('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'contexto', version: '1' },
    })
    proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)

    const toolsRes = await pedir('tools/list')
    const promptsRes = await pedir('prompts/list')

    const tools = toolsRes.result?.tools ?? []
    const instructions = init.result?.instructions ?? ''

    const porHerramienta = tools.map((t) => ({
      nombre: t.name,
      total: JSON.stringify(t).length,
      descripcion: (t.description ?? '').length,
    }))

    return {
      instructions: instructions.length,
      toolsList: JSON.stringify(tools).length,
      descripcionMaxima: Math.max(0, ...porHerramienta.map((h) => h.descripcion)),
      porHerramienta,
      promptsList: JSON.stringify(promptsRes.result ?? {}).length,
    }
  } finally {
    proc.kill('SIGKILL')
  }
}

const m = await medirServidor()
process.stdout.write(
  `tools/list: ${m.toolsList} | descripción máx: ${m.descripcionMaxima} | instructions: ${m.instructions} | prompts/list: ${m.promptsList}\n`,
)
for (const h of m.porHerramienta) {
  process.stdout.write(`  ${h.nombre}: total ${h.total}, descripción ${h.descripcion}\n`)
}

const fallos: string[] = []
if (m.toolsList > LIMITE_TOOLS_LIST) {
  fallos.push(`tools/list supera el límite de ${LIMITE_TOOLS_LIST} caracteres (medido: ${m.toolsList})`)
}
for (const h of m.porHerramienta) {
  if (h.descripcion > LIMITE_DESCRIPCION) {
    fallos.push(`la descripción de "${h.nombre}" supera el límite de ${LIMITE_DESCRIPCION} caracteres (medido: ${h.descripcion})`)
  }
}
if (m.instructions > LIMITE_INSTRUCTIONS) {
  fallos.push(`instructions supera el límite de ${LIMITE_INSTRUCTIONS} caracteres (medido: ${m.instructions})`)
}
if (fallos.length) {
  for (const f of fallos) process.stderr.write(`ERROR presupuesto de contexto: ${f}\n`)
  process.exitCode = 1
}
