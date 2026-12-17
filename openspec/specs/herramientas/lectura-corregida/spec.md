# herramientas/lectura-corregida Specification

## Purpose

Corrige los defectos de integridad y exactitud detectados en pruebas reales de lectura de normas y providencias, sin alterar las reglas de vigencia, TLS ni el ritmo de peticiones.

## Requirements

### Requirement: Integridad del articulado con incisos intercalados
La segmentación de `norma` SHALL conservar todos los numerales, literales e incisos del artículo, aunque una nota o inciso adicionado aparezca entre numerales. `buscar` SHALL encontrar el numeral en su artículo. El artículo 40 de la Constitución leído del Gestor SHALL incluir «1. Elegir y ser elegido».

#### Scenario: Artículo 40 del Gestor
- **WHEN** se lee `ref: "gestor:4125"` con `articulos: ["40"]`
- **THEN** el texto incluye «1. Elegir y ser elegido» antes de los incisos adicionados y del numeral 2

#### Scenario: Búsqueda del numeral perdido
- **WHEN** se busca `buscar: "elegir y ser elegido"` en la Constitución del Gestor
- **THEN** la respuesta incluye el artículo 40 entre los resultados

### Requirement: Aviso de jerarquía incompatible en notas
Cuando una nota de la fuente atribuya una modificación a una norma de rango inferior sobre otra de rango superior, la lectura SHALL marcarla con «OJO», explicar la incompatibilidad y no presentarla como reforma válida. La nota original SHALL conservarse citada como del portal.

#### Scenario: Decreto que modifica la Constitución
- **WHEN** el Gestor muestra un inciso adicionado por el Decreto 027 de 2023 dentro del artículo 40 de la Constitución
- **THEN** la respuesta marca la nota con «OJO» y dice que un decreto no puede reformar la Constitución

#### Scenario: Mismo decreto en el artículo 107
- **WHEN** el Decreto 027 de 2023 aparece modificando el artículo 107 de la Constitución
- **THEN** la advertencia de jerarquía incompatible también aparece en esa lectura

### Requirement: Búsqueda de actos legislativos
`norma` SHALL encontrar actos legislativos por `tipo: "acto legislativo"`, número y año, en la cascada y en el Gestor. El tipo SHALL normalizarse con sus variantes razonables y SHALL NOT responder «No encontré» cuando el acto existe.

#### Scenario: Acto Legislativo 01 de 2016
- **WHEN** se llama a `norma` con `tipo: "acto legislativo"`, `numero: "1"`, `anio: "2016"`
- **THEN** la respuesta devuelve la ficha o el texto del Acto Legislativo 01 de 2016 y no «No encontré»

#### Scenario: Acto Legislativo 02 de 2023
- **WHEN** se llama a `norma` con `tipo: "acto legislativo"`, `numero: "2"`, `anio: "2023"`
- **THEN** la respuesta devuelve el acto correspondiente y nombra la fuente consultada

### Requirement: Secciones de providencias antiguas y del Consejo de Estado
El mapa de secciones de `jurisprudencia` SHALL reconocer los encabezados de relatorías antiguas, incluida la T-719 de 2003, y asignar la motivación a `seccion="consideraciones"`. En el Consejo de Estado los antecedentes SHALL quedar fuera de `encabezado`. La advertencia de doctrina SHALL corresponder a las secciones detectadas.

#### Scenario: T-719 de 2003
- **WHEN** se pide `corte: "constitucional"`, `tipo: "T"`, `numero: "719"`, `anio: "2003"`, `seccion: "consideraciones"`
- **THEN** la respuesta devuelve bloques de consideraciones y no «No encontré la sección»

#### Scenario: Antecedentes del Consejo de Estado
- **WHEN** se lee el radicado 11001031500020250121501 del Consejo de Estado
- **THEN** sus antecedentes aparecen en la sección `antecedentes` y no dentro de `encabezado`

#### Scenario: Sentencias recientes sin regresión
- **WHEN** se leen la T-394/25, la T-432/24 o la C-337/11 por sección
- **THEN** sus secciones y advertencias de doctrina siguen clasificándose como antes

### Requirement: Aviso de tablas, imágenes y fórmulas omitidas
Si el HTML de un artículo contiene tablas, imágenes o fórmulas que el lector de texto no reproduce, la respuesta SHALL avisar que contiene tablas o fórmulas no reproducidas y remitir al PDF. SHALL NOT terminar en «así:» sin explicación. Las secuencias de caracteres dañadas por la extracción SHALL corregirse o marcarse sin inventar valores.

#### Scenario: Artículo 240 del Estatuto Tributario
- **WHEN** se lee el artículo 240 del Estatuto Tributario
- **THEN** la respuesta avisa que contiene tablas o fórmulas que no se reproducen y enlaza al PDF

#### Scenario: Caracteres dañados
- **WHEN** el texto extraído contiene secuencias como «(UDÂ£» o «(10)» donde el original trae Σ o ID
- **THEN** la respuesta las corrige o las marca como carácter dañado y no las presenta como una cifra válida sin aviso

### Requirement: Nivel de decretos ley y decretos legislativos
El nivel jerárquico SHALL reconocer decretos ley y decretos legislativos con fuerza de ley y SHALL NOT clasificarlos como decretos reglamentarios. El Decreto Ley 624 de 1989 y el Decreto Ley 267 de 2000 SHALL mostrar nivel de ley; un decreto reglamentario conserva nivel decreto.

#### Scenario: Estatuto Tributario
- **WHEN** se lee el Decreto Ley 624 de 1989 o el Estatuto Tributario
- **THEN** la línea de nivel lo presenta como norma con fuerza de ley y no como decreto reglamentario

#### Scenario: Decreto Ley 267 de 2000
- **WHEN** se lee el Decreto Ley 267 de 2000
- **THEN** su nivel es ley y no decreto reglamentario

#### Scenario: Decreto reglamentario ordinario
- **WHEN** se lee un decreto reglamentario que no es decreto ley
- **THEN** conserva el nivel decreto y la explicación correspondiente

### Requirement: Cita canónica de la Constitución Política
La cita recomendada de la Constitución SHALL ser «Constitución Política de Colombia» o «Constitución Política», con tilde, y SHALL NOT usar «Constitucion 1 de 1991» ni llamarla norma contenedora. La lectura por nombre y por `ref` SHALL usar la denominación canónica.

#### Scenario: Lectura de la Constitución
- **WHEN** se lee la Constitución Política por nombre o por `ref: "gestor:4125"`
- **THEN** la respuesta muestra «Constitución Política de Colombia» o «Constitución Política» y no «Constitucion 1 de 1991»

### Requirement: Ceros significativos en resoluciones CREG
El número de resolución con prefijo SHALL conservar los ceros significativos publicados en el documento. La Resolución CREG 101-072 de 2025 SHALL mostrarse como 101-072, no como 101-72, en título, cita y búsqueda.

#### Scenario: Resolución CREG 101-072
- **WHEN** se consulta `tipo: "resolución"`, `numero: "101-072"`, `anio: "2025"`, `institucion: "creg"`
- **THEN** el título y la cita conservan 101-072 y no lo normalizan a 101-72

#### Scenario: Búsqueda por número con ceros
- **WHEN** se busca la resolución por `101-072`
- **THEN** se encuentra el documento y la respuesta conserva la forma publicada

### Requirement: Comparación sin notas de editor
`norma` con `comparar: true` SHALL excluir del diff las notas de editor `(Ver …)` y marcas de vigencia. Si el texto normativo es idéntico y solo difieren notas, SHALL responder «El texto normativo es idéntico; solo difieren las notas del editor» y no listar esas notas como diferencias.

#### Scenario: Ley 1437 y Ley 1755, artículo 14
- **WHEN** se comparan el artículo 14 de la Ley 1437 de 2011 y el artículo 14 de la Ley 1755 de 2015 con `comparar: true`
- **THEN** la respuesta dice que el texto normativo es idéntico y que solo difieren las notas del editor, sin reportar 10 diferencias de notas

#### Scenario: Diferencia normativa real
- **WHEN** dos artículos tienen un cambio en el texto normativo además de sus notas
- **THEN** el cambio real se sigue reportando como diferencia

### Requirement: Advertencias y cifras coherentes
Los mensajes SHALL concordar en número; `citada_por` SHALL explicar la diferencia entre el total de la relatoría y el tope del portal; las fechas incoherentes de la fuente SHALL marcarse con «OJO» y los textos OCR dañados SHALL marcarse como tales. SHALL NOT presentar una cifra o fecha incoherente como válida sin aviso.

#### Scenario: Concordancia en `citada_por`
- **WHEN** la T-314 de 2023 tiene una sola cita
- **THEN** el mensaje concuerda en singular y no dice «no mencionan»

#### Scenario: Total de relatoría y tope del portal
- **WHEN** `citada_por` informa «334 registros» y «tope de 100»
- **THEN** la respuesta explica cuál es el total de la relatoría y cuál el máximo que entrega el portal

#### Scenario: Fecha incoherente de la fuente
- **WHEN** una resolución de 2026 aparece publicada en el Diario Oficial en 2025
- **THEN** la respuesta lo marca con «OJO» como dato incoherente de la fuente
