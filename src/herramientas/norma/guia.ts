/** Guía extensa del recurso `guia://norma`: preserva modos, combinaciones, ejemplos y advertencias. */
export const GUIA = `# Guía de uso de \`norma\`

Lee una norma colombiana o lista normas (Gestor Normativo, SUIN-Juriscol, Senado y normogramas de reguladores). Las sentencias van en \`jurisprudencia\`; el Diario Oficial, en \`buscar_diario_oficial\`.

## Modos (la primera línea de la respuesta dice si es una lectura o una lista)
- **LEE**: \`tipo\`+\`numero\` (y \`anio\`) o \`ref\`, si hay UNA coincidencia. Con varias, las lista con su \`ref\` y no elige.
- **SOLO LISTA**: \`palabras\`, \`tema\`, o \`tipo\` o \`institucion\` sin \`numero\`. \`tema\` es la clasificación oficial del Gestor y no identifica una norma; donde no hay, se busca como palabras y se dice. Con \`institucion="anla"\`, \`tema\` elige las secciones temáticas de Eureka ("licencia ambiental", "cambio climatico", "biodiversidad"…), que agrupan también jurisprudencia y cartillas.
- **Códigos por nombre en \`tipo\`**: "código de comercio", "código civil", "estatuto tributario", etc. El Código Civil se lee del Senado artículo por artículo.

## Dentro de una norma identificada
- \`articulos\`: artículos enteros y en ese orden (["5", "6"]); un anexo, por su rótulo ("Anexo 1"). Uno que no exista se informa sin tumbar los demás.
- \`buscar\`: artículos que contienen todas las palabras.
- \`seccion\`: \`"considerandos"\`, \`"historial"\` (reformas anotadas, solo Gestor; \`historial_desde\` = año) o \`"jurisprudencia"\` (providencias que SUIN-Juriscol registra sobre la norma, solo numeración nacional).
- \`desde\` y \`limite_caracteres\` (200-40.000, defecto 8.000): troceo; la respuesta trae escrita la llamada del trozo siguiente. En un PDF escaneado \`desde\` es la PÁGINA y vuelven imágenes para que las lea el modelo, sin OCR.

## Varias a la vez
- \`normas\`: hasta 10 elementos, cada uno con su identificación (\`tipo\`+\`numero\`+\`anio\`, \`ref\` o código) y su \`articulos\`, \`buscar\` o \`seccion\`; un elemento que falla sale con su error y los demás se leen. No se combina con parámetros sueltos salvo \`limite\` y \`limite_caracteres\`.
- \`comparar: true\` con exactamente dos \`normas\` de UN artículo cada una: diferencia literal por párrafo y palabra (\`[-sale-] {+entra+}\`); no dice cuál prima ni cuál rige.

## Qué devuelve
Texto plano con enlace oficial y fecha de consulta; la lectura añade la cita oficial, el nivel en la pirámide normativa (derivado del tipo) y lo que la ficha no publica. Nunca afirma vigencia: traslada la que publica la fuente y dice cuando no consta. Los normogramas (DIAN, CREG, Supersalud…) traen notas de vigencia, concordancias y doctrina junto a cada artículo; un archivo que el Gestor enlaza como anexo sale como nota con la \`ref\` (\`gestor_anexo:...\`) que lo lee.

## Ejemplos
- \`{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}\`
- \`{tipo:"código de comercio", articulos:["191"]}\`
- \`{tipo:"resolución", numero:"174", anio:"2021", institucion:"creg"}\`
- \`{palabras:"teletrabajo"}\`
- \`{tema:"teletrabajo"}\`
- \`{ref:"gestor:14861", buscar:"carrera administrativa"}\`
- \`{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}\`
- \`{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}\`
`
