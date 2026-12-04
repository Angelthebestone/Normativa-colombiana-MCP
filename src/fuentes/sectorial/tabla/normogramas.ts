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
  // Medido el 2026-10-14: JSON sin sesión; 671 con texto=vacunacion; «No se encontraron resultados.» llega con 200.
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
  // Medido el 2026-10-14: los documentos viven en .../men/compilacion/compilacion/docs/ (las otras rutas dan 404).
  apiBase: 'https://normograma.info/prueba-men/buscador/',
  docsBase: 'https://normograma.info/men/compilacion/compilacion/docs/',
  soportaAnio: true,
})

export const cancilleria = adaptadorNormograma({
  id: 'cancilleria',
  nombre: 'Ministerio de Relaciones Exteriores',
  sector: 'relaciones exteriores, pasaportes, visas y asuntos consulares',
  portal: 'https://www.cancilleria.gov.co/normograma/compilacion/herramientas_busqueda.html',
  tiposDocumento: ['Leyes', 'Decretos', 'Resoluciones', 'Circulares', 'Conceptos'],
  advertencia:
    'Esta fuente NO es solo lo que emite la Cancillería: es la compilación jurídica del sector de relaciones ' +
    'exteriores que su normograma indexa (leyes y decretos de la Presidencia, resoluciones y actos de otras ' +
    'entidades del sector). El campo "tipo" dice de qué se trata; no asumas que todo es un acto de la ' +
    'Cancillería. El buscador responde, pero los documentos viven en www.cancilleria.gov.co, que devuelve 403 ' +
    'con el desafío «Just a moment» de Cloudflare a la lectura automática (medido el 2026-12-04): buscar_normas ' +
    'devuelve el enlace oficial y leer_norma NO descarga el texto; ábrelo en el navegador o busca la misma ' +
    'norma por tipo, número y año sin institución. El buscador solo da el AÑO de cada acto, no el día ni el ' +
    'mes. No publica vigencia.',
  // Medido el 2026-12-04: JSON sin sesión; «pasaporte» → 485 resultados en 3,2 s; el clausulado de año filtra (2020, 35 actos).
  apiBase: 'https://normograma.info/prueba-mre/buscador/',
  // Medido el 2026-12-04: un link real del buscador (resolucion_minrelaciones_3959_2020.htm) responde 403 de Cloudflare aquí.
  docsBase: 'https://www.cancilleria.gov.co/normograma/compilacion/docs/',
  soportaAnio: true,
  lectura: {
    modo: 'bloqueada',
    razon:
      'el portal responde 403 con el desafío «Just a moment» de Cloudflare a toda lectura automática (medido el 2026-12-04).',
    sugerencia:
      'Para leer el texto desde aquí, busca la misma norma por tipo, número y año sin institución: la cascada consultará el Gestor Normativo y SUIN-Juriscol.',
  },
})

export const mintic = adaptadorNormograma({
  id: 'mintic',
  nombre: 'Ministerio de Tecnologías de la Información y las Comunicaciones',
  sector: 'TIC: telecomunicaciones, espectro, gobierno digital y servicios postales',
  portal: 'https://normograma.mintic.gov.co/mintic/compilacion/herramientas_busqueda.html',
  tiposDocumento: ['Leyes', 'Decretos', 'Resoluciones', 'Circulares', 'Conceptos'],
  advertencia:
    'Esta fuente NO es solo lo que emite el MinTIC: es la compilación jurídica del sector que su normograma ' +
    'indexa (leyes y decretos de la Presidencia, resoluciones y conceptos de otras entidades del sector, y actos ' +
    'de la DIAN). Medido el 2026-12-04: la búsqueda «resolucion» devuelve, entre otros, la Resolución 227 de ' +
    '2025 de la DIAN. El campo "tipo" dice de qué se trata; no asumas que todo es un acto del MinTIC. Una ' +
    'búsqueda amplia descarga varios MB y tarda decenas de segundos (medido el 2026-12-04: «resolucion», 3,8 MB ' +
    'y 16 s): acota con texto o año y usa limite. Los documentos son páginas HTML: su texto se lee con ' +
    'leer_norma. El buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia.',
  // Medido el 2026-12-04: JSON sin sesión; el clausulado de año devuelve resultados (año 2015, 10 actos).
  apiBase: 'https://normograma.info/prueba-mintic/buscador/',
  // Medido el 2026-12-04: un link del buscador (decreto_2640_2022.htm) responde 200 en esta ruta.
  docsBase: 'https://normograma.mintic.gov.co/mintic/compilacion/docs/',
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
  // Medido el 2026-10-14: este motor NO acepta el clausulado de año; el del INVIMA y el del MEN sí.
  apiBase: 'https://normograma.info/prueba-sns/buscador/',
  docsBase: 'https://normograma.supersalud.gov.co/compilacion/docs/',
  soportaAnio: false,
})
