/** Guía extensa del recurso `guia://buscar_diario_oficial`: preserva filtros, volumen y advertencias. */
export const GUIA = `# Guía de uso de \`buscar_diario_oficial\`

Lista los Diarios Oficiales publicados (Imprenta Nacional): número, tipo de edición (Ordinaria, Extraordinaria, Especial, Oficio o Tributario) y fecha de publicación. Sirve para saber qué salió publicado y cuándo, incluso el mismo día, antes de que el Gestor Normativo lo catalogue.

## Filtros
- \`diario\`: número del diario (ej. \`"53.640"\`); identifica uno solo.
- \`desde\` y \`hasta\`: fechas de publicación (\`"2026-09-01"\` o \`"01/09/2026"\`).
- \`tipo\`+\`numero\` de una norma: encuentra el diario que la publicó (\`tipo="ley", numero="2466"\` devuelve el 53.160). \`tipo\` sin \`numero\`, o \`numero\` sin \`tipo\`, se rechaza: el portal no los filtra.

## Volumen
Sin filtros trae los últimos 100 diarios; el portal los sirve de 10 en 10 y \`limite\` (por defecto 20, máximo 50) recorta los más recientes. La respuesta dice cuántos coinciden y cuántos faltan.

## Qué devuelve
Una lista numerada de texto plano, con la fecha de consulta. NO dice qué normas contiene cada diario ni trae su texto, y el PDF del diario no tiene enlace estable (la URL la firma la sesión del portal). Un vacío no prueba que la norma no exista. Para el texto de una norma usa \`norma\` con \`tipo\`, \`numero\` y \`anio\`; para buscarla por materia, \`norma\` con \`palabras\`.
`
