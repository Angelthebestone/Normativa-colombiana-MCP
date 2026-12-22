/** Qué apaga cada valor de FUENTES y DOMINIOS, visto por un cliente. No sale a la red. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { Cliente } from './cliente.ts'

const PLAZO_MS = 20_000
const TODAS = ['norma', 'jurisprudencia', 'buscar_diario_oficial', 'contratacion']
const sin = (...n: ReadonlyArray<string>): string[] => TODAS.filter((t) => !n.includes(t))

type Vista = { readonly herramientas: ReadonlyArray<string>; readonly instrucciones: string; readonly llamar: Cliente['herramienta'] }

async function con(entorno: Record<string, string>, mirar: (v: Vista) => void | Promise<void>): Promise<void> {
  const c = new Cliente({ CACHE_DIR: 'off', FUENTES: '', DOMINIOS: '', ...entorno }, PLAZO_MS)
  try {
    const inicio = (await c.iniciar()) as unknown as { result: { instructions: string } }
    const lista = (await c.peticion('tools/list', {})) as unknown as { result?: { tools: ReadonlyArray<{ name: string }> } }
    await mirar({ herramientas: lista.result?.tools.map((t) => t.name) ?? [], instrucciones: inicio.result.instructions, llamar: (n, a) => c.herramienta(n, a) })
  } finally {
    c.cerrar()
  }
}

const HERRAMIENTAS: ReadonlyArray<readonly [Record<string, string>, ReadonlyArray<string>]> = [
  [{}, TODAS],
  [{ DOMINIOS: '-norma' }, sin('norma')],
  [{ DOMINIOS: '-jurisprudencia' }, sin('jurisprudencia')],
  [{ DOMINIOS: '-diario' }, sin('buscar_diario_oficial')],
  [{ DOMINIOS: '-contratacion' }, sin('contratacion')],
  [{ DOMINIOS: '-norma,-jurisprudencia,-diario,-contratacion' }, []],
  [{ DOMINIOS: 'jurisprudencia' }, ['norma', 'jurisprudencia']],
  [{ DOMINIOS: 'norma' }, ['norma']],
  [{ FUENTES: 'corte,suin' }, ['norma', 'jurisprudencia']],
  [{ FUENTES: '-secop' }, sin('contratacion')],
]

test('cada herramienta se apaga por separado', async () => {
  for (const [entorno, esperadas] of HERRAMIENTAS) await con(entorno, ({ herramientas }) => assert.deepEqual(herramientas, esperadas, JSON.stringify(entorno)))
})

test('una fuente apagada no se consulta y la respuesta lo dice', async () => {
  const casos: ReadonlyArray<readonly [string, string, Record<string, unknown>]> = [
    ['-mintrabajo', 'norma', { ref: 'sectorial:mintrabajo:https://www.mintrabajo.gov.co/x.pdf' }],
    ['-sic', 'norma', { ref: 'sectorial:sic:https://www.sic.gov.co/x.pdf' }],
    ['-sectorial', 'norma', { ref: 'sectorial:mineducacion:https://normograma.info/men/x.htm' }],
    ['-gestor', 'norma', { tema: 'teletrabajo' }],
    ['-gestor', 'norma', { ref: 'gestor:4125' }],
    ['-anla', 'norma', { tema: 'licencia ambiental', institucion: 'anla' }],
    ['-suprema', 'jurisprudencia', { corte: 'suprema', sala: 'Laboral', palabras: 'despido' }],
  ]
  for (const [FUENTES, herramienta, argumentos] of casos)
    await con({ FUENTES }, async ({ llamar }) => assert.match(await llamar(herramienta, argumentos), /DESACTIVADA en esta instalación/, `${FUENTES} ${JSON.stringify(argumentos)}`))
})

test('una clave mal escrita se ignora, se dice con las parecidas y el resto se aplica', async () => {
  await con({ FUENTES: '-mintrabjo,-secop' }, ({ herramientas, instrucciones }) => {
    assert.deepEqual(herramientas, sin('contratacion'))
    assert.match(instrucciones, /no conozco "mintrabjo" \(¿[^)]*mintrabajo/)
  })
})

test('una configuración que no se puede aplicar impide arrancar y dice por qué', () => {
  const casos: ReadonlyArray<readonly [Record<string, string>, RegExp]> = [
    [{ FUENTES: 'corte,-suin' }, /mezcla claves/],
    [{ FUENTES: 'cortee' }, /no conozco "cortee" \(¿corte\?\)/],
    [{ DOMINIOS: 'foo' }, /Las claves son: norma, jurisprudencia, diario, contratacion/],
  ]
  for (const [entorno, motivo] of casos) {
    const r = spawnSync(process.execPath, ['server/index.js'], { env: { ...process.env, ...entorno }, input: '', encoding: 'utf8', timeout: PLAZO_MS })
    assert.equal(r.status, 1, JSON.stringify(entorno))
    assert.match(r.stderr, motivo)
  }
})
