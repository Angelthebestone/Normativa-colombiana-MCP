# Spec Delta

## Purpose

Permite buscar y leer proyectos de ley, acto legislativo, decreto y resolución en sus portales oficiales, sin que un proyecto pueda confundirse con una norma expedida.

## ADDED Requirements

### Requirement: Proyectos solo cuando se piden
La herramienta `norma` SHALL aceptar `proyectos: true` para buscar o leer proyectos. Sin ese parámetro, la respuesta SHALL ser la misma que antes de existir. Con él, SHALL consultar solo fuentes de proyectos.

#### Scenario: Búsqueda de proyectos de ley
- **WHEN** un cliente llama a `norma` con `proyectos: true`, `tipo: "ley"` y `palabras: "educación"`
- **THEN** recibe proyectos con número, título, estado publicado, fuente, enlace y `ref`, y ninguna ley expedida

#### Scenario: Consulta normal sin cambios
- **WHEN** un cliente pide la Ley 909 de 2004 sin `proyectos`
- **THEN** la respuesta es idéntica a la de la versión 2.2.0

#### Scenario: Parámetro que no aplica
- **WHEN** se combina `proyectos: true` con `comparar` o `seccion`
- **THEN** la llamada se rechaza, dice qué parámetros admite el modo y no consulta ningún portal

### Requirement: Rótulo de proyecto
Toda respuesta con proyectos SHALL decir al principio que es un proyecto y no una norma vigente, y SHALL trasladar el estado literal con la fuente que lo publica. SHALL NOT deducir que un proyecto fue expedido.

#### Scenario: Lectura de un proyecto
- **WHEN** un cliente lee la `ref` de un proyecto
- **THEN** la primera línea lo rotula como proyecto y el estado aparece como «según» su fuente

#### Scenario: Cámara y Senado publican estados distintos
- **WHEN** las dos cámaras publican estados diferentes del mismo proyecto
- **THEN** la respuesta muestra ambos con su fuente y no elige uno

#### Scenario: Proyecto convertido en ley
- **WHEN** la fuente publica el número de la ley resultante
- **THEN** la respuesta lo da como dato de esa fuente e indica cómo leer la ley con `norma`

### Requirement: Vacío distinguido de error
Una fuente que responda con un mensaje de error, un bloqueo o una forma inesperada SHALL aparecer como fallo, no como ausencia de proyectos.

#### Scenario: El Senado devuelve error con la forma de un vacío
- **WHEN** el portal responde sin éxito y el mensaje no es el de búsqueda sin resultados
- **THEN** la respuesta nombra el fallo del Senado y muestra lo que sí respondieron las demás fuentes

### Requirement: Sin datos de participantes
La lectura de un proyecto de decreto o resolución SHALL ofrecer solo el borrador y la memoria justificativa. Los comentarios y suscripciones de ciudadanos SHALL NOT leerse, listarse ni descargarse.

#### Scenario: Expediente con comentarios
- **WHEN** el expediente del portal contiene ficheros de comentarios con nombres
- **THEN** la respuesta no los menciona por su nombre ni da enlace a ellos
