# Spec Delta

## Purpose

Permite consultar en fuentes oficiales el arancel, los impuestos, los requisitos y el régimen sancionatorio de un producto que Colombia exporta a uno de sus principales mercados o importa desde él.

## ADDED Requirements

### Requirement: Consulta por operación, mercado y código
`comercio_exterior` SHALL exigir `operacion` (`exportar` o `importar`), `mercado` (`eeuu`, `ue`, `china`, `mexico` o `brasil`) y, para arancel, impuestos y requisitos, un `codigo` de 6 a 10 dígitos. Al exportar SHALL consultar las reglas del mercado; al importar, las de Colombia.

#### Scenario: Exportar rosas a Alemania
- **WHEN** se pide `operacion: "exportar"`, `mercado: "ue"`, `destino: "DE"` y `codigo: "060311"`
- **THEN** la respuesta trae la tasa para terceros y la preferencia de Colombia por separado, con período, acto y enlace

#### Scenario: Importar desde China
- **WHEN** se pide `operacion: "importar"`, `mercado: "china"` y un código
- **THEN** la respuesta trae el arancel y el IVA de la DIAN y dice que no comprobó preferencias por origen

#### Scenario: Falta el Estado de destino
- **WHEN** se piden impuestos de la UE sin `destino`
- **THEN** el error explica que los fija cada Estado, lista los códigos admitidos y no consulta el portal

### Requirement: Todas las líneas nacionales
Un código que agrupe varias líneas nacionales SHALL devolverlas todas, o decir cuántas faltan y cómo pedirlas. SHALL NOT escoger una por el usuario.

#### Scenario: Seis dígitos con varias líneas
- **WHEN** el código de 6 dígitos tiene varias fracciones en el mercado
- **THEN** cada una aparece con su código, descripción y tasa

### Requirement: Tasas sin sumar ni certificar
La respuesta SHALL mostrar cada tasa por separado, con el año o la vigencia que publica la fuente, y SHALL NOT sumar tasas, calcular el valor a pagar, ni afirmar que una preferencia o recargo aplica al envío.

#### Scenario: Recargo con exenciones no legibles
- **WHEN** EE. UU. publica un recargo para Colombia cuya lista de exenciones no se puede leer
- **THEN** la respuesta muestra el recargo, dice que no pudo comprobar si el código está exento y enlaza la nota oficial

#### Scenario: Preferencia en una nomenclatura anterior
- **WHEN** la lista del acuerdo usa códigos de una versión anterior a la vigente
- **THEN** la línea aparece con su código y nomenclatura originales y un aviso de que hay que verificar la correspondencia

#### Scenario: Tabla de otro año
- **WHEN** la tasa disponible es de un año distinto al de la consulta
- **THEN** la respuesta dice de qué año es y no la presenta como la actual

### Requirement: Cobertura declarada por bloque
Para cada mercado, la respuesta SHALL decir si el bloque pedido está cubierto, cubierto en parte o no cubierto, con el motivo y el enlace oficial. Un bloque no cubierto SHALL NOT aparecer como «sin requisitos» ni «sin impuestos».

#### Scenario: Bloque no cubierto
- **WHEN** se piden los impuestos de importación de China
- **THEN** la respuesta dice que no hay fuente oficial consultable por esta vía y enlaza la autoridad

#### Scenario: Código inexistente
- **WHEN** el código no está en la nomenclatura del mercado
- **THEN** la respuesta lo dice como código no encontrado y no como arancel cero o ausencia de medidas

### Requirement: Régimen sancionatorio como texto oficial
`seccion: "sanciones"` SHALL dar el texto o el enlace de la norma sancionatoria del mercado, con su versión y su idioma. SHALL NOT calcular ni estimar una multa.

#### Scenario: Sanción en la UE
- **WHEN** se piden las sanciones de la UE
- **THEN** la respuesta traslada el artículo 42 del Código Aduanero y dice que la cuantía la fija cada Estado miembro

#### Scenario: Texto desactualizado
- **WHEN** solo hay una compilación anterior a la última reforma conocida
- **THEN** la respuesta da la fecha de esa compilación y advierte que no es la vigente

### Requirement: Idioma original
Las descripciones y textos en inglés, portugués o chino SHALL mostrarse en su idioma, y la respuesta SHALL decir cuál es. SHALL NOT presentar una traducción como texto oficial.

#### Scenario: Arancel chino
- **WHEN** la fuente solo publica en chino
- **THEN** la descripción sale en chino y la respuesta indica el idioma

### Requirement: Arancel colombiano en dos herramientas
El arancel de la DIAN SHALL poder consultarse desde `datos` y desde `comercio_exterior`, con los mismos valores. Apagar la fuente `arancel` SHALL apagarla en ambas.

#### Scenario: Mismo código en las dos
- **WHEN** se consulta el mismo código de 10 dígitos en `datos` y al importar en `comercio_exterior`
- **THEN** gravamen, IVA y enlace coinciden

### Requirement: Fuentes que admiten consulta automática
La herramienta SHALL NOT consultar rutas que el `robots.txt` del portal veta ni eludir captcha, cifrado o retos antibot.

#### Scenario: Única fuente vetada
- **WHEN** la única fuente de un dato prohíbe el acceso automático
- **THEN** el bloque se declara no cubierto y se da el enlace para que lo abra la persona
