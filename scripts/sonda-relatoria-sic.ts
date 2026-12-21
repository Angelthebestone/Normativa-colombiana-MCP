/** Con `--red`, una búsqueda y una lectura reales en la relatoría de la SIC. */
import { buscar, leer, PROCESOS } from '../src/fuentes/jurisprudencia/sic/index.ts'

if (!process.argv.includes('--red')) {
  process.stdout.write('Sonda de la relatoría de la SIC: ejecútala con --red para hacer las dos peticiones reales.\n')
  process.exit(0)
}

const { total, items } = await buscar({ texto: 'garantía', tipoProceso: PROCESOS.consumidor, limite: 3, pagina: 1 })
process.stdout.write(`== búsqueda real: ${total} resultados, ${items.length} en esta página\n`)
for (const p of items) process.stdout.write(`- ${p.tipoProvidencia} · ${p.fecha} · ${p.expediente} · ${p.url}\n  ${p.tipoProceso}\n${p.temas.map((t) => `  tema: ${t}\n`).join('')}`)

const doc = items[0] && (await leer(items[0].id))
if (!doc) {
  process.stderr.write('La búsqueda real no devolvió ninguna providencia que leer.\n')
  process.exit(1)
}
process.stdout.write(`== lectura real de ${doc.id}: ${doc.archivos.length} archivo(s)\n`)
for (const a of doc.archivos) process.stdout.write(`- ${a.nombre} (${a.texto.length} caracteres)\n`)
process.stdout.write(`primeros 300 caracteres:\n${(doc.archivos.find((a) => a.texto)?.texto ?? '').slice(0, 300)}\n`)
