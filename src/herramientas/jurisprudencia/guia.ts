export const GUIA = `# Guía de uso de \`jurisprudencia\`

Lista o lee providencias de la Corte Constitucional, la Corte Suprema, el Consejo de Estado, la SIC, la JEP y la Supersociedades, y laudos arbitrales de la Cámara de Comercio de Bogotá. Las normas se leen con \`norma\`; el Diario Oficial, con \`buscar_diario_oficial\`.

## Modos (la primera línea de la respuesta dice si es una lectura o una lista)
- **LEE**, con identificación estructurada:
  - \`constitucional\`: \`tipo\` (C, T, SU, A o sus nombres)+\`numero\`+\`anio\`, o la \`ruta\` de una lista.
  - \`suprema\`: \`ruta\` de sus listas y \`sala\` (obligatoria, la misma de la lista).
  - \`consejo_estado\`: \`id\` de sus listas (\`<radicado>:<64 hex>\`) o \`radicado\` de 23 dígitos (devuelve las providencias tituladas de ese proceso; no lee ni pagina).
  - \`sic\`: \`id\` de sus listas o \`expediente\` (\`"21-266213"\`; si hay una lee, con varias lista).
  - \`jep\`: \`ruta\` de sus listas (el PDF publicado).
  - \`ccb\` y \`supersociedades\`: \`id\` de sus listas.
- **SOLO LISTA**: \`palabras\` o \`tema\`. \`tema\` es el tesauro oficial en la SIC; donde no hay, busca las palabras y lo dice.
- La JEP exige palabras; la CCB y la Supersociedades sin ellas listan lo más reciente y filtran con \`desde\`/\`hasta\`. En la Supersociedades \`tipo\` es \`"sentencia"\` (defecto) o \`"concepto"\`, que no es jurisprudencia.
- \`corte\` es obligatoria en la llamada simple; en un lote va en cada elemento. Una combinación que no aplica se rechaza con el ejemplo que funciona, no se ignora.

## Dentro de una providencia
- \`seccion\`: \`encabezado\`, \`antecedentes\`, \`consideraciones\` (motivación de la mayoría), \`decision\`, \`anexos\` (lo que va tras las firmas, solo Constitucional), \`salvamentos\`, \`aclaraciones\` (votos particulares: NO son doctrina de la Sala) o \`notas\` (\`"resuelve"\` equivale a \`decision\` y \`"considerandos"\` a \`consideraciones\`); \`"citada_por"\` (solo Constitucional) lista quién la cita en vez de leerla.
- \`buscar\`: bloques con todas las palabras significativas, comparadas como palabras completas y sin palabras vacías (ignora \`seccion\` diciéndolo). \`desde\` y \`limite_caracteres\` (200-40.000, defecto 8.000): troceo por bloques.
- \`notas\`: \`"resumen"\` (defecto) agrupa las remisiones \`(Ver …)\` en una línea \`Ver:\`; \`"completas"\` las deja literales; \`"ninguna"\` las quita.
- \`cabecera\`: por defecto el texto va primero y cierra una línea de procedencia; \`cabecera: true\` añade la cabecera y la estructura de partes.

## En una lista
\`desde\` y \`hasta\` filtran por fecha \`AAAA-MM-DD\` o año \`AAAA\` (año entero; la SIC filtra solo por año; la Suprema usa \`anio\` y el Consejo de Estado no filtra por fecha), \`pagina\` recorre resultados, \`sala\` es obligatoria en la Suprema, \`magistrado\` filtra ponente en la Suprema, \`tipo_proceso\` filtra en la SIC (\`consumidor\`, \`competencia_desleal\`, \`propiedad_industrial\`, \`competencia_y_propiedad\`) y \`exacto\` pide frase exacta en Suprema y Consejo (activa por defecto en búsqueda; inactiva en lectura). La Constitucional pagina en bloques de 100 y cada salto puede perder el documento del índice 100: la respuesta lo declara. Su relatoría no filtra por tipo: el total es de todos los tipos y la respuesta dice cuántos del bloque son del tipo pedido.

## Varias a la vez
\`providencias\`: hasta 10, cada una con su \`corte\`, su identificación y su \`seccion\` o \`buscar\`; un elemento que falla sale con su error y los demás se leen.

## Qué devuelve
Texto plano y compacto con enlace oficial y fecha de consulta; el alcance de fuentes se limita a la corte consultada. Nunca afirma vigencia; los votos particulares no son doctrina de la Sala y la respuesta lo dice.

## Ejemplos
- \`{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}\`
- \`{corte:"constitucional", palabras:"teletrabajo", desde:"2024-01-01", limite:5}\`
- \`{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"citada_por"}\`
- \`{corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}\`
- \`{corte:"consejo_estado", radicado:"11001-03-28-000-2022-00132-00"}\`
- \`{corte:"sic", tema:"garantía legal"}\`
- \`{corte:"sic", expediente:"21-266213"}\`
- \`{corte:"jep", palabras:"amnistía de iure"}\`
- \`{corte:"ccb", palabras:"cláusula penal arrendamiento", desde:"2023"}\`
- \`{corte:"supersociedades", palabras:"abuso del derecho de voto"}\`
- \`{providencias:[{corte:"constitucional", tipo:"C", numero:"337", anio:"2011", seccion:"decision"}, {corte:"sic", expediente:"21-266213"}]}\`
`
