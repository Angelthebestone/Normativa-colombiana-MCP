# normas/cobertura-fuentes Specification

## Purpose

Define cómo se incorpora o se amplía una fuente pública en el buscador de normas y cómo se comprueba que las 85 áreas jurídicas del alcance tengan cobertura registrada.

## Requirements

### Requirement: Alta de una fuente en `norma`
Cada unidad SHALL añadir una fuente pública o ampliar la cobertura de una fuente existente en el registro de `norma`, y SHALL dejarla seleccionable con `institucion` o en la cascada. La unidad SHALL NOT crear una herramienta nueva ni cambiar parámetros de `tools/list`; una ampliación SHALL NOT crear una clave nueva. Una fuente apagada con `FUENTES` SHALL NOT ser consultada y la respuesta SHALL decirlo.

#### Scenario: La fuente nueva aparece en `norma`
- **WHEN** se registra la fuente `foo` y se llama a `norma` con `institucion="foo"` y `palabras="contrato"`
- **THEN** la respuesta cita la fuente y devuelve sus resultados o su vacío explicado, y `tools/list` conserva las mismas herramientas

#### Scenario: Ampliación de cobertura
- **WHEN** se amplía la cobertura de la fuente `foo` con una sección nueva
- **THEN** la fuente responde con esa sección bajo la misma clave y `tools/list` conserva las mismas herramientas

#### Scenario: Fuente apagada
- **WHEN** se llama a `norma` con `institucion="foo"` y `FUENTES` contiene `-foo`
- **THEN** la respuesta dice que la fuente está desactivada y no se consulta el portal de `foo`

### Requirement: Fuente pública sin credenciales
Cada fuente registrada en `norma` SHALL declarar `acceso: "publico"`, portal, cobertura, limitaciones, tipos documentales, áreas jurídicas y canario. El registro SHALL rechazar fuentes con acceso `credenciales` o `local`. Cada respuesta de una fuente nueva SHALL incluir su cobertura y sus limitaciones.

#### Scenario: Fuente con credenciales
- **WHEN** se intenta registrar una fuente con `acceso: "credenciales"`
- **THEN** el registro lanza un error y no añade la fuente

#### Scenario: Fuente sin limitaciones
- **WHEN** una fuente no declara sus limitaciones
- **THEN** el registro lanza un error y no añade la fuente

#### Scenario: Respuesta con cobertura
- **WHEN** `norma` responde con resultados de una fuente nueva
- **THEN** la respuesta nombra la fuente e incluye su cobertura y sus limitaciones

### Requirement: Matriz de cobertura de las 85 áreas jurídicas
El sistema SHALL mantener un catálogo único con las 85 áreas jurídicas del alcance. Cada área SHALL estar asignada a al menos una fuente registrada y a un tipo de documento, o marcada `sin-fuente-publica` con su motivo. La comprobación de cobertura SHALL fallar si falta un área o si una entrada referencia una fuente no registrada.

#### Scenario: Cobertura completa
- **WHEN** se ejecuta la comprobación de cobertura
- **THEN** las 85 áreas tienen una fuente registrada o una marca `sin-fuente-publica` con motivo

#### Scenario: Fuente inexistente en la matriz
- **WHEN** una entrada de la matriz referencia una fuente que no está registrada
- **THEN** la comprobación falla e informa el área y la fuente

#### Scenario: Matriz actualizada tras un alta
- **WHEN** se registra una fuente nueva
- **THEN** la matriz declara las áreas que cubre y la comprobación sigue en verde

### Requirement: Alcance y vacío explicados por fuente
Cada respuesta de `norma` sobre una fuente nueva SHALL nombrar la fuente consultada. La respuesta SHALL distinguir «la fuente respondió vacío» de «la fuente falló» y SHALL NOT afirmar que una norma no existe por un vacío o un fallo.

#### Scenario: Vacío en la fuente nueva
- **WHEN** el portal de la fuente nueva responde sin resultados
- **THEN** la respuesta dice que esa fuente respondió vacío, nombra las fuentes consultadas y no concluye que la norma no exista

#### Scenario: Fallo en la fuente nueva
- **WHEN** el portal de la fuente nueva no responde o responde con error
- **THEN** la respuesta informa el fallo de esa fuente y no lo presenta como ausencia de la norma

### Requirement: Incremento independiente y sin regresiones
Cada incremento SHALL incorporar exactamente una fuente nueva o una ampliación de cobertura de una fuente existente. La incorporación SHALL conservar los resultados esperados de las demás fuentes y de las herramientas existentes. La fuente o ampliación SHALL tener su propio escenario de prueba y su canario.

#### Scenario: Las demás fuentes no cambian
- **WHEN** se completa el incremento de una fuente
- **THEN** los escenarios existentes siguen en verde y la fuente o ampliación tiene su propio escenario

#### Scenario: El portal cambia de forma
- **WHEN** el HTML de la fuente nueva no contiene la estructura esperada
- **THEN** el adaptador lanza `CanarioError` en lugar de devolver una lista vacía
