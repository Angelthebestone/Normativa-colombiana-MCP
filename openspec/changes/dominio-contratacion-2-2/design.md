# Design

## Context

Ver `proposal.md - Why`. Estado observado al inicio de 2.2:

- La 2.1 tiene tres herramientas (`norma`, `jurisprudencia`, `buscar_diario_oficial`) registradas en `src/index.ts`; `norma` incluye ANCP-CCE como fuente normativa, pero no consulta de contratos. `herramientaActiva()` en `src/nucleo/respuesta/alcance.ts` solo controla `buscar_diario_oficial`; `FUENTES` se parsea allí con listas positivas o negadas y `gestor` no se puede apagar.
- `scripts/contexto.ts` mide `initialize`, `tools/list` y `prompts/list` contra `server/index.js` con límites de 14.000 caracteres para `tools/list`, 600 por descripción y 2.000 para `instructions`. El servidor cumple esos límites en 2.1.
- `scripts/arquitectura.ts` prohíbe que una herramienta importe el interior de una fuente y que una fuente importe otra; `catalogo://fuentes` se compone desde `src/fuentes/normas/catalogo.ts`. `src/servidor/recursos.ts` expone las tres guías actuales y el catálogo.
- El 2026-12-15 se sondearon los recursos Socrata de SECOP en `www.datos.gov.co`: `https://www.datos.gov.co/resource/jbjy-vk9h.json?$limit=1` y `https://www.datos.gov.co/resource/432e-zwh4.json?$limit=1` respondieron HTTP 200 JSON; el catálogo Socrata (`api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=secop&limit=3`) también respondió 200 JSON. El primero es «SECOP II - Contratos Electrónicos» y el segundo «SECOP II CONTRATACION ABIERTA», descrito como vista de SECOP II.
- La medición del presupuesto objetivo para siete herramientas establece: `tools/list` ≤ 20.000 caracteres, máximo 7 herramientas, descripción ≤ 600, `instructions` ≤ 2.000, respuesta por defecto ≤ 8.000 y lote ≤ 10.
- Pruebas reales del 2026-12-15 (unas 40 llamadas) detectaron en las herramientas existentes: párrafos separados por líneas en blanco; notas `(Ver …)` repetidas y una lista `Este texto menciona:` duplicada; cabecera extensa repetida en cada trozo; aviso de SUIN de ~300 caracteres repetido y con `PLAZO_CONEXION_MS = 3_000` en `src/nucleo/http/transporte.ts`; cierre de tres párrafos en `buscar_diario_oficial`; pérdida del numeral 1 del artículo 40 del Gestor; secciones antiguas de la T-719 de 2003 mal clasificadas; actos legislativos no encontrados; nivel de decreto ley incorrecto; cero perdido en CREG 101-072; `buscar` por subcadena y sin palabras vacías; `palabras` reducida a un término en la Corte Constitucional; `comparar` contando notas del editor; y tablas/fórmulas omitidas sin aviso en el artículo 240 del Estatuto Tributario.

## Goals / Non-Goals

**Goals:**

- Construir la capa común de dominios y catálogo de fuentes para 2.2–2.5 y abrir con ella la primera herramienta pública nueva, `contratacion`, sobre SECOP.
- Hacer medibles y comprobables el catálogo, los controles `DOMINIOS`/`FUENTES`, el presupuesto de contexto, las referencias y el contrato de respuesta antes de añadir los dominios siguientes.
- Reducir los tokens de las respuestas existentes y corregir los defectos de integridad, jerarquía, secciones y búsqueda detectados en las pruebas del 2026-12-15.
- Mantener las reglas del repositorio: canario ante cambio de portal, TLS verificado, una petición por segundo, `stdout` solo JSON-RPC y ninguna afirmación de vigencia o estado no publicada.

**Non-Goals:**

- Implementar `empresa`, `persona` o `datos` en 2.2 (van en 2.3–2.5).
- Consultar proceso contractual en curso, ejecución, pagos o contratos privados; ni crear una herramienta por fuente o dataset.
- Aceptar credenciales, captcha, fuentes locales/privadas o un proxy Socrata genérico.

## Decisions

**D1. Tipos de dominio en `src/nucleo/` y catálogo por dominio en `src/fuentes/`.**
`src/nucleo/dominios/` define los tipos puros (`Dominio`, `Acceso`, `Capacidad`, `DescriptorFuente`) y las marcas de identificadores (`Nit`, `Matricula`, `Radicado`, `Documento`); no importa fuentes ni herramientas. `Dominio` admite los siete nombres del plan (`norma`, `jurisprudencia`, `diario`, `contratacion`, `empresa`, `persona`, `datos`) aunque en 2.2 solo se registren cuatro herramientas. Los dominios nuevos agrupan sus adaptadores en `src/fuentes/<dominio>/<portal>/` y su catálogo en `src/fuentes/<dominio>/catalogo.ts`; los adaptadores existentes (`gestor`, `suin`, `normas`, `sectorial`, `senado`, `diario_oficial`, `jurisprudencia`) permanecen en su ubicación actual y sus descriptores se registran en el catálogo de su dominio sin moverlos. El catálogo del dominio importa solo los `index.ts` de sus fuentes y las herramientas importan solo ese catálogo. `scripts/arquitectura.ts` reconoce el catálogo de dominio y sigue prohibiendo que una herramienta importe el interior de un portal, que una fuente importe otra fuente y los ciclos.

El descriptor mínimo es:

```ts
type Dominio = 'norma' | 'jurisprudencia' | 'diario' | 'contratacion' | 'empresa' | 'persona' | 'datos'
type Acceso = 'publico' | 'credenciales' | 'local'
type Capacidad = 'buscar' | 'leer' | 'ficha' | 'financiero' | 'contratos' | 'sanciones' | 'datos'

type DescriptorFuente = {
  readonly clave: string
  readonly nombre: string
  readonly dominio: Dominio
  readonly acceso: Acceso
  readonly portal: string
  readonly cobertura: string
  readonly limitaciones: string
  readonly capacidades: readonly Capacidad[]
}
```

El registro solo acepta `acceso: 'publico'`; `scripts/catalogo.ts` (nuevo en `npm run check`) y el arranque rechazan claves repetidas, campos vacíos y accesos no públicos. Las fuentes existentes conservan sus claves y se enriquecen con el descriptor sin cambiar sus resultados. `catalogo://fuentes` se deriva del catálogo único.

*Alternativas descartadas:* un registro global mutable en `nucleo/` (rompe la dirección de dependencias), resolver el catálogo con imports dinámicos desde `src/index.ts` (oculta aristas y ciclos), y declarar metadatos solo en `NOMBRE_FUENTE` (mezcla etiqueta y activación y no puede validar cobertura ni capacidades).

**D2. Fachada única por dominio, esquema sin campos por fuente y referencias opacas.**
Las herramientas de dominio nuevas (en 2.2, `contratacion`) reciben un parámetro `fuente` opcional que se valida contra las fuentes activas del catálogo, no contra un enum publicado; un valor inválido devuelve un error que lista las fuentes válidas y un ejemplo. El esquema no crece cuando entra una fuente. La primera línea declarada y el formato de respuesta salen de `src/nucleo/respuesta/dominio.ts`: `Modo: ...`, fuentes consultadas, conteos, listado corto con `ref`, secciones por fuente, vacío/fallo/desactivación explícitos y tope de 8.000 caracteres con aviso de recorte.

`src/nucleo/dominios/referencia.ts` codifica una `ref` opaca y decodificable (clave de fuente + identificador nativo canónico) sin estado persistente; no contiene credenciales ni datos sensibles. Una `ref` malformada o de una fuente no registrada devuelve error con ejemplo sin consultar portales. Los identificadores con marca se normalizan en el `schema` de cada dominio; en 2.2 se implementa la marca `Nit` y su normalización se prueba con `contratacion`.

*Alternativas descartadas:* guardar `ref` en caché en memoria (se pierde al reiniciar y acopla llamadas al proceso), publicar un enum de fuentes (hace crecer `tools/list` con cada portal) y registrar todas las herramientas y rechazar dentro del handler (el cliente seguiría cargando esquemas inútiles).

**D3. `DOMINIOS` y `FUENTES` comparten parser, semántica y omisión de herramientas.**
El parser de `FUENTES` de `src/nucleo/respuesta/alcance.ts` se generaliza para ambos controles: una lista positiva o una negada, sin mezclar formas, con error que lista las claves disponibles. `DOMINIOS` actúa sobre dominios registrados; `norma` queda fija como `gestor` en `FUENTES`. `herramientaActiva(nombre)` exige que el dominio esté activo en `DOMINIOS` y que tenga al menos una fuente activa en `FUENTES`; cada dominio declara sus fuentes en el catálogo de dominios. Si una herramienta queda apagada, el wrapper de `src/index.ts` no la registra e `instructions` enumera los dominios desactivados. `FUENTES` conserva su comportamiento para las claves actuales.

*Alternativa descartada:* dejar todas las herramientas registradas y responder un error dentro del handler; el cliente seguiría cargando descripciones y esquemas que no puede usar.

**D4. Presupuesto de contexto para siete herramientas y recursos MCP.**
`scripts/contexto.ts` sube `LIMITE_TOOLS_LIST` de 14.000 a 20.000 y añade `LIMITE_HERRAMIENTAS = 7`, manteniendo 600 por descripción y 2.000 para `instructions`; informa el número de herramientas y falla si supera un límite. `scripts/contexto.ts` se ejecuta en `npm run check` después de construir el bundle. Las guías extensas viven en recursos (`guia://contratacion` en 2.2 y una por dominio nuevo en 2.3–2.5); `resources/list` solo muestra URI y título corto. Las herramientas y errores siguen siendo autosuficientes si el cliente no lee recursos. Las tres herramientas de 2.1 adoptan en 2.2 el formato compacto de D8 y el cierre compacto del Diario Oficial; sus salidas esperadas se regeneran y revisan, y las herramientas de dominio nuevas usan además el contrato de `src/nucleo/respuesta/dominio.ts`.

*Alternativas descartadas:* mantener 14.000 y comprimir cuatro esquemas más (deja sin margen para 2.5), y publicar las guías como prompts (se cargan antes de elegir herramienta y consumen contexto).

**D5. Herramienta `contratacion`: búsqueda y ficha por `ref`.**
El esquema tiene `palabras`, `entidad`, `contratista`, `desde`, `hasta`, `fuente`, `limite` (1–10), `pagina` (1+) y `ref`:

- `ref` presente → ficha; rechaza filtros de búsqueda.
- sin `ref` → búsqueda; exige al menos uno de `palabras`, `entidad` o `contratista`; `desde`/`hasta` filtran fechas con formato `AAAA-MM-DD`; `limite` y `pagina` controlan el lote.
- Un parámetro que no aplica al modo se rechaza con un error explicativo, no se ignora.

`entidad` y `contratista` aceptan nombre o NIT; cuando el valor tiene forma de NIT se normaliza con la marca `Nit` (puntuación fuera, dígitos y dígito de verificación conservados) y se rechaza un valor no numérico con formato esperado. El listado muestra los campos publicados (entidad y NIT, contratista, número, objeto, fecha, valor con moneda/unidad, estado si existe, fuente, enlace oficial y `ref`), dice cuántos hay y cómo paginar; un campo ausente se omite o se declara no publicado, nunca se rellena. La ficha por `ref` recupera el mismo contrato sin repetir filtros; una `ref` manipulada o de otra fuente devuelve error con ejemplo.

**D6. Fuente `secop`: vista canónica, consulta acotada y atribución.**
La fuente vive en `src/fuentes/contratacion/secop/`, exporta su `DescriptorFuente` (`dominio: 'contratacion'`, `acceso: 'publico'`, capacidades `buscar`, `leer`, `ficha`, `contratos`, cobertura y limitaciones) y se registra en `src/fuentes/contratacion/catalogo.ts` bajo la clave `secop`. La herramienta importa solo el catálogo, nunca el cliente Socrata ni el mapeo del portal.

Antes de fijar el mapeo se sondearán las columnas y el identificador de ambos recursos; si `jbjy-vk9h` y `432e-zwh4` son vistas solapadas, se elige una vista canónica y se deduplica por identificador de contrato para no contar dos veces la misma fila. El adaptador usa solo el host permitido de `www.datos.gov.co` (y el host de catálogo solo si hiciera falta para metadatos), columnas conocidas de la vista y parámetros Socrata generados por el adaptador: búsqueda textual, igualdad/coincidencia de entidad o contratista, rango de fechas y `$limit`/`$offset` acotados (`limite + 1` para detectar más páginas). No se acepta `$where`, `$select`, `$query` ni URL del usuario; los valores se escapan. Cada petición usa el transporte HTTP de `src/nucleo/http/` con TLS, plazo, `AbortSignal`, caché y una petición por segundo; no se envían credenciales ni tokens.

Si un campo opcional no está en el esquema de la vista elegida, la respuesta dice que la fuente no lo publica y no lo rellena. El canario comprueba que el recurso existe y trae las columnas mínimas del mapeo; si falta una columna o la forma cambia, lanza `CanarioError` con fuente y campo. Un arreglo vacío con estructura válida no es canario. La respuesta incluye la advertencia de que los datos son publicados por SECOP/ANCP-CCE, pueden estar incompletos o actualizarse después, no son certificado de contratación ni prueban estado procesal o ejecución, remiten al enlace oficial y no convierten un vacío o fallo en inexistencia.

**D7. Pruebas por comportamiento y puertas.**
La comprobación acotada es `npx tsc --noEmit`, `npx oxlint src scripts test` y `npm run check` (catálogo, arquitectura, cobertura, contexto); la fase viva usa `npm run test:red`. Los escenarios nuevos de `test/escenarios.ts` validan la forma de listado y ficha con `test/forma.ts` (primera línea, campos y URLs normalizadas) sin comparar valores que cambian con el tiempo. Se verifican con cliente/bundle: `tools/list` con cuatro herramientas, `DOMINIOS`/`FUENTES` ocultando herramientas, `resources/list`/`resources/read` para `catalogo://fuentes` y `guia://contratacion`, y errores de argumentos. Los cambios de formato compacto cambian escenarios existentes de lectura: se regeneran con la puerta viva (`ACTUALIZAR=1 npm run test:red` por fase), se revisa el diff y no se debilita ninguna expectativa; los defectos corregidos ganan escenarios de regresión propios. No se añaden grabaciones ni pruebas de funciones privadas.

**D8. Salida compacta de `norma`, `jurisprudencia` y `buscar_diario_oficial`.**
El formato compacto se implementa en `src/nucleo/respuesta/compacta.ts` y en las vistas de `norma`/`jurisprudencia`:

- **Párrafos:** un solo `\n` entre bloques/párrafos; se colapsan líneas en blanco redundantes. `unirLineasDuras` une saltos simples dentro de un párrafo con espacio, salvo delante de numerales/literales/incisos; no toca palabras ni signos.
- **Notas `Ver:`:** se extraen las notas de referencia `(Ver …)` de los bloques mostrados, se normalizan a un modelo `{tipo, numero, anio, articulos[]}` y se agrupan por tipo y año: singulares `Ley 104 de 1993`, plurales `Leyes 1436, 1438, 1448 y 1474 de 2011`, sentencias `Sentencias C-221/92, C-478/92, C-1187/00`; los artículos se conservan entre paréntesis y se deduplican. Las notas que alteran el texto (`Adicionado`, `Derogado`, `Modificado`) NO se ocultan ni se compactan como `Ver:`: siguen en el texto y en las advertencias. `notas` en lectura acepta `resumen` (defecto), `completas` y `ninguna`; en `ninguna` se omiten las notas de referencia, no las marcas de modificación. Se elimina el bloque `Este texto menciona:` porque repetía referencias ya visibles; si una referencia no está en el cuerpo, entra una vez en `Ver:`.
- **Cabecera:** `cabecera` booleano opcional con defecto `false` en `norma` y `jurisprudencia`. Con `false`, la lectura empieza por el texto o la sección (salvo advertencias críticas compactas) y termina con una línea `Título — Fuente — URL — ref`; se omite la línea de modo de lectura y el bloque actual de cita oficial, nivel, fechas, medio y PDF. Con `true` se devuelve la cabecera actual completa, incluida la línea de modo. En lote, cada elemento conserva su etiqueta y su línea compacta de procedencia. Al paginar con `desde`, la cabecera repetida se reduce a `ref`, rango y continuación en una línea.
- **Avisos fijos:** el estado de falta de SUIN se resume a `Vigencia: no consta (SUIN no disponible)` una vez por respuesta (no por artículo ni por trozo) y no se muestra para la Constitución; el alcance de `jurisprudencia`/`citada_por` se reduce a `Fuente: Corte Constitucional` (o la corte consultada) y el detalle extenso de fuentes no consultadas se conserva en `guia://jurisprudencia` o con `cabecera: true`. El cierre de `buscar_diario_oficial` pasa a una línea y el texto extenso vive en `guia://buscar_diario_oficial`, conservando los avisos específicos de vacío/error.
- **Límite y artículos:** `limite_caracteres` se mide sobre el texto normativo; notas, línea de procedencia y avisos no consumen ese presupuesto. La paginación cuenta el texto normativo seleccionado; las notas se calculan solo de los bloques mostrados. Si un artículo indivisible supera por sí mismo el límite, se devuelve el artículo con un aviso explícito `El artículo mide N caracteres; supera limite_caracteres=M` y se indica que se puede subir `limite_caracteres` hasta 40.000; no se finge respetar el límite. Para artículo inexistente, se buscan prefijos/vecinos y se sugiere `prefijo.*` en vez de listar 40 rótulos.
- **Búsqueda de artículos:** `buscar` ignora palabras vacías comunes del español, compara palabras completas y admite `exacto` booleano para frase literal; se aplica a `norma` y `jurisprudencia` en lectura (en `jurisprudencia` reutiliza el parámetro existente sin cambiar su uso de lista).

*Alternativas descartadas:* comprimir notas por truncado (pierde citas), ocultar siempre las notas de modificación (riesgo jurídico), sustituir la cabecera por nada (se pierde la trazabilidad verificable) y quitar `limite_caracteres` en artículos largos sin avisar.

**D9. Integridad de lectura y correcciones de jerarquía.** Se corrige en el parser/adaptador que corresponda, no en el formateador, y cada caso gana escenario de regresión contra el portal o el bundle real:

- El artículo 40 del Gestor pierde el numeral 1 al limpiar incisos intercalados; se reproduce con `ref gestor:4125`, `articulos:["40"]` y `buscar:"elegir y ser elegido"` y se corrige la limpieza/segmentación para conservar el numeral antes de los incisos adicionados.
- Las notas con una norma de rango inferior modificando una superior se detectan comparando niveles de `src/nucleo/norma/jerarquia.ts` y se etiquetan con `OJO` sin ocultar la nota; el Decreto 027 de 2023 sobre los artículos 40 y 107 de la Constitución son los casos de prueba. Se revisa también la discrepancia Gestor/Senado de esos incisos.
- `acto legislativo` se normaliza en la consulta al Gestor y a la cascada (Acto Legislativo 01/2016 y 02/2023), con sondeo real del tipo que acepta el portal.
- `src/nucleo/parse/secciones.ts` amplía el reconocimiento a los formatos de relatorías antiguas (T-719/2003) y separa antecedentes del encabezado en el Consejo de Estado; se mantienen los encabezados recientes y la advertencia de doctrina.
- `src/nucleo/parse/limpieza.ts`/`avance_juridico.ts` detectan `<table>`, `<img>` y fórmulas que se omiten al pasar a texto y producen un aviso con enlace al PDF; las secuencias dañadas de codificación se corrigen o marcan sin inventar cifras.
- `jerarquia.ts` reconoce «decreto ley» y «decreto legislativo» con fuerza de ley; la cita de la Constitución usa «Constitución Política de Colombia»; los números CREG conservan ceros significativos (`101-072`); `comparacion.ts` elimina notas de editor antes de comparar; `citada_por`/concordancia y fechas incoherentes se corrigen o marcan con `OJO`.

**D10. Relevancia de búsquedas.** En `src/fuentes/gestor/busqueda.ts`, `palabras` filtra o reordena localmente por todas las palabras significativas y anuncia si el portal amplió con OR; en `src/herramientas/jurisprudencia/constitucional.ts`, una consulta de varias palabras se reparte en 2–3 términos clave, se consultan en secuencia respetando una petición por segundo y se cruzan/priorizan los resultados, anunciando la ampliación. En `src/nucleo/norma/documento.ts` (usado por `buscarBloques`) se añade tokenización con lista de palabras vacías, comparación por palabra completa y opción `exacto`; se prueban la frase larga de la T-394/25, `buscar:"ser elegido"` y el artículo 40.

**D11. Conexión y disyuntor de SUIN.** `src/nucleo/http/transporte.ts` sube `PLAZO_CONEXION_MS` a 8.000 ms (o al plazo de la petición si es mayor) para que una conexión de 4 s no se declare caída a los 3 s. `src/nucleo/http/disyuntor.ts`/`reintento.ts` reintentan una vez un fallo de conexión respetando el ritmo antes de abrir la pausa persistida de 300 s; la pausa larga solo se abre si persiste el fallo. La advertencia de SUIN se emite una vez por respuesta y dice `Vigencia: no consta (SUIN no disponible)`; el texto completo de causa queda en `cabecera: true` o en el detalle del error. No se incrementa el ritmo ni se desactiva TLS. Las pruebas usan dobles de reloj/transporte cuando corresponde y una sonda real acotada de SUIN en la fase viva, sin afirmar vigencia a partir de un fallo.

## Risks / Trade-offs

- [El catálogo se mantiene a mano en dos sitios] → El catálogo de dominio es la única lista de fuentes y `catalogo://fuentes` se deriva; `scripts/catalogo.ts` falla si una clave no coincide con el registro real.
- [Subir el techo a 20.000 relaja las descripciones] → Se mantiene el máximo de 7 herramientas, 600 por descripción y 2.000 en `instructions`; cada versión mide el bundle en `npm run check`.
- [`DOMINIOS` y `FUENTES` confunden al operador] → Misma sintaxis, mismos errores y pruebas de lista positiva, negada, mezcla inválida y dominio sin fuentes.
- [Una `ref` opaca se puede falsificar para consultar otra fuente] → Solo se aceptan claves registradas y valores validados; una `ref` desconocida devuelve error con ejemplo sin red.
- [Los dos recursos de SECOP son vistas solapadas y duplican contratos] → Vista canónica y deduplicación por identificador de contrato; un escenario verifica que no se gastan resultados en copias.
- [Socrata cambia columnas o renombra el recurso] → Sondeo de columnas antes del mapeo, canario de esquema y `CanarioError` con campo faltante; un recurso vacío válido informa vacío, no canario.
- [Filtros Socrata costosos o entrada maliciosa] → Solo columnas conocidas, `$limit` acotado a máximo 10, parámetros escapados, sin SoQL libre, sin URL de usuario, caché y ritmo de una petición por segundo.
- [El enlace oficial de detalle no es único o no existe] → Usar solo URL publicada o construida desde un identificador confirmado; si no, mostrar el enlace del recurso y decirlo, sin inventar rutas.
- [Las tres herramientas de 2.1 cambian por la migración de catálogo y el formato compacto] → Descriptores aditivos, cambios de salida cubiertos por escenarios regenerados y revisados, y opciones `notas`/`cabecera` para recuperar el detalle cuando haga falta.
- [Compactar notas oculta una reforma o una cita relevante] → Solo se agrupan notas `(Ver …)` de referencia; las marcas de modificación (`Adicionado`, `Derogado`, `Modificado`) siguen en el texto y en las advertencias; `notas: "completas"` devuelve las notas literales.
- [Quitar la cabecera por defecto oculta la procedencia] → Cada lectura conserva una línea final con título, fuente, URL y `ref`, y `cabecera: true` devuelve el bloque completo.
- [Corregir el parser de artículos o secciones rompe normas recientes] → Se mide el caso reportado (art. 40 del Gestor, T-719/2003, Consejo de Estado) y se mantienen escenarios de T-394/25, T-432/24 y C-337/11; un encabezado dudoso no se fuerza si no cumple el formato.
- [Las búsquedas multi-término gastan más peticiones a portales] → Como máximo 2–3 consultas acotadas, en secuencia con una petición por segundo, con caché y aviso de ampliación; no se aumenta el ritmo.
- [Subir el plazo de conexión y reintentar retrasa una fuente caída] → Un solo reintento acotado, pausa persistida solo si persiste el fallo y mensaje con la causa; los portales sanos no cambian y TLS sigue verificado.
- [La comparación sin notas podría ocultar diferencias normativas] → Solo se eliminan las notas de editor; las diferencias en texto normativo se siguen reportando y se prueba con un cambio real además del caso idéntico.

## Migration Plan

Sin migración de datos ni estado persistente. Se publica como versión menor `2.2.0` después de 2.1.0. El formato de lectura cambia por defecto (salida compacta, notas agrupadas y cabecera fuera); los clientes que necesiten el detalle anterior usan `cabecera: true`, `notas: "completas"` o los recursos de guía. El rollback es volver al paquete anterior o apagar `contratacion` con `DOMINIOS=-contratacion` y `secop` con `FUENTES=-secop`; `norma` sigue fija por `gestor`. `README.md`, `manifest.json` y `CHANGELOG.md` se actualizan en el mismo cierre de la versión con los límites, controles, cambios de salida, correcciones y advertencias de SECOP.

## Open Questions

Ninguna que cambie el contrato o el plan: la única incertidumbre operativa es cuál de los dos recursos verificados será la vista canónica de SECOP y qué columnas expone cada uno, y el detalle exacto de los formatos de encabezado de la T-719/2003 y del Consejo de Estado; se resuelven en los primeros pasos de implementación midiendo los portales sin modificar el spec.
