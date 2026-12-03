import { VERSION, pedir } from './http.ts'

const REGISTRO = 'https://registry.npmjs.org/normativa-colombia-mcp/latest'
const ESPERA_REGISTRO_MS = 3000
const RELEASES = 'https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases/latest'

const trozos = (v: string): number[] => v.split('.').map((n) => Number(n) || 0)

function esVersionNueva(actual: string, nueva: string): boolean {
  const a = trozos(actual)
  const b = trozos(nueva)
  for (let i = 0; i < 3; i++) {
    const diferencia = (b[i] ?? 0) - (a[i] ?? 0)
    if (diferencia !== 0) return diferencia > 0
  }
  return false
}

async function consultarRegistro(): Promise<string | null> {
  try {
    const r = await pedir(REGISTRO, ESPERA_REGISTRO_MS, 'application/json')
    if (r.status !== 200) return null
    return (JSON.parse(r.cuerpo) as { version?: string }).version ?? null
  } catch {
    return null // el registro es un lujo, no un requisito
  }
}

function textoAviso(actual: string, nueva: string): string {
  return (
    `\n\nHay una versión nueva de esta extensión: ${actual} → ${nueva}. ` +
    `Con npx, reinicia el cliente (si no se actualiza, usa el argumento normativa-colombia-mcp@latest); ` +
    `con el .mcpb, descarga el nuevo de ${RELEASES}. Este aviso no se repite.`
  )
}

interface AvisoVersion {
  iniciar(): void
  /** '' a partir de la segunda llamada. */
  tomar(): string
}

function crearAvisoVersion(versionActual: string): AvisoVersion {
  let iniciada = false
  let disponible: string | null = null
  return {
    iniciar() {
      if (iniciada || versionActual === 'dev') return // sin empaquetar no hay versión que comparar
      iniciada = true
      void consultarRegistro().then((ultima) => {
        if (ultima && esVersionNueva(versionActual, ultima)) disponible = ultima
      })
    },
    tomar() {
      if (!disponible) return ''
      const nueva = disponible
      disponible = null
      return textoAviso(versionActual, nueva)
    },
  }
}

const delProceso = crearAvisoVersion(VERSION)

export const iniciarAvisoVersion = delProceso.iniciar
export const avisoVersion = delProceso.tomar
