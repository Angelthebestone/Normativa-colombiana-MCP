import { type Eleccion, elegidasDe } from './lista.ts'
import { type DescriptorFuente, type Dominio, DOMINIOS, HERRAMIENTA_DE_DOMINIO } from './portal.ts'
import { activa, eleccionDeFuentes } from '../respuesta/alcance.ts'

// La herramienta que usa las fuentes de los demás dominios y no tiene las suyas; se apaga con la misma variable.
const SIN_DOMINIO = 'descargar'

let eleccion: Eleccion | undefined

const eleccionDeDominios = (): Eleccion => (eleccion ??= elegidasDe('DOMINIOS', { elegibles: [...DOMINIOS, SIN_DOMINIO], implicita: 'norma', ejemplos: ['jurisprudencia,contratacion', '-contratacion'] }))

/** Lo que se ignoró de FUENTES y DOMINIOS; lanza si alguna de las dos no se puede aplicar. */
export const avisosDeControles = (): ReadonlyArray<string> => [eleccionDeFuentes(), eleccionDeDominios()].flatMap((e) => e.aviso ?? [])

/** Por qué no se publica `descargar`; nada si se publica. */
export const omisionDeDescargar = (): string | undefined => (eleccionDeDominios().activas.has(SIN_DOMINIO) ? undefined : `${SIN_DOMINIO} (apagada con DOMINIOS)`)

/** Por qué no se publica la herramienta de un dominio en esta instalación; nada si se publica. */
export function omisionDe(dominio: Dominio, fuentes: ReadonlyArray<string>): string | undefined {
  const quien = `${HERRAMIENTA_DE_DOMINIO[dominio]} (dominio ${dominio}`
  if (!eleccionDeDominios().activas.has(dominio)) return `${quien} apagado con DOMINIOS)`
  return fuentes.some(activa) ? undefined : `${quien} sin fuentes activas en FUENTES)`
}

const lineaDe = (d: DescriptorFuente): string =>
  `- ${d.nombre} (\`${d.clave}\`, ${activa(d.clave) ? 'activa' : 'desactivada por FUENTES'}; acceso publico): ${d.cobertura} Limitaciones: ${d.limitaciones} Capacidades: ${d.capacidades.join(', ')}. Portal: ${d.portal}`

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
