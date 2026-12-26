import { readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Los `.ts` bajo una carpeta, con `/` también en Windows. */
export const ficherosTs = (raiz: string): string[] =>
  (readdirSync(raiz, { recursive: true }) as string[])
    .map((f) => join(raiz, f).replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.ts'))
