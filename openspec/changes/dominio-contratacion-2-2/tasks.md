# Tasks

## 1. Presupuesto de superficie y recursos

- [x] 1.1 Actualizar `scripts/contexto.ts`: techo de 20.000 caracteres para `tools/list`, máximo de 7 herramientas registradas, 600 por descripción y 2.000 para `instructions`; verificar con `npm run build && node scripts/contexto.ts` que informa el número de herramientas y falla al superar cada límite (probar temporalmente un límite con una herramienta o descripción extra y revertir).
- [x] 1.2 Actualizar `src/servidor/instrucciones.ts` y `src/servidor/recursos.ts` para que el catálogo y las guías por dominio se anuncien como `guia://<dominio>` y `catalogo://fuentes` se derive del catálogo; verificar con `resources/list` y `resources/read` contra el bundle que las cuatro guías de 2.1 siguen respondiendo y que `resources/list` solo muestra título y descripción corta.
- [x] 1.3 Añadir a `README.md`, `manifest.json` y `CHANGELOG.md` la entrada de 2.2.0 con el nuevo presupuesto, los controles y la herramienta `contratacion`; verificar que `npm run build` sincroniza el manifiesto y que `npm run check` queda en verde.

## 2. Tipos, descriptores y catálogo

- [x] 2.1 Crear `src/nucleo/dominios/` con `Dominio`, `Acceso`, `Capacidad`, `DescriptorFuente` y la marca `Nit` con su normalizador; verificar con `npx tsc --noEmit` y con las llamadas de cliente de `contratacion` en el grupo 5 que un NIT con puntuación se normaliza y uno inválido devuelve error con formato esperado.
- [x] 2.2 Implementar `scripts/catalogo.ts` y añadirlo a `npm run check`: rechaza claves repetidas, campos vacíos, capacidades vacías y `acceso` distinto de `publico`, y comprueba que las claves declaradas existen en el registro real; verificar que `npm run check` pasa con el catálogo actual y falla al introducir temporalmente un descriptor con credenciales o sin limitaciones.
- [x] 2.3 Añadir los descriptores de las fuentes existentes a los catálogos de dominio (`src/fuentes/normas/catalogo.ts` para `norma`; catálogos nuevos para `jurisprudencia` y `diario_oficial` sin mover sus adaptadores) y derivar de ahí `catalogo://fuentes` sin cambiar las claves de `FUENTES` ni las salidas de las tres herramientas de 2.1; verificar con `resources/read` que cada fuente muestra dominio, acceso, cobertura, limitaciones y capacidades, y con los escenarios existentes.
- [x] 2.4 Ampliar `scripts/arquitectura.ts` para reconocer el catálogo de cada dominio como única excepción de importación de sus fuentes y mantener prohibidas las importaciones de interior de portal, fuente a fuente y ciclos; verificar que `npm run arquitectura` pasa y falla al añadir temporalmente una importación prohibida.

## 3. Controles, referencias y base de la herramienta

- [x] 3.1 Generalizar el parser de `FUENTES` en `src/nucleo/respuesta/alcance.ts` para `DOMINIOS` con listas positivas y negadas, error al mezclar formas y error con claves disponibles; verificar con el bundle que `DOMINIOS=-jurisprudencia` omite la herramienta de `tools/list` y que una clave inexistente falla al arrancar.
- [x] 3.2 Implementar `herramientaActiva()` por dominio y fuentes activas: `norma` fija por `gestor`, las demás omitidas si todas sus fuentes están apagadas por `FUENTES`; actualizar `src/index.ts` e `instructions` y verificar contra el bundle que `FUENTES=-corte,-suprema,-consejo,-sic_relatoria` omite `jurisprudencia` y que `DOMINIOS` y `FUENTES` se combinan sin registrar herramientas apagadas.
- [x] 3.3 Implementar `src/nucleo/dominios/referencia.ts` con la codificación y decodificación de `ref` opaca sin estado y el error con ejemplo para referencias inválidas; verificar con `npx tsc --noEmit` y completar con `test/cliente.ts` en la tarea 5.3 cuando `contratacion` ya esté registrada (búsqueda con `ref`, lectura del mismo registro y rechazo sin red de una `ref` manipulada).
- [x] 3.4 Crear `src/nucleo/respuesta/dominio.ts` con la cabecera de modo y fuentes, conteos, listado corto con `ref`, secciones por fuente, distinción vacío/fallo/desactivación y recorte explícito a 8.000 caracteres; verificar que las tres herramientas de 2.1 no lo usan y conservan sus escenarios byte a byte.

## 4. Sondeo y fuente SECOP

- [x] 4.1 Sondear los recursos `jbjy-vk9h` y `432e-zwh4` de `www.datos.gov.co` con peticiones reales y registrar el 2026-12-15: HTTP, columnas, identificador de contrato, si son vistas solapadas y campos de entidad, contratista, objeto, fecha, valor y estado; verificar que ambos siguen respondiendo 200 JSON sin credenciales y elegir la vista canónica.
- [x] 4.2 Implementar `src/fuentes/contratacion/secop/` con la consulta Socrata acotada, el mapeo de campos y el canario de esquema, y registrar `secop` en `src/fuentes/contratacion/catalogo.ts` con `dominio: "contratacion"`, `acceso: "publico"`, cobertura y limitaciones; verificar con `npm run typecheck`, `node scripts/catalogo.ts` y una consulta manual contra el portal que devuelve estructura esperada.
- [x] 4.3 Implementar la deduplicación por identificador canónico entre vistas si se confirma el solapamiento y verificar con una consulta real que el mismo contrato no se lista dos veces ni gasta el límite; añadir la prueba de forma a `test/escenarios.ts` con su salida esperada si corresponde.

## 5. Herramienta `contratacion`

- [x] 5.1 Crear `src/herramientas/contratacion/` con el contrato de herramienta v2 (`TITULO`, `DESCRIPCION`, `ANOTACIONES`, `schema`, `escribir`), modos inferidos búsqueda/ficha, rechazo de combinaciones inválidas y `guia://contratacion`; verificar con `npx tsc --noEmit` y llamadas de cliente que `ref` con filtros y `limite` en ficha devuelven error explicativo y no consultan el portal.
- [x] 5.2 Implementar búsqueda/listado con `palabras`, `entidad`, `contratista`, `desde`, `hasta`, `fuente`, `limite` (1–10) y `pagina`, normalización de NIT y paginación sin descargar el dataset completo; verificar contra el portal con una búsqueda por entidad o palabra que devuelve hasta el límite, informa si hay más páginas y distingue filtro por nombre o por NIT.
- [x] 5.3 Implementar la ficha por `ref` sin estado usando `src/nucleo/dominios/referencia.ts` y verificar que una `ref` del listado devuelve el mismo contrato con enlace oficial, y una `ref` manipulada o de otra fuente devuelve error con ejemplo sin consultar SECOP.
- [x] 5.4 Implementar la composición con `src/nucleo/respuesta/dominio.ts`: cabecera de modo y fuente, advertencias de SECOP/ANCP-CCE, distinción vacío/fallo/desactivación, tope de 8.000 caracteres y recorte con aviso; verificar con el cliente sobre una respuesta larga y con una consulta vacía que ambas cumplen el contrato y que un vacío no se presenta como inexistencia.

## 6. Registro, controles, recursos y documentación

- [x] 6.1 Registrar `contratacion` en `src/index.ts`, añadir su dominio a la validación de `DOMINIOS`/`FUENTES` y a `instructions`; verificar con el bundle que `tools/list` pasa a cuatro herramientas y que `DOMINIOS=-contratacion` o `FUENTES=-secop` la omiten y las instrucciones lo dicen.
- [x] 6.2 Añadir `guia://contratacion` a `src/servidor/recursos.ts` y actualizar `catalogo://fuentes`; verificar con `resources/list` y `resources/read` que la guía aparece solo cuando el dominio está activo y que el catálogo lista `secop` con su dominio, cobertura, limitaciones y capacidades.
- [x] 6.3 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con la herramienta, la fuente, los límites y el ejemplo de uso; verificar que `npm run build` sincroniza el manifiesto y que `npm run check` está en verde.

## 7. Pruebas, canario y cierre de 2.2

- [x] 7.1 Añadir escenarios a `test/escenarios.ts` para listado de SECOP por una consulta estable, ficha por `ref` y error de argumentos; verificar con `npm run test:red` acotado que las salidas cumplen la forma esperada y que no comparan valores volátiles.
- [x] 7.2 Verificar el canario de SECOP perturbando temporalmente el nombre de una columna esperada en el mapeo y comprobando que la consulta lanza `CanarioError` nombrando la fuente y el campo; revertir la perturbación y dejar la puerta en verde.
- [x] 7.3 Añadir escenarios de regresión para los defectos corregidos: artículo 40 del Gestor y búsqueda de «elegir y ser elegido», T-719/2003 por `seccion="consideraciones"`, Constitución por nombre en lote, CREG 101-072, comparación sin notas (`Ley 1437/2011` art. 14 frente a `Ley 1755/2015` art. 14), búsqueda por frase con palabras vacías y salida compacta con `Ver:` agrupado; verificar con `npm run test:red` acotado y revisar que cada escenario falla antes del arreglo.
- [x] 7.4 Regenerar y revisar el diff de `test/esperado/` para las lecturas existentes que cambian por párrafos de un salto, notas `Ver:`, cabecera compacta y cierres únicos; ejecutar `ACTUALIZAR=1 npm run test:red` por fase, revisar que no cambió texto normativo por accidente y no debilitar ninguna expectativa.
- [x] 7.5 Ejecutar `npm run check` y la fase de red completa; verificar `tools/list` con cuatro herramientas dentro de 20.000 caracteres, los escenarios nuevos y existentes en verde y la salida de lectura sobre el bundle real con `notas`, `cabecera` y `limite_caracteres` antes de etiquetar 2.2.0.

## 8. Salida compacta de las herramientas existentes

- [x] 8.1 Crear `src/nucleo/respuesta/compacta.ts` con unión de párrafos por salto simple, unión de saltos duros dentro del párrafo (salvo numerales/literales), extracción de notas `(Ver …)` y formateo de la línea `Ver:` con agrupación por tipo y año, artículos deduplicados y sentencias; verificar con `npx tsc --noEmit`, `npx oxlint` y una lectura real con notas de varias leyes y sentencias.
- [x] 8.2 Añadir `notas` (`resumen`/`completas`/`ninguna`) y `cabecera` (booleano, defecto `false`) a los esquemas y vías de lectura de `norma` y `jurisprudencia`; retirar el bloque `Este texto menciona:` y conservar las marcas de modificación; verificar con cliente que la salida por defecto compacta, `completas` restaura las notas literales, `ninguna` las omite y el parámetro se rechaza en listados.
- [x] 8.3 Compactar cabecera y avisos: por defecto texto primero y una línea final de procedencia; paginación con cabecera de una línea; aviso de SUIN una vez por respuesta y ausente en la Constitución; alcance de `jurisprudencia`/`citada_por` reducido a la corte consultada; cierre de `buscar_diario_oficial` a una línea con el texto extenso en `guia://buscar_diario_oficial`; verificar con cliente y `resources/read` que no hay repeticiones y que las advertencias críticas permanecen.
- [x] 8.4 Respetar `limite_caracteres` en la lectura: medir solo texto normativo, no sumar notas/cabecera/avisos al cupo, avisar `El artículo mide N caracteres; supera limite_caracteres=M` cuando un artículo indivisible lo supera y sugerir prefijos para artículos inexistentes en vez de 40 rótulos; verificar con art. 29 de la Constitución a 3000, art. 240 del Estatuto Tributario a 3000 y `2.4.1.9.99`.
- [x] 8.5 Actualizar las guías, `README.md`, `manifest.json` y `CHANGELOG.md` con el formato compacto, `notas`, `cabecera`, `exacto` y el recurso de explicación del Diario Oficial; verificar que `npm run build` sincroniza el manifiesto y que las guías describen los mismos defectos y ejemplos que la salida.

## 9. Correcciones de lectura e integridad

- [x] 9.1 Reproducir la pérdida del numeral 1 del artículo 40 del Gestor con `ref:"gestor:4125"`, `articulos:["40"]` y `buscar:"elegir y ser elegido"`, localizar el punto de limpieza/segmentación que lo elimina y corregirlo en el adaptador/parser; verificar que el numeral aparece antes de los incisos adicionados y que la búsqueda devuelve el artículo.
- [x] 9.2 Implementar el aviso «OJO» de jerarquía incompatible al detectar en notas una norma de rango inferior modificando una superior, conservando la nota original; verificar con el Decreto 027 de 2023 en los artículos 40 y 107 de la Constitución y con una ley que modifica una ley sin falso positivo.
- [x] 9.3 Sondear y corregir la consulta de actos legislativos en la cascada y el Gestor (`Acto Legislativo 01/2016` y `02/2023`), incluyendo la normalización del tipo; verificar con llamadas reales que ya no responden «No encontré» y añadir escenario de regresión.
- [x] 9.4 Ampliar `src/nucleo/parse/secciones.ts` y el tratamiento de encabezados para la T-719 de 2003 y para separar antecedentes del encabezado en el Consejo de Estado; verificar `seccion="consideraciones"` en T-719 y el radicado 11001031500020250121501, manteniendo T-394/25, T-432/24 y C-337/11.
- [x] 9.5 Detectar tablas, imágenes y fórmulas omitidas al pasar HTML a texto en los lectores de `norma` y emitir aviso con enlace al PDF; corregir o marcar secuencias dañadas de codificación; verificar con el artículo 240 del Estatuto Tributario y un artículo sin tablas.
- [x] 9.6 Corregir el nivel de «decreto ley» y «decreto legislativo» en `jerarquia.ts`, la denominación canónica de la Constitución, los ceros significativos de CREG (`101-072` frente a `101-72`) y la comparación sin notas de editor; verificar Estatuto Tributario, Decreto Ley 267 de 2000, resolución CREG 101-072 de 2025 y comparación Ley 1437/1755 art. 14.
- [x] 9.7 Corregir concordancias (`no mencionan`), explicación de total de relatoría frente a tope del portal en `citada_por`, fechas incoherentes con «OJO» y marcas de OCR dañado; verificar con T-314/23, una respuesta de `citada_por` con ambos conteos y una resolución CREG con fecha incoherente.

## 10. Relevancia y precisión de búsquedas

- [x] 10.1 Ajustar `palabras` en `src/fuentes/gestor/busqueda.ts` para priorizar todas las palabras significativas, ordenar por coincidencias y anunciar cuando el portal amplíe con OR; verificar con `palabras:"protección defensores derechos humanos"` y comprobar que no encabezan normas ajenas.
- [x] 10.2 Cambiar la búsqueda de la Corte Constitucional para consultar 2–3 términos clave en secuencia con una petición por segundo y cruzar/priorizar resultados cuando el portal reduzca la consulta a una palabra; verificar con la consulta de «esquema de protección Unidad Nacional de Protección riesgo extraordinario» desde 2023-01-01 y anunciar la ampliación.
- [x] 10.3 Implementar en `buscarBloques` y en `buscar` de `norma`/`jurisprudencia` el filtro de palabras vacías, comparación por palabra completa y `exacto` para frase literal; verificar la frase larga de T-394/25, que «ser elegido» no case dentro de «elegidos» y que el artículo 40 se encuentre.

## 11. Conexión y disyuntor de SUIN

- [x] 11.1 Subir `PLAZO_CONEXION_MS` en `src/nucleo/http/transporte.ts` a un valor no menor que el plazo de la petición (al menos 8.000 ms para la ficha de SUIN) y verificar con una prueba acotada de transporte/reloj o una sonda real que una conexión de 4 s completa la petición y que el mensaje de fallo nombra el plazo real, no 3000 ms.
- [x] 11.2 Hacer que un fallo de conexión se reintente una vez respetando el ritmo antes de abrir la pausa persistida de 300 s; verificar con un fallo transitorio simulado o sonda acotada que la ficha se obtiene y que un fallo persistente abre la pausa solo tras el reintento, sin aumentar el ritmo ni desactivar TLS.
- [x] 11.3 Emitir la advertencia compacta de SUIN una sola vez por respuesta y nunca para la Constitución; verificar con lectura de dos artículos y lote que no se repite y que no se afirma vigencia cuando SUIN falla.

## Workflow follow-up

- Archivar el cambio cuando la puerta completa y los escenarios vivos de SECOP estén en verde.
- Publicar 2.2.0 como versión menor sobre 2.1.0; anotar en `CHANGELOG.md` la fecha del sondeo, la vista canónica elegida y cualquier limitación de cobertura observada.
