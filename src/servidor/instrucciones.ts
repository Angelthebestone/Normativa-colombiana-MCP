// Viaja en initialize para guiar la elección de herramienta; debe ser corta porque ocupa contexto siempre.
const CABECERA = 'Fuentes oficiales de normativa, jurisprudencia y contratación pública de Colombia (ver catalogo://fuentes).'

const LINEA_DE: Readonly<Record<string, string>> = {
  norma:
    '- norma: lee o lista leyes, decretos, códigos (por nombre en tipo), resoluciones y conceptos de reguladores. Con tipo+numero+anio o ref lee; con palabras, tema o sin numero solo lista; buscar busca dentro de una norma identificada; normas (hasta 10) lee en lote y comparar=true contrasta dos artículos. Guía: guia://norma.',
  jurisprudencia:
    '- jurisprudencia: lista o lee providencias de Corte Constitucional, Corte Suprema (sala obligatoria), Consejo de Estado y SIC (corte obligatoria). seccion="citada_por" (solo Constitucional) lista citantes; providencias (hasta 10) lee en lote. Guía: guia://jurisprudencia.',
  buscar_diario_oficial:
    '- buscar_diario_oficial: lista ediciones del Diario Oficial por número, fechas o tipo+numero de norma; no trae articulado ni PDF estable. Guía: guia://buscar_diario_oficial.',
  contratacion:
    '- contratacion: busca contratos publicados en SECOP II por palabras, entidad o contratista (nombre o NIT) y lee su ficha con la ref del listado. Guía: guia://contratacion.',
}

const REGLAS = `Reglas:
- Cita siempre enlace oficial y fecha de consulta.
- NUNCA afirmes vigencia por tu cuenta: traslada literal las marcas del texto y el estado publicado (SUIN o compilación); si no consta, dilo. Un contrato publicado no prueba su ejecución ni su estado.
- Un vacío no prueba inexistencia: nombra fuentes consultadas y fallidas.
- Un escaneo o documento sin texto remite al enlace; nunca inventes números ni sentencias.
- Esto no es asesoría jurídica.`

export type EstadoInstalacion = {
  readonly activas: ReadonlyArray<string>
  /** Una línea por herramienta omitida, con el control que la apagó. */
  readonly omitidas: ReadonlyArray<string>
  /** Nombres de las fuentes apagadas con FUENTES. */
  readonly apagadas: ReadonlyArray<string>
}

function desactivado(e: EstadoInstalacion): string {
  const partes = [
    ...(e.omitidas.length ? [`Herramientas omitidas: ${e.omitidas.join('; ')}.`] : []),
    ...(e.apagadas.length ? [`Fuentes desactivadas: ${e.apagadas.join(', ')}.`] : []),
  ]
  if (!partes.length) return ''
  return (
    `\n\nEn esta instalación el operador DESACTIVÓ lo siguiente. ${partes.join(' ')} Lo apagado no existe aquí y ` +
    'ninguna otra herramienta lo consulta: que no aparezcan resultados no dice nada sobre lo que publica; dilo así si la pregunta lo necesita.'
  )
}

export function instrucciones(e: EstadoInstalacion): string {
  const herramientas = e.activas.map((h) => LINEA_DE[h]).filter((l) => l !== undefined)
  return `${CABECERA}\n\nHerramientas:\n${herramientas.join('\n')}\n\n${REGLAS}${desactivado(e)}`
}
