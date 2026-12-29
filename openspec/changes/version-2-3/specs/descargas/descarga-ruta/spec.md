# Spec Delta

## MODIFIED Requirements

### Requirement: Descarga a ruta local configurable
El sistema SHALL exponer la herramienta `descargar`, que recibe de 1 a 10 documentos y una `carpeta` opcional, guarda un fichero por documento y devuelve de cada uno la ruta absoluta, el tamaño en bytes, el formato y la URL de origen, sin incluir el texto en la respuesta.

#### Scenario: Descarga a ruta especificada
- **WHEN** el usuario pide descargar una norma, providencia o proyecto indicando `carpeta` con una ruta absoluta
- **THEN** el sistema guarda ahí el fichero, creando la carpeta si falta, y responde con la ruta absoluta, los bytes y la URL de origen

#### Scenario: Ruta inexistente o no escribible
- **WHEN** la carpeta es relativa, no se puede crear o no se puede escribir
- **THEN** el sistema devuelve un error que nombra la ruta y el motivo, no consulta ningún portal y no deja ficheros a medias

#### Scenario: Sin ruta destino
- **WHEN** el usuario no indica `carpeta`
- **THEN** los ficheros se guardan en la carpeta por defecto de la instalación y la respuesta dice cuál es

#### Scenario: Varios documentos y uno falla
- **WHEN** se piden cinco documentos y uno no se puede obtener
- **THEN** los otros cuatro quedan guardados y la respuesta dice cuál falló y por qué, en el orden pedido

#### Scenario: Leer sin descargar
- **WHEN** se usa cualquier otra herramienta
- **THEN** no se escribe ningún documento en las carpetas del usuario

### Requirement: Nombre de archivo y sanitización
El sistema SHALL derivar un nombre de archivo seguro a partir del documento (tipo, número, año, o nombre del archivo origen), evitando `..` y caracteres de ruta, y SHALL NOT sobrescribir un archivo existente. Si el contenido es idéntico SHALL reutilizarlo; si difiere, SHALL añadir un sufijo.

#### Scenario: Archivo ya existente
- **WHEN** ya existe un archivo con el mismo nombre y otro contenido en la ruta destino
- **THEN** el sistema añade un sufijo numérico (p.ej. `_1`) y lo informa, en vez de sobrescribir en silencio

#### Scenario: Misma descarga repetida
- **WHEN** se repite una descarga y el contenido no cambió
- **THEN** no se crea otro fichero y la respuesta dice que ya estaba

## ADDED Requirements

### Requirement: Original o texto
`descargar` SHALL guardar el documento original cuando la fuente publica un fichero, y si no, el texto completo con título, enlace y fecha de consulta. La respuesta SHALL decir cuál de los dos guardó.

#### Scenario: Norma sin PDF
- **WHEN** la fuente publica la norma solo como página web
- **THEN** se guarda un fichero de texto con su enlace oficial y la fecha, y la respuesta lo dice

#### Scenario: Documento con datos censurados en la lectura
- **WHEN** el servidor oculta cédulas al leer ese documento
- **THEN** se guarda el texto con la misma censura y no el original, y la respuesta lo explica

### Requirement: Identificación sin búsqueda previa
Cada documento SHALL poder pedirse con la `ref` de un listado o lectura, o con `tipo`, `numero` y `anio` si es una norma. Una identificación con varias coincidencias SHALL fallar para ese documento y listar las `ref` candidatas.

#### Scenario: Norma por su número
- **WHEN** se pide `{tipo: "ley", numero: "909", anio: "2004"}`
- **THEN** se guarda esa ley sin una llamada previa a `norma`

### Requirement: Todas las fuentes se pueden descargar
`descargar` SHALL admitir la `ref` de cualquier fuente del catálogo, en todos los dominios. Si la fuente publica una ficha o una consulta y no un documento, SHALL guardar el mismo contenido que muestra su herramienta. SHALL NOT guardar un dato personal que la herramienta de origen omite.

#### Scenario: Ref de cada dominio
- **WHEN** se piden en una llamada refs de norma, jurisprudencia, contratación, empresa, persona, datos y comercio exterior
- **THEN** cada una produce un fichero, o un fallo que nombra la causa en el portal, y ninguna se rechaza por su dominio

#### Scenario: Registro de una persona
- **WHEN** se pide la `ref` de un registro de `persona`
- **THEN** se guarda la ficha con las mismas omisiones y advertencias que muestra `persona`

#### Scenario: Fuente nueva
- **WHEN** se registra una fuente en el catálogo sin forma de descargarla
- **THEN** la comprobación del catálogo falla y nombra la fuente

## REMOVED Requirements

### Requirement: Exportación de expedientes a archivo
**Reason**: La herramienta `expediente` se retiró en la 2.0.
**Migration**: Guardar los documentos con `descargar`; la investigación la escribe el propio agente.
