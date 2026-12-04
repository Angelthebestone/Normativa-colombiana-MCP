/**
 * Sonda de la relatoría de la SIC: imprime la consulta de Elasticsearch de tres casos y, con `--red`,
 * hace una búsqueda y una lectura reales. El ritmo de `pedir` separa las dos peticiones al mismo host.
 *
 *   node scripts/sonda-relatoria-sic.ts
 *   node scripts/sonda-relatoria-sic.ts --red
 */
import {
  buscar,
  construirConsulta,
  leerPorId,
  type FiltrosSic,
} from '../src/fuentes/jurisprudencia/sic/index.ts'

const CASOS: ReadonlyArray<{ readonly nombre: string; readonly filtros: FiltrosSic }> = [
  { nombre: 'texto libre', filtros: { texto: 'garantía del producto' } },
  {
    nombre: 'filtros de proceso, providencia y años, página 2',
    filtros: {
      tipoProceso: 'Proceso por competencia desleal',
      tipoProvidencia: 'Auto',
      desde: 2015,
      hasta: 2020,
      limite: 20,
      pagina: 2,
    },
  },
  { nombre: 'sin texto ni filtros: lo más reciente', filtros: {} },
]

for (const caso of CASOS) {
  process.stdout.write(`== ${caso.nombre}\n${JSON.stringify(construirConsulta(caso.filtros), null, 2)}\n\n`)
}

if (process.argv.includes('--red')) {
  const { total, items } = await buscar({
    texto: 'garantía',
    tipoProceso: 'Acción de protección al consumidor',
    limite: 3,
  })
  process.stdout.write(`== búsqueda real: ${total} resultados, ${items.length} en esta página\n`)
  for (const p of items) {
    process.stdout.write(`- ${p.tipoProvidencia} · ${p.fecha} · ${p.expediente} · ${p.url}\n`)
    process.stdout.write(`  ${p.tipoProceso}\n`)
    for (const tema of p.temas) {
      process.stdout.write(`  tema: ${tema.categoria} > ${tema.descriptor} > ${tema.restrictor}\n`)
    }
  }

  const primera = items[0]
  if (!primera) {
    process.stderr.write('La búsqueda real no devolvió providencias.\n')
    process.exitCode = 1
  } else {
    const doc = await leerPorId(primera.id)
    process.stdout.write(`== lectura real de ${doc.id}: ${doc.archivos.length} archivo(s)\n`)
    for (const archivo of doc.archivos) {
      process.stdout.write(`- ${archivo.nombre} (${archivo.texto.length} caracteres)\n`)
    }
    const conTexto = doc.archivos.find((archivo) => archivo.texto)
    process.stdout.write(`primeros 300 caracteres:\n${(conTexto?.texto ?? '').slice(0, 300)}\n`)
  }
}
