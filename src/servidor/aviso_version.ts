import { pedir, VERSION } from '../nucleo/http/index.ts'
import { mensajeDe, registrar } from '../nucleo/registro.ts'
import { descargarVersion } from './actualizacion.ts'
import { esPosterior, seActualizaSola } from './versiones.ts'

const REGISTRO = 'https://registry.npmjs.org/normativa-colombia-mcp/latest'
const RELEASES = 'https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases/latest'
const PLAZO_MS = 3000

let pendiente = ''

type Publicada = { readonly version?: string; readonly dist?: { readonly integrity?: string } }

const manual = (version: string): string =>
  `Hay una versión nueva de esta extensión: ${VERSION} → ${version}. Con npx, reinicia el cliente (si no se actualiza, usa el argumento normativa-colombia-mcp@latest); con el .mcpb, descarga el nuevo de ${RELEASES}.`

async function descargada(version: string, integridad: string): Promise<boolean> {
  if (!seActualizaSola()) return false
  try {
    return await descargarVersion(version, integridad, VERSION)
  } catch (e) {
    registrar({ aviso: 'no se pudo descargar la versión nueva', version, error: mensajeDe(e) })
    return false
  }
}

/** Pregunta a npm si hay una versión posterior y, si la instalación lo permite, la descarga para el próximo inicio. */
export async function buscarVersionNueva(): Promise<void> {
  if (VERSION === 'dev') return
  try {
    const r = await pedir(REGISTRO, { plazo: PLAZO_MS, accept: 'application/json' })
    const { version = '', dist }: Publicada = r.status === 200 ? (JSON.parse(r.cuerpo) as Publicada) : {}
    if (!esPosterior(version, VERSION)) return
    const texto = (await descargada(version, dist?.integrity ?? '')) ? `La versión ${version} de esta extensión ya está descargada y se usará al reiniciar el cliente (ahora: ${VERSION}).` : manual(version)
    pendiente = `\n\n${texto} Este aviso no se repite.`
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
