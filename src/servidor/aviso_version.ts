import { pedir, VERSION } from '../nucleo/http/index.ts'
import { mensajeDe, registrar } from '../nucleo/registro.ts'

const REGISTRO = 'https://registry.npmjs.org/normativa-colombia-mcp/latest'
const RELEASES = 'https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases/latest'
const PLAZO_MS = 3000

let pendiente = ''

function esPosterior(nueva: string, actual: string): boolean {
  const [a, b] = [nueva, actual].map((v) => v.split('.').map((n) => Number(n) || 0))
  const i = [0, 1, 2].find((k) => (a?.[k] ?? 0) !== (b?.[k] ?? 0))
  return i !== undefined && (a?.[i] ?? 0) > (b?.[i] ?? 0)
}

/** Pregunta a npm si hay una versión posterior; sin respuesta no se avisa de nada. */
export async function buscarVersionNueva(): Promise<void> {
  if (VERSION === 'dev') return
  try {
    const r = await pedir(REGISTRO, { plazo: PLAZO_MS, accept: 'application/json' })
    const { version = '' } = r.status === 200 ? (JSON.parse(r.cuerpo) as { version?: string }) : {}
    if (!esPosterior(version, VERSION)) return
    pendiente = `\n\nHay una versión nueva de esta extensión: ${VERSION} → ${version}. Con npx, reinicia el cliente (si no se actualiza, usa el argumento normativa-colombia-mcp@latest); con el .mcpb, descarga el nuevo de ${RELEASES}. Este aviso no se repite.`
  } catch (e) {
    registrar({ aviso: 'no se pudo consultar la última versión en npm', error: mensajeDe(e) })
  }
}

/** El aviso de versión nueva, una sola vez por proceso. */
export function tomarAvisoVersion(): string {
  const aviso = pendiente
  pendiente = ''
  return aviso
}
