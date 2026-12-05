/**
 * Diferencial de los adaptadores sectoriales (AGENTS.md §10, «Diferencial en
 * reescrituras»).
 *
 * Antes de reescribir los parsers se grabó UNA consulta real por regulador y se
 * guardó la salida de los adaptadores viejos como línea base. Sin argumentos
 * este script reproduce esas respuestas —sin red— y compara la salida actual
 * contra la línea base: cada diferencia es un cambio de comportamiento que hay
 * que justificar o corregir.
 *
 *   node scripts/diferencial-sectorial.ts             # compara (sin red)
 *   node scripts/diferencial-sectorial.ts --contra=DIR # contra el código de otro checkout
 *   node scripts/diferencial-sectorial.ts --grabar    # UNA consulta real por regulador
 *   node scripts/diferencial-sectorial.ts --linea-base  # rehace la línea base
 *
 * Las respuestas de los portales van comprimidas en `respuestas.json.gz`: son
 * 29 MB de HTML y JSON que en git no caben sin comprimir, y el cuerpo se guarda
 * byte a byte (latin1), así que la reproducción es exacta. `--grabar` las deja
 * en un directorio temporal, no versionado.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

import type { OpcionesSectorial } from '../src/fuentes/sectorial/adaptador.ts'

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'sectorial')
const ARCHIVO = join(BASE, 'respuestas.json.gz')

/**
 * El checkout de `--contra` no tiene por qué ser de esta versión del árbol:
 * `main` guarda el adaptador en `sectorial.ts` y desde este commit vive en
 * `sectorial/adaptador.ts`. Se prueban las dos y se dice cuál falta.
 */
const entradaSectorial = (raiz: string): string => {
  const candidatos = ['sectorial/adaptador.ts', 'sectorial.ts'].map((p) => join(raiz, 'src', 'fuentes', p))
  const encontrado = candidatos.find((p) => existsSync(p))
  if (!encontrado) throw new Error(`el checkout de --contra no trae el adaptador sectorial: faltan ${candidatos.join(' y ')}`)
  return encontrado
}

type Opciones = OpcionesSectorial
type Acto = { tipo: string; numero: string; anio: string; epigrafe: string }
type Linea = { consulta: Opciones; resultado: unknown }
type LineaBase = { regulador: Record<string, unknown>; casos: Linea[] }
/** Una respuesta del portal, con el cuerpo byte a byte en latin1. */
type Respuesta = { archivo: string; url: string; status: number; datos: string; contentType: string; retryAfter: string; cookies: string; cabeceras: Record<string, string> }

/** Una consulta representativa por regulador. Mintransporte tiene dos motores. */
const CASOS: ReadonlyArray<{ id: string; consultas: Opciones[]; localTexto?: true }> = [
  { id: 'anm', consultas: [{ limite: 5 }] },
  { id: 'ant', consultas: [{ limite: 5 }] },
  { id: 'ica', consultas: [{ limite: 5 }] },
  { id: 'invima', consultas: [{ texto: 'vacunacion', limite: 5 }] },
  { id: 'minagricultura', consultas: [{ limite: 5 }], localTexto: true },
  { id: 'mineducacion', consultas: [{ texto: 'decreto 1075', limite: 5 }] },
  { id: 'minenergia', consultas: [{ texto: 'RETIE', limite: 5 }, { tipo: 'resolución', anio: '2024', limite: 5 }] },
  { id: 'mintrabajo', consultas: [{ limite: 5 }], localTexto: true },
  { id: 'mintransporte', consultas: [{ anio: '2025', limite: 5 }, { anio: '2024', categoria: 'Resolucion', limite: 5 }], localTexto: true },
  { id: 'parques', consultas: [{ limite: 5 }], localTexto: true },
  { id: 'sic', consultas: [{ texto: 'datos personales', limite: 5 }] },
  { id: 'superfinanciera', consultas: [{ anio: '2024', limite: 5 }], localTexto: true },
  { id: 'supersalud', consultas: [{ texto: 'tutela', limite: 5 }] },
  { id: 'supersociedades', consultas: [{ limite: 5 }] },
  { id: 'supertransporte', consultas: [{ anio: '2024', limite: 5 }], localTexto: true },
  { id: 'unidadvictimas', consultas: [{ limite: 5 }], localTexto: true },
]

const METADATOS = [
  'id',
  'nombre',
  'sector',
  'portal',
  'dominioPermitido',
  'tiposDocumento',
  'soportaTexto',
  'soportaVigencia',
  'advertencia',
] as const

const grabar = process.argv.includes('--grabar')
const lineaBase = grabar || process.argv.includes('--linea-base')
const solo = process.argv.find((a) => a.startsWith('--solo='))?.slice('--solo='.length)
const contra = process.argv.find((a) => a.startsWith('--contra='))?.slice('--contra='.length)
const casos = solo ? CASOS.filter((c) => c.id === solo) : CASOS
if (solo && !casos.length) throw new Error(`ningún caso para --solo=${solo}`)

/** El directorio de grabaciones: los portales reales al grabar, el archivo comprimido al reproducir. */
const grabaciones = mkdtempSync(join(tmpdir(), 'sectorial-'))
if (!grabar) {
  for (const r of leerArchivo()) writeFileSync(join(grabaciones, r.archivo), JSON.stringify({ ...r, datos: Buffer.from(r.datos, 'latin1').toString('base64') }))
}
process.env['CACHE_DIR'] = 'off' // sin copias de disco: manda la grabación
process.env['MODO_RED'] = grabar ? 'grabar' : 'reproducir'
process.env['GRABACIONES'] = grabaciones

const sectorial = await import('../src/fuentes/sectorial/adaptador.ts')
await import('../src/fuentes/sectorial/registro.ts')

function leerArchivo(): Respuesta[] {
  try {
    return JSON.parse(gunzipSync(readFileSync(ARCHIVO)).toString('utf8')) as Respuesta[]
  } catch {
    throw new Error(`Falta el archivo de respuestas ${ARCHIVO}: corre primero --grabar.`)
  }
}

/** Palabra distintiva del primer resultado: con ella se vuelve a filtrar en local, sin red. */
function palabraDe(resultado: unknown): string {
  const primero = (resultado as { items?: Acto[] }).items?.[0]
  const texto = primero ? `${primero.epigrafe} ${primero.tipo}` : ''
  return (
    texto
      .split(/\s+/)
      .map((p) => p.replace(/[^\p{L}]/gu, ''))
      .find((p) => p.length >= 7 && !/^(resolucion|decreto|circular|ministerio|nacional)$/i.test(p)) ?? ''
  )
}

/** Camino a la hoja distinta: sirve para decir qué campo cambió, no solo que cambió. */
function diferencias(a: unknown, b: unknown, ruta: string): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return []
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return [`${ruta}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`]
  }
  if (Array.isArray(a) !== Array.isArray(b)) return [`${ruta}: lista vs objeto`]
  // Un campo con `undefined` y un campo ausente son lo mismo en el cable: JSON
  // los escribe igual, así que contarlos como diferencia sería ruido.
  const claves = (o: object): string[] => Object.keys(o).filter((k) => Reflect.get(o, k) !== undefined)
  const ka = claves(a)
  const kb = claves(b)
  const faltan = ka.filter((k) => !kb.includes(k)).map((k) => `${ruta}.${k}: ya no está`)
  const sobran = kb.filter((k) => !ka.includes(k)).map((k) => `${ruta}.${k}: es nuevo`)
  const dentro = ka.filter((k) => kb.includes(k)).flatMap((k) => {
    return diferencias(Reflect.get(a, k), Reflect.get(b, k), `${ruta}.${k}`)
  })
  return [...faltan, ...sobran, ...dentro]
}

/** Corre las consultas de un regulador, añadiendo el filtro local cuando toca. */
async function correr(id: string, consultas: Opciones[], filtroLocal: boolean): Promise<Linea[]> {
  const a = sectorial.adaptador(id)
  if (!a) throw new Error(`no está registrado el regulador "${id}"`)
  const lineas: Linea[] = []
  for (const consulta of consultas) {
    const resultado = await a.buscar(consulta)
    lineas.push({ consulta, resultado })
    process.stdout.write(`${id} ${JSON.stringify(consulta)}: ${(resultado as { items: unknown[] }).items.length} items\n`)
    const palabra = filtroLocal ? palabraDe(resultado) : ''
    if (palabra) {
      const filtrada = await a.buscar({ ...consulta, texto: palabra })
      lineas.push({ consulta: { ...consulta, texto: palabra }, resultado: filtrada })
      process.stdout.write(`${id} ${JSON.stringify({ ...consulta, texto: palabra })}: ${(filtrada as { items: unknown[] }).items.length} items\n`)
    }
  }
  return lineas
}

const reguladorDe = (id: string): Record<string, unknown> => {
  const a = sectorial.adaptador(id)
  if (!a) throw new Error(`no está registrado el regulador "${id}"`)
  return Object.fromEntries(METADATOS.map((k) => [k, a[k]]))
}

/** Lo que se compara de cada regulador: lo que ve quien consulta, no los campos del motor. */
const META = (a: unknown): Record<string, unknown> =>
  Object.fromEntries(METADATOS.map((k) => [k, typeof a === 'object' && a !== null ? Reflect.get(a, k) : undefined]))

/**
 * Consultas que solo tienen sentido comparando dos implementaciones (--contra):
 * no cambian la URL que se pide —la respuesta ya está grabada—, así que solo
 * mueven el filtro local, el recorte y el aviso. Es donde una reescritura se
 * desvía sin que la línea base lo note, porque su caso no lo cubre.
 */
const EXTRA: ReadonlyArray<{ id: string; consultas: Opciones[] }> = [
  { id: 'anm', consultas: [{ limite: 100 }, { pagina: 1, limite: 2 }] },
  { id: 'ant', consultas: [{ limite: 100 }] },
  { id: 'ica', consultas: [{ limite: 50 }, { pagina: 1, limite: 3, anio: '2019' }] },
  { id: 'invima', consultas: [{ texto: 'vacunacion', limite: 5, solo_entidad: true }, { texto: 'vacunacion', pagina: 2, limite: 3 }] },
  { id: 'mineducacion', consultas: [{ texto: 'decreto 1075', limite: 5, solo_entidad: true }] },
  { id: 'minagricultura', consultas: [{ limite: 20, anio: '2019' }, { limite: 100 }] },
  { id: 'mintrabajo', consultas: [{ limite: 10, anio: '2019' }, { limite: 100 }, { limite: 5, texto: 'zzzz' }] },
  { id: 'mintransporte', consultas: [{ anio: '2025', categoria: 'Circular', limite: 5 }] },
  { id: 'parques', consultas: [{ limite: 5, anio: '2019' }, { limite: 100 }] },
  { id: 'sic', consultas: [{ texto: 'datos personales', limite: 20 }] },
  { id: 'superfinanciera', consultas: [{ anio: '2024', texto: 'zzzz' }, { anio: '1999', limite: 5 }] },
  { id: 'supersalud', consultas: [{ texto: 'tutela', limite: 5, solo_entidad: true }] },
  { id: 'supersociedades', consultas: [{ limite: 20 }, { limite: 5, anio: '2019' }] },
  { id: 'supertransporte', consultas: [{ anio: '2024', limite: 100 }] },
  { id: 'unidadvictimas', consultas: [{ limite: 5, categoria: 'informes' }, { limite: 100 }] },
]

/** Un registro sectorial visto desde fuera —el de este checkout o el de otro—: se le pregunta por un id. */
type Registro = { adaptador(id: string): unknown }

/** Una búsqueda: su resultado, o el mensaje si lanzó, para que dos fallos iguales cuenten como iguales. */
async function buscarEn(registro: Registro, id: string, consulta: Opciones): Promise<unknown> {
  const a = registro.adaptador(id)
  const buscar = typeof a === 'object' && a !== null ? Reflect.get(a, 'buscar') : undefined
  if (typeof buscar !== 'function') return `SIN ADAPTADOR ${id}`
  try {
    return await Reflect.apply(buscar, a, [consulta])
  } catch (e) {
    return `LANZA ${e instanceof Error ? e.message : String(e)}`
  }
}

if (grabar) {
  for (const caso of casos) await correr(caso.id, caso.consultas, caso.localTexto === true)
  const nuevas = readdirSync(grabaciones).map((archivo): Respuesta => {
    const g = JSON.parse(readFileSync(join(grabaciones, archivo), 'utf8')) as Omit<Respuesta, 'archivo' | 'datos'> & { datos: string }
    return { archivo, ...g, datos: Buffer.from(g.datos, 'base64').toString('latin1') }
  })
  // Lo ya grabado para otros reguladores se conserva: --solo no borra el resto.
  const previas = solo ? leerArchivo().filter((r) => !nuevas.some((n) => n.url === r.url)) : []
  writeFileSync(ARCHIVO, gzipSync(JSON.stringify([...previas, ...nuevas]), { level: 9 }))
  process.stdout.write(`\n${nuevas.length} respuestas en ${ARCHIVO}. Corre --linea-base para fijar la salida.\n`)
} else if (lineaBase) {
  for (const caso of casos) {
    const lineas = await correr(caso.id, caso.consultas, caso.localTexto === true)
    mkdirSync(BASE, { recursive: true })
    writeFileSync(join(BASE, `${caso.id}.json`), `${JSON.stringify({ regulador: reguladorDe(caso.id), casos: lineas }, null, 2)}\n`)
  }
  process.stdout.write(`\nLínea base escrita en ${BASE}\n`)
} else if (contra) {
  // Diferencial de reescritura (AGENTS.md §10): el código de otro checkout —por
  // ejemplo el de `main`— contra este, sobre las mismas respuestas grabadas. Lo
  // que se imprime es «viejo → nuevo».
  const raiz = resolve(contra)
  const viejo: Registro = await import(pathToFileURL(entradaSectorial(raiz)).href)
  await import(pathToFileURL(join(raiz, 'src', 'fuentes', 'sectorial', 'registro.ts')).href)
  let fallos = 0

  const compara = async (id: string, consulta: Opciones): Promise<void> => {
    const etiqueta = `${id} ${JSON.stringify(consulta)}`
    const previo = await buscarEn(viejo, id, consulta)
    const ds = diferencias(previo, await buscarEn(sectorial, id, consulta), etiqueta)
    if (ds.length) {
      fallos++
      process.stdout.write(`DIF ${etiqueta}\n${ds.map((d) => `    ${d}`).join('\n')}\n`)
    } else {
      process.stdout.write(`OK  ${etiqueta}\n`)
    }
    // La segunda consulta de los reguladores que filtran en local reutiliza la
    // misma respuesta: la palabra sale del resultado viejo y la buscan los dos.
    const palabra = consulta.texto === undefined ? palabraDe(previo) : ''
    if (palabra) await compara(id, { ...consulta, texto: palabra })
  }

  for (const caso of [...CASOS, ...EXTRA]) {
    const dm = diferencias(META(viejo.adaptador(caso.id)), META(sectorial.adaptador(caso.id)), `${caso.id}.regulador`)
    if (dm.length) {
      fallos++
      process.stdout.write(`DIF ${dm.join('\n    ')}\n`)
    }
    for (const consulta of caso.consultas) await compara(caso.id, consulta)
  }
  process.stdout.write(`\n${fallos === 0 ? 'Sin diferencias contra el código viejo.' : `${fallos} diferencia(s) contra el código viejo.`}\n`)
  process.exitCode = fallos === 0 ? 0 : 1
} else {
  let fallos = 0
  for (const archivo of readdirSync(BASE).filter((f) => f.endsWith('.json')).sort()) {
    const id = archivo.replace(/\.json$/, '')
    const esperado = JSON.parse(readFileSync(join(BASE, archivo), 'utf8')) as LineaBase
    const dm = diferencias(reguladorDe(id), esperado.regulador, `${id}.regulador`)
    if (dm.length) fallos++
    for (const d of dm) process.stdout.write(`DIF ${d}\n`)
    for (const caso of esperado.casos) {
      try {
        const resultado = await sectorial.adaptador(id)!.buscar(caso.consulta)
        const ds = diferencias(resultado, caso.resultado, `${id} ${JSON.stringify(caso.consulta)}`)
        if (!ds.length) {
          process.stdout.write(`OK  ${id} ${JSON.stringify(caso.consulta)}\n`)
          continue
        }
        fallos++
        process.stdout.write(`DIF ${id} ${JSON.stringify(caso.consulta)}\n${ds.map((x) => `    ${x}`).join('\n')}\n`)
      } catch (e) {
        fallos++
        process.stdout.write(`FALLO ${id} ${JSON.stringify(caso.consulta)}: ${(e as Error).message}\n`)
      }
    }
  }
  process.stdout.write(`\n${fallos === 0 ? 'Sin diferencias.' : `${fallos} diferencia(s) por justificar.`}\n`)
  process.exitCode = fallos === 0 ? 0 : 1
}

rmSync(grabaciones, { recursive: true, force: true })
