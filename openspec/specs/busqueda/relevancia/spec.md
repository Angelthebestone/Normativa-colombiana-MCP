# busqueda/relevancia Specification

## Purpose

Mejora la pertinencia y precisión de las búsquedas de normas y jurisprudencia para que las consultas con varias palabras no devuelvan resultados dominados por un solo término ni coincidencias por subcadena.

## Requirements

### Requirement: `palabras` del Gestor prioriza todas las palabras significativas
La búsqueda por `palabras` en el Gestor SHALL priorizar los documentos que contienen todas las palabras significativas y SHALL NOT encabezar resultados que no las contienen. Si el portal amplía la consulta con OR, la respuesta SHALL anunciarlo y ordenar los resultados por número de coincidencias.

#### Scenario: Protección de defensores de derechos humanos
- **WHEN** se busca `palabras: "protección defensores derechos humanos"` en el Gestor
- **THEN** los Decretos 1066 de 2015 y 4065 de 2011 aparecen entre los primeros resultados o la respuesta explica que el portal no los devuelve, y no encabezan normas ajenas como la Ley 2244 de 2022

#### Scenario: Ampliación con OR anunciada
- **WHEN** el portal no encuentra todas las palabras y amplía con OR
- **THEN** la respuesta dice que amplió la búsqueda y ordena primero los documentos que cubren más palabras

### Requirement: `palabras` en la Corte Constitucional no se reduce a una sola palabra
La búsqueda por palabras con varios términos en la Corte Constitucional SHALL consultar más de un término clave cuando el portal reduzca la consulta a uno y SHALL combinar o priorizar los resultados. SHALL NOT presentar como equivalentes los resultados dominados por una sola palabra sin advertirlo.

#### Scenario: Consulta larga de protección
- **WHEN** se busca `palabras: "esquema de protección Unidad Nacional de Protección riesgo extraordinario"` con `desde: "2023-01-01"`
- **THEN** la búsqueda usa varios términos clave y devuelve providencias pertinentes al conjunto, no 1229 resultados dominados solo por «esquema»

#### Scenario: Consulta que sí se amplía
- **WHEN** la consulta se amplía por falta de resultados exactos
- **THEN** la respuesta explica qué términos usó y advierte que la cobertura es amplia

### Requirement: `buscar` ignora palabras vacías y compara palabras completas
`buscar` en la lectura de normas y providencias SHALL ignorar palabras vacías (artículos, preposiciones y conjunciones), comparar palabras completas y ofrecer `exacto` booleano para buscar la frase literal. SHALL NOT contar una palabra por aparecer dentro de otra ni exigir palabras vacías para encontrar una frase.

#### Scenario: Frase encontrada sin palabras vacías
- **WHEN** se busca `buscar: "variación de las situaciones que generaron el nivel de riesgo"` en la T-394 de 2025
- **THEN** la respuesta encuentra el bloque correspondiente aunque ignore «de», «las», «que» y «el»

#### Scenario: Palabra completa
- **WHEN** se busca `buscar: "ser elegido"`
- **THEN** no se cuentan como coincidencias las apariciones de «elegidos» que no contienen la palabra completa «elegido»

#### Scenario: Frase exacta
- **WHEN** se busca con `exacto: true` una frase de varias palabras
- **THEN** solo se devuelven bloques que contienen la frase literal, con las palabras vacías incluidas
