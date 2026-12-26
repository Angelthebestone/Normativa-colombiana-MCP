# Spec Delta

## Purpose

Define la herramienta única del dominio de personas para consultar registros profesionales, sanciones públicas, PEP, cargos públicos y hojas de vida públicas, con límites estrictos de privacidad y sin confundir homónimos.

## ADDED Requirements

### Requirement: Herramienta única y selectores públicos
El dominio `persona` SHALL exponer una sola herramienta `persona` con `nombre`, `registro`, `profesion`, `fuente`, `limite` (1 a 10), `pagina` (1 o mayor) y `ref`. Esquema SHALL NOT incluir documento de identidad ni parámetros para antecedentes o solvencia. El modo búsqueda SHALL exigir al menos `nombre` o `registro`; `ref` SHALL ser exclusivo con los filtros.

#### Scenario: Búsqueda por registro
- **WHEN** un cliente llama a `persona` con `registro` de un profesional y `profesion: "abogado"`
- **THEN** la respuesta declara el modo de búsqueda y devuelve las coincidencias con su fuente y su `ref`

#### Scenario: Documento de identidad solicitado
- **WHEN** un cliente intenta usar `documento` o una búsqueda genérica sin `nombre` ni `registro`
- **THEN** el esquema o el error rechaza la llamada, explica que no se consulta identidad y muestra los selectores admitidos

#### Scenario: Combinación de modos
- **WHEN** un cliente envía `ref` junto con `nombre` o envía `limite` en modo ficha
- **THEN** la respuesta explica qué parámetros valen en cada modo y no consulta portales

### Requirement: Búsqueda por nombre o registro con advertencia de homónimos
La búsqueda SHALL mostrar nombre publicado, registro o profesión, estado si la fuente lo publica, entidad o período, fuente, enlace oficial y `ref`. Cuando el nombre devuelva varios candidatos o coincida con fuentes distintas sin identificador común, la respuesta SHALL advertir de posibles homónimos y SHALL NOT presentarlos como la misma persona. La búsqueda SHALL tratar el texto como literal escapado y mostrar si hay más páginas.

#### Scenario: Varios homónimos
- **WHEN** una búsqueda por `nombre: "María Pérez"` devuelve dos registros profesionales distintos
- **THEN** el listado muestra ambos candidatos con su registro, fuente y `ref`, y advierte que son posibles homónimos que deben verificarse

#### Scenario: Búsqueda vacía o fallida
- **WHEN** la fuente responde sin coincidencias o con error
- **THEN** la respuesta dice si la fuente respondió vacío o falló, sin concluir que la persona no exista ni que no esté registrada

### Requirement: Ficha por `ref` sin fusionar personas
Pedir una `ref` SHALL devolver una ficha con secciones por fuente; cada sección SHALL llevar fuente, cobertura, limitaciones, enlace oficial y fecha. El dominio SHALL NOT unir datos de dos fuentes bajo una misma persona usando solo el nombre; solo SHALL presentarlos juntos si comparten un identificador público único de la fuente y lo declarará. Una `ref` inválida o de otro dominio SHALL devolver error con ejemplo sin red.

#### Scenario: Dos fuentes con el mismo nombre
- **WHEN** dos fuentes tienen un registro con el mismo nombre pero distinto número de registro profesional
- **THEN** la ficha muestra dos secciones independientes con la advertencia de que pueden ser personas distintas y no mezcla sus datos

#### Scenario: Referencia desconocida
- **WHEN** un cliente envía una `ref` manipulada o perteneciente a otro dominio
- **THEN** la respuesta rechaza la referencia, muestra un ejemplo válido y no consulta ningún portal

### Requirement: Fuentes públicas y sondeo obligatorio
Cada fuente de `persona` SHALL declarar `acceso: "publico"`, cobertura, limitaciones, capacidades y canario, y SHALL registrarse una por unidad solo tras una petición real 200 sin credenciales, captcha ni sesión. Candidatas: registros profesionales públicos, sanciones públicas de contadores (JCC), PEP y cargos públicos, y hojas de vida públicas de investigadores. SIRNA devolvió 504 el 2026-12-15 y no SHALL registrarse sin una nueva prueba que pase. Se admite una ruta pública del propio portal que no pide captcha, aunque otro formulario del mismo portal sí lo pida. Un captcha nunca SHALL resolverse ni saltarse, y la fuente SHALL retirarse si el portal cierra esa ruta.

#### Scenario: Candidata que pasa el sondeo
- **WHEN** una candidata responde 200 con datos personales públicos y profesionales sin credenciales ni captcha
- **THEN** se registra bajo `persona` y aparece en `catalogo://fuentes` con su cobertura y limitaciones

#### Scenario: Candidata bloqueada o con error
- **WHEN** una candidata no ofrece ninguna ruta pública sin sesión, captcha o credenciales, o devuelve error como el 504 de SIRNA
- **THEN** no se registra, no se implementa un rodeo y se documenta el descarte y su motivo

#### Scenario: Ruta pública sin captcha
- **WHEN** el formulario general de un portal pide captcha pero otra ruta del mismo portal consulta sin él, como la de matrícula de CONALPE
- **THEN** la fuente usa solo esa ruta, sin resolver ni saltar el captcha, y se retira del catálogo si el portal la cierra

#### Scenario: Ninguna fuente publica validada
- **WHEN** ninguna candidata supera el sondeo público
- **THEN** la versión no registra la herramienta `persona` y documenta que el dominio quedó sin fuente pública validada

### Requirement: Alcance restrictivo y datos excluidos
`persona` SHALL consultar solo información pública profesional, de sanciones públicas, PEP, cargos públicos o producción académica pública. SHALL NOT consultar documento de identidad, antecedentes policiales, fiscales o disciplinarios con credenciales, solvencia, datos sensibles, fuentes privadas o locales, ni ampliar datos personales con otros portales. Si una fuente expone un dato fuera de ese alcance, el adaptador SHALL omitirlo.

#### Scenario: Fuente con dato sensible
- **WHEN** una fuente pública devuelve además dirección privada, salud o documento de identidad
- **THEN** la respuesta no incluye ese dato y solo publica los campos permitidos de registro profesional o cargo público

#### Scenario: Fuente con credenciales
- **WHEN** un portal candidato exige usuario, contraseña o sesión para consultar personas
- **THEN** queda excluido del catálogo y no se intenta autenticar ni rodear el acceso

### Requirement: Ausencia, fallo y desactivación sin afirmar idoneidad
La respuesta SHALL distinguir por fuente si respondió vacío, falló o está desactivada. SHALL NOT afirmar que una persona no tiene sanciones, antecedentes o procesos, ni que es idónea, honorable o solvente, a partir de un vacío o de una fuente que no cubre esos hechos. Cada sección SHALL declarar cobertura y limitaciones y remitir al enlace oficial.

#### Scenario: Sin resultados en sanciones
- **WHEN** la fuente de sanciones públicas responde vacío para una persona
- **THEN** la respuesta dice que esa fuente no devolvió coincidencias y que su cobertura es limitada, sin decir que la persona no tiene sanciones

#### Scenario: Una fuente falla en la ficha
- **WHEN** una fuente falla y otra responde para la misma consulta
- **THEN** la ficha conserva la sección de la fuente que respondió y dice que la otra falló con su causa, sin convertirlo en ausencia de datos

#### Scenario: Fuente desactivada
- **WHEN** la fuente que originó una `ref` está en `FUENTES` como negada
- **THEN** la respuesta dice que esa fuente está desactivada y no se consulta su portal

### Requirement: Canario, seguridad y transporte
Cada adaptador de persona SHALL lanzar `CanarioError` si el portal cambia la estructura esperada o si el endpoint del canario deja de responder. Las consultas SHALL usar solo hosts y rutas conocidas, parámetros escapados, plazo con `AbortSignal`, verificación TLS y una petición por segundo; SHALL NOT aceptar URLs, consultas libres ni credenciales del usuario. La `ref` y los registros de error SHALL NOT contener documento de identidad ni datos sensibles.

#### Scenario: El portal cambia de estructura
- **WHEN** el HTML o JSON del portal deja de traer los campos de registro o la ruta esperada
- **THEN** el adaptador lanza `CanarioError` con la fuente y el campo esperado, en lugar de devolver una lista vacía

#### Scenario: Error sin datos sensibles
- **WHEN** una consulta de `persona` falla
- **THEN** el error nombra la fuente y el fallo, y el registro de la herramienta no incluye el nombre ni el documento enviados por el cliente

### Requirement: Superficie, controles y documentación de 2.3
`persona` SHALL caber en el presupuesto de 2.1 con seis herramientas, descripción de 600 caracteres o menos, `guia://persona` en recursos y entrada en `instructions`. `DOMINIOS=-persona` o la falta de fuentes activas SHALL omitir la herramienta y declararlo; la versión SHALL actualizar README, manifiesto y CHANGELOG con el alcance permitido y los descartes.

#### Scenario: Presupuesto con seis herramientas
- **WHEN** se ejecuta `npm run check` con `persona` registrada
- **THEN** `scripts/contexto.ts` informa seis herramientas dentro de los límites de `tools/list`, descripción e `instructions`

#### Scenario: Dominio apagado
- **WHEN** el servidor arranca con `DOMINIOS=-persona` o sin fuentes activas del dominio
- **THEN** `persona` no aparece en `tools/list`, las instrucciones lo declaran y llamarla devuelve herramienta desconocida

#### Scenario: Guía del dominio
- **WHEN** un cliente lee `guia://persona`
- **THEN** recibe el alcance permitido, los selectores, la advertencia de homónimos y los límites de lo que no se puede afirmar sobre una persona
