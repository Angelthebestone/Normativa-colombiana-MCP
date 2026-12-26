# Sondeo persona-b (`dominio-persona-2-3`, tareas 1.3, 1.4, 1.5)

Fecha de medición: **2026-12-24** (America/Bogotá). Sin credenciales, sin evasión de CAPTCHA y sin desactivar TLS. No se registran cédulas, correos, teléfonos ni direcciones de personas en este documento.

## Resumen

| Tarea | Candidata | Veredicto | Clave | Selector | Id en `ref` |
| --- | --- | --- | --- | --- | --- |
| 1.3 | JCC — Sanciones públicas de contadores (`sgr.jcc.gov.co:8181/apex/f?p=119:1`) | **PASA** | `jcc` | `nombre` (no publica tarjeta profesional) | id interno numérico de `showdetail(this,<id>)` |
| 1.4 | PEP — Personas Expuestas Políticamente (`datos.gov.co`, `3qxn-uc22`) | **PASA** | `pep` | `nombre` | `:id` de fila Socrata (`row-...`) |
| 1.4 | SIGEP II — Directorio de servidores públicos (`funcionpublica.gov.co/dafpIndexerBHV/hvSigep/`) | **PASA** | `sigep` | `nombre` | id público `detallarHV/<id>` (ej. `S1906391-4391-4`) |
| 1.5 | CvLAC — Hojas de vida públicas (`scienti.minciencias.gov.co/ciencia-war/` + `cvlac/visualizador/`) | **PASA** | `cvlac` | `nombre` y `registro` (`cod_rh`) | `cod_rh` (10 dígitos) |

## Rutas descartadas de las mismas candidatas

| Candidata / ruta | URL | Medición | Motivo de descarte |
| --- | --- | --- | --- |
| JCC `consulta-estado-contador` | `https://www.jcc.gov.co/tramites-y-servicios/servicios/consulta-estado-contador` | curl HTTP 404 | Ruta obsoleta; la vigente es `/mis-consultas/sanciones/contadores-sancionados` (301 → APEX app 119). |
| JCC `datos.gov.co` sanciones | `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=sanciones+contadores` | HTTP 200 (517 ms) | No existe conjunto de sanciones de la JCC en el catálogo actual (solo `kzk3-8dnx` demográfico). |
| JCC CSV APEX | `https://sgr.jcc.gov.co:8181/apex/f?p=119:1:0:FLOW_EXCEL_OUTPUT_R26322714624841788_es` | Node HTTP 200, 10.820 B, 92 líneas | No incluye el identificador interno de `Ver_Conducta`; se usan las 7 páginas HTML (15 filas/página) para no depender de la cédula. |
| CvLAC `buscador.do` | `https://scienti.minciencias.gov.co/cvlac/EnRecursoHumano/buscador.do` | curl HTTP 200 | Exige documento de identificación + correo personal + correo institucional. |
| Minciencias `Buscador_HojasDeVida` | `https://sba.minciencias.gov.co/Buscador_HojasDeVida/` | curl timeout 20.008 ms; Node timeout 20.000 ms (40.080 ms total) | No acepta la conexión desde esta red en ambos extremos. |
| ScienTI raíz | `https://scienti.minciencias.gov.co/` | Node HTTP 503 (2.905 ms, limitando consultas) | La raíz responde 503; los aplicativos `ciencia-war` y `cvlac/visualizador` responden 200. |

## Evidencia por fuente que PASA

### 1.3 JCC — Sanciones públicas de contadores (`jcc`)
- **Entrada:** `GET https://www.jcc.gov.co/mis-consultas/sanciones/contadores-sancionados` → HTTP 301 (862 ms) → `https://sgr.jcc.gov.co:8181/apex/f?p=119:1:0:`.
- **Apertura de sesión anónima:** `GET https://sgr.jcc.gov.co:8181/apex/f?p=119:1` → HTTP 302 con cookie `ORA_WWV_APP_119` y `Location: .../f?p=119:1:0:` (evita el bucle 302 sobre la misma URL que rechaza `diagnosticarRespuesta`).
- **curl (cookie jar):** HTTP 200, 18.444 B, `<title>Sanciones Contador</title>`.
- **Node (`node:https`):** hop 1 HTTP 302 (496 ms), hop 2 HTTP 200 (250 ms, 18.443 B). Sin CAPTCHA ni credenciales.
- **Paginación y detalle:** 91 sanciones vigentes (fechas de resolución desde 2021-08-12 hasta 2026-11-13; 7 páginas de 15 filas). `GET .../f?p=119:1:<pInst>:pg_R_26322714624841788:NO&pg_min_row=16&pg_max_rows=15&pg_rows_fetched=15` → HTTP 200 (15 filas con `showdetail(this,<id>)`). `POST /apex/wwv_flow.show` con `APPLICATION_PROCESS=verConducta` y `TEMPORARY_ITEM=<id>` → HTTP 200 con tabla `CONDUCTA`; desde el 2026-12-25 el adaptador no la pide.
- **Privacidad:** el portal incluye columna `CC/CE`; el adaptador **no la lee ni la almacena**. El índice cacheado en memoria (`TTL 30 min`) guarda solo id interno, nombre, cargo, sanción, duración y fechas. `limitaciones` advierte que un vacío no prueba ausencia de sanciones.

### 1.4 PEP — Personas Expuestas Políticamente (`pep`)
- **Conjunto:** `https://www.datos.gov.co/d/3qxn-uc22` (`Personas Expuestas Políticamente (PEP)`, DAFP, 42.678 filas, actualizado `2026-11-24`).
- **curl:** `GET https://www.datos.gov.co/resource/3qxn-uc22.json?$limit=1&$select=nombre_pep` → HTTP 200, 0,50 s, 54 B.
- **Node (`pedir`):** metadatos HTTP 200 (438 ms); búsqueda por nombre HTTP 200 (1.023 ms); filtro por `:id` HTTP 200 (658 ms).
- **Columnas seleccionadas:** `:id`, `nombre_pep`, `denominacion_cargo`, `nombre_entidad`, `fecha_vinculacion`, `fecha_desvinculacion`, `enlace_hoja_vida_sigep`.
- **Privacidad:** la columna `numero_documento` existe en el conjunto y **nunca se selecciona ni se expone**. El `id` de la `ref` es el `:id` de fila Socrata (`row-...`). Enlaces placeholder `.../0-0-0` se descartan.

### 1.4 SIGEP II — Directorio de Servidores Públicos (`sigep`)
- **Entrada:** `https://www.funcionpublica.gov.co/sigep2/directorio` → HTTP 200 (706 ms via `pedir`; `fetch` plano falló por cadena TLS/red, `pedir` la resuelve). Incrusta el iframe `https://www.funcionpublica.gov.co/dafpIndexerBHV/hvSigep/index`.
- **curl:** `GET https://www.funcionpublica.gov.co/dafpIndexerBHV/hvSigep/index` → HTTP 200, 0,66 s, 4.546 B.
- **Node (`pedir`):** formulario HTTP 200 (479 ms); `POST` búsqueda `query=rodriguez+gomez` → HTTP 200 (532 ms, 5 resultados); paginación `GET ?find=FindNext&query=juan+perez&offset=10&max=10` → HTTP 200 (194 resultados); búsqueda vacía → HTTP 200 (`La búsqueda devuelve 0 resultados`); ficha `detallarHV/S1906391-4391-4` → HTTP 200 (247 ms); id inexistente → HTTP 200 (`No se encontró la hoja de vida`). Sin CAPTCHA ni credenciales.
- **Privacidad:** en tarjetas se descarta correo y teléfono antes de la última `/`, conservando solo ubicación laboral (`ciudad - departamento`). En `detallarHV` se omite entero `datosContacto` (correo, teléfono, fax y municipio de nacimiento).

### 1.5 CvLAC / ScienTI — Minciencias (`cvlac`)
- **Buscador público:** `https://scienti.minciencias.gov.co/ciencia-war/jsp/enRecurso/IndexRecursoHumano.jsp` → curl HTTP 200 (0,95 s, 19.313 B); Node `pedir` HTTP 200 (19.313 B). Sin CAPTCHA ni credenciales.
- **Consulta por nombre (sin cookie):** `GET /ciencia-war/enRecursoHumanoBusqueda.do?txtNamesRh=diana+lopez&Submit=Buscar&investigadores_p_=1&investigadores_mr_=15` → HTTP 200 (30.420 B, `Resultados 1 - 15 de 42.578.`); página 2 `investigadores_p_=2` → HTTP 200 (`Resultados 16 - 30 de 42.578.`); búsqueda sin resultados → HTTP 200 (`No se encontraron resultados.`).
- **Visualizador público:** `GET https://scienti.minciencias.gov.co/cvlac/visualizador/generarCurriculoCv.do?cod_rh=0000864862` → curl HTTP 200 (1,30 s, 176.703 B); Node `pedir` HTTP 200. Id inexistente `9999999999` devuelve la plantilla `CvLAC - RG` sin bloque `<a name="datos_generales">` (24.064 B).
- **Privacidad:** se omite explícitamente `Sexo` y cualquier dato de contacto o documento. El `id` de la `ref` es `cod_rh` (10 dígitos).
