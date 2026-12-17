# Spec Delta

## Purpose

Define la herramienta única del dominio de datos para buscar datasets públicos y consultar sus filas o valores por referencia, conservando unidades, período y territorio sin inventar ni extrapolar cifras.

## ADDED Requirements

### Requirement: Herramienta única y modos inferidos
El dominio `datos` SHALL exponer una sola herramienta `datos` con `palabras`, `tema`, `fuente`, `ref`, `desde`, `hasta`, `territorio`, `limite` (1 a 10) y `pagina` (1 o mayor). El modo búsqueda SHALL exigir al menos `palabras`, `tema` o `fuente`; el modo consulta SHALL usar `ref`, ser exclusivo con selectores de búsqueda y aceptar solo filtros de la consulta. La primera línea SHALL declarar modo y fuentes consultadas.

#### Scenario: Búsqueda de datasets
- **WHEN** un cliente llama a `datos` con `palabras: "población"` y `limite: 5`
- **THEN** la respuesta empieza declarando el modo de búsqueda, consulta el catálogo de fuentes activas y devuelve hasta 5 datasets con su `ref`

#### Scenario: Consulta de dataset
- **WHEN** un cliente llama a `datos` solo con la `ref` de un dataset
- **THEN** la primera línea declara el modo consulta y la respuesta muestra la ficha del dataset con sus primeras filas o valores acotados

#### Scenario: Argumentos fuera de modo
- **WHEN** un cliente combina `ref` con `palabras` o envía `territorio` en modo búsqueda
- **THEN** la respuesta rechaza la combinación y explica qué parámetros usa cada modo, sin ignorar el argumento

### Requirement: Búsqueda de datasets
Cada resultado de búsqueda SHALL mostrar título, fuente o proveedor, tema, cobertura territorial o temporal, fecha de actualización si la fuente la publica, enlace oficial y `ref`, y SHALL indicar cuántos hay y cómo pedir la página siguiente. `tema` SHALL usar la clasificación oficial cuando la fuente la ofrezca; si no, SHALL actuar como palabras y la respuesta lo dirá. La búsqueda SHALL NOT devolver JSON crudo ni HTML.

#### Scenario: Dataset listado
- **WHEN** la búsqueda encuentra datasets en la fuente activa
- **THEN** cada elemento muestra título, proveedor, tema, cobertura, enlace oficial y `ref`, y la cabecera dice cuántos se muestran y si hay más páginas

#### Scenario: Tema sin clasificación oficial
- **WHEN** la fuente no tiene taxonomía de temas y el cliente usa `tema`
- **THEN** la búsqueda usa el término como palabras y la respuesta aclara que la fuente no ofrece clasificación temática

#### Scenario: Búsqueda vacía o fallida
- **WHEN** la fuente responde sin coincidencias o falla
- **THEN** la respuesta dice si respondió vacío o si falló, sin afirmar que no existan datos del tema

### Requirement: Ficha y consulta de un dataset por `ref`
Pedir una `ref` SHALL devolver la ficha del dataset —título, proveedor, cobertura, período, unidades, fecha de actualización, limitaciones y enlace oficial— y hasta `limite` filas o valores con nombres de columna, unidades y período. La respuesta SHALL mostrar si hay más filas y cómo pedir `pagina` siguiente; una `ref` malformada o desconocida SHALL devolver error con ejemplo sin consultar el portal.

#### Scenario: Consulta con filtros
- **WHEN** un cliente consulta un dataset con `ref`, `desde`, `hasta`, `territorio` y `limite: 5`
- **THEN** la respuesta devuelve hasta 5 filas o valores del período y territorio pedidos, con sus columnas, unidades y enlace oficial

#### Scenario: Filtro no soportado por el dataset
- **WHEN** un cliente envía `territorio` a un dataset que no publica dimensión territorial
- **THEN** la respuesta rechaza el filtro y enumera las dimensiones o filtros que ese dataset sí admite, sin descartarlo en silencio

#### Scenario: `ref` inválida
- **WHEN** un cliente envía una `ref` manipulada o de otro dominio
- **THEN** la respuesta explica que la referencia no es válida, muestra un ejemplo y no consulta el portal

### Requirement: Territorio y fechas sin inferencia
`territorio` SHALL aceptar el código o nombre publicado por la fuente; si el nombre es ambiguo o desconocido, la respuesta SHALL devolver error explicando el formato y SHALL NOT deducir departamento, municipio ni coordenadas. `desde` y `hasta` SHALL ser fechas `AAAA-MM-DD` válidas y se aplicarán solo si el dataset declara dimensión temporal. La respuesta SHALL conservar la unidad, moneda, período y cobertura de la fuente sin convertirlas ni completar valores faltantes.

#### Scenario: Territorio ambiguo
- **WHEN** un cliente envía un nombre de municipio que coincide con varios territorios del dataset
- **THEN** la respuesta pide usar el código oficial o un nombre no ambiguo y no elige un municipio

#### Scenario: Valor ausente
- **WHEN** una fila del dataset no trae un valor o una unidad
- **THEN** la respuesta lo representa como ausente o dice que la fuente no lo publica, sin imputar cero ni un valor estimado

### Requirement: Fidelidad estadística y discrepancias
`datos` SHALL mostrar las cifras como las publica la fuente, con su período, unidad y cobertura. SHALL NOT calcular totales, promedios, porcentajes, tasas ni predicciones que la fuente no publique, ni inferir validez o representatividad estadística. Cuando dos fuentes o datasets publiquen valores distintos para el mismo tema, SHALL mostrarlos con su fuente y SHALL NOT promediarlos ni elegir uno.

#### Scenario: Total no publicado
- **WHEN** el dataset publica filas por municipio y no publica un total nacional
- **THEN** la respuesta muestra las filas pedidas y no suma ni estima el total nacional

#### Scenario: Valores discrepantes
- **WHEN** dos fuentes registradas publican cifras distintas para el mismo indicador y territorio
- **THEN** la respuesta muestra ambas cifras con su fuente y cobertura, sin fusionarlas ni promediarlas

#### Scenario: Advertencia de fuente
- **WHEN** `datos` devuelve resultados o una consulta vacía
- **THEN** incluye el proveedor del dataset, su cobertura, sus limitaciones, el enlace oficial y la fecha de consulta

### Requirement: Vacío, fallo y desactivación por fuente
La respuesta SHALL distinguir por fuente si respondió vacío, falló o está desactivada por `FUENTES`. Un fallo o un vacío de una fuente SHALL NOT presentarse como ausencia de datos en las demás; si todas las fuentes fallan, la respuesta SHALL decirlo y nombrar cada fallo. Una fuente desactivada SHALL NOT generar peticiones.

#### Scenario: Una fuente falla y otra responde
- **WHEN** la búsqueda usa dos fuentes activas, una falla y la otra devuelve datasets
- **THEN** la respuesta muestra los datasets de la fuente que respondió y una sección que atribuye el fallo a la otra, sin llamarlo vacío

#### Scenario: Todas las fuentes fallan
- **WHEN** todas las fuentes activas del dominio fallan
- **THEN** la respuesta dice que fallaron todas y nombra cada fallo, sin afirmar que no existan datos

#### Scenario: Fuente apagada
- **WHEN** una de las fuentes está en `FUENTES` como negada
- **THEN** no se consulta su portal y la respuesta lo declara como desactivada, no como vacío

### Requirement: Fuente `datos.gov.co` verificada y candidatas con sondeo
El dominio `datos` SHALL incluir la fuente pública `datos.gov.co` con el catálogo Socrata y sus recursos JSON, medidos HTTP 200 el 2026-12-15, declarando cobertura, limitaciones y capacidades. DANE, IGAC, UPRA, IDEAM, DNP y SUIT SHALL entrar una por unidad solo si una petición real 200 sin credenciales, captcha ni sesión demuestra un endpoint público. SUIT falló el sondeo del 2026-12-15 (`fetch failed`) y no SHALL registrarse sin una nueva prueba que pase.

#### Scenario: Catálogo de la fuente abierta
- **WHEN** un cliente lee `catalogo://fuentes` en 2.4
- **THEN** aparece `datos.gov.co` bajo el dominio `datos` con acceso público, cobertura, limitaciones y capacidades

#### Scenario: Candidata bloqueada
- **WHEN** un candidato directo exige credenciales, captcha o sesión, o falla como SUIT en el sondeo
- **THEN** no se registra, no se implementa un rodeo y se documenta el descarte y su motivo

#### Scenario: Proveedor distinto en un dataset alojado
- **WHEN** un dataset de `datos.gov.co` declara como proveedor a DANE u otra entidad
- **THEN** la respuesta atribuye la cifra al proveedor declarado por el dataset y aclara que el alojamiento es de `datos.gov.co`

### Requirement: Consulta acotada, segura y con canario
La consulta Socrata SHALL usar solo hosts y rutas permitidas, columnas declaradas por el dataset y valores escapados; SHALL NOT aceptar SoQL, URLs ni consultas libres del usuario. Cada petición SHALL llevar plazo con `AbortSignal`, respetar la verificación TLS y el ritmo de una petición por segundo, y SHALL NOT enviar credenciales ni tokens. El adaptador SHALL lanzar `CanarioError` si el catálogo, el esquema del dataset o los campos usados cambian de forma.

#### Scenario: Intento de inyección en un filtro
- **WHEN** un cliente envía en `palabras` o `territorio` texto con operadores SoQL o una URL de otro host
- **THEN** el valor se trata como literal escapado y la petición sigue limitada al host y a las columnas del dataset

#### Scenario: Cambio de esquema del dataset
- **WHEN** un dataset cambia sus columnas o el catálogo Socrata deja de traer el recurso esperado
- **THEN** el adaptador lanza `CanarioError` con la fuente y el campo o dataset afectado, sin devolver una tabla vacía

### Requirement: Superficie, controles y documentación de 2.4
`datos` SHALL ser la séptima herramienta como máximo y caber en el presupuesto de 2.1 con 20.000 caracteres para `tools/list`, descripción de 600 o menos, `guia://datos` en recursos y entrada en `instructions`. `DOMINIOS=-datos` o la falta de fuentes activas SHALL omitir la herramienta y declararlo; la versión SHALL actualizar README, manifiesto y CHANGELOG sin cambiar las herramientas 2.1–2.3.

#### Scenario: Presupuesto con siete herramientas
- **WHEN** se ejecuta `npm run check` con `datos` registrada
- **THEN** `scripts/contexto.ts` informa siete herramientas dentro de los límites de `tools/list`, descripción e `instructions`

#### Scenario: Dominio apagado
- **WHEN** el servidor arranca con `DOMINIOS=-datos` o sin fuentes activas del dominio
- **THEN** `datos` no aparece en `tools/list`, las instrucciones lo declaran y llamarla devuelve herramienta desconocida

#### Scenario: Guía del dominio
- **WHEN** un cliente lee `guia://datos`
- **THEN** recibe modos, filtros comunes, paginación, advertencias estadísticas y ejemplos sin cargarlos en `tools/list`
