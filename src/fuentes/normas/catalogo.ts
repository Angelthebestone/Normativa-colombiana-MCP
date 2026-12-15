/** Genera el texto de `catalogo://fuentes` a partir de los registros de fuentes activas y la matriz de 85 áreas. */
import { COBERTURA } from '../../nucleo/norma/cobertura.ts'
import { activa, NOMBRE_FUENTE } from '../../nucleo/respuesta/alcance.ts'
import { adaptadores } from '../sectorial/adaptador.ts'
import { GENERALES, POR_INSTITUCION, RESPALDOS } from './registro.ts'

const CLAVES_DE_NORMA: ReadonlySet<string> = new Set([
  ...GENERALES.map((f) => f.clave),
  ...RESPALDOS.map((f) => f.clave),
  ...POR_INSTITUCION.keys(),
  'gestor',
  'sectorial',
])

const INVOCACION_FUERA_DE_NORMA: Readonly<Record<string, string>> = {
  corte: '`jurisprudencia` con `corte="constitucional"`',
  suprema: '`jurisprudencia` con `corte="suprema"`',
  consejo: '`jurisprudencia` con `corte="consejo_estado"`',
  sic_relatoria: '`jurisprudencia` con `corte="sic"`',
  diario: '`buscar_diario_oficial`',
}

export function catalogoDeFuentes(): string {
  const lineas: string[] = [
    '# Catálogo de fuentes oficiales',
    '',
    '## Fuentes generales (cascada de `norma`)',
    ...GENERALES.map((f) => `- ${f.nombre} (\`${f.clave}\`): ${activa(f.clave) ? 'activa' : 'desactivada por FUENTES'}`),
    '',
    '## Respaldos de norma nacional',
    ...RESPALDOS.map((f) => `- ${f.nombre} (\`${f.clave}\`): ${activa(f.clave) ? 'activa' : 'desactivada por FUENTES'}`),
    '',
    '## Instituciones seleccionables con `norma` (`institucion`)',
  ]

  const porSectorial = new Map(adaptadores().map((a) => [a.id, a]))
  for (const [clave, fuente] of POR_INSTITUCION.entries()) {
    const adaptador = porSectorial.get(clave)
    const estado = activa(clave) ? 'activa' : 'desactivada por FUENTES'
    const detalle = adaptador
      ? ` — ${adaptador.sector}; tipos: ${adaptador.tiposDocumento.join(', ')}; ${adaptador.portal}`
      : ''
    lineas.push(`- \`${clave}\` (${fuente.nombre}, ${estado})${detalle}`)
  }

  lineas.push(
    '',
    '## Jurisprudencia y Diario Oficial',
    ...Object.entries(NOMBRE_FUENTE)
      .filter(([clave]) => !CLAVES_DE_NORMA.has(clave))
      .map(([clave, nombre]) => `- ${nombre} (\`${clave}\`): ${INVOCACION_FUERA_DE_NORMA[clave] ?? `\`${clave}\``}`),
    '',
    `## Cobertura por área jurídica (${COBERTURA.length} áreas)`,
  )

  const sinFuente: string[] = []
  for (const entrada of COBERTURA) {
    if (entrada.estado === 'sin-fuente-publica') {
      sinFuente.push(`- ${entrada.area}: sin-fuente-publica — ${entrada.motivo}`)
      continue
    }
    lineas.push(`- ${entrada.area}: ${entrada.fuentes.join(', ')} (tipos: ${entrada.tiposDocumento.join(', ')})`)
  }

  lineas.push('', '## Áreas sin fuente pública dedicada')
  if (sinFuente.length) lineas.push(...sinFuente)
  else lineas.push(`Ninguna: las ${COBERTURA.length} áreas tienen al menos una fuente pública asignada en el catálogo.`)

  return lineas.join('\n')
}
