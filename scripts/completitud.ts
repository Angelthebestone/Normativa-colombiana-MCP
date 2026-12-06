/**
 * Compara, por portal, lo que trae la página de un documento con lo que el servidor devuelve al leerlo: si la página
 * tiene secciones de notas (vigencia, concordancias, doctrina…) o cajas vacías que llena JavaScript y la lectura no las
 * trae, el portal dice más de lo que el servidor cuenta. Sin `--red` no toca la red. Una petición de búsqueda y dos del
 * documento por portal, con el ritmo de siempre.
 *
 * @example node scripts/completitud.ts --red
 */
import type { Ref } from '../src/nucleo/norma/consulta.ts'

process.env['CACHE_DIR'] = 'off'

if (!process.argv.includes('--red')) {
  process.stdout.write('Completitud de lectura: ejecútala con --red para hacer las peticiones reales.\n')
  process.exit(0)
}

const { adaptador } = await import('../src/fuentes/sectorial/adaptador.ts')
await import('../src/fuentes/sectorial/registro.ts')
const { leerRef } = await import('../src/fuentes/normas/registro.ts')
const { pedir } = await import('../src/nucleo/http/index.ts')
const { cargar } = await import('../src/nucleo/parse/limpieza.ts')
const { sinTildes } = await import('../src/nucleo/parse/texto.ts')

// Lo que un normograma o un gestor jurídico suele publicar como anotación de un artículo.
const ETIQUETAS = [
  'concordancias',
  'doctrina concordante',
  'notas de vigencia',
  'notas del editor',
  'legislacion anterior',
  'jurisprudencia concordante',
] as const

type Caso = { readonly id: string; readonly texto: string } | { readonly id: string; readonly ref: Ref; readonly url: string }

const CASOS: ReadonlyArray<Caso> = [
  {
    id: 'dian',
    ref: { fuente: 'dian', link: 'decreto_1165_2019.htm' },
    url: 'https://normograma.dian.gov.co/dian/compilacion/docs/decreto_1165_2019.htm',
  },
  {
    id: 'creg',
    ref: { fuente: 'creg', ruta: 'docs/resolucion_creg_0174_2021.htm' },
    url: 'https://gestornormativo.creg.gov.co/gestor/entorno/docs/resolucion_creg_0174_2021.htm',
  },
  { id: 'supersalud', texto: 'plan decenal' },
  { id: 'mintic', texto: 'resolución 227' },
  { id: 'invima', texto: 'vacunacion' },
  { id: 'mineducacion', texto: 'resolución' },
  { id: 'cancilleria', texto: 'pasaporte' },
  { id: 'ansv', texto: 'resolución 912' },
  { id: 'minciencias', texto: 'resolución 0698' },
]

const VACIA_Y_OCULTA = /<(table|div|ul)\b[^>]*display:\s*none[^>]*>\s*<\/\1>/gi
const normal = (s: string): string => sinTildes(s).toLowerCase()
const esHtml = (url: string): boolean => !/\.(pdf|docx?|zip|xlsx?)(?:[?#]|$)/i.test(url)

let conPerdida = 0

async function primerDocumento(caso: { readonly id: string; readonly texto: string }): Promise<{ url: string; ref: Ref } | null> {
  const a = adaptador(caso.id)
  if (!a) {
    process.stdout.write(`${caso.id}: NO REGISTRADO
`)
    conPerdida++
    return null
  }
  const r = await a.buscar({ texto: caso.texto, limite: 3 })
  const x = r.items.find((i) => esHtml(i.url))
  if (!x) process.stdout.write(`${caso.id}: sin documento HTML que medir
`)
  return x ? { url: x.url, ref: { fuente: 'sectorial', entidad: caso.id, url: x.url } } : null
}

for (const caso of CASOS) {
  const primero = 'ref' in caso ? { url: caso.url, ref: caso.ref } : await primerDocumento(caso)
  if (!primero) continue
  const crudo = await pedir(primero.url, 90_000)
  const leida = await leerRef(primero.ref).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))
  if (leida instanceof Error) {
    process.stdout.write(`${caso.id}: no se pudo leer (${leida.name}: ${leida.message.slice(0, 140)})
`)
    continue
  }
  const { lectura } = leida
  const leido = normal([lectura.texto, ...lectura.ficha, ...(lectura.notas ?? []).map((n) => n.nota)].join('\n'))
  const visible = normal(cargar(crudo.cuerpo)('body').text())
  const enPagina = ETIQUETAS.filter((e) => visible.includes(e))
  const perdidas = enPagina.filter((e) => !leido.includes(e))
  const vacias = (crudo.cuerpo.match(VACIA_Y_OCULTA) ?? []).length
  const sinLlenar = vacias > 0 && !leido.includes('copiado tal cual') && !leido.includes('nota de')
  if (perdidas.length || sinLlenar) conPerdida++
  process.stdout.write(
    `${caso.id}: etiquetas en la página [${enPagina.join(', ') || '-'}]; no llegan a la lectura [${perdidas.join(', ') || '-'}]; ` +
      `cajas ocultas vacías ${vacias}${sinLlenar ? ' (SIN LLENAR)' : ''}\n  ${primero.url}\n`,
  )
}

process.stdout.write(`\n${conPerdida ? `${conPerdida} portal(es) con contenido que la lectura no trae` : 'Sin pérdidas medidas'}.\n`)
process.exit(conPerdida ? 1 : 0)
