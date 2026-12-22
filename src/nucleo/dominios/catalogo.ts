import { activaComoFuente } from '../respuesta/alcance.ts'
import { HERRAMIENTA_DE_DOMINIO, type DescriptorFuente } from './tipos.ts'

const lineaDe = (d: DescriptorFuente): string =>
  `- ${d.nombre} (\`${d.clave}\`, ${activaComoFuente(d.clave) ? 'activa' : 'desactivada por FUENTES'}; acceso publico): ${d.cobertura} Limitaciones: ${d.limitaciones} Capacidades: ${d.capacidades.join(', ')}. Portal: ${d.portal}`

export function textoDeCatalogo(descriptores: ReadonlyArray<DescriptorFuente>, herramientaActiva: (nombre: string) => boolean, anexo: string): string {
  const secciones = [...new Set(descriptores.map((d) => d.dominio))].map((dominio) => {
    const herramienta = HERRAMIENTA_DE_DOMINIO[dominio]
    const donde = herramientaActiva(herramienta) ? `herramienta \`${herramienta}\`` : 'sin herramienta en esta instalación'
    return [`## Dominio ${dominio} (${donde})`, ...descriptores.filter((d) => d.dominio === dominio).map(lineaDe)].join('\n')
  })
  return [
    '# Catálogo de fuentes oficiales',
    'Cada fuente declara dominio, acceso, cobertura, limitaciones y capacidades. Solo se registran fuentes de acceso público. En `norma`, las instituciones se eligen con `institucion` y su clave; `gestor` y `suin` son generales, se consultan solas y no van en `institucion`.',
    ...secciones,
    anexo,
  ].join('\n\n')
}
