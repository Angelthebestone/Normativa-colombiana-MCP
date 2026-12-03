import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SERVIDOR = fileURLToPath(new URL('../server/index.js', import.meta.url))

type Respuesta = { result?: { content?: Array<{ text?: string }>; isError?: boolean }; error?: unknown; id?: number }

/** Cliente JSON-RPC por stdio contra el bundle real: lo mismo que ve Claude Desktop. */
export class Cliente {
  private readonly proc: ChildProcessWithoutNullStreams
  private buffer = ''
  private siguiente = 1
  private readonly pendientes = new Map<number, (r: Respuesta) => void>()

  constructor(entorno: Record<string, string>) {
    this.proc = spawn(process.execPath, [SERVIDOR], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...entorno } })
    this.proc.unref()
    this.proc.stderr.resume()
    this.proc.stdout.on('data', (d: Buffer) => {
      this.buffer += d.toString('utf8')
      for (let corte = this.buffer.indexOf('\n'); corte !== -1; corte = this.buffer.indexOf('\n')) {
        const linea = this.buffer.slice(0, corte).trim()
        this.buffer = this.buffer.slice(corte + 1)
        if (!linea) continue
        const msg = JSON.parse(linea) as Respuesta
        if (msg.id === undefined) continue
        this.pendientes.get(msg.id)?.(msg)
        this.pendientes.delete(msg.id)
      }
    })
  }

  peticion(method: string, params: unknown): Promise<Respuesta> {
    const id = this.siguiente++
    return new Promise((ok, fallo) => {
      const reloj = setTimeout(() => fallo(new Error(`sin respuesta a ${method} tras 180 s`)), 180_000)
      this.pendientes.set(id, (r) => {
        clearTimeout(reloj)
        ok(r)
      })
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
  }

  async iniciar(): Promise<void> {
    await this.peticion('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'pruebas', version: '1' } })
  }

  /** El texto crudo de la respuesta, con la marca de error si la herramienta falló. */
  async herramienta(name: string, args: Record<string, unknown>): Promise<string> {
    const r = await this.peticion('tools/call', { name, arguments: args })
    if (r.error) return `ERROR JSON-RPC ${JSON.stringify(r.error)}`
    const texto = r.result?.content?.map((c) => c.text ?? '').join('\n') ?? ''
    return r.result?.isError ? `isError\n${texto}` : texto
  }

  cerrar(): void {
    this.proc.kill('SIGKILL')
  }
}

/** Lo único variable entre corridas idénticas: el día de la consulta. */
export const sinFecha = (texto: string): string => texto.replace(/Consulta del \d{4}-\d{2}-\d{2}/g, 'Consulta del AAAA-MM-DD')
