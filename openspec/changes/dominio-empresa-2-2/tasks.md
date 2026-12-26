# Tasks

## 0. Refactores y optimizaciones previos (D0)

Cada tarea es un commit de refactor con `npm run check` en verde y `test/esperado/` sin cambios; al cerrar la fase, `npm run verificar`. Las optimizaciones traen su medida antes y después (`npm run medir` o medida local con fecha). Las tareas de comportamiento (0.1 y 0.15) no son refactor: van en la sección 0b, cada una en su commit y con su escenario.

- [x] 0.2 Constructor SharePoint OData para `jep.ts`, `minsalud.ts` y `procuraduria.ts`; verificar con sus escenarios que la salida no cambia.
- [x] 0.3 `deListado` con POST, guarda de estado y filas omitidas; migrar `mintrabajo.ts`, `dimar.ts` y `transporte.ts`.
- [x] 0.4 Extractor declarativo de enlaces PDF y `identidadDeTitulo` con `No.`/`N°`; migrar los 9 bloques de `ambiente`, `fiscal` (dos), `penitenciario`, `deporte`, `electoral`, `cooperativo`, `disciplinario` y `dimar`.
- [x] 0.5 `pedidosPorTipo` para los 7 adaptadores que copian el selector de tipo.
- [x] 0.6 `lecturaPdf` en `mincit.ts`, `gestor.ts` (`leerAnexo`) y `actos.ts`; redirecciones con un solo `pedirSiguiendo`; `exigirOrigen` en vez de `urlDelPortal`.
- [x] 0.7 Núcleo, un hecho un sitio: `rangoDeFechas`, conversión de fechas DMY y en letras, `esFechaIso` en `fecha_portal.ts` y `vacancia.ts`, validación de año, `recortar`/`recortarPalabra`, guardas JSON en `parse/json.ts`, primitivas léxicas del PDF, `escaparRegex`, `paraComparar` en `jerarquia.ts`, registro a stderr con un solo emisor; `cargar` en `upme.ts`, `consejoestado/listado.ts` y `parse/gestor.ts`; SUIN `ficha.ts` sobre `identidad.ts` sin tragarse `CanarioError`.
- [x] 0.8 Lotes compartidos entre `norma` y `jurisprudencia`: `elementoPublicadoDe`, listas de campos derivadas del esquema (`FUERA_DEL_LOTE`, `DE_BUSQUEDA`, `CAMPOS_DE_LECTURA`, `pedidosDeLectura`) y campos de lectura comunes.
- [x] 0.9 Validación y respuestas comunes en herramientas: guarda «palabras/tema con identificación», `avisoIgnorados`, prefijo de avisos, `enteroEnRango` y `limiteDeResultados`, paginación y mensajes de bloques comunes (`paginar` absorbe `paginaPerezosa`).
- [x] 0.10 `src/index.ts`: una sola lista de herramientas y guías, sin parchear `server.registerTool` ni `as never`; `escribirLista` en `jurisprudencia/index.ts` y `return imposible` en los `default: never`.
- [x] 0.11 Optimizaciones con medida: tramos y bloques de providencia memoizados en `cargada.ts`; `buscar` de `norma` compacta solo la página; sin recargas de HTML en Diario, SUIN y Senado; `pdfEsEscaneo` sobre bytes; regex fijas compiladas una vez (Senado, Consejo, `mapaDeSecciones`); cálculos por elemento una vez (`tema_anla`, `tematica`, `completar`, `constitucional`, `victimas`, `verificacion`, ANLA, `quitarStopwords`).
- [x] 0.12 Límites de AGENTS.md: partir las funciones de más de 50 líneas y `constitucional.ts`; objetos de opciones para las de más de 3 parámetros; uniones en vez de booleanos de comportamiento; estrechar los `!`; los 4 `catch` vacíos con su error; comentarios a una línea. **Hecho el 2026-12-21**; el 2026-12-24 pasaron a objeto de opciones las llamadas que ganaban claridad. Quedan posicionales: constructores (`Elemento`, `Flujo`, los dos de cifrado, la tabla de `codigo`), rutas calientes del PDF y del HTML (`clavePorObjeto`, `indiceDeB1`, `dibujosDe`, `leerFlujo`, `#procesar`) y `exigirModo` y `acotar` del andamio de dominios.
- [x] 0.13 Scripts: `construir.ts` usa `test/cliente.ts` y `process.stdout.write`; `ficherosTs` común a los cuatro scripts estáticos; `sonda-normogramas.ts` y `completitud.ts` comparten casos y conductor. **Hecho el 2026-12-24** (`scripts/ficheros.ts`, `scripts/portales-en-red.ts`).
- [x] 0.14 Cerrar la fase: `npm run verificar`, `npm run medir` con antes y después, y en `CHANGELOG.md` las líneas quitadas y las medidas. **Puerta completa el 2026-12-25:** 271 de 273; `upme-resoluciones` falló porque el portal responde 500 (también a `curl`) y `error-seccion-fuera-de-lista` tenía lo esperado anticuado. La fase se comprobó el 2026-12-21 comparando en crudo la salida del bundle anterior y del nuevo (355 llamadas grabadas, 28 en vivo y 52 PDF); las medidas están en `CHANGELOG.md`.

## 0b. Comportamiento (D0): cambia la salida, commit y escenario propios

- [x] 0.1 Sin año fijo ni supuesto: MinDeporte, Gaceta de la SIC, Auditoría, CREG, Superfinanciera y Supertransporte piden `anio` a quien consulta y, si el portal tiene índice, dicen qué años publica el portal (`specs/sectorial/anio-en-curso`). Decidido el 2026-12-21: el año lo elige el agente, no el servidor.
- [x] 0.15 Pistas de comportamiento (anexo A2 y A3): medir por qué la CREG sale «101-72» si el CHANGELOG de la 2.1 promete «101-072» y unificar el camino; medir dónde acaba el resuelve del Auto 004/09 (536.723 caracteres en «decision») y, si se traga los anexos, cortarlos con su escenario. **Hecho el 2026-12-24** (medidas en `design.md`, A2 y A3).

## 1. Sondeo y fuente SIIS

- [x] 1.1 Sondear con petición real el front `siis.ia.supersociedades.gov.co` y las rutas del backend halladas en su bundle; comprobar HTTP 200, respuesta JSON utilizable, ausencia de credenciales/captcha/sesión y campos de identidad, NIT y estados financieros; registrar la evidencia con fecha en `CHANGELOG.md`. Si no pasa, documentar el bloqueo y no implementar el adaptador. **Hecho el 2026-12-24:** pasa; evidencia en `sondeo-t1-empresa.md` (el `CHANGELOG.md` lo redacta el integrador).
- [x] 1.2 Si el sondeo pasa, implementar `src/fuentes/empresa/siis/` con consulta por NIT y nombre, mapeo de identidad y cifras con período/unidad/moneda, canario de esquema y `DescriptorFuente` público; registrar `siis` en `src/fuentes/empresa/catalogo.ts` y verificar con `npm run typecheck`, `node scripts/catalogo.ts` y una consulta real.
- [x] 1.3 Añadir a `test/escenarios.ts` un caso de búsqueda/ficha de SIIS con una empresa estable y salida esperada por forma; verificar con `npm run test:red` acotado y que la consulta no descarga el listado completo del portal.

## 2. Sondeo y fuentes SIMEV y RUES

- [x] 2.1 Sondear el front `www.superfinanciera.gov.co/SIMEV2/` y los servicios REST hallados en su bundle; comprobar HTTP 200 sin credenciales, captcha ni sesión y localizar el endpoint público de consulta por NIT o emisor; registrar la medida con fecha y si no pasa, omitir la fuente con su motivo. **Hecho:** descartada (401 sin la `api-key` del bundle).
- [ ] 2.2 Si SIMEV pasa, implementar `src/fuentes/empresa/simev/` con consulta acotada, canario, descriptor público y registro en el catálogo; añadir su escenario de forma a `test/escenarios.ts` y verificar con `npm run check` y `npm run test:red` acotado. **No aplica:** SIMEV no pasó el sondeo.
- [x] 2.3 Sondear `www.rues.org.co` y sus rutas de consulta pública por NIT o razón social; comprobar si responde 200 sin sesión, captcha ni credenciales. Si se bloquea, no implementar un rodeo: documentar el descarte en `CHANGELOG.md` y en las limitaciones de `empresa`. Si pasa, implementar `src/fuentes/empresa/rues/` con canario y descriptor y verificar su escenario vivo de forma. **Hecho:** RUES descartado; lo sustituye `confecamaras` (conjunto `c82u-588k` de datos.gov.co), desviación anotada en `sondeo-t1-empresa.md`. El descarte está en la guía; falta el `CHANGELOG.md` del integrador.

## 3. Herramienta `empresa`

- [x] 3.1 Crear `src/herramientas/empresa/` con contrato v2, modos búsqueda por `nombre` y ficha por `nit` o `ref`, rechazo de selectores mezclados y parámetros fuera de modo, NIT normalizado con marca y `guia://empresa`; verificar con llamadas de cliente que un NIT con puntuación se normaliza, uno inválido da error con formato y una combinación inválida no consulta portales.
- [x] 3.2 Implementar la búsqueda por nombre con paginación `limite`/`pagina`, `fuente` opcional y salida acotada a 8.000 caracteres con aviso de recorte; verificar contra una fuente real que el listado muestra NIT, razón social, fuente, enlace y `ref`, y que un nombre con sintaxis de consulta se trata como literal.
- [x] 3.3 Implementar la ficha por NIT o `ref` componiendo secciones por fuente activa, con cobertura, limitaciones, enlace y fecha en cada sección, discrepancias visibles y sin calcular indicadores; verificar con dos fuentes activas que ambas secciones aparecen y que una discrepancia se muestra con las dos fuentes.
- [x] 3.4 Implementar la lectura por `ref` usando la referencia opaca de 2.1 y sin estado; verificar que la `ref` del listado compone la ficha de la misma empresa, que una fuente desactivada se informa sin borrar las demás secciones y que una `ref` de otro dominio o manipulada da error con ejemplo sin red.

## 4. Registro, controles, recursos y documentación

- [x] 4.1 Registrar `empresa` en `src/index.ts`, añadir el dominio a `DOMINIOS`/`FUENTES` y a `instructions`, y añadir `guia://empresa` y las fuentes al catálogo; verificar con el bundle que `tools/list` tiene cinco herramientas dentro de 20.000 caracteres y que `DOMINIOS=-empresa` o todas sus fuentes apagadas la omiten y lo declaran.
- [x] 4.2 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con la herramienta, las fuentes que pasaron el sondeo, las descartadas con motivo y los ejemplos de uso; verificar que `npm run build` sincroniza el manifiesto y `npm run check` está en verde.

## 5. Pruebas, canario y cierre de 2.2

- [x] 5.1 Añadir escenarios de error de argumentos, vacío y fuente caída si son alcanzables sin datos volátiles; verificar con `npm run test:red` acotado que las salidas cumplen la forma y que las discrepancias entre fuentes no se fusionan en un valor único. **Hecho** sin escenario de fuente caída: no es alcanzable de forma estable; se comprobó a mano con los dos hosts inalcanzables.
- [x] 5.2 Verificar el canario de cada fuente registrada perturbando temporalmente una columna o ruta esperada y comprobando que lanza `CanarioError` nombrando la fuente y el campo; revertir y dejar la puerta en verde.
- [x] 5.3 Ejecutar `npm run check` y la fase de red completa (`npm run test:red`); verificar que los escenarios de 2.1 conservan su salida, que las fuentes descartadas no hacen peticiones y registrar la fecha y cualquier fallo de red ajeno al cambio antes de cerrar 2.2.0.

## Workflow follow-up

- Archivar el cambio cuando la puerta y los escenarios vivos de las fuentes registradas estén en verde.
- Al publicar, mover o borrar la etiqueta `next` de npm (sigue en 2.1.0) y revisar el cuarto hallazgo de Capy que solo se ve en capy.ai.
- Publicar 2.2.0 como versión menor y dejar constancia en `CHANGELOG.md` de la cobertura real y de las fuentes excluidas.
