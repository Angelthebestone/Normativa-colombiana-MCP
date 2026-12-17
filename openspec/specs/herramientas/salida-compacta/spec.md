# herramientas/salida-compacta Specification

## Purpose

Define el formato de salida compacto de `norma`, `jurisprudencia` y `buscar_diario_oficial` para reducir tokens sin perder articulado, referencias oficiales ni advertencias críticas.

## Requirements

### Requirement: Párrafos separados por un solo salto de línea
Las respuestas de lectura de `norma` y `jurisprudencia` SHALL separar bloques y párrafos con un solo salto de línea y SHALL NOT dejar líneas en blanco entre párrafos ni entre rótulo y texto. El contenido normativo, los numerales, la puntuación y el orden SHALL conservarse sin cambios.

#### Scenario: Lectura de un artículo
- **WHEN** se lee el artículo 5 de la Ley 909 de 2004
- **THEN** cada párrafo empieza en la línea siguiente sin línea vacía intermedia, y el texto de cada párrafo conserva las mismas palabras y numerales

#### Scenario: Sección de una providencia
- **WHEN** se lee una providencia con secciones
- **THEN** el rótulo de sección y su primer párrafo se separan con un salto de línea simple, no con una línea en blanco

### Requirement: Unir saltos de línea duros dentro del párrafo
Los saltos de línea simples dentro de un mismo párrafo SHALL unirse con un espacio, salvo cuando separen numerales, literales o incisos. Los nombres de magistrados y las oraciones partidas por la relatoría SHALL quedar en una sola línea.

#### Scenario: Nombre partido
- **WHEN** la relatoría trae «JUAN\nCARLOS HENAO PEREZ» dentro de un párrafo
- **THEN** la salida muestra «JUAN CARLOS HENAO PEREZ» en una sola línea

#### Scenario: Oración partida
- **WHEN** la relatoría trae «1. La\nSala Novena…» dentro del mismo párrafo
- **THEN** la salida une «La» y «Sala Novena» con un espacio y conserva el salto de línea antes del numeral 1

### Requirement: Notas de referencia agrupadas en una línea `Ver:`
Las notas `(Ver …)` asociadas a lo leído SHALL consolidarse por tipo y año en una línea `Ver:` con artículos entre paréntesis, sin repetir notas ni referencias. Los plurales SHALL usar «Leyes 1436, 1438, 1448 y 1474 de 2011» y las sentencias «Sentencias C-221/92, C-478/92, C-1187/00», preservando el orden de aparición.

#### Scenario: Cuatro leyes del mismo año
- **WHEN** la lectura trae «(Ver Ley 1436 de 2011)», «(Ver Ley 1438 de 2011)», «(Ver Ley 1448 de 2011)» y «(Ver Ley 1474 de 2011)»
- **THEN** la salida muestra «Ver: Leyes 1436, 1438, 1448 y 1474 de 2011.» y no repite las cuatro notas separadas

#### Scenario: Leyes con artículos y sentencias
- **WHEN** la lectura trae Ley 5 de 1992 (arts. 230, 231 y 232), Ley 104 de 1993 (art. 6), Ley 282 de 1996, Ley 387 de 1997, Ley 418 de 1997 (art. 6), varias leyes de 2011 y sentencias C-221/92, C-478/92 y C-1187/00
- **THEN** la línea `Ver:` las agrupa en ese formato con punto y coma entre grupos y sin duplicar ninguna

#### Scenario: Misma norma citada con artículos distintos
- **WHEN** una norma se cita en varias notas con artículos distintos
- **THEN** la línea `Ver:` la muestra una vez con sus artículos deduplicados, por ejemplo «(arts. 230, 231 y 232)»

### Requirement: Control de notas en la lectura
`norma` y `jurisprudencia` SHALL aceptar `notas` en lectura con valores `resumen` (por defecto, línea `Ver:` compacta), `completas` (notas literales de la fuente) y `ninguna` (omite las notas de referencia). El parámetro SHALL rechazarse en modos distintos de lectura y las notas completas SHALL NOT cargarse por defecto.

#### Scenario: Notas por defecto
- **WHEN** un cliente lee un artículo sin indicar `notas`
- **THEN** recibe la línea `Ver:` compacta y no las notas literales extensas

#### Scenario: Notas completas
- **WHEN** un cliente lee el mismo artículo con `notas: "completas"`
- **THEN** recibe las notas literales originales de la fuente, con la misma información que la línea compacta

#### Scenario: Notas desactivadas
- **WHEN** un cliente lee el artículo con `notas: "ninguna"`
- **THEN** no aparecen las notas `(Ver …)` ni la línea `Ver:` y el texto normativo permanece completo

#### Scenario: Notas en modo lista
- **WHEN** un cliente envía `notas` en una llamada de listado o búsqueda
- **THEN** la respuesta rechaza el parámetro y explica que solo se admite en lectura

### Requirement: Sin lista duplicada de menciones
Las respuestas SHALL NOT incluir una lista `Este texto menciona:` que repita referencias ya presentes en el texto o en la línea `Ver:`. Toda referencia que se muestre fuera del cuerpo SHALL aparecer una sola vez y en el orden de aparición.

#### Scenario: Artículo con notas visibles
- **WHEN** se lee el artículo 5 de la Ley 909 de 2004 con las notas visibles
- **THEN** la respuesta no termina con «Este texto menciona: Sentencia C-673 de 2015» si esa referencia ya está en el texto o en `Ver:`

#### Scenario: Referencias fuera del cuerpo
- **WHEN** una referencia detectada no aparece en el texto normativo
- **THEN** se muestra una sola vez en la línea `Ver:` y no se repite en otra lista

### Requirement: Lectura sin cabecera extensa por defecto
Por defecto, la lectura de `norma` y `jurisprudencia` SHALL empezar por el texto o la sección pedida y omitir la línea de modo y la cabecera extensa: título, fuente, URL, `ref`, cita oficial, nivel, fechas, medio de publicación y PDF. SHALL conservar las advertencias críticas compactas y una sola línea final de procedencia con título, fuente, URL y `ref`.

#### Scenario: Constitución por defecto
- **WHEN** se lee la Constitución Política con la llamada por defecto
- **THEN** al inicio no aparece «Lectura de una norma.», «Cita oficial:», «Nivel:», «Fecha de Expedición:», «Medio de Publicación:» ni «PDF:», y al final hay una línea con título, fuente, URL y `ref`

#### Scenario: Advertencia crítica visible
- **WHEN** la norma tiene una advertencia crítica como «AÚN NO RIGE» o páginas ilegibles
- **THEN** la advertencia aparece una vez en una línea compacta y el texto empieza directamente después

### Requirement: Cabecera completa bajo pedido
Un parámetro booleano `cabecera` SHALL valer `false` por defecto; con `true` la lectura SHALL devolver la cabecera extensa con cita oficial, nivel, estado de vigencia, fechas, medio de publicación y PDF. La línea compacta de procedencia SHALL bastar para verificar la fuente sin pedir la cabecera.

#### Scenario: Cabecera completa explícita
- **WHEN** un cliente repite la lectura con `cabecera: true`
- **THEN** recibe la cabecera extensa completa y los mismos datos de procedencia que antes estaban por defecto

### Requirement: Cabecera compacta al paginar
Al paginar una lectura con `desde`, cada trozo posterior SHALL llevar como máximo una línea de cabecera con `ref`, rango de bloques y continuación; SHALL NOT repetir la cita, el título extendido ni los avisos fijos ya mostrados. La instrucción de continuación SHALL indicar la llamada exacta siguiente sin frases largas.

#### Scenario: Segundo trozo de una norma larga
- **WHEN** se lee el segundo trozo de una norma con `desde`
- **THEN** la cabecera cabe en una línea con `ref`, rango y la llamada de continuación, y no repite la cita completa ni el aviso de entrada en vigencia

### Requirement: Alcance, avisos fijos y advertencias una sola vez
Las advertencias fijas (SUIN no disponible, alcance de fuentes y descargo) SHALL aparecer una sola vez por respuesta y en una línea compacta; SHALL NOT repetirse por artículo ni por trozo. La línea de alcance de `jurisprudencia` y `citada_por` SHALL nombrar solo la corte o fuente consultada y SHALL NOT enumerar las fuentes no consultadas en cada respuesta.

#### Scenario: Jurisprudencia sin lista de 37 fuentes
- **WHEN** se consulta una providencia de la Corte Constitucional
- **THEN** la respuesta nombra la Corte Constitucional como fuente y no incluye la lista larga «NO consulté …» con las demás fuentes

#### Scenario: SUIN no disponible
- **WHEN** SUIN no responde y se leen dos artículos de una norma
- **THEN** la advertencia «Vigencia: no consta (SUIN no disponible)» aparece una vez en la respuesta y no dos veces ni dentro de cada artículo

#### Scenario: Constitución sin aviso SUIN
- **WHEN** se lee la Constitución Política
- **THEN** la respuesta no incluye la advertencia de SUIN porque esa lectura no depende de SUIN

### Requirement: Cierre compacto del Diario Oficial
`buscar_diario_oficial` SHALL reemplazar los párrafos fijos de cierre por una línea compacta por respuesta; la explicación extensa SHALL vivir en `guia://buscar_diario_oficial`. SHALL conservar los avisos específicos de vacío, límite y filtro inválido.

#### Scenario: Resultado normal del Diario Oficial
- **WHEN** la búsqueda devuelve diarios
- **THEN** el cierre ocupa una sola línea y la explicación extendida se lee en la guía del recurso

#### Scenario: Vacío del Diario Oficial
- **WHEN** la búsqueda no devuelve diarios
- **THEN** se conserva el aviso específico de que un vacío no prueba que la norma no exista

### Requirement: Límite de caracteres respetado frente a notas y artículos
El límite `limite_caracteres` SHALL medirse sobre el texto normativo mostrado y SHALL respetarse; las notas compactas, la cabecera y los avisos SHALL NOT consumirlo ni empujar el articulado al siguiente trozo. Si un artículo supera por sí mismo el límite, la respuesta SHALL informar su tamaño real y ofrecer continuación o ampliación del límite; SHALL NOT devolverlo como si respetara el límite.

#### Scenario: Artículo 29 con límite de 3000
- **WHEN** se lee el artículo 29 de la Constitución con `limite_caracteres: 3000`
- **THEN** el texto normativo devuelto no supera 3000 caracteres, las notas no lo hacen crecer hasta ~9000 y no hay lista de menciones duplicada

#### Scenario: Artículo 240 del Estatuto Tributario
- **WHEN** se lee el artículo 240 del Estatuto Tributario con `limite_caracteres: 3000` y el artículo mide unos 13.000 caracteres
- **THEN** la respuesta dice que el artículo mide aproximadamente 13.000 caracteres y supera el límite, y ofrece cómo continuar o ampliar el límite hasta el máximo permitido

#### Scenario: Varios artículos con notas
- **WHEN** se piden varios artículos y el primero tiene muchas notas
- **THEN** las notas no desplazan al segundo artículo fuera del trozo pedido

### Requirement: Artículo inexistente con sugerencia compacta
Cuando `articulos` pide un número inexistente, la respuesta SHALL sugerir los artículos más cercanos por prefijo, por ejemplo `2.4.1.9.*`, y SHALL NOT enumerar 40 rótulos seguidos de «N más». Si la sugerencia es aproximada, SHALL etiquetarla como aproximada.

#### Scenario: Artículo 2.4.1.9.99 inexistente
- **WHEN** se pide el artículo 2.4.1.9.99 y no existe
- **THEN** la respuesta sugiere los artículos cercanos por prefijo y no lista 40 rótulos completos
