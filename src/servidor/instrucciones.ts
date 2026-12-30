import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

const CABECERA = 'Fuentes oficiales de normativa, jurisprudencia, contratación, empresas, registros de personas y datos abiertos de Colombia (ver catalogo://fuentes).'

const LINEA_DE: Readonly<Record<string, string>> = {
  norma: '- norma: leyes, decretos, códigos (por nombre en tipo), resoluciones y conceptos. Con tipo+numero+anio o ref lee; con palabras, tema o sin numero lista; buscar busca dentro; normas (hasta 10) lee en lote y comparar=true contrasta dos; proyectos=true busca proyectos. Guía: guia://norma.',
  jurisprudencia: '- jurisprudencia: providencias de Corte Constitucional, Corte Suprema (sala obligatoria), Consejo de Estado, SIC, JEP, Supersociedades y laudos CCB (corte obligatoria). seccion="citada_por" (solo Constitucional) lista citantes; providencias (hasta 10) lee en lote. Guía: guia://jurisprudencia.',
  buscar_diario_oficial: '- buscar_diario_oficial: ediciones del Diario Oficial por número, fechas o tipo+numero de norma; sin articulado. Guía: guia://buscar_diario_oficial.',
  contratacion: '- contratacion: contratos de SECOP II (o SECOP I con fuente="secop_i") por palabras, entidad, contratista, valor o departamento; fuente multas, proponentes o paa; ficha con ref. Guía: guia://contratacion.',
  empresa: '- empresa: empresas por nombre; ficha por nit o ref, una sección por fuente. Guía: guia://empresa.',
  persona: '- persona: registros profesionales, sanciones y cargos públicos por nombre o registro; nunca por cédula. Guía: guia://persona.',
  datos: '- datos: busca datasets públicos, indicadores territoriales y trámites del Estado, y los lee con ref. Guía: guia://datos.',
  comercio_exterior: '- comercio_exterior: arancel, impuestos, requisitos y sanciones de un código para exportar a EE. UU., UE, China, México o Brasil, o importar a Colombia; no suma tasas. Guía: guia://comercio_exterior.',
  descargar: '- descargar: guarda en disco hasta 10 documentos por su ref (o tipo, numero y anio); no devuelve el texto. Guía: guia://descargar.',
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

type Prompt = { readonly nombre: string; readonly titulo: string; readonly descripcion: string; readonly argumentos: ReadonlyArray<string>; readonly texto: (...valores: ReadonlyArray<string>) => string }

const PROMPTS: ReadonlyArray<Prompt> = [
  {
    nombre: 'normas-sobre',
    titulo: '¿Qué normas aplican sobre un tema?',
    descripcion: 'Busca la normativa aplicable a un tema y explica por qué aplica cada una.',
    argumentos: ['tema'],
    texto: (tema) =>
      `¿Qué normas colombianas aplican sobre "${tema}"? Usa norma con palabras, y para las más relevantes léelas con norma por su ref y busca dentro con buscar para decirme qué disponen sobre el tema. Cita siempre con enlace.`,
  },
  {
    nombre: 'sigue-vigente',
    titulo: '¿Esta norma sigue vigente?',
    descripcion: 'Revisa el texto en busca de derogatorias y modificaciones.',
    argumentos: ['norma'],
    texto: (norma) =>
      `¿"${norma}" sigue vigente? Léela con norma: traslada el estado que publique la fuente y las marcas de derogatoria o modificación del texto; con seccion="historial" verás las reformas anotadas. Dime qué encontraste y advierte con claridad si no puedes confirmarlo.`,
  },
  {
    nombre: 'explicar-sencillo',
    titulo: 'Explícame esta norma en lenguaje sencillo',
    descripcion: 'Resume una norma sin jerga, para cualquier persona.',
    argumentos: ['norma'],
    texto: (norma) =>
      `Explícame "${norma}" en lenguaje sencillo, sin jerga jurídica: qué regula, a quién aplica y qué obliga. Consúltala primero con norma y cita los artículos con su enlace.`,
  },
  {
    nombre: 'comparar-normas',
    titulo: 'Compara dos normas',
    descripcion: 'Contrasta el alcance de dos normas.',
    argumentos: ['primera', 'segunda'],
    texto: (primera, segunda) =>
      `Compara "${primera}" y "${segunda}": qué regula cada una, en qué se solapan y en qué se contradicen. Consulta ambas y cita con enlaces.`,
  },
  {
    nombre: 'aclarar-consulta',
    titulo: 'Aclarar una consulta ambigua',
    descripcion: 'Haz las preguntas precisas antes de consultar una norma.',
    argumentos: ['consulta'],
    texto: (consulta) =>
      `Antes de responder a "${consulta}", si falta algún dato, pregunta lo siguiente:\n1. ¿Qué año de la norma necesitas? (el número solo no identifica la norma: "Decreto 1072" son varios)\n2. ¿Qué jurisdicción aplica? (nacional, sectorial, de una alta corte…)\n3. ¿Qué sector o entidad está involucrado?\n4. ¿Buscas texto, vigencia, historial o jurisprudencia?\n5. ¿Necesitas la norma completa o solo un artículo?\nHaz solo las preguntas que falten; no repitas las que ya estén respondidas. Luego consulta con las herramientas de este MCP.`,
  },
]

export function registrarPrompts(server: McpServer): void {
  for (const { nombre, titulo, descripcion, argumentos, texto } of PROMPTS) {
    const argsSchema = Object.fromEntries(argumentos.map((a) => [a, z.string()]))
    server.registerPrompt(nombre, { title: titulo, description: descripcion, argsSchema }, (valores) => ({
      messages: [{ role: 'user', content: { type: 'text', text: texto(...argumentos.map((a) => String(valores[a]))) } }],
    }))
  }
}
