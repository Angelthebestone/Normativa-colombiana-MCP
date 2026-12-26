const CABECERA = 'Fuentes oficiales de normativa, jurisprudencia, contratación, empresas, registros de personas y datos abiertos de Colombia (ver catalogo://fuentes).'

const LINEA_DE: Readonly<Record<string, string>> = {
  norma: '- norma: leyes, decretos, códigos (por nombre en tipo), resoluciones y conceptos. Con tipo+numero+anio o ref lee; con palabras, tema o sin numero lista; buscar busca dentro; normas (hasta 10) lee en lote y comparar=true contrasta dos. Guía: guia://norma.',
  jurisprudencia: '- jurisprudencia: providencias de Corte Constitucional, Corte Suprema (sala obligatoria), Consejo de Estado, SIC, JEP, Supersociedades y laudos CCB (corte obligatoria). seccion="citada_por" (solo Constitucional) lista citantes; providencias (hasta 10) lee en lote. Guía: guia://jurisprudencia.',
  buscar_diario_oficial: '- buscar_diario_oficial: ediciones del Diario Oficial por número, fechas o tipo+numero de norma; sin articulado. Guía: guia://buscar_diario_oficial.',
  contratacion: '- contratacion: contratos de SECOP II (o SECOP I con fuente="secop_i") por palabras, entidad, contratista, valor o departamento; fuente multas, proponentes o paa; ficha con ref. Guía: guia://contratacion.',
  empresa: '- empresa: empresas por nombre; ficha por nit o ref, una sección por fuente. Guía: guia://empresa.',
  persona: '- persona: registros profesionales, sanciones y cargos públicos por nombre o registro; nunca por cédula. Guía: guia://persona.',
  datos: '- datos: busca datasets públicos, indicadores territoriales y trámites del Estado, y los lee con ref. Guía: guia://datos.',
}

const REGLAS = `Reglas:
- Cita siempre enlace oficial y fecha de consulta.
- NUNCA afirmes vigencia por tu cuenta: traslada literal las marcas del texto y el estado publicado (SUIN o compilación); si no consta, dilo. Un contrato publicado no prueba su ejecución ni su estado.
- Un vacío no prueba inexistencia: nombra fuentes consultadas y fallidas.
- Un escaneo o documento sin texto remite al enlace; nunca inventes números ni sentencias.
- Esto no es asesoría jurídica.`

type EstadoInstalacion = { readonly activas: ReadonlyArray<string>; readonly omitidas: ReadonlyArray<string>; readonly apagadas: ReadonlyArray<string>; readonly ignorado: ReadonlyArray<string> }

function desactivado({ omitidas, apagadas }: EstadoInstalacion): string {
  const partes = [omitidas.length && `Herramientas omitidas: ${omitidas.join('; ')}.`, apagadas.length && `Fuentes desactivadas: ${apagadas.join(', ')}.`].filter(Boolean)
  if (!partes.length) return ''
  return `\n\nEn esta instalación el operador DESACTIVÓ lo siguiente. ${partes.join(' ')} Lo apagado no existe aquí y ninguna otra herramienta lo consulta: que no aparezcan resultados no dice nada sobre lo que publica; dilo así si la pregunta lo necesita.`
}

export function instrucciones(e: EstadoInstalacion): string {
  const ignorado = e.ignorado.length ? `\n\nConfiguración con errores, díselo a la persona: ${e.ignorado.join(' ')}` : ''
  const herramientas = e.activas.flatMap((h) => LINEA_DE[h] ?? []).join('\n') || 'Ninguna: están todas apagadas.'
  return `${CABECERA}\n\nHerramientas:\n${herramientas}\n\n${REGLAS}${desactivado(e)}${ignorado}`
}
