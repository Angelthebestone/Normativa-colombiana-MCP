/** Mide el tamaño de la superficie pública del servidor (`server/index.js`) en caracteres. */
import { Cliente } from '../test/cliente.ts'

const LIMITE_TOOLS_LIST = 20_000
const MAXIMO_HERRAMIENTAS = 7
const LIMITE_DESCRIPCION = 600
const LIMITE_INSTRUCTIONS = 2_000
const ESPERA_MS = 30_000

type Medidas = {
  readonly instructions: number
  readonly toolsList: number
  readonly descripcionMaxima: number
  readonly porHerramienta: ReadonlyArray<{ readonly nombre: string; readonly total: number; readonly descripcion: number }>
  readonly promptsList: number
}

async function medirServidor(): Promise<Medidas> {
  const cliente = new Cliente({ CACHE_DIR: 'off', FUENTES: '' }, ESPERA_MS)
  try {
    const init = await cliente.iniciar()
    if (init.error) throw new Error(`error en initialize: ${JSON.stringify(init.error)}`)
    cliente.notificar('notifications/initialized')

    const toolsRes = await cliente.peticion('tools/list', {})
    if (toolsRes.error) throw new Error(`error en tools/list: ${JSON.stringify(toolsRes.error)}`)
    const promptsRes = await cliente.peticion('prompts/list', {})
    if (promptsRes.error) throw new Error(`error en prompts/list: ${JSON.stringify(promptsRes.error)}`)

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
    cliente.cerrar()
  }
}

const m = await medirServidor()
process.stdout.write(
  `herramientas: ${m.porHerramienta.length} | tools/list: ${m.toolsList} | descripción máx: ${m.descripcionMaxima} | instructions: ${m.instructions} | prompts/list: ${m.promptsList}\n`,
)
for (const h of m.porHerramienta) {
  process.stdout.write(`  ${h.nombre}: total ${h.total}, descripción ${h.descripcion}\n`)
}

const fallos: string[] = []
if (m.toolsList > LIMITE_TOOLS_LIST) {
  fallos.push(`tools/list supera el límite de ${LIMITE_TOOLS_LIST} caracteres (medido: ${m.toolsList})`)
}
if (m.porHerramienta.length > MAXIMO_HERRAMIENTAS) {
  fallos.push(`hay ${m.porHerramienta.length} herramientas registradas; el máximo es ${MAXIMO_HERRAMIENTAS}`)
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
