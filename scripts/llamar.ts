/**
 * Conductor del bundle real (`server/index.js`) por JSON-RPC, como un cliente MCP. Las llamadas corren en
 * orden en un solo proceso. Variables de entorno del servidor con `--env CLAVE=valor` (repetible).
 *
 *   node scripts/llamar.ts tools/list
 *   node scripts/llamar.ts --env DOMINIOS=-contratacion initialize tools/list resources/list
 *   node scripts/llamar.ts contratacion '{"entidad":"890.201.222-0","limite":3}'
 *   node scripts/llamar.ts resources/read '{"uri":"guia://contratacion"}'
 */
import { Cliente, type Respuesta } from '../test/cliente.ts'

const METODOS = new Set(['initialize', 'tools/list', 'resources/list', 'resources/read', 'prompts/list'])

type Llamada = { readonly que: string; readonly args: Record<string, unknown> }

function leerArgumentos(argv: ReadonlyArray<string>): { entorno: Record<string, string>; llamadas: Llamada[] } {
  const entorno: Record<string, string> = { CACHE_DIR: 'off' }
  const llamadas: Llamada[] = []
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i] ?? ''
    if (a === '--env') {
      const [clave = '', ...valor] = (argv[++i] ?? '').split('=')
      entorno[clave] = valor.join('=')
      continue
    }
    const siguiente = argv[i + 1]
    const conArgs = siguiente?.trim().startsWith('{') ?? false
    llamadas.push({ que: a, args: conArgs ? (JSON.parse(siguiente ?? '{}') as Record<string, unknown>) : {} })
    if (conArgs) i += 1
  }
  return { entorno, llamadas }
}

function resumen(que: string, r: Respuesta): string {
  if (r.error) return `ERROR JSON-RPC ${JSON.stringify(r.error)}`
  if (que === 'initialize') return r.result?.instructions ?? ''
  if (que === 'tools/list') return (r.result?.tools ?? []).map((t) => `- ${t.name} (descripción ${t.description?.length ?? 0} car.)`).join('\n')
  return JSON.stringify(r.result, null, 1)
}

const { entorno, llamadas } = leerArgumentos(process.argv.slice(2))
if (!llamadas.length) {
  process.stdout.write('Uso: node scripts/llamar.ts [--env CLAVE=valor] <método|herramienta> [json] ...\n')
  process.exit(0)
}
const cliente = new Cliente(entorno, 120_000)
try {
  const init = await cliente.iniciar()
  cliente.notificar('notifications/initialized')
  for (const { que, args } of llamadas) {
    process.stdout.write(`\n===== ${que} ${Object.keys(args).length ? JSON.stringify(args) : ''}\n`)
    if (que === 'initialize') process.stdout.write(`${resumen(que, init)}\n`)
    else if (METODOS.has(que)) process.stdout.write(`${resumen(que, await cliente.peticion(que, args))}\n`)
    else process.stdout.write(`${await cliente.herramienta(que, args)}\n`)
  }
} finally {
  cliente.cerrar()
}
