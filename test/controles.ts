/** Qué apaga cada valor de FUENTES y DOMINIOS, visto por un cliente. No sale a la red. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Cliente } from './cliente.ts'

const PLAZO_MS = 20_000
const CARPETA = join(tmpdir(), 'normativa-controles')
const TODAS = ['norma', 'jurisprudencia', 'buscar_diario_oficial', 'contratacion', 'empresa', 'persona', 'datos', 'comercio_exterior', 'descargar']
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
  [{ DOMINIOS: '-datos' }, sin('datos')],
  [{ DOMINIOS: '-comercio' }, sin('comercio_exterior')],
  [{ FUENTES: '-hts,-a2m,-mof_china,-snice,-siscomex' }, sin('comercio_exterior')],
  [{ DOMINIOS: '-persona' }, sin('persona')],
  [{ FUENTES: '-sirna,-copnia,-conalpe,-jcc,-pep,-sigep,-cvlac' }, sin('persona')],
  [{ DOMINIOS: '-empresa' }, sin('empresa')],
  [{ DOMINIOS: '-norma,-jurisprudencia,-diario,-contratacion,-empresa,-persona,-datos,-comercio' }, []],
  [{ DOMINIOS: '-descargar' }, sin('descargar')],
  [{ DOMINIOS: 'jurisprudencia' }, ['norma', 'jurisprudencia']],
  [{ DOMINIOS: 'norma' }, ['norma']],
  [{ FUENTES: 'corte,suin' }, ['norma', 'jurisprudencia', 'descargar']],
  [{ FUENTES: '-secop' }, sin('contratacion')],
  [{ FUENTES: '-secop_i' }, TODAS],
  [{ FUENTES: '-datos_gov,-dane,-ideam,-upra,-igac,-upme_geo,-transmilenio,-catastro_bogota,-xm,-terridata,-suit,-ckan_bogota,-siata,-banrep,-banrep_publicaciones,-snies,-arancel' }, sin('datos')],
  [{ FUENTES: '-siis' }, TODAS],
  [{ FUENTES: '-siis,-confecamaras' }, TODAS],
  [{ FUENTES: '-siis,-confecamaras,-supersoc_estados,-supersoc_insolvencia,-dian_comercio,-sipi_marcas,-sipi_patentes,-sipi_disenos' }, sin('empresa')],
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
    ['-siis', 'empresa', { nit: '860005224', fuente: 'siis' }],
    ['-sipi_marcas', 'empresa', { nit: '860005224', fuente: 'sipi_marcas' }],
    ['-anla', 'norma', { tema: 'licencia ambiental', institucion: 'anla' }],
    ['-sirna', 'persona', { ref: 'sirna:100000:204395' }],
    ['-sirna', 'persona', { registro: '100000', fuente: 'sirna' }],
    ['-suprema', 'jurisprudencia', { corte: 'suprema', sala: 'Laboral', palabras: 'despido' }],
    ['-secop_i', 'contratacion', { palabras: 'acueducto', fuente: 'secop_i' }],
    ['-secop_i', 'contratacion', { ref: 'secop_i:22-4-12767967:8d9c21' }],
    ['-multas', 'contratacion', { fuente: 'multas', entidad: '899999239' }],
    ['-paa_i', 'contratacion', { ref: 'paa_i:371183:5f741e' }],
    ['-suit', 'datos', { ref: 'suit:7603:ec6ccf' }],
    ['-a2m', 'comercio_exterior', { operacion: 'exportar', mercado: 'ue', destino: 'DE', codigo: '060311' }],
    ['-arancel', 'comercio_exterior', { operacion: 'importar', mercado: 'china', codigo: '0901119000' }],
    ['-jcc', 'persona', { ref: 'jcc:7693:12b139' }],
    ['-jcc', 'descargar', { documentos: [{ ref: 'jcc:7693:12b139' }], carpeta: CARPETA }],
    ['-corte', 'descargar', { documentos: [{ ref: 'constitucional:C-337/11' }], carpeta: CARPETA }],
    ['-jep_relatoria', 'jurisprudencia', { corte: 'jep', palabras: 'amnistía' }],
    ['-ccb_laudos', 'jurisprudencia', { corte: 'ccb', palabras: 'arrendamiento' }],
    ['-supersociedades_relatoria', 'jurisprudencia', { corte: 'supersociedades', palabras: 'voto' }],
    ['-sidn', 'norma', { ref: 'sectorial:sidn:https://sidn.ramajudicial.gov.co/x.pdf' }],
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
    [{ DOMINIOS: 'foo' }, /Las claves son: norma, jurisprudencia, diario, contratacion, empresa, persona, datos, comercio/],
  ]
  for (const [entorno, motivo] of casos) {
    const r = spawnSync(process.execPath, ['server/index.js'], { env: { ...process.env, ...entorno }, input: '', encoding: 'utf8', timeout: PLAZO_MS })
    assert.equal(r.status, 1, JSON.stringify(entorno))
    assert.match(r.stderr, motivo)
  }
})
