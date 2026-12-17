/** Guía extensa del recurso `guia://buscar_diario_oficial`: preserva filtros, volumen y advertencias. */
export const GUIA = `# Guía de uso de \`buscar_diario_oficial\`

Lista los Diarios Oficiales publicados (Imprenta Nacional): número, tipo de edición (Ordinaria, Extraordinaria, Especial, Oficio o Tributario) y fecha de publicación. Sirve para saber qué salió publicado y cuándo, incluso el mismo día, antes de que el Gestor Normativo lo catalogue.

## Filtros
- \`diario\`: número del diario (ej. \`"53.640"\`); identifica uno solo.
- \`desde\` y \`hasta\`: fechas de publicación (\`"2026-09-01"\` o \`"01/09/2026"\`).
- \`tipo\`+\`numero\` de una norma: encuentra el diario que la publicó (\`tipo="ley", numero="2466"\` devuelve el 53.160). \`tipo\` sin \`numero\`, o \`numero\` sin \`tipo\`, se rechaza: el portal no los filtra. \`anio\` (con \`tipo\` y \`numero\`) acota a los diarios publicados ese año o en enero del siguiente: un número de decreto se repite cada año (el Decreto 2663 sale en 40 diarios).

## Volumen
Sin filtros trae los últimos 100 diarios; el portal los sirve de 10 en 10 y \`limite\` (por defecto 20, máximo 50) recorta los más recientes. La respuesta dice cuántos coinciden y cuántos faltan.

## Qué devuelve
Una lista numerada de texto plano, con la fecha de consulta y una sola línea de cierre. Un diario se cita por su número y su fecha («Diario Oficial No. 50.649 del 09/07/2018») y se abre por su número en https://svrpubindc.imprenta.gov.co/diario/index.xhtml.

## Qué NO dice
El listado no dice qué normas contiene cada diario ni trae su texto. Para saber si una norma concreta salió, búscala por tipo y número (\`tipo="ley"\`, \`numero="2466"\`): eso devuelve el diario que la publicó, no su articulado. El texto se lee con \`norma\` en el Gestor Normativo, que puede tardar días en catalogarla; para buscarla por materia, \`norma\` con \`palabras\`.

El PDF de cada diario (el botón «Ver Diario») no tiene enlace estable: la URL la firma la sesión del portal y sin su cookie responde 404 (medido), así que no se entrega como citable; pesa entre 2,8 y 15 MB.

Un vacío no prueba que la norma no exista: prueba que este listado no la muestra. Los filtros del portal son exactos: el número de diario o de norma va sin año, las fechas son las de publicación (no las de expedición) y un diario aparece el mismo día de su publicación o el siguiente.
`
