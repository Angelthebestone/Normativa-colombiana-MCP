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
 *   node scripts/diferencial-sectorial.ts --grabar    # UNA consulta real por regulador
 *   node scripts/diferencial-sectorial.ts --linea-base  # rehace la línea base
 *
 * Las respuestas de los portales van comprimidas en `respuestas.json.gz`: son
 * 29 MB de HTML y JSON que en git no caben sin comprimir, y el cuerpo se guarda
 * byte a byte (latin1), así que la reproducción es exacta. `--grabar` las deja
 * en un directorio temporal, no versionado.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

import type { OpcionesSectorial } from '../src/fuentes/sectorial.ts'

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'sectorial')
const ARCHIVO = join(BASE, 'respuestas.json.gz')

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

const sectorial = await import('../src/fuentes/sectorial.ts')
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
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  const faltan = ka.filter((k) => !kb.includes(k)).map((k) => `${ruta}.${k}: ya no está`)
  const sobran = kb.filter((k) => !ka.includes(k)).map((k) => `${ruta}.${k}: es nuevo`)
  const dentro = ka.filter((k) => kb.includes(k)).flatMap((k) => {
    const va = (a as Record<string, unknown>)[k]
    const vb = (b as Record<string, unknown>)[k]
    return diferencias(va, vb, `${ruta}.${k}`)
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
