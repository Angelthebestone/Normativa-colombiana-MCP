# herramientas/contrato-dominios Specification

## Purpose

Fija el presupuesto de contexto y el contrato de respuesta de las herramientas de dominio para que las versiones 2.1 a 2.4 no inflen `tools/list` ni las respuestas del servidor.

## Requirements

### Requirement: Presupuesto de contexto con hasta siete herramientas
El servidor SHALL mantener `tools/list` con 20.000 caracteres JSON o menos, como máximo 7 herramientas registradas, cada descripción con 600 caracteres o menos e `instructions` con 2.000 caracteres o menos. La comprobación SHALL medir el bundle real con `initialize`, `tools/list` y `prompts/list`, ejecutarse en `npm run check` y fallar nombrando el límite y el valor medido.

#### Scenario: Medición dentro del presupuesto
- **WHEN** se ejecuta la comprobación de contexto sobre el bundle con las herramientas de dominio registradas
- **THEN** informa caracteres de `tools/list`, herramientas registradas, descripción máxima e `instructions`, y termina en verde si no supera ningún límite

#### Scenario: Octava herramienta
- **WHEN** el servidor registra una octava herramienta en `tools/list`
- **THEN** la comprobación falla y dice que se superó el máximo de 7 herramientas

#### Scenario: Descripción demasiado larga
- **WHEN** una descripción de herramienta supera 600 caracteres
- **THEN** la comprobación falla nombrando la herramienta y el valor medido

### Requirement: Guías extensas en recursos MCP
Cada dominio SHALL exponer su guía de uso en un recurso MCP `guia://<dominio>` con título y descripción cortos. `resources/list` SHALL listar las guías y `resources/read` SHALL devolver su texto. Un cliente que no lee recursos SHALL poder usar la herramienta y recibir errores de validación autosuficientes.

#### Scenario: Lectura de una guía de dominio
- **WHEN** un cliente lee `guia://<dominio>`
- **THEN** recibe las combinaciones, ejemplos y reglas de uso extensas que no están en la descripción publicada

#### Scenario: Cliente sin recursos
- **WHEN** un cliente llama a una herramienta de dominio sin haber leído ninguna guía
- **THEN** la herramienta responde normalmente y un error de validación enumera las combinaciones y valores válidos

### Requirement: Contrato de respuesta de dominio
Las herramientas de dominio nuevas SHALL presentar primero resumen y conteos, luego un listado corto con `ref` cuando corresponda y la lectura detallada solo al pedir la `ref`. La respuesta SHALL NOT incluir JSON crudo ni HTML, SHALL tener 8.000 caracteres o menos por defecto y SHALL declarar si hay más resultados y cómo pedir la página siguiente.

#### Scenario: Respuesta por defecto acotada
- **WHEN** una herramienta de dominio devuelve un listado con el límite por defecto
- **THEN** la respuesta mide 8.000 caracteres o menos, muestra conteos, fuente y elementos con `ref`, y dice cómo continuar si hay más resultados

#### Scenario: Límite fuera de rango
- **WHEN** un cliente pide `limite=25` a una herramienta de dominio cuyo máximo es 10
- **THEN** el error explica el rango permitido y cómo solicitar la página siguiente con `pagina`

#### Scenario: Argumento que no aplica al modo
- **WHEN** un cliente combina `ref` con filtros de búsqueda o envía `limite` en modo ficha
- **THEN** la respuesta rechaza la combinación y explica qué parámetros usa cada modo, sin ignorar el argumento en silencio

### Requirement: Vacío, fallo y desactivación distinguidos
Cuando una consulta toca varias fuentes, la respuesta SHALL nombrar cada fuente consultada y distinguir «respondió vacío», «falló» y «está desactivada». Un fallo o un vacío de una fuente SHALL NOT presentarse como ausencia de datos de las demás ni como inexistencia del hecho consultado. Si todas las fuentes fallan, la respuesta SHALL decirlo y nombrar los fallos.

#### Scenario: Una fuente falla y otra responde
- **WHEN** una consulta de dominio usa dos fuentes activas y una devuelve error de red y la otra resultados
- **THEN** la respuesta incluye los resultados de la fuente que respondió y una sección que atribuye el fallo a la otra, sin llamar vacío al fallo

#### Scenario: Todas las fuentes fallan
- **WHEN** todas las fuentes activas del dominio fallan
- **THEN** la respuesta dice que fallaron todas y nombra cada fallo, sin afirmar que no exista el registro buscado

#### Scenario: Vacío explicado
- **WHEN** la fuente activa responde 200 sin coincidencias
- **THEN** la respuesta dice que esa fuente respondió vacío y no que el hecho no exista

### Requirement: Canario y límites de lo publicado
Cada adaptador de dominio SHALL lanzar `CanarioError` si el portal cambia la estructura esperada o si el endpoint del canario deja de responder. La respuesta SHALL incluir la fuente, su cobertura, sus limitaciones, el enlace oficial y la fecha de consulta, y SHALL NOT inferir valores, vigencia, solvencia ni estado jurídico que la fuente no publique.

#### Scenario: El portal cambia de forma
- **WHEN** la respuesta del portal deja de traer los campos o rutas que el adaptador espera
- **THEN** el adaptador lanza `CanarioError` con la fuente y el campo esperado, en lugar de devolver una lista vacía

#### Scenario: Campo no publicado
- **WHEN** una fuente no publica un campo opcional del resultado
- **THEN** la respuesta lo omite o dice que la fuente no lo publica, sin completarlo con un valor supuesto

### Requirement: Reglas de transporte y alcance preservadas
Ninguna herramienta de dominio SHALL desactivar la verificación TLS, subir el límite de una petición por segundo o dominio, escribir en `stdout` o consultar fuentes con credenciales, captcha o acceso local. Una fuente desactivada SHALL NOT generar peticiones y las herramientas de dominio SHALL conservar los escenarios de `norma`, `jurisprudencia` y `buscar_diario_oficial`.

#### Scenario: Sin cambios en las herramientas existentes
- **WHEN** se ejecutan los escenarios de las tres herramientas de 2.1 contra el bundle 2.1
- **THEN** sus salidas esperadas siguen siendo iguales

#### Scenario: Fuente desactivada no toca la red
- **WHEN** se consulta una fuente apagada en `FUENTES`
- **THEN** no sale ninguna petición HTTP hacia su portal y la respuesta lo declara
