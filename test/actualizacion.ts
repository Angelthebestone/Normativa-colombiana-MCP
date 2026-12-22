/** La actualización automática contra npm: una copia del bundle que se cree la 0.0.1 y una caché vacía. */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { setTimeout as esperar } from 'node:timers/promises'
import { Cliente } from './cliente.ts'

const VIEJA = '0.0.1'
const PLAZO_MS = 60_000
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const raiz = mkdtempSync(join(tmpdir(), 'normativa-actualizacion-'))
after(() => rmSync(raiz, { recursive: true, force: true }))

cpSync('server', join(raiz, 'server'), { recursive: true })
writeFileSync(join(raiz, 'package.json'), '{"type":"module"}')
for (const f of ['index.js', 'servidor.js']) {
  const ruta = join(raiz, 'server', f)
  writeFileSync(ruta, readFileSync(ruta, 'utf8').replaceAll(`"${version}"`, `"${VIEJA}"`))
}

/** Abre una sesión, deja que `durante` la use y devuelve la versión que dijo el servidor. */
async function sesion(cache: string, automatica: string, durante: (c: Cliente) => Promise<void> = async () => {}): Promise<string | undefined> {
  const c = new Cliente({ CACHE_DIR: join(raiz, cache), ACTUALIZACION_AUTOMATICA: automatica, FUENTES: '-corte' }, PLAZO_MS, join(raiz, 'server', 'index.js'))
  try {
    const r = (await c.iniciar()) as unknown as { result?: { serverInfo?: { version?: string } } }
    await durante(c)
    return r.result?.serverInfo?.version
  } finally {
    c.cerrar()
  }
}

/** Repite una llamada que no sale a la red (su fuente está apagada) hasta que traiga el aviso de versión. */
async function aviso(c: Cliente): Promise<string> {
  for (const limite = Date.now() + PLAZO_MS / 2; Date.now() < limite; await esperar(250)) {
    const texto = await c.herramienta('jurisprudencia', { corte: 'constitucional', palabras: 'tutela' })
    assert.match(texto, /DESACTIVADA/)
    if (/Este aviso no se repite/.test(texto)) return texto
  }
  throw new Error('no llegó el aviso de versión nueva')
}

const versiones = (cache: string): string => join(raiz, cache, 'versiones')

test('encendida: descarga la versión de npm y la usa en el siguiente inicio; si se rompe, vuelve a la instalada', async () => {
  const { version: publicada } = (await (await fetch('https://registry.npmjs.org/normativa-colombia-mcp/latest', { signal: AbortSignal.timeout(PLAZO_MS) })).json()) as { version: string }
  const nueva = join(versiones('si'), publicada)
  const primera = await sesion('si', 'true', async (c) => {
    assert.match(await aviso(c), /ya está descargada y se usará al reiniciar/)
  })
  assert.equal(primera, VIEJA)
  assert.equal(await sesion('si', 'true'), publicada)
  assert.equal(await sesion('si', 'false'), VIEJA, 'apagada no debe usar lo descargado')
  writeFileSync(join(nueva, 'servidor.js'), 'throw new Error("rota")')
  assert.equal(await sesion('si', 'true'), VIEJA)
  assert.ok(existsSync(join(nueva, 'rota')))
})

test('apagada o sin configurar: avisa de la versión nueva y no descarga nada', async () => {
  for (const valor of ['false', '', '${user_config.actualizacion_automatica}']) {
    await sesion('no', valor, async (c) => {
      assert.match(await aviso(c), /Hay una versión nueva de esta extensión: 0\.0\.1/)
    })
    assert.ok(!existsSync(versiones('no')))
  }
})
