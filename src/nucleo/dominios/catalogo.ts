/** Reglas del catálogo único de fuentes: qué descriptor se admite y cómo se presenta en `catalogo://fuentes`. */
import type { DescriptorFuente } from './tipos.ts'

const CAMPOS_TEXTO = ['clave', 'nombre', 'portal', 'cobertura', 'limitaciones'] as const

/**
 * Lo que impide registrar el catálogo: claves repetidas, campos vacíos, sin capacidades o acceso no público.
 * `registradas` son las claves que el servidor sabe activar o apagar con FUENTES. O(n) con un Set.
 */
export function erroresDeCatalogo(
  descriptores: ReadonlyArray<DescriptorFuente>,
  registradas: ReadonlySet<string>,
): string[] {
  const errores: string[] = []
  const vistas = new Set<string>()
  for (const d of descriptores) {
    const quien = d.clave.trim() || `(sin clave, ${d.nombre})`
    if (vistas.has(d.clave)) errores.push(`la fuente "${quien}" está repetida`)
    vistas.add(d.clave)
    for (const campo of CAMPOS_TEXTO) {
      if (!d[campo].trim()) errores.push(`la fuente "${quien}" no declara ${campo}`)
    }
    if (!d.capacidades.length) errores.push(`la fuente "${quien}" no declara ninguna capacidad`)
    if (d.acceso !== 'publico') {
      errores.push(`la fuente "${quien}" tiene acceso "${d.acceso}": solo se admiten fuentes públicas`)
    }
    if (!registradas.has(d.clave)) errores.push(`la fuente "${quien}" no está en el registro de FUENTES`)
  }
  return errores
}

/** El arranque no sigue con un catálogo inválido: una fuente con credenciales no debe llegar a consultarse. */
export function validarCatalogo(descriptores: ReadonlyArray<DescriptorFuente>, registradas: ReadonlySet<string>): void {
  const errores = erroresDeCatalogo(descriptores, registradas)
  if (errores.length) throw new Error(`catálogo de fuentes inválido: ${errores.join('; ')}.`)
}

export function lineaDeDescriptor(d: DescriptorFuente, activa: boolean): string {
  return (
    `- ${d.nombre} (\`${d.clave}\`, ${activa ? 'activa' : 'desactivada por FUENTES'}; acceso ${d.acceso}): ` +
    `${d.cobertura} Limitaciones: ${d.limitaciones} Capacidades: ${d.capacidades.join(', ')}. Portal: ${d.portal}`
  )
}

type TextoCatalogo = {
  readonly descriptores: ReadonlyArray<DescriptorFuente>
  readonly activa: (clave: string) => boolean
  /** Herramienta de cada dominio presente, para decir cómo se consulta la fuente. */
  readonly herramientaDe: (dominio: DescriptorFuente['dominio']) => string | undefined
  readonly anexo: string
}

/** `catalogo://fuentes`: una sección por dominio, derivada de los descriptores, más el anexo de cobertura. */
export function textoDeCatalogo(t: TextoCatalogo): string {
  const dominios = [...new Set(t.descriptores.map((d) => d.dominio))]
  const secciones = dominios.map((dominio) => {
    const herramienta = t.herramientaDe(dominio)
    const titulo = `## Dominio ${dominio}${herramienta ? ` (herramienta \`${herramienta}\`)` : ' (sin herramienta en esta instalación)'}`
    const lineas = t.descriptores.filter((d) => d.dominio === dominio).map((d) => lineaDeDescriptor(d, t.activa(d.clave)))
    return [titulo, ...lineas].join('\n')
  })
  return [
    '# Catálogo de fuentes oficiales',
    'Cada fuente declara dominio, acceso, cobertura, limitaciones y capacidades. Solo se registran fuentes de acceso público. ' +
      'En `norma`, las instituciones se eligen con `institucion` y su clave.',
    ...secciones,
    t.anexo,
  ].join('\n\n')
}
