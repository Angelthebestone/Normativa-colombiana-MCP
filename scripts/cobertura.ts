/** Verifica que las 85 áreas jurídicas estén cubiertas por fuentes registradas o marcadas sin-fuente-publica con motivo. */
import { GENERALES, POR_INSTITUCION, RESPALDOS } from '../src/fuentes/normas/registro.ts'
import { adaptadores } from '../src/fuentes/sectorial/adaptador.ts'
import { COBERTURA } from '../src/nucleo/norma/cobertura.ts'
import { INSTITUCIONES } from '../src/nucleo/norma/instituciones.ts'
import { NOMBRE_FUENTE } from '../src/nucleo/respuesta/alcance.ts'

const TOTAL_AREAS = 85

// Fuentes concretas registradas (excluye la clave agrupadora `sectorial`, que no identifica una fuente individual).
const registradas = new Set<string>([
  ...GENERALES.map((f) => f.clave),
  ...RESPALDOS.map((f) => f.clave),
  ...POR_INSTITUCION.keys(),
  ...Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'sectorial'),
])

const errores: string[] = []
const vistas = new Set<string>()
const instituciones = new Set(INSTITUCIONES.map((i) => i.id))

for (const clave of POR_INSTITUCION.keys()) {
  if (!instituciones.has(clave)) {
    errores.push(`la fuente "${clave}" está en POR_INSTITUCION pero no en INSTITUCIONES`)
  }
}

if (COBERTURA.length !== TOTAL_AREAS) {
  errores.push(`se esperaban ${TOTAL_AREAS} áreas jurídicas y hay ${COBERTURA.length}`)
}

for (const entrada of COBERTURA) {
  if (!entrada.area.trim()) {
    errores.push('hay una entrada con nombre de área vacío')
    continue
  }
  if (vistas.has(entrada.area)) {
    errores.push(`área duplicada en el catálogo: "${entrada.area}"`)
    continue
  }
  vistas.add(entrada.area)

  if (entrada.estado === 'sin-fuente-publica') {
    if (!entrada.motivo.trim()) {
      errores.push(`"${entrada.area}": marca sin-fuente-publica sin motivo`)
    }
    continue
  }

  if (!entrada.fuentes.length) {
    errores.push(`"${entrada.area}": no declara ninguna fuente`)
  }
  if (!entrada.tiposDocumento.length) {
    errores.push(`"${entrada.area}": no declara ningún tipo documental`)
  }
  for (const f of entrada.fuentes) {
    if (!registradas.has(f)) {
      errores.push(`"${entrada.area}": referencia la fuente no registrada "${f}"`)
    }
  }
}

for (const a of adaptadores()) {
  for (const area of a.areas ?? []) {
    if (!vistas.has(area)) {
      errores.push(`el adaptador "${a.id}" declara un área que no está en el catálogo de cobertura: "${area}"`)
    }
  }
}

if (errores.length) {
  for (const e of errores) process.stderr.write(`ERROR cobertura: ${e}\n`)
  process.exitCode = 1
} else {
  const sinFuente = COBERTURA.filter((e) => e.estado === 'sin-fuente-publica').length
  process.stdout.write(`Cobertura verificada: ${COBERTURA.length} áreas (${COBERTURA.length - sinFuente} cubiertas, ${sinFuente} sin-fuente-publica), ${registradas.size} fuentes registradas.\n`)
}
