# Spec Delta

## ADDED Requirements

### Requirement: Solo descargar escribe en disco y no sobrescribe
`descargar` SHALL ser la única herramienta que escribe en carpetas del usuario y la única con `readOnlyHint: false`. Cuando ya existe un archivo con el mismo nombre y otro contenido, SHALL escribir con un sufijo numérico e informar de la ruta final, en vez de sobrescribir.

#### Scenario: Dos descargas a la misma ruta
- **WHEN** `descargar` guarda en la misma carpeta dos documentos con el mismo nombre y distinto contenido
- **THEN** existen dos archivos distintos y la respuesta informa del nombre con sufijo

#### Scenario: Anotaciones de las demás
- **WHEN** un cliente lista las herramientas
- **THEN** solo `descargar` declara `readOnlyHint: false`, y ninguna declara `destructiveHint: true`

## MODIFIED Requirements

### Requirement: Presupuesto de contexto de la superficie pública
El servidor SHALL cumplir en `tools/list`, descripciones e `instructions` los límites de `herramientas/contrato-dominios`. La medición SHALL hacerse sobre el bundle real con `initialize`, `tools/list` y `prompts/list`. La comprobación SHALL formar parte de `npm run check` y SHALL fallar si supera algún límite.

#### Scenario: Medición dentro de límites
- **WHEN** se ejecuta la comprobación de contexto sobre el bundle con todas las herramientas
- **THEN** informa los caracteres de `tools/list`, de cada descripción, de `instructions` y de `prompts/list`, y termina en verde

#### Scenario: Límite superado
- **WHEN** un cambio añade texto a una descripción y `tools/list` supera su límite
- **THEN** la comprobación falla y nombra el límite superado y su valor medido

## REMOVED Requirements

### Requirement: Las escrituras a disco no sobrescriben
**Reason**: Describe `obtener_documento` y `expediente`, que ya no existen.
**Migration**: La misma garantía pasa a `descargar`.
