/**
 * Los tres normogramas de Avance Jurídico: INVIMA, Ministerio de Educación y
 * Supersalud. Solo cambian la base de la API, la de los documentos, el catálogo
 * de tipos y si el motor acepta el clausulado de año.
 */
import { adaptadorNormograma } from '../normograma.ts'

export const invima = adaptadorNormograma({
  id: 'invima',
  nombre: 'INVIMA',
  sector: 'Salud — vigilancia sanitaria de medicamentos, alimentos y dispositivos médicos',
  portal: 'https://normograma.invima.gov.co/compilacion/herramientas_busqueda.html',
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Concepto', 'Sentencia'],
  advertencia:
    'Esta fuente NO es solo lo que emite el INVIMA: es la compilación jurídica completa del sector salud que ' +
    'el buscador de su normograma indexa (leyes, decretos y resoluciones del Ministerio de Salud, conceptos, ' +
    'jurisprudencia de las altas cortes, y las actas de las salas especializadas del propio INVIMA). El campo ' +
    '"tipo" de cada resultado dice de qué se trata; no asumas que todo es un acto del INVIMA. Los documentos son ' +
    'PDF o páginas HTML: el texto de las páginas HTML se lee con leer_norma. El ' +
    'buscador solo da el AÑO de cada acto, no el día ni el mes — para la fecha completa hay que abrir la ficha. ' +
    'No publica vigencia.',
  // Medido el 2026-10-14 leyendo `compilacion/main_invima.js`: la app Angular
  // llama aquí y recibe JSON sin sesión; `texto=vacunacion` da 671 y el cuerpo
  // literal «No se encontraron resultados.» llega con 200 cuando no hay nada.
  apiBase: 'https://normograma.info/prueba-invima/buscador/',
  docsBase: 'https://normograma.invima.gov.co/compilacion/docs/',
  soportaAnio: true,
})

export const mineducacion = adaptadorNormograma({
  id: 'mineducacion',
  nombre: 'Ministerio de Educación Nacional',
  sector: 'Educación: preescolar, básica, media y superior',
  portal: 'https://normograma.info/men/compilacion/index.html',
  tiposDocumento: ['Resoluciones', 'Circulares', 'Directivas', 'Conceptos'],
  advertencia:
    'Esta fuente NO es solo lo que emite el Ministerio de Educación: es la compilación jurídica del sector ' +
    'educación que su normograma indexa (leyes, decretos de la Presidencia, resoluciones de otros ministerios, ' +
    'del ICETEX y del ICFES, acuerdos de universidades públicas, conceptos y jurisprudencia de las altas ' +
    'cortes). Los campos "tipo" y el epígrafe dicen de qué se trata; no asumas que todo es un acto del MEN. El ' +
    'buscador devuelve como mucho 10.000 resultados por consulta: afina el texto o el año si la consulta es ' +
    'amplia. Los documentos son páginas HTML: su texto se lee con leer_norma. El ' +
    'buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia como dato.',
  // Medido el 2026-10-14 en `compilacion/compilacion/main_MEN.js`; los
  // documentos viven en `.../men/compilacion/compilacion/docs/` (las otras
  // rutas dan 404).
  apiBase: 'https://normograma.info/prueba-men/buscador/',
  docsBase: 'https://normograma.info/men/compilacion/compilacion/docs/',
  soportaAnio: true,
})

export const supersalud = adaptadorNormograma({
  id: 'supersalud',
  nombre: 'Superintendencia Nacional de Salud',
  sector: 'Salud: aseguramiento, prestación de servicios y protección al usuario',
  portal: 'https://normograma.supersalud.gov.co/compilacion/herramientas_busqueda.html',
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular', 'Concepto'],
  advertencia:
    'Esta fuente NO es solo lo que emite la Supersalud: es la compilación jurídica del sector salud que el ' +
    'normograma de la entidad indexa (leyes, decretos y resoluciones del Ministerio de Salud, conceptos y ' +
    'jurisprudencia de las altas cortes), con varias entidades en el campo "entidad" de cada resultado. El ' +
    'campo "tipo" dice de qué se trata; no asumas que todo es un acto de la Supersalud. Los documentos son ' +
    'PDF o páginas HTML: el texto de las páginas HTML se lee con leer_norma. El ' +
    'buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia.',
  // Medido el 2026-10-14 en `compilacion/main_sns.js`; este motor NO acepta el
  // clausulado de año (el del INVIMA y el del MEN sí).
  apiBase: 'https://normograma.info/prueba-sns/buscador/',
  docsBase: 'https://normograma.supersalud.gov.co/compilacion/docs/',
  soportaAnio: false,
})
