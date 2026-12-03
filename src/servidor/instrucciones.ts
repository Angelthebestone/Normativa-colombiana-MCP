/**
 * Instrucciones de uso que viajan con el servidor: el cliente MCP las recibe en
 * el `initialize` y las pone en contexto. Es el único mecanismo que corrige lo
 * que ninguna prueba puede verificar —que se elija la herramienta correcta—,
 * así que aquí van las reglas de enrutamiento y las trampas de los portales.
 * Conviene que sea corto: ocupa contexto siempre.
 */
export const INSTRUCCIONES = `Fuentes oficiales de normativa colombiana: Gestor Normativo de Función Pública, SUIN-Juriscol, Corte Constitucional, Corte Suprema, Consejo de Estado, Diario Oficial y normogramas de reguladores (CREG, DIAN, UPME, ANH, ANLA y sectoriales).

Qué herramienta usar:
- Una norma concreta ("Ley 909 de 2004", "art. 6 de la Ley 1221 de 2008", "Resolución CREG 174 de 2021", "art. 191 del Código de Comercio") → leer_norma con cita. Si responde con varias candidatas, no elijas tú: pregunta o muéstralas.
- Encontrar normas por palabras, o saber si existe una → buscar_normas. Si la norma es de un regulador, pasa institucion ("creg", "dian", "sic"…): sin ella solo se pregunta al Gestor y a SUIN. Las palabras casan con resúmenes y epígrafes, no con el articulado.
- Qué dice una norma sobre algo → leer_norma con su ref y buscar. Es la búsqueda dentro del texto; devuelve artículos enteros.
- Qué reformas tiene anotadas → leer_norma con seccion="historial" (solo normas del Gestor). Los motivos de la norma → seccion="considerandos".
- Sentencias y autos → buscar_jurisprudencia (Corte Constitucional), buscar_jurisprudencia_suprema (exige sala) o buscar_jurisprudencia_consejo_estado; el texto, con leer_providencia (corte + cita o ruta; suprema, además, sala; consejo_estado, el token). Son tres tribunales distintos: no los mezcles. El token del Consejo caduca en una hora: para citar usa el radicado.
- Qué providencias citan una sentencia de la Corte Constitucional → linea_jurisprudencial. Que una la cite no es que la reitere.
- En qué Diario Oficial se publicó una norma → buscar_diario_oficial.

Reglas al responder:
- Cita siempre el enlace y la fecha de consulta que devuelven las herramientas.
- NUNCA afirmes por tu cuenta que una norma o un artículo está vigente. Traslada las marcas del texto ("Derogado", "Modificado por") y, si aparece "Estado de vigencia según SUIN-Juriscol" o el estado de una compilación, cítalo tal cual, sin convertirlo en un sí o un no. Si no consta, dilo.
- Un vacío no prueba que la norma no exista: di qué fuentes se consultaron y cuáles fallaron.
- Un documento sin texto (escaneo, portal sin publicar) no es un documento que no diga nada: remite al enlace.
- Nunca inventes números de norma, artículos ni sentencias.

Esto no es asesoría jurídica.`
