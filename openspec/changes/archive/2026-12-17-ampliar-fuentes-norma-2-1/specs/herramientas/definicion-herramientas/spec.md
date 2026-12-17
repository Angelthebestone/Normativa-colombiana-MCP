## ADDED Requirements

### Requirement: Presupuesto de contexto de la superficie pública
El servidor SHALL mantener `tools/list` con 14.000 caracteres JSON o menos, cada descripción de herramienta SHALL tener 600 caracteres o menos e `instructions` SHALL tener 2.000 caracteres o menos. La medición SHALL hacerse sobre el bundle real con `initialize`, `tools/list` y `prompts/list`. La comprobación SHALL formar parte de `npm run check` y SHALL fallar si supera algún límite.

#### Scenario: Medición dentro de límites
- **WHEN** se ejecuta la comprobación de contexto sobre el bundle con las tres herramientas
- **THEN** informa los caracteres de `tools/list`, de cada descripción, de `instructions` y de `prompts/list`, y termina en verde

#### Scenario: Límite superado
- **WHEN** un cambio añade texto a una descripción y `tools/list` supera los 14.000 caracteres
- **THEN** la comprobación falla y nombra el límite superado y su valor medido

### Requirement: Recorte de descripciones sin pérdida de comportamiento
El recorte de 2.1 SHALL eliminar de `DESCRIPCION` y de los textos `describe()` la repetición de lo que ya dicen los campos, los ejemplos redundantes y las listas que se derivan del catálogo. SHALL conservar qué devuelve la herramienta, cuándo no usarla y la herramienta hermana, y las relaciones entre parámetros. Parámetros, resultados y primera línea de respuesta SHALL NOT cambiar.

#### Scenario: Recorte conserva la superficie
- **WHEN** un cliente lee `tools/list` después del recorte
- **THEN** `norma`, `jurisprudencia` y `buscar_diario_oficial` conservan nombre, parámetros y anotaciones, y cada descripción cabe en 600 caracteres

#### Scenario: Las respuestas no cambian
- **WHEN** se ejecutan los escenarios contra el bundle con las llamadas de prueba existentes
- **THEN** sus salidas esperadas siguen siendo iguales a las anteriores al recorte

#### Scenario: La información sigue accesible
- **WHEN** el cliente lee un recurso de guía o recibe un error de validación por una combinación de parámetros
- **THEN** encuentra las reglas de uso y las combinaciones válidas que antes estaban en la descripción

### Requirement: Guía detallada en recursos MCP
El servidor SHALL exponer en recursos MCP la guía de uso extensa y el catálogo de fuentes: `guia://norma`, `guia://jurisprudencia`, `guia://buscar_diario_oficial` y `catalogo://fuentes`. `resources/list` SHALL listar esos recursos y leer cada uno SHALL devolver su texto. La ausencia de lectura de recursos en un cliente SHALL NOT impedir el uso normal de las herramientas.

#### Scenario: Lista de recursos
- **WHEN** un cliente pide `resources/list`
- **THEN** aparecen las cuatro URI de guía y catálogo con su título y descripción corta

#### Scenario: Lectura de una guía
- **WHEN** un cliente lee `guia://norma`
- **THEN** recibe la explicación extensa de modos, combinaciones y fuentes sin haberla cargado en `tools/list`

#### Scenario: Cliente sin recursos
- **WHEN** un cliente llama a `norma` sin haber leído ningún recurso
- **THEN** la herramienta responde como siempre y el error de validación sigue enseñando las combinaciones válidas
