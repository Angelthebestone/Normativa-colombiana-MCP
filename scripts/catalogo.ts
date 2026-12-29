/**
 * Valida el catálogo de fuentes sin arrancar el servidor ni tocar la red: claves repetidas, campos vacíos y claves que
 * FUENTES no sabe activar, que `descargar` no sabe guardar o que manifest.json y docs/configuracion.md no nombran. También comprueba que docs/fuentes.md esté al día.
 * Uso: `node scripts/catalogo.ts` (lo corre `npm run check`); con `--escribir` regenera docs/fuentes.md.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { CLAVES_REGISTRADAS, DESCRIPTORES } from '../src/catalogo.ts'
import { anexoDeCobertura } from '../src/fuentes/normas/catalogo.ts'
import { DESCARGA_DE } from '../src/herramientas/descargar/dominios.ts'
import { DOMINIOS, HERRAMIENTA_DE_DOMINIO } from '../src/nucleo/dominios/portal.ts'

const CAMPOS = ['clave', 'nombre', 'portal', 'cobertura', 'limitaciones'] as const

const claves = DESCRIPTORES.map((d) => d.clave)
const errores = DESCRIPTORES.flatMap((d, i) => {
  const quien = `la fuente "${d.clave.trim() || `(sin clave, ${d.nombre})`}"`
  return [
    ...(claves.indexOf(d.clave) < i ? [`${quien} está repetida`] : []),
    ...CAMPOS.filter((c) => !d[c].trim()).map((c) => `${quien} no declara ${c}`),
    ...(d.capacidades.length ? [] : [`${quien} no declara ninguna capacidad`]),
    ...(CLAVES_REGISTRADAS.has(d.clave) ? [] : [`${quien} no está en el registro de FUENTES`]),
  ]
})
const ficheros = ['manifest.json', 'docs/configuracion.md'].map((f) => [f, readFileSync(f, 'utf8')] as const)
errores.push(...ficheros.flatMap(([f, texto]) => [...CLAVES_REGISTRADAS].filter((c) => !new RegExp(`[ \`]${c}\\b`).test(texto)).map((c) => `${f} no nombra la clave "${c}" de FUENTES`)))

errores.push(
  ...DESCRIPTORES.filter((d) => !DESCARGA_DE[d.dominio].fuentes.has(d.clave) && !DESCARGA_DE[d.dominio].sinRef?.has(d.clave)).map(
    (d) => `la fuente "${d.clave}" (${d.dominio}) no tiene descarga: decláralo en src/herramientas/descargar/dominios.ts`,
  ),
)

const RUTA_DOC = 'docs/fuentes.md'
const celda = (texto: string): string => texto.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim()
const documento = [
  '# Fuentes oficiales',
  `El servidor consulta ${DESCRIPTORES.length} fuentes públicas. Esta página se genera del catálogo del código con \`node scripts/catalogo.ts --escribir\`: no la edites a mano.`,
  'La clave sirve para apagar la fuente con `FUENTES` y, en `norma`, para elegir la institución. Un agente conectado puede leer lo mismo en `catalogo://fuentes`.',
  ...DOMINIOS.map((dominio) =>
    [
      `## ${dominio} (herramienta \`${HERRAMIENTA_DE_DOMINIO[dominio]}\`)\n`,
      '| Fuente | Clave | Qué cubre | Qué no cubre |',
      '| --- | --- | --- | --- |',
      ...DESCRIPTORES.filter((d) => d.dominio === dominio).map((d) => `| [${celda(d.nombre)}](${d.portal}) | \`${d.clave}\` | ${celda(d.cobertura)} | ${celda(d.limitaciones)} |`),
    ].join('\n'),
  ),
  anexoDeCobertura(),
].join('\n\n')
if (process.argv.includes('--escribir')) writeFileSync(RUTA_DOC, `${documento}\n`)
else if (!existsSync(RUTA_DOC) || readFileSync(RUTA_DOC, 'utf8').trimEnd() !== documento) errores.push(`${RUTA_DOC} no coincide con el catálogo: regenéralo con «node scripts/catalogo.ts --escribir»`)

const dominios = [...new Set(DESCRIPTORES.map((d) => d.dominio))].map((x) => `${x} ${DESCRIPTORES.filter((d) => d.dominio === x).length}`)
process.stdout.write(`catálogo: ${DESCRIPTORES.length} fuentes (${dominios.join(', ')})\n`)
for (const e of errores) process.stderr.write(`ERROR catálogo: ${e}\n`)
if (errores.length) process.exitCode = 1
