# contratacion/consulta-contratos Specification

## Purpose

Define la herramienta única del dominio de contratación estatal para buscar contratos publicados en SECOP y leer su ficha sin crear una herramienta por dataset ni afirmar estado contractual.

## Requirements

### Requirement: Herramienta única y modos inferidos
El dominio `contratacion` SHALL exponer una sola herramienta `contratacion` en `tools/list`. El modo búsqueda SHALL requerir al menos uno de `palabras`, `entidad` o `contratista`; el modo ficha SHALL usar `ref` y SHALL rechazar filtros de búsqueda. `limite` (1 a 10) y `pagina` (1 o mayor) solo SHALL aplicarse en búsqueda. La primera línea SHALL declarar modo y fuentes.

#### Scenario: Búsqueda con filtro
- **WHEN** un cliente llama a `contratacion` con `entidad: "Municipio de Bucaramanga"` y `limite: 5`
- **THEN** la respuesta empieza indicando el modo de búsqueda y las fuentes consultadas, y devuelve hasta 5 contratos con su `ref`

#### Scenario: Búsqueda sin filtros
- **WHEN** un cliente llama a `contratacion` sin `ref` ni ningún filtro de búsqueda
- **THEN** la respuesta rechaza la llamada y muestra los filtros válidos con un ejemplo

#### Scenario: Mezcla de modos
- **WHEN** un cliente envía `ref` junto con `entidad` o envía `limite` en modo ficha
- **THEN** la respuesta explica que esos parámetros no aplican al modo y no consulta el portal

### Requirement: Listado de contratos
Cada resultado del listado SHALL mostrar los campos que la fuente publica: entidad y su NIT, contratista, número de contrato, objeto, fecha, valor con su moneda o unidad, estado si existe, fuente, enlace oficial y `ref`. La respuesta SHALL indicar conteos o que hay más resultados y cómo pedir la página siguiente, y SHALL NOT inventar campos ausentes ni presentar totales que la fuente no publique.

#### Scenario: Contrato listado
- **WHEN** la búsqueda devuelve contratos de SECOP
- **THEN** cada elemento muestra entidad, contratista, número, objeto, fecha, valor publicado, enlace oficial y `ref`, y la cabecera dice cuántos se muestran y si hay más páginas

#### Scenario: Valor o campo ausente
- **WHEN** un contrato de la fuente no trae valor o fecha
- **THEN** el resultado omite ese campo o dice que la fuente no lo publica, sin rellenarlo con cero ni con una fecha supuesta

#### Scenario: Respuesta acotada
- **WHEN** la consulta con `limite: 10` produce una respuesta larga
- **THEN** la respuesta respeta el tope de 8.000 caracteres y, si recorta, dice cuántos elementos quedaron y cómo pedir la página siguiente con `pagina`

### Requirement: Ficha por `ref`
Pedir una `ref` devuelta por el listado SHALL devolver la ficha del mismo contrato de SECOP sin repetir filtros, con sus campos publicados, fuente, cobertura, limitaciones, enlace oficial y fecha de consulta. Una `ref` malformada o desconocida SHALL devolver un error con un ejemplo válido. Una fuente desactivada o caída SHALL devolver un error que lo diga, no una ficha vacía.

#### Scenario: Ficha desde el listado
- **WHEN** un cliente toma la `ref` de un contrato y llama a `contratacion` solo con esa `ref`
- **THEN** recibe la ficha del mismo contrato con el enlace oficial y la fuente SECOP

#### Scenario: `ref` inválida
- **WHEN** un cliente envía una `ref` manipulada o de una fuente que no pertenece a `contratacion`
- **THEN** la respuesta explica que la referencia no es válida, muestra el formato esperado y no consulta el portal

### Requirement: NIT normalizado en filtros
Los filtros `entidad` y `contratista` SHALL aceptar nombre o NIT. Cuando el valor tiene forma de NIT, el dominio SHALL normalizar puntos, espacios y guiones, conservará el dígito de verificación y rechazará valores no numéricos con un error que explica el formato. La respuesta SHALL decir si filtró por nombre o por NIT.

#### Scenario: NIT escrito con puntuación
- **WHEN** un cliente busca `entidad: "890.201.222-8"` en `contratacion`
- **THEN** la consulta usa el NIT normalizado y la respuesta informa que el filtro de entidad fue por NIT

#### Scenario: NIT inválido
- **WHEN** un cliente envía `contratista: "abc"` como si fuera un NIT numérico
- **THEN** la respuesta rechaza el valor con el formato esperado y no consulta SECOP

### Requirement: Fuente SECOP pública verificada
El dominio `contratacion` SHALL incluir la fuente `secop` con `acceso: "publico"` en el catálogo de 2.1. SECOP se consulta por la API Socrata de `datos.gov.co` —recursos `jbjy-vk9h` y `432e-zwh4`, medidos HTTP 200 JSON el 2026-12-15—; si ambos recursos son vistas solapadas, se SHALL elegir una vista canónica y deduplicar por identificador de contrato para no contar dos veces el mismo contrato.

#### Scenario: Catálogo de la fuente
- **WHEN** un cliente lee `catalogo://fuentes` en la versión 2.1
- **THEN** aparece `secop` bajo el dominio `contratacion`, con acceso público, cobertura, limitaciones y capacidades

#### Scenario: Vistas solapadas
- **WHEN** el mismo contrato aparece en los dos recursos de SECOP consultados
- **THEN** el listado lo muestra una sola vez, atribuido a la fuente `secop`, y no gasta el límite en duplicados

#### Scenario: Fuente apagada
- **WHEN** el servidor arranca con `FUENTES=-secop`
- **THEN** `secop` no se consulta, la herramienta `contratacion` no se registra si no queda ninguna otra fuente activa y las instrucciones lo declaran

### Requirement: Límites de lo que SECOP publica
Cada respuesta de `contratacion` SHALL indicar que los datos son publicados por SECOP/ANCP-CCE, que pueden estar incompletos o haberse actualizado después de la consulta, que no es un certificado de contratación ni prueba el estado procesal o la ejecución del contrato, y SHALL remitir al enlace oficial. SHALL NOT afirmar que un contrato no existe por un vacío ni que esté vigente o cumplido.

#### Scenario: Vacío de SECOP
- **WHEN** SECOP responde 200 sin contratos para la búsqueda
- **THEN** la respuesta dice que SECOP respondió vacío y no afirma que la entidad no haya contratado ni que el contrato no exista

#### Scenario: Fallo de SECOP
- **WHEN** SECOP responde error HTTP o se agota el plazo de la petición
- **THEN** la respuesta nombra la fuente y el fallo, no devuelve un listado vacío como si no hubiera contratos y permite reintentar más tarde

#### Scenario: Advertencia de alcance
- **WHEN** `contratacion` devuelve cualquier resultado o vacío
- **THEN** incluye la advertencia de datos publicados, no certificado y enlace oficial para verificar

### Requirement: Consulta Socrata acotada y segura
La consulta a Socrata SHALL usar solo el host permitido de `datos.gov.co`, columnas conocidas del recurso y parámetros escapados; SHALL acotar `$limit` al máximo del dominio y SHALL NOT aceptar SoQL, URLs ni filtros arbitrarios del usuario. Toda petición SHALL llevar plazo y `AbortSignal`, respetar la verificación TLS y el ritmo de una petición por segundo, y SHALL NOT enviar credenciales ni tokens.

#### Scenario: Valor con sintaxis de consulta
- **WHEN** un cliente busca `palabras: "$where=1=1"` o un valor con comillas y operadores
- **THEN** el texto se trata como búsqueda literal escapada, no se ejecuta como SoQL y la consulta sigue acotada a las columnas y al límite del recurso

#### Scenario: Límite del recurso
- **WHEN** un cliente pide `limite: 10` en `contratacion`
- **THEN** la petición a Socrata incluye un límite acotado y nunca descarga el dataset completo

### Requirement: Canario de SECOP
El adaptador de SECOP SHALL comprobar la estructura esperada del recurso y de los campos usados. Si el recurso desaparece, cambia de columnas o devuelve una forma distinta de la esperada, SHALL lanzar `CanarioError` con la fuente y el campo faltante en vez de devolver una lista vacía.

#### Scenario: Cambio de columnas en el recurso
- **WHEN** el recurso Socrata deja de traer las columnas esperadas de identidad o contrato
- **THEN** el adaptador lanza `CanarioError` y no devuelve un resultado vacío

#### Scenario: El recurso responde pero está vacío
- **WHEN** el recurso existe y responde 200 con un arreglo vacío
- **THEN** la respuesta informa vacío de SECOP sin lanzar canario, porque la estructura sí se cumplió

### Requirement: Superficie, controles y documentación de 2.1
`contratacion` SHALL caber en el presupuesto de 2.1 con cuatro herramientas, descripción de 600 caracteres o menos, `guia://contratacion` en recursos y entrada en `instructions`. `DOMINIOS=-contratacion` SHALL omitir la herramienta y declararlo; la versión SHALL actualizar README, manifiesto y CHANGELOG sin cambiar `norma`, `jurisprudencia` ni `buscar_diario_oficial`.

#### Scenario: Dominio apagado
- **WHEN** el servidor arranca con `DOMINIOS=-contratacion`
- **THEN** `contratacion` no está en `tools/list`, `guia://contratacion` no se ofrece como dominio activo y las instrucciones lo declaran

#### Scenario: Presupuesto con cuatro herramientas
- **WHEN** se ejecuta `npm run check` con `contratacion` registrada
- **THEN** `scripts/contexto.ts` informa cuatro herramientas dentro de los límites de `tools/list`, descripción e `instructions`

#### Scenario: Recursos del dominio
- **WHEN** un cliente lee `guia://contratacion`
- **THEN** recibe filtros, modos, paginación, ejemplos y advertencias de SECOP sin haberlos cargado en `tools/list`
