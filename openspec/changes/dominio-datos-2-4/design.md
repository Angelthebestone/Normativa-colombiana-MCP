# Design

## Context

Ver `proposal.md - Why`. `datos` es la séptima y última herramienta del plan de transformación y debe cerrar la superficie dentro del máximo de 7 herramientas de 2.1.

Estado observado el 2026-12-15 en el transcript previo:

- La API de catálogo de Socrata `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=secop&limit=3` respondió HTTP 200 con JSON (52.447 bytes).
- Los recursos JSON de `www.datos.gov.co` `jbjy-vk9h.json?$limit=1` y `432e-zwh4.json?$limit=1` respondieron HTTP 200 con JSON; son recursos de SECOP y se usaron como muestra de que el portal y Socrata responden, no como datasets del dominio `datos`.
- `https://www.suit.gov.co/` falló en el sondeo (`TypeError: fetch failed`). DANE, IGAC, UPRA, IDEAM y DNP no tienen medición registrada aún y son candidatos a sondear.
- El transporte HTTP del repo ya aporta TLS, ritmo de una petición por segundo por dominio, plazo, caché, `AbortSignal` y `jsonDe`; no hace falta una librería Socrata.

## Goals / Non-Goals

**Goals:**

- Permitir descubrir datasets públicos por palabras/tema/fuente y consultar sus filas o valores por `ref` con filtros comunes acotados.
- Mantener una sola herramienta, un esquema estable que no crece con los datasets y respuestas pequeñas y atribuidas.
- Incorporar fuentes directas solo después de un sondeo público exitoso, una por unidad.

**Non-Goals:**

- Ofrecer SQL, SoQL libre, descarga masiva de datasets ni un proxy HTTP genérico.
- Calcular indicadores, agregar totales, interpolar territorios, predecir series o evaluar validez estadística.
- Incorporar datasets privados, con credenciales o personales/sensibles; ni cambiar las herramientas 2.1–2.3.
- Garantizar que cada candidato directo (DANE, IGAC, UPRA, IDEAM, DNP, SUIT) tenga endpoint público; cada uno se decide por sondeo.

## Decisions

**D1. Esquema y modos de `datos`.**
El esquema tiene `palabras`, `tema`, `fuente`, `ref`, `desde`, `hasta`, `territorio`, `limite` (1–10) y `pagina` (1+):

- `ref` presente → consulta del dataset; rechaza `palabras`, `tema` y `fuente` de búsqueda; acepta `desde`, `hasta`, `territorio`, `limite` y `pagina`.
- sin `ref` → búsqueda de datasets; requiere al menos `palabras`, `tema` o `fuente`; `limite` y `pagina` controlan el catálogo; `desde`, `hasta` y `territorio` se rechazan si no hay `ref`.

La primera línea declara el modo y las fuentes. `ref` usa la codificación común de 2.1 con clave de fuente + id del dataset en `datos.gov.co` (no un enum de datasets en el esquema). `from`/`hasta` usan `AAAA-MM-DD`; `territorio` acepta código o nombre publicado por el dataset. El límite de 10 y el tope de 8.000 caracteres se aplican con el helper de 2.1; si un dataset tiene más filas, la respuesta muestra las `limite` primeras, dice cuántas quedaron y cómo pedir `pagina` siguiente.

**D2. Fuente `datos_gov` y fuente `datos.gov.co` en el catálogo.**
La fuente se registra bajo la clave `datos_gov` (identificador de `FUENTES`) en `src/fuentes/datos/datos_gov/` con `DescriptorFuente` de dominio `datos`, `acceso: "publico"`, portal `https://www.datos.gov.co`, cobertura de datasets abiertos y limitaciones de disponibilidad y actualización declaradas por cada proveedor. Su catálogo se agrega en `src/fuentes/datos/catalogo.ts`. El proveedor real de cada dataset (por ejemplo DANE) se toma de los metadatos del catálogo Socrata y se muestra separado del portal que lo aloja; si un candidato directo pasa su sondeo, se añade una fuente con su propia clave y descriptor sin modificar la herramienta.

Hosts permitidos: `api.us.socrata.com` solo para el catálogo y `www.datos.gov.co` para metadatos y recursos. Cualquier otro host se rechaza antes de la petición. No se aceptan URLs de usuario.

**D3. Descubrimiento y filtros comunes sin esquema por dataset.**
La búsqueda usa la API de catálogo de Socrata con el dominio `www.datos.gov.co`, traduce `palabras`/`tema` a los parámetros de búsqueda del catálogo y filtra por `fuente` en el catálogo local de fuentes activas. El resultado normaliza título, proveedor, tema, cobertura, período, actualización y enlace oficial (el permalink del catálogo si existe; si no, la URL del recurso en el portal, sin inventar una ruta de detalle). `tema` solo se presenta como clasificación oficial si el dataset trae esa taxonomía; si no, se trata como palabras y la respuesta lo dice.

Para consultar filas, el adaptador lee el esquema del dataset (columnas y tipos del recurso) y expone en la ficha los filtros que el dataset admite: fecha si hay columna temporal reconocible y territorio si hay columnas territoriales reconocibles (por ejemplo departamento, municipio o código DANE) en una tabla fija de nombres de columna por fuente. Si el cliente pide un filtro no soportado, la respuesta devuelve error listando las dimensiones disponibles de ese dataset, sin ignorarlo. `territorio` no resuelve nombres ambiguos ni calcula coordenadas; pide el código o un nombre oficial no ambiguo.

**D4. Consulta Socrata generada por el adaptador, nunca por el cliente.**
Las llamadas a recursos usan solo `$limit` acotado (como máximo `limite + 1` para saber si hay más), `$offset` calculado desde `pagina`, y `$where` construido por el adaptador con columnas de la lista blanca y literales escapados. No se pasan al portal cadenas `$where`, `$select`, `$query` ni `$order` escritas por el usuario. Toda petición usa el transporte HTTP de `src/nucleo/http/` con plazo y `AbortSignal`, respeta TLS y una petición por segundo por host, usa caché de respuestas cuando aplica y no envía app token ni credenciales. Un dataset que no pueda consultarse de forma acotada no se ofrece como consultable.

**D5. Fidelidad de datos y límites de interpretación.**
La ficha de un dataset y cada respuesta de filas muestran proveedor, cobertura, período, unidades/moneda, limitaciones, enlace oficial y fecha. Los valores se presentan como los publica la fuente, con sus nombres de columna, sin renombrar unidades ni convertir monedas; los valores ausentes se muestran como ausentes o no publicados y no como cero. No se suman filas, no se calculan porcentajes, promedios ni tasas, no se imputan valores faltantes y no se deduce un territorio o período no presentes. Si dos datasets registrados publican cifras distintas para el mismo tema y territorio, se muestran ambas con su dataset/fuente y no se promedian. El texto incluye el descargo de que las cifras son publicadas por el proveedor y que el MCP no emite una certificación estadística.

**D6. Vacío, fallo, desactivación y canario.**
Cada respuesta separa las fuentes consultadas y dice si cada una respondió vacío, falló o está desactivada. Si una fuente falla y otras responden, se conservan las respuestas y se reporta el fallo por fuente; si todas fallan, se nombra cada fallo y no se afirma ausencia de datos. Un resultado vacío con 200 se dice como vacío de la fuente, no como inexistencia del tema. El canario de `datos_gov` comprueba que el catálogo Socrata responde con la forma esperada y que el recurso del dataset elegido conserva las columnas y tipos usados; si el catálogo, el recurso o una columna esperada cambian, lanza `CanarioError` con la fuente y el dataset/campo. Un arreglo vacío en una consulta válida no lanza canario.

**D7. Pruebas vivas y puertas.**
Los escenarios de `test/escenarios.ts` usan una búsqueda de catálogo y un dataset estable con un límite pequeño; comparan forma con `test/forma.ts` (primera línea, campos, conteos y URLs normalizados) y no los valores estadísticos que cambian por actualización. Se incluyen escenarios de error de argumentos y de filtro no soportado si se pueden provocar sin red. La comprobación acotada es `npx tsc --noEmit`, `npx oxlint src scripts test` y `npm run check` (catálogo, contexto con siete herramientas); los portales vivos se miden en fase con `npm run test:red`. No se graban respuestas ni se prueban funciones privadas.

## Risks / Trade-offs

- [El catálogo Socrata o un dataset cambian de esquema] → Canario sobre catálogo, columnas y tipos; error explícito y no tabla vacía; el dataset afectado se puede sustituir por otro del mismo tema.
- [Un dataset es enorme o una consulta sin filtros devuelve demasiadas filas] → `limite` máximo 10, `$limit` acotado a `limite + 1`, paginación explícita y tope de 8.000 caracteres; no se descargan datasets completos.
- [Filtros comunes que el dataset no soporta] → La ficha declara las dimensiones y un filtro no soportado devuelve error con alternativas; no se filtra en silencio ni se ignora.
- [Los candidatos directos pueden bloquear o fallar] → Sondeo previo con petición real; si SUIT u otro falla, se excluye y documenta; el dominio puede salir solo con `datos.gov.co` y decir su cobertura.
- [Mezclar proveedor y portal] → Cada dataset conserva su proveedor declarado y su permalink; los datasets de DANE en `datos.gov.co` se atribuyen a DANE sin afirmar que el portal sea la fuente primaria.
- [Datos con contenido personal o texto no confiable] → Solo datasets públicos; el adaptador muestra valores como texto escapado, sin HTML crudo y con límites de tamaño; si un dataset contiene datos personales no permitidos se excluye de la fuente.

## Migration Plan

Sin migración de datos ni estado persistente. Se publica como versión menor `2.4.0` después de 2.3.0 y es la séptima herramienta de la superficie; el techo de 7 queda ocupado. El rollback es volver al paquete anterior o apagar `datos` con `DOMINIOS=-datos` y cada fuente con `FUENTES=-<clave>`. `README.md`, `manifest.json` y `CHANGELOG.md` documentan la fuente verificada, candidatos descartados y ejemplos.

## Open Questions

Ninguna que cambie el contrato: qué datasets concretos y qué candidatos directos se registran se decide con el sondeo real del primer paso y la medición de columnas; un candidato que no pase queda fuera y documentado sin modificar la herramienta ni sus parámetros.
