export const GUIA = `# Guía de uso de \`norma\`

Lee una norma colombiana o lista normas (Gestor Normativo, SUIN-Juriscol, Senado y normogramas de reguladores). Las sentencias van en \`jurisprudencia\`; el Diario Oficial, en \`buscar_diario_oficial\`.

## Modos (la primera línea de la respuesta dice si es una lectura o una lista)
- **LEE**: \`tipo\`+\`numero\` (y \`anio\`) o \`ref\`, si hay UNA coincidencia. Con varias, las lista con su \`ref\` y no elige.
- **SOLO LISTA**: \`palabras\`, \`tema\`, o \`tipo\` o \`institucion\` sin \`numero\`. \`tema\` es la clasificación oficial del Gestor y no identifica una norma; donde no hay, se busca como palabras y se dice. Con \`institucion="anla"\`, \`tema\` elige las secciones temáticas de Eureka ("licencia ambiental", "cambio climatico", "biodiversidad"…), que agrupan también jurisprudencia y cartillas.
- **El año lo eliges tú**: las fuentes que publican por año (CREG, Superfinanciera, Supertransporte, MinDeporte, conceptos de la Auditoría, Gaceta de la SIC) piden \`anio\`.
- **Códigos por nombre en \`tipo\`**: "código de comercio", "código civil", "estatuto tributario", etc. El Código Civil se lee del Senado artículo por artículo.

## Dentro de una norma identificada
- \`articulos\`: artículos enteros y en ese orden (["5", "6"]); un anexo, por su rótulo ("Anexo 1"). Uno que no exista se informa sin tumbar los demás.
- \`paragrafos\` (con \`articulos\`): \`"sin"\` entrega el artículo sin sus parágrafos, \`"solo"\` solo sus parágrafos sin el cuerpo, y \`"2"\` o \`"1, transitorio 2"\` solo esos (\`"transitorio"\` = todos los transitorios). La respuesta dice qué se omitió y qué parágrafos tiene el artículo si pides uno que no existe.
- \`buscar\`: artículos que contienen todas las palabras significativas, comparadas como palabras completas («ser elegido» no casa dentro de «elegidos»); se ignoran las palabras vacías («de», «la», «y»…). Con \`exacto: true\` busca la frase literal, palabras vacías incluidas.
- \`seccion\`: \`"considerandos"\`, \`"historial"\` (reformas anotadas, solo Gestor; \`historial_desde\` = año) o \`"jurisprudencia"\` (providencias que SUIN-Juriscol registra sobre la norma, solo numeración nacional).
- \`desde\` y \`limite_caracteres\` (200-40.000, defecto 8.000): troceo; la respuesta trae escrita la llamada del trozo siguiente. El tope mide solo el texto normativo (no las notas, la cabecera ni los avisos); un artículo que lo supera se entrega entero y la respuesta lo dice. En un PDF escaneado \`desde\` es la PÁGINA y vuelven imágenes para que las lea el modelo, sin OCR.
- \`notas\`: \`"resumen"\` (defecto) agrupa las remisiones \`(Ver …)\` del editor en una línea \`Ver:\` por artículo («Leyes 1436, 1438 y 1474 de 2011; Sentencias C-221/92»); \`"completas"\` las deja literales donde las puso la fuente; \`"ninguna"\` las quita. Las marcas de modificación, derogatoria o adición del texto se conservan siempre. En los normogramas (DIAN, CREG…), salvo con \`"completas"\`, cada nota de vigencia queda sin el título citado de la norma que reforma y la «Legislación Anterior» se cuenta en vez de copiarse. Solo en lecturas: en una lista se rechaza.
- \`cabecera\`: por defecto la lectura empieza por el texto y cierra con una línea de procedencia (enlace oficial y fecha de consulta). Con \`cabecera: true\` añade al inicio la cita oficial, el nivel en la pirámide normativa, la vigencia publicada, las fechas, el medio de publicación y el PDF.

## Varias a la vez
- \`normas\`: hasta 10 elementos, cada uno con su identificación (\`tipo\`+\`numero\`+\`anio\`, \`ref\` o código) y su \`articulos\`, \`buscar\` o \`seccion\`; un elemento que falla sale con su error y los demás se leen. No se combina con parámetros sueltos salvo \`limite\`, \`limite_caracteres\`, \`notas\`, \`cabecera\`, \`exacto\` y \`paragrafos\`, que valen para todos.
- \`comparar: true\` con exactamente dos \`normas\` de UN artículo cada una: diferencia literal por párrafo y palabra (\`[-sale-] {+entra+}\`); no dice cuál prima ni cuál rige.

## Qué devuelve
Texto plano y compacto: párrafos de un salto, sin repetir avisos. La lectura cierra con el enlace oficial y la fecha de consulta; con \`cabecera: true\` añade la cita oficial, el nivel en la pirámide normativa (derivado del tipo) y lo que la ficha no publica. Un «OJO» marca una nota de la fuente que atribuye la reforma a una norma de rango inferior al de la reformada, o una fecha de publicación incoherente: la nota original se conserva. Un artículo con tablas, fórmulas o gráficos que el portal publica como imagen lo avisa y da el PDF. Nunca afirma vigencia: traslada la que publica la fuente y dice cuando no consta. Los normogramas (DIAN, CREG, Supersalud…) traen notas de vigencia, concordancias y doctrina junto a cada artículo; un archivo que el Gestor enlaza como anexo sale como nota con la \`ref\` (\`gestor_anexo:...\`) que lo lee.

## Ejemplos
- \`{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}\`
- \`{tipo:"código de comercio", articulos:["191"]}\`
- \`{tipo:"resolución", numero:"174", anio:"2021", institucion:"creg"}\`
- \`{palabras:"teletrabajo"}\`
- \`{tema:"teletrabajo"}\`
- \`{ref:"gestor:14861", buscar:"carrera administrativa"}\`
- \`{ref:"gestor:4125", articulos:["40"], notas:"completas", cabecera:true}\`
- \`{ref:"gestor:4125", buscar:"elegir y ser elegido", exacto:true}\`
- \`{tipo:"ley", numero:"100", anio:"1993", articulos:["33"], paragrafos:"2"}\`
- \`{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}\`
- \`{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}\`
`
