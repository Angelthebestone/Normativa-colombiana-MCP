/**
 * Sonda de las fuentes sectoriales nuevas: UNA búsqueda y UNA lectura por portal.
 *
 *   node scripts/sonda-normogramas.ts --red
 *
 * Sin --red no toca la red. Cancillería debe fallar en la lectura con un error
 * tipado: es el comportamiento esperado (Cloudflare), no un fallo de la sonda.
 * Las peticiones pasan por `pedir`, así que respetan 1/s por dominio.
 */

import type { Ref } from '../src/nucleo/norma/consulta.ts'

process.env['CACHE_DIR'] = 'off'

if (!process.argv.includes('--red')) {
  process.stdout.write('Sonda de los portales nuevos sin grabaciones: ejecútala con --red para hacer las peticiones reales.\n')
  process.exit(0)
}

const { adaptador } = await import('../src/fuentes/sectorial/adaptador.ts')
await import('../src/fuentes/sectorial/registro.ts')
const { leerRef } = await import('../src/fuentes/normas/registro.ts')

type Caso = { readonly id: string; readonly texto: string }

const CASOS: ReadonlyArray<Caso> = [
  { id: 'mintic', texto: 'resolución 227' },
  { id: 'cancilleria', texto: 'pasaporte' },
  { id: 'minciencias', texto: 'resolución 0698' },
  { id: 'ansv', texto: 'resolución 912' },
]

const recorte = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…` : s)

const error = (e: unknown): string => `${e instanceof Error ? e.name : 'Error'}: ${e instanceof Error ? e.message : String(e)}`

let fallos = 0

for (const caso of CASOS) {
  const a = adaptador(caso.id)
  if (!a) {
    fallos++
    process.stdout.write(`=== ${caso.id}: NO REGISTRADO\n`)
    continue
  }
  process.stdout.write(`\n=== ${caso.id} — ${a.nombre}\nconsulta: ${JSON.stringify({ texto: caso.texto, limite: 3 })}\n`)

  let primero: { readonly url: string } | undefined
  try {
    const r = await a.buscar({ texto: caso.texto, limite: 3 })
    process.stdout.write(`url: ${r.url}\ntotal: ${r.total ?? 'sin dato'}\n`)
    if (r.nota) process.stdout.write(`nota: ${r.nota}\n`)
    for (const x of r.items) {
      process.stdout.write(
        `- ${x.tipo} | ${x.numero || 'sin número'} | ${x.anio || 'sin año'} | ${recorte(x.epigrafe, 120)}\n  ${x.url}\n`,
      )
    }
    primero = r.items[0]
    if (!primero) process.stdout.write('sin resultados\n')
  } catch (e) {
    fallos++
    process.stdout.write(`ERROR DE BÚSQUEDA: ${error(e)}\n`)
  }
  if (!primero) continue

  const ref: Ref = { fuente: 'sectorial', entidad: caso.id, url: primero.url }
  process.stdout.write(`lectura: ${primero.url}\n`)
  try {
    const { lectura } = await leerRef(ref)
    const texto = lectura.sinTexto ? `SIN TEXTO: ${lectura.sinTexto}` : lectura.texto
    process.stdout.write(`  ${recorte(texto.replace(/\s+/g, ' ').trim(), 200)}\n`)
  } catch (e) {
    if (caso.id === 'cancilleria' && e instanceof Error && e.name === 'LecturaBloqueadaError') {
      process.stdout.write(`  ESPERADO: ${error(e)}\n`)
    } else {
      fallos++
      process.stdout.write(`  ERROR DE LECTURA: ${error(e)}\n`)
    }
  }
}

process.stdout.write(`\n${fallos === 0 ? 'Sonda terminada sin fallos inesperados.' : `${fallos} fallo(s) inesperado(s).`}\n`)
process.exitCode = fallos ? 1 : 0
