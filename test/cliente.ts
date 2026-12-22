import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const SERVIDOR = fileURLToPath(new URL('../server/index.js', import.meta.url))

type Bloque = { type?: string; text?: string; data?: string; mimeType?: string }
type HerramientaLista = { readonly name: string; readonly description?: string }
type PromptLista = { readonly name: string; readonly description?: string }
export type Respuesta = {
  result?: {
    content?: Bloque[]
    isError?: boolean
    instructions?: string
    tools?: ReadonlyArray<HerramientaLista>
    prompts?: ReadonlyArray<PromptLista>
  }
  error?: unknown
  id?: number
}

/**
 * Una imagen de la respuesta se compara por lo que se puede afirmar de ella sin
 * guardarla: el tipo, los bytes y su sha256. Los PNG del lector son deterministas
 * (medido el 2026-12-04: el mismo PDF da el mismo sha256), así que una diferencia
 * de píxeles rompe la prueba.
 */
export function serializarImagen(bloque: Bloque): string {
  const datos = Buffer.from(bloque.data ?? '', 'base64')
  const sha = createHash('sha256').update(datos).digest('hex')
  return `[imagen ${bloque.mimeType ?? '?'} ${datos.length} B sha256:${sha}]`
}

/** Cliente JSON-RPC por stdio contra el bundle real: lo mismo que ve Claude Desktop. */
export class Cliente {
  private readonly proc: ChildProcessWithoutNullStreams
  private readonly esperaMs: number
  private buffer = ''
  private siguiente = 1
  private readonly pendientes = new Map<number, (r: Respuesta) => void>()

  constructor(entorno: Record<string, string>, esperaMs = 180_000, servidor = SERVIDOR) {
    this.esperaMs = esperaMs
    this.proc = spawn(process.execPath, [servidor], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...entorno } })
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
      const reloj = setTimeout(() => fallo(new Error(`sin respuesta a ${method} tras ${this.esperaMs} ms`)), this.esperaMs)
      this.pendientes.set(id, (r) => {
        clearTimeout(reloj)
        ok(r)
      })
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
  }

  notificar(method: string, params?: unknown): void {
    this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) })}\n`)
  }

  async iniciar(): Promise<Respuesta> {
    return this.peticion('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'pruebas', version: '1' } })
  }

  /** El texto crudo de la respuesta, con la marca de error si la herramienta falló. */
  async herramienta(name: string, args: Record<string, unknown>): Promise<string> {
    const r = await this.peticion('tools/call', { name, arguments: args })
    if (r.error) return `ERROR JSON-RPC ${JSON.stringify(r.error)}`
    const texto = r.result?.content?.map((c) => (c.type === 'image' ? serializarImagen(c) : (c.text ?? ''))).join('\n') ?? ''
    return r.result?.isError ? `isError\n${texto}` : texto
  }

  cerrar(): void {
    this.proc.kill('SIGKILL')
  }
}

/** Lo único variable entre corridas idénticas: el día de la consulta. */
export const sinFecha = (texto: string): string => texto.replace(/Consulta del \d{4}-\d{2}-\d{2}/g, 'Consulta del AAAA-MM-DD')
