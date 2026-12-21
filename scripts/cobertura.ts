/** Verifica que las 85 áreas jurídicas estén cubiertas por fuentes registradas. */
import { GENERALES, POR_INSTITUCION, RESPALDOS } from '../src/fuentes/normas/registro.ts'
import { COBERTURA } from '../src/nucleo/norma/cobertura.ts'
import { INSTITUCIONES } from '../src/nucleo/norma/instituciones.ts'
import { NOMBRE_FUENTE } from '../src/nucleo/respuesta/alcance.ts'

const TOTAL_AREAS = 85

// La clave agrupadora `sectorial` no identifica una fuente concreta.
const registradas = new Set([...GENERALES, ...RESPALDOS].map((f) => f.clave).concat(...POR_INSTITUCION.keys(), ...Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'sectorial')))
const instituciones = new Set(INSTITUCIONES.map((i) => i.id))
const areas = COBERTURA.map((c) => c.area)

const errores = [
  ...[...POR_INSTITUCION.keys()].filter((k) => !instituciones.has(k)).map((k) => `la fuente "${k}" está en POR_INSTITUCION pero no en INSTITUCIONES`),
  ...(areas.length === TOTAL_AREAS ? [] : [`se esperaban ${TOTAL_AREAS} áreas jurídicas y hay ${areas.length}`]),
  ...COBERTURA.flatMap(({ area, fuentes, tipos }, i) => [
    ...(area.trim() ? [] : ['hay una entrada con nombre de área vacío']),
    ...(areas.indexOf(area) < i ? [`área duplicada en el catálogo: "${area}"`] : []),
    ...(fuentes.length ? [] : [`"${area}": no declara ninguna fuente`]),
    ...(tipos.length ? [] : [`"${area}": no declara ningún tipo documental`]),
    ...fuentes.filter((f) => !registradas.has(f)).map((f) => `"${area}": referencia la fuente no registrada "${f}"`),
  ]),
]
for (const e of errores) process.stderr.write(`ERROR cobertura: ${e}\n`)
if (errores.length) process.exitCode = 1
else process.stdout.write(`Cobertura verificada: ${areas.length} áreas, ${registradas.size} fuentes registradas.\n`)
