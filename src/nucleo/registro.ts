/** Una línea JSON a stderr: stdout es del protocolo. */
export const registrar = (campos: Record<string, unknown>): void => void process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), ...campos })}\n`)

export const mensajeDe = (e: unknown): string => (e instanceof Error ? e.message : String(e))
