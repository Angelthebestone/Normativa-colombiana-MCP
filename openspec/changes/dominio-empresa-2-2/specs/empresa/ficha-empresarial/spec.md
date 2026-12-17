# Spec Delta

## Purpose

Define la herramienta única del dominio empresarial para buscar empresas por nombre y consultar una ficha por NIT o referencia, atribuyendo cada sección a su fuente pública sin afirmar solvencia ni existencia.

## ADDED Requirements

### Requirement: Herramienta única y modos inferidos
El dominio `empresa` SHALL exponer una sola herramienta `empresa`. `nombre` SHALL activar el modo búsqueda; `nit` o `ref` SHALL activar el modo ficha; `nit`, `nombre` y `ref` SHALL ser excluyentes entre sí. `fuente` SHALL ser opcional y `limite` (1 a 10) y `pagina` (1 o mayor) SHALL aplicarse solo en búsqueda. La primera línea SHALL declarar modo y fuentes.

#### Scenario: Búsqueda por nombre
- **WHEN** un cliente llama a `empresa` con `nombre: "Comercializadora"` y `limite: 5`
- **THEN** la respuesta empieza declarando el modo de búsqueda y devuelve hasta 5 empresas con su NIT, razón social y `ref`

#### Scenario: Ficha por NIT
- **WHEN** un cliente llama a `empresa` con un `nit` válido
- **THEN** la respuesta empieza declarando el modo ficha y muestra las secciones de las fuentes activas para esa empresa

#### Scenario: Selectores mezclados
- **WHEN** un cliente envía `nit` y `nombre`, o envía `limite` en modo ficha
- **THEN** la respuesta rechaza la combinación y explica qué selector usa cada modo, sin ignorar ningún argumento

### Requirement: Búsqueda por nombre
La búsqueda por `nombre` SHALL devolver coincidencias con NIT, razón social, estado o domicilio si la fuente los publica, fuente, enlace oficial y `ref`, y SHALL indicar si hay más resultados y cómo pedir `pagina` siguiente. La respuesta SHALL NOT incluir JSON crudo ni HTML, SHALL respetar el tope de 8.000 caracteres y distinguirá vacío de fallo.

#### Scenario: Varias coincidencias
- **WHEN** la búsqueda por nombre encuentra más de una empresa
- **THEN** cada elemento muestra su NIT, razón social, fuente y `ref`, y la cabecera indica cuántas se muestran y si hay más páginas

#### Scenario: Búsqueda vacía o fallida
- **WHEN** la fuente responde sin coincidencias o con error
- **THEN** la respuesta dice si respondió vacío o si falló, y no concluye que la empresa no exista

### Requirement: Ficha por `nit` o `ref`
La ficha SHALL componer secciones por fuente para la empresa: identidad y registro; información financiera con período, unidad y moneda si la fuente la publica; y sanciones o procesos solo si una fuente pública del catálogo los ofrece. Cada sección SHALL nombrar su fuente, cobertura, limitaciones, enlace oficial y fecha. Una `ref` desconocida o malformada SHALL devolver error con ejemplo.

#### Scenario: Ficha con dos fuentes activas
- **WHEN** `empresa` consulta una empresa con dos fuentes activas que responden
- **THEN** la ficha muestra una sección por fuente, cada una con su enlace oficial, cobertura, limitaciones y fecha

#### Scenario: `ref` inválida
- **WHEN** un cliente envía una `ref` que no corresponde a una fuente del dominio o está manipulada
- **THEN** la respuesta explica el error, muestra un ejemplo de `ref` y no consulta ningún portal

### Requirement: Diferencias entre fuentes sin fusión silenciosa
Cuando dos fuentes publican valores distintos para el mismo dato de la empresa, la ficha SHALL mostrar ambos valores con su fuente y SHALL NOT elegir uno en silencio ni promediarlos. La ficha SHALL NOT calcular indicadores financieros, puntajes de riesgo ni conclusiones de solvencia que las fuentes no publiquen.

#### Scenario: Domicilio o estado discrepante
- **WHEN** SIIS y RUES publican domicilios o estados distintos para el mismo NIT
- **THEN** la ficha muestra los dos valores con su fuente y una nota de que difieren, sin resolver cuál es el correcto

#### Scenario: Cifras sin indicador
- **WHEN** la fuente publica activos y pasivos de un período
- **THEN** la ficha muestra las cifras con su período, unidad y fuente, y no agrega un indicador calculado como razón de endeudamiento

### Requirement: NIT y nombre normalizados en la frontera
El parámetro `nit` SHALL normalizar puntos, espacios y guiones, conservar los dígitos y el dígito de verificación y rechazar valores no numéricos o demasiado cortos con un error que explique el formato. `nombre` SHALL buscar el texto como valor literal, sin interpretar comodines ni sintaxis de consulta del portal.

#### Scenario: NIT con puntuación
- **WHEN** un cliente envía `nit: "900.123.456-7"`
- **THEN** la consulta usa el NIT normalizado y la respuesta lo muestra sin la puntuación de entrada

#### Scenario: NIT o nombre inválidos
- **WHEN** un cliente envía `nit: "900-abc"` o un `nombre` que contiene sintaxis de consulta del portal
- **THEN** el NIT inválido se rechaza con el formato esperado y el nombre se trata como texto literal escapado

### Requirement: Fuentes públicas con sondeo previo
Cada fuente del dominio `empresa` SHALL registrarse en el catálogo de 2.1 con `acceso: "publico"`, cobertura, limitaciones, capacidades y canario, una fuente por unidad de implementación. Los candidatos de 2.2 son SIIS de Supersociedades, SIMEV de Superfinanciera y RUES. Antes de codificar una fuente se SHALL comprobar con una petición real que responde 200 sin credenciales, captcha ni sesión; si falla, no se registra y se documenta el motivo.

#### Scenario: Candidata que pasa el sondeo
- **WHEN** una fuente candidata responde 200 con datos públicos sin credenciales ni captcha y su estructura se mapea
- **THEN** se registra bajo el dominio `empresa` y aparece en `catalogo://fuentes` con su cobertura y limitaciones

#### Scenario: Candidata bloqueada
- **WHEN** una fuente candidata exige sesión, credenciales, captcha o devuelve un error de acceso
- **THEN** no se registra, no se implementa un rodeo para saltar el bloqueo y la versión documenta la fuente descartada y el motivo

#### Scenario: Fuente desactivada
- **WHEN** el servidor arranca con una clave de fuente del dominio en `FUENTES` como negada
- **THEN** esa fuente no se consulta, la ficha dice que está desactivada y el dominio se omite si queda sin fuentes activas

### Requirement: Límites de datos públicos de empresa
El dominio `empresa` SHALL consultar solo registros y datos publicados por fuentes públicas oficiales sobre la empresa. Los datos de personas naturales SHALL limitarse a los que el portal publique en su calidad de representante legal o administrador; SHALL NOT consultar identidad, antecedentes, solvencia, credenciales de terceros ni datos sensibles, y SHALL NOT inventar personas o vínculos societarios.

#### Scenario: Representante legal publicado
- **WHEN** una fuente pública muestra el representante legal de una empresa
- **THEN** la ficha puede mostrar ese dato con su fuente y su enlace, sin consultar otros portales de identidad ni ampliar datos personales

#### Scenario: Vínculo no publicado
- **WHEN** una fuente no publica socios o propietarios
- **THEN** la ficha dice que la fuente no publica esa sección y no la infiere de otros datos

### Requirement: Vacío, fallo y desactivación por fuente
La ficha SHALL distinguir por cada fuente si respondió vacío, falló o está desactivada. El fallo de una fuente SHALL NOT borrar las secciones de las demás; si todas fallan, la respuesta SHALL decir que fallaron todas y nombrar cada fallo. La respuesta SHALL NOT afirmar que una empresa no existe por un vacío ni que está en regla por no encontrar sanciones.

#### Scenario: Una fuente falla en la ficha
- **WHEN** dos fuentes están activas y una responde 500 mientras la otra devuelve la identidad de la empresa
- **THEN** la ficha muestra la sección de la fuente que respondió y dice que la otra falló con su causa, sin vacío indistinguible

#### Scenario: Todas las fuentes vacías
- **WHEN** ninguna fuente activa encuentra la empresa buscada
- **THEN** la respuesta dice que las fuentes consultadas no devolvieron coincidencias y no afirma que la empresa no exista

### Requirement: Canario, consulta segura y transporte
Cada adaptador de empresa SHALL lanzar `CanarioError` si el portal o su API deja de traer la estructura esperada. Las consultas SHALL usar solo hosts y rutas conocidas, parámetros escapados, plazo con `AbortSignal`, verificación TLS y el ritmo de una petición por segundo; SHALL NOT aceptar URLs ni endpoints del usuario ni enviar credenciales o tokens.

#### Scenario: La SPA cambia su API
- **WHEN** el bundle o la respuesta del portal deja de exponer la ruta o el campo esperado por el adaptador
- **THEN** el adaptador lanza `CanarioError` con la fuente y el campo o ruta esperada, en lugar de devolver secciones vacías

#### Scenario: Entrada intervenida
- **WHEN** un cliente pasa un nombre que intenta inyectar una ruta o una URL de otro host
- **THEN** el valor se trata como texto literal y la petición sigue yendo solo al host permitido del adaptador

### Requirement: Superficie, controles y documentación de 2.2
`empresa` SHALL caber en el presupuesto de 2.1 con cinco herramientas, descripción de 600 caracteres o menos, `guia://empresa` en recursos y entrada en `instructions`. `DOMINIOS=-empresa` SHALL omitir la herramienta y declararlo; la versión SHALL actualizar README, manifiesto y CHANGELOG sin cambiar las herramientas de 2.1–2.1.

#### Scenario: Presupuesto con cinco herramientas
- **WHEN** se ejecuta `npm run check` con `empresa` registrada
- **THEN** `scripts/contexto.ts` informa cinco herramientas dentro de los límites de `tools/list`, descripción e `instructions`

#### Scenario: Dominio apagado
- **WHEN** el servidor arranca con `DOMINIOS=-empresa`
- **THEN** `empresa` no aparece en `tools/list`, las instrucciones lo declaran y llamarla devuelve herramienta desconocida

#### Scenario: Guía del dominio
- **WHEN** un cliente lee `guia://empresa`
- **THEN** recibe modos, formato de NIT, fusión de secciones, advertencias y ejemplos sin cargarlos en `tools/list`
