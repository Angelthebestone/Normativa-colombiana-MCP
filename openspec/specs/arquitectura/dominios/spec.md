# arquitectura/dominios Specification

## Purpose

Define el modelo de fachadas por dominio y el catálogo único de fuentes que permite añadir portales sin crear herramientas nuevas ni hacer crecer los esquemas publicados.

## Requirements

### Requirement: Una herramienta por dominio
Cada dominio SHALL exponer como máximo una herramienta en `tools/list`. Una fuente nueva SHALL añadirse al catálogo del dominio sin crear una herramienta ni un parámetro por fuente. La herramienta SHALL inferir el modo por sus parámetros y la primera línea de la respuesta SHALL declarar el modo y las fuentes consultadas.

#### Scenario: Una fuente nueva no crece la superficie
- **WHEN** se registra una fuente nueva en un dominio existente y el cliente pide `tools/list`
- **THEN** las herramientas y sus esquemas son los mismos que antes de registrar la fuente, y la fuente se elige con el parámetro `fuente`

#### Scenario: Modo declarado
- **WHEN** un cliente llama a una herramienta de dominio con una búsqueda o con una `ref`
- **THEN** la primera línea de la respuesta dice el modo usado y las fuentes consultadas

### Requirement: Catálogo único de fuentes
Cada fuente registrada SHALL declarar `clave`, `nombre`, `dominio`, `acceso`, `portal`, `cobertura`, `limitaciones` y al menos una `capacidad`. El catálogo SHALL derivar `catalogo://fuentes` de esos descriptores y SHALL rechazar claves repetidas, campos vacíos y fuentes con `acceso` distinto de `"publico"`.

#### Scenario: Fuente con credenciales rechazada
- **WHEN** se intenta registrar una fuente con `acceso: "credenciales"` o `"local"`
- **THEN** el catálogo lanza un error nombrando la fuente y no la incorpora

#### Scenario: Descriptor incompleto
- **WHEN** una fuente no declara sus limitaciones o su cobertura
- **THEN** la comprobación del catálogo falla e identifica la fuente y el campo que falta

#### Scenario: Catálogo derivado
- **WHEN** un cliente lee `catalogo://fuentes`
- **THEN** recibe cada fuente con su dominio, acceso público, cobertura, limitaciones y capacidades, sin una lista mantenida a mano

### Requirement: Fuente seleccionable que enseña el catálogo
El parámetro `fuente` de cada herramienta de dominio SHALL validarse contra las fuentes activas del dominio y SHALL NOT publicarse como un enum de fuentes. Un valor inválido SHALL devolver un error que nombre las fuentes válidas y muestre un ejemplo. Una fuente apagada SHALL NOT consultarse y la respuesta SHALL decirlo.

#### Scenario: Fuente inexistente
- **WHEN** un cliente llama a una herramienta con `fuente: "inexistente"`
- **THEN** el error nombra las fuentes activas del dominio, da un ejemplo válido y no consulta ningún portal

#### Scenario: Fuente apagada
- **WHEN** un cliente pide una fuente incluida en `-fuente` de `FUENTES`
- **THEN** la respuesta dice que está desactivada en esta instalación y el portal no se consulta

### Requirement: Controles `DOMINIOS` y `FUENTES`
`DOMINIOS` SHALL aceptar una lista de dominios o una lista negada con `-`, sin mezclar ambas formas. Un dominio desactivado SHALL omitirse de `tools/list`, `instructions` SHALL decirlo y llamarlo SHALL fallar como herramienta desconocida. Un dominio sin fuentes activas por `FUENTES` SHALL omitirse. Los cuatro dominios y cada fuente SHALL poder apagarse por separado; `norma` y `gestor` siguen activos en una lista positiva que no los nombre. Una clave desconocida SHALL ignorarse y decirse en `stderr` y en `instructions`.

#### Scenario: Dominio apagado
- **WHEN** el servidor arranca con `DOMINIOS=-jurisprudencia`
- **THEN** `jurisprudencia` no aparece en `tools/list`, las instrucciones lo declaran y llamarlo devuelve herramienta desconocida

#### Scenario: Todas las fuentes de un dominio apagadas
- **WHEN** arranca con todas las fuentes de un dominio en `-` dentro de `FUENTES`
- **THEN** la herramienta de ese dominio no se registra en `tools/list` y las instrucciones dicen que el dominio quedó sin fuentes activas

#### Scenario: Valor inválido de `DOMINIOS`
- **WHEN** arranca con `DOMINIOS="norma,-jurisprudencia"` o con una lista positiva sin ninguna clave válida
- **THEN** el arranque falla con un error que explica la forma válida o lista los dominios disponibles

#### Scenario: Clave desconocida
- **WHEN** arranca con `DOMINIOS="-contratacion,-foo"`
- **THEN** `contratacion` no se registra, `-foo` se ignora y las instrucciones lo dicen

### Requirement: Referencias opacas y recuperables
Los resultados de listado de un dominio SHALL incluir una `ref` opaca para leer el registro sin repetir filtros. Pedir la `ref` en otra llamada SHALL devolver el mismo registro sin depender de estado persistente del servidor. Una `ref` malformada o desconocida SHALL devolver un error explícito con un ejemplo válido.

#### Scenario: Listado y lectura por ref
- **WHEN** un cliente busca en un dominio, toma la `ref` de un resultado y vuelve a llamar solo con esa `ref`
- **THEN** recibe la ficha del mismo registro con su fuente y su enlace oficial

#### Scenario: Referencia desconocida
- **WHEN** un cliente envía una `ref` malformada o que no corresponde a ninguna fuente del catálogo
- **THEN** la respuesta explica que la referencia no es válida y muestra un ejemplo de `ref` del formato
