/** Genera el texto de `catalogo://fuentes` a partir de los registros de fuentes activas y la matriz de 85 áreas. */
import { COBERTURA } from '../../nucleo/norma/cobertura.ts'
import { activa, NOMBRE_FUENTE } from '../../nucleo/respuesta/alcance.ts'
import { adaptadores } from '../sectorial/adaptador.ts'
import { GENERALES, POR_INSTITUCION, RESPALDOS } from './registro.ts'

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
    `- ${NOMBRE_FUENTE['corte']} (\`corte\`): \`jurisprudencia\` con \`corte="constitucional"\``,
    `- ${NOMBRE_FUENTE['suprema']} (\`suprema\`): \`jurisprudencia\` con \`corte="suprema"\``,
    `- ${NOMBRE_FUENTE['consejo']} (\`consejo\`): \`jurisprudencia\` con \`corte="consejo_estado"\``,
    `- ${NOMBRE_FUENTE['sic_relatoria']} (\`sic_relatoria\`): \`jurisprudencia\` con \`corte="sic"\``,
    `- ${NOMBRE_FUENTE['diario']} (\`diario\`): \`buscar_diario_oficial\``,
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
  else lineas.push('Ninguna: las 85 áreas tienen al menos una fuente pública asignada en el catálogo.')

  return lineas.join('\n')
}
