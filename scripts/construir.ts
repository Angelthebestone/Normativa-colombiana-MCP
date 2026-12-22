/** Empaqueta el bundle y un lanzador que activa la caché de compilación antes de cargarlo. */
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build, type Plugin } from 'esbuild'

// La versión se inyecta desde package.json: escrita a mano en el User-Agent se quedaba atrás.
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string
}

// El manifiesto del .mcpb llevaba su versión a mano y se desincronizaba: se sincroniza aquí, por donde pasan todos los empaquetados.
const RUTA_MANIFIESTO = new URL('../manifest.json', import.meta.url)
const manifiesto = JSON.parse(readFileSync(RUTA_MANIFIESTO, 'utf8')) as { version: string }
if (manifiesto.version !== version) {
  const bruto = readFileSync(RUTA_MANIFIESTO, 'utf8')
  writeFileSync(RUTA_MANIFIESTO, bruto.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`))
  console.log(`manifest.json: ${manifiesto.version} → ${version}`)
}

// El bundle es ESM pero algunas dependencias resuelven cosas con require().
const BANNER = "import{createRequire as crearRequire}from'module';const require=crearRequire(import.meta.url);"

// El SDK carga Ajv para validar respuestas de `elicitation`, que este servidor no pide: sin él, 130 KB menos y un arranque más corto (medido el 2026-12-21).
const SIN_AJV: Plugin = {
  name: 'sin-ajv',
  setup(b) {
    const contents = "export class AjvJsonSchemaValidator { getValidator() { throw new Error('Este servidor no valida JSON Schema con Ajv.') } }"
    b.onLoad({ filter: /validation[\\/]ajv-provider\.js$/ }, () => ({ contents }))
  },
}

// Los esquemas de herramientas son Zod v3: el conversor a JSON Schema de zod/v4 nunca se ejecuta (objectFromShape({}) sí usa zod/v4-mini).
const SIN_ZOD_V4_JSON: Plugin = {
  name: 'sin-zod-v4-json',
  setup(b) {
    const no = "throw new Error('Este servidor no convierte esquemas zod/v4 a JSON Schema.')"
    b.onLoad({ filter: /node_modules[\\/]zod[\\/]v4[\\/]core[\\/]to-json-schema\.js$/ }, () => ({
      contents: `export function toJSONSchema() { ${no} }`,
    }))
  },
}

// `server/` está ignorado por git y esbuild no borra lo que ya no genera: se vacía antes (medido el 2026-12-04).
rmSync('server', { recursive: true, force: true })
mkdirSync('server', { recursive: true })

const r = await build({
  entryPoints: { servidor: 'src/index.ts' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outdir: 'server',
  entryNames: '[name]',
  // Medido: 1099 KB → 583 KB y ~20 ms menos de arranque; sin `keepNames` porque el enrutado usa `instanceof`.
  minify: true,
  plugins: [SIN_AJV, SIN_ZOD_V4_JSON],
  banner: { js: BANNER },
  define: { __VERSION__: JSON.stringify(version) },
  logLevel: 'info',
})

// El lanzador va aparte y sin banner: elige qué servidor cargar antes de leer ninguno.
const l = await build({
  entryPoints: { index: 'src/lanzador.ts' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outdir: 'server',
  minify: true,
  define: { __VERSION__: JSON.stringify(version) },
  logLevel: 'info',
})

if (r.errors.length || l.errors.length) process.exit(1)
// autoridades.ts lee los certificados de respaldo junto a su módulo, en src/ y en el bundle.
copyFileSync('src/nucleo/http/respaldo.pem', 'server/respaldo.pem')


/** La lista de herramientas del manifiesto se pregunta al servidor recién construido, que es la única fuente que no se desincroniza. */
const herramientas = await new Promise<{ name: string; description: string }[]>((resolve, reject) => {
  // Sin FUENTES: el manifiesto declara el catálogo completo y un FUENTES de la shell lo recortaría.
  const env = { ...process.env }
  delete env['FUENTES']
  const p = spawn(process.execPath, ['server/index.js'], { stdio: ['pipe', 'pipe', 'ignore'], env })
  let buf = ''
  const corta = setTimeout(() => {
    p.kill()
    reject(new Error('el servidor no respondió a tools/list en 30 s'))
  }, 30_000)
  p.stdout.on('data', (d: Buffer) => {
    buf += d.toString('utf8')
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const linea = buf.slice(0, i)
      buf = buf.slice(i + 1)
      if (!linea.trim()) continue
      const m = JSON.parse(linea) as { id?: number; result?: { tools?: { name: string; description: string }[] } }
      if (m.id === 1) {
        p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
        p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`)
      }
      if (m.id === 2) {
        clearTimeout(corta)
        p.kill()
        resolve((m.result?.tools ?? []).map((t) => ({ name: t.name, description: t.description })))
      }
    }
  })
  p.on('error', reject)
  p.stdin.write(
    `${JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'construir', version } },
    })}\n`,
  )
})

if (!herramientas.length) throw new Error('el servidor no declaró ninguna herramienta')

const actual = JSON.parse(readFileSync(RUTA_MANIFIESTO, 'utf8')) as {
  tools: { name: string; description: string }[]
}
// La descripción del manifiesto es un rótulo de escaparate: se recorta a la primera frase.
const rotulo = herramientas.map((t) => ({
  name: t.name,
  description: `${t.description.split('. ')[0]}.`.replace(/\.\.$/, '.'),
}))
if (JSON.stringify(actual.tools) !== JSON.stringify(rotulo)) {
  writeFileSync(RUTA_MANIFIESTO, JSON.stringify({ ...actual, tools: rotulo }, null, 2) + '\n')
  console.log(`manifest.json: ${actual.tools.length} → ${rotulo.length} herramientas`)
}
