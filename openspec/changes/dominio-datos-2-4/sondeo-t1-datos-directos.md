# Sondeo de candidatos directos del dominio `datos` (t1-datos-directos)

Fecha de medición: 2026-12-24 / 2026-12-25 UTC.
Herramientas usadas: `curl.exe` y Node (`fetch` / `pedir` del repo), una petición por segundo por dominio, sin credenciales, sin cookies previas, sin captcha y sin desactivar TLS.

## Resumen de veredictos

| Candidato | Clave | Endpoint público principal | HTTP | Tiempo | Veredicto | Motivo principal |
| --- | --- | --- | --- | --- | --- | --- |
| DANE (Microdatos NADA) | `dane` | `https://microdatos.dane.gov.co/index.php/api/catalog/search` | 200 | 147 ms | **PASA** (solo ficha) | 587 operaciones estadísticas con ficha completa y metadatos oficiales; no expone filas consultables. |
| IDEAM (ArcGIS REST) | `ideam` | `https://visualizador.ideam.gov.co/gisserver/rest/services?f=json` | 200 | 855 ms | **PASA** | ArcGIS REST 11.3 público con 84 servicios raíz y 18 carpetas; `/FeatureServer/<capa>/query` devuelve filas tabulares con paginación y filtros. |
| UPRA (ArcGIS REST) | `upra` | `https://sig.upra.gov.co/server/rest/services?f=json` | 200 | 300 ms | **PASA** | ArcGIS REST 11.5 público con 17 carpetas de planificación rural; `/MapServer/<capa>/query` devuelve filas tabulares con paginación y códigos DANE. |
| IGAC (ArcGIS REST) | `igac` | `https://mapas2.igac.gov.co/server/rest/services?f=json` | 200 | 755 ms | **PASA** | ArcGIS REST 11.3 público con 19 carpetas (`ordenamiento`, `agrologia`, `catastro`, `limites`, etc.); `FeatureServer` soporta `/query` paginado. |
| DNP (TerriData) | `terridata` | `https://terridata.dnp.gov.co/api/variables` | 200 | 410 ms | **PASA** | El descarte inicial era falso: ver el re-sondeo del final. |
| SUIT | `suit` | `https://visorsuit.funcionpublica.gov.co/api/tramite?fi=<id>` | 200 | 500 ms | **PASA** | Se busca en el inventario `k7xp-z2d2` y se lee en el visor: ver el re-sondeo del final. |

## Comparación contra `datos.gov.co` (Socrata, 2026-12-25 UTC)

Consultas `GET https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=<término>&limit=1`:

- `q=DANE`: `resultSetSize=1486` (primero: `PROYECCIÓN DE POBLACIÓN MUNICIPAL DE CHIQUINQUIRÁ 2018 A 2035 CNPV 2018 DANE`, id `stc8-i9y9`, proveedor `Alcaldía de Chiquinquirá, Boyacá`). Muchas copias municipales; no reemplaza el catálogo NADA oficial de 587 operaciones estadísticas con fichas de variables, período, cobertura y condiciones de acceso.
- `q=IGAC`: `resultSetSize=10000` (tope de Socrata; primero: `Base Catastral Pública del Gestor IGAC 08 2026`, id `ny62-ftfh`). El servidor ArcGIS REST de IGAC aporta capas oficiales de ordenamiento (POT), agrología y cartografía consultables en vivo.
- `q=UPRA`: `resultSetSize=258` (primero: `Evaluaciones Agropecuarias Municipales – EVA. 2019 - 2025. Base Agrícola`, id `uejq-wxrr`). El servidor ArcGIS REST de UPRA aporta capas espaciales y tabulares de frontera agrícola, aptitud de uso del suelo, mercado de tierras y ordenamiento productivo.
- `q=IDEAM`: `resultSetSize=279` (primero: `IDEAM`, id `cqmv-a99d`). El servidor ArcGIS REST de IDEAM aporta servicios en vivo de calidad de agua, precipitación, temperatura, agrometeorología, SISAIRE, SNIF e indicadores.
- `q=DNP`: `resultSetSize=181` (primero: `DNP-proyectos_datos_basicos`, id `cf9k-55fw`); `q=terridata`: `resultSetSize=2` (primero: `DNP - Medición del Desempeño Municipal`, id `nkjx-rsq7`).
- `q=SUIT`: `resultSetSize=44` (primero: `Tramites SUIT Madrid, Cundinamarca`, id `3bzp-f8vh`, proveedor `Alcaldía de Madrid`); `q=tramites`: `resultSetSize=284`.

## Detalle por candidato

### 1. DANE — PASA (solo ficha de catálogo)

- `GET https://microdatos.dane.gov.co/index.php/api/catalog/search?ps=3&p=1` → HTTP `200`, `0.363 s`, `1.638 B`, `application/json; charset=utf-8` (cookie anónima `ihsn_nada`, no requerida en la lectura; sin captcha ni credenciales).
- `GET https://microdatos.dane.gov.co/index.php/api/catalog/search?sk=pobreza&ps=3&p=1` → HTTP `200`, `0.147 s`, `1.697 B`, `result.found="195"`, `result.total="587"`.
- `GET https://microdatos.dane.gov.co/index.php/api/catalog/search?sk=&ps=2&p=1` → HTTP `200`, `total=587`, `found=587`.
- `GET https://microdatos.dane.gov.co/index.php/api/catalog/884` → HTTP `400`, `0.125 s`, `{"status":"failed","message":"IDNO-NOT-FOUND"}` (el endpoint por detalle exige `idno`, no `id` numérico).
- `GET https://microdatos.dane.gov.co/index.php/api/catalog/ANDJE-DDJN-2025` → HTTP `200`, `0.135 s`, `29.911 B`, JSON con `dataset.metadata.study_desc`.
- `GET https://microdatos.dane.gov.co/index.php/api/catalog/DANE-DCD-CNPV-2018` → HTTP `200`, `0.204 s`, `101.743 B`, JSON con `varcount="116"`, `data_access_type="direct"`, `metadata.study_desc` (`title_statement`, `authoring_entity`, `study_info`, `data_access`).
- Node `fetch`: HTTP `200`, `application/json; charset=utf-8`.
- **Privacidad**: `metadata.doc_desc.producers` y `data_access.dataset_use.contact` incluyen nombres y correos de funcionarios/productores; el adaptador los descarta por completo y solo lee campos institucionales y del estudio.
- **Límite**: el catálogo NADA solo publica la ficha de cada operación estadística y no filas consultables; pedir `territorio`, `desde` o `hasta` en `leer` devuelve error explicando qué admite.

### 2. IDEAM — PASA (ArcGIS REST)

- `GET http://dhime.ideam.gov.co/atencionciudadano/` → HTTP `200`, `0.228 s`, `4.544 B`, HTML de redirección con comprobación bot JS FortiWeb (`/fwbbot_check?token=...`). **No se toca ni se elude.**
- `GET https://visualizador.ideam.gov.co/gisserver/rest/services?f=json` → HTTP `200`, `0.855 s`, `4.968 B`, JSON ArcGIS Server `11.3`, 84 servicios raíz (`FeatureServer` y `MapServer`) y 18 carpetas (`Agrometeorologia`, `Calidad_Agua`, `Clima_Precipitacion`, `Clima_Temperatura`, `Indicadores`, `Normales_Climatologicas`, `SISAIRE`, `SNIF`, `CNE`, etc.).
- `GET https://visualizador.ideam.gov.co/gisserver/rest/services/Calidad_Agua/FeatureServer?f=json` → HTTP `200`, `maxRecordCount=5000`, `capabilities="Query,Extract"`.
- `GET https://visualizador.ideam.gov.co/gisserver/rest/services/Calidad_Agua/FeatureServer/0/query?where=1%3D1&outFields=*&resultRecordCount=2&returnGeometry=false&f=json` → HTTP `200`, JSON con `fields`, `features[].attributes` (`cod_mpio`, `vert_hg_ton`, `rango`, etc.) y `exceededTransferLimit: true`.
- Filtro territorial y paginación probados: `where=cod_mpio%3D%2727001%27` y `resultOffset=1&resultRecordCount=1` responden HTTP `200` con filas filtradas.
- Node `fetch`: HTTP `200`, `application/json;charset=UTF-8`. Sin credenciales ni captcha.

### 3. UPRA — PASA (ArcGIS REST)

- `GET https://upra.gov.co/es-co/Paginas/datos-abiertos.aspx` → HTTP `404` (`Drupal 10`, ruta antigua). Su cabecera CSP reveló `upra.maps.arcgis.com`.
- `GET https://upra.maps.arcgis.com/sharing/rest/portals/self?f=json` → HTTP `200`, `12.469 B`, `access="private"`, `id=""` (no usable para listar catálogo público).
- `GET https://sipra.upra.gov.co/` → HTTP `200`, `0.217 s`, `912 B`, SPA React. Su bundle `/static/js/main.ec136305.js` (`4.928.577 B`) reveló `https://sig.upra.gov.co/server/rest/services`.
- `GET https://sig.upra.gov.co/server/rest/services?f=json` → HTTP `200`, `0.300 s`, `457 B`, JSON ArcGIS Server `11.5`, 17 carpetas temáticas (`adecuacion_tierras_rurales`, `aptitud_uso_suelo`, `costos_prod_agro`, `formalizacion_propiedad`, `ladmcol`, `mercado_tierras_rurales`, `monitoreo_cultivos`, `ordenamiento_productivo`, `ordenamiento_social_propiedad`, `predios`, `recia`, `referencia_geografica`, `restricciones_condicionantes`, `Sipra_metricas`, `SOE`, `tipo_utilizacion_tierra`, `uso_suelo_rural`).
- `GET https://sig.upra.gov.co/server/rest/services/ordenamiento_productivo/frontera_agricola/MapServer/0/query?where=1%3D1&outFields=*&resultRecordCount=2&returnGeometry=false&f=json` → HTTP `200`, JSON con `fields` y `features[].attributes` (`municipio`, `departamen`, `cod_depart`, `cod_dane_mpio`, `elemento`, `area_ha`).
- Paginación (`resultOffset=1&resultRecordCount=1`) y filtro (`where=cod_dane_mpio%3D%2705002%27`) responden HTTP `200`.
- Node `fetch`: HTTP `200`, `application/json; charset=UTF-8`. Sin credenciales ni captcha.

### 4. IGAC — PASA (ArcGIS REST)

- `GET https://www.colombiaenmapas.gov.co/` → HTTP `200`, `0.852 s`, `175.826 B`, HTML.
- `GET https://www.igac.gov.co/datos-abiertos` → HTTP `200`, `0.882 s`, `93.800 B`, HTML.
- `GET https://igac.maps.arcgis.com/sharing/rest/portals/self?f=json` → HTTP `200`, `12.469 B`, `access="private"`.
- `GET https://mapas2.igac.gov.co/server/rest/services?f=json` → HTTP `200`, `0.755 s`, `613 B`, JSON ArcGIS Server `11.3`, 19 carpetas (`agrologia`, `ambiente`, `Capitalizacion`, `carto`, `catastro`, `Conflictos`, `diccionariogeografico`, `geodesia`, `geologia`, `Hosted`, `insumos_secundarios`, `limites`, `ordenamiento`, `otros`, `OTT`, `pre_reconocimiento`, `regulacion`, `test`, `Utilities`) y servicios raíz como `TablaCruceSecund` (`FeatureServer`/`MapServer`).
- `GET https://mapas2.igac.gov.co/server/rest/services/TablaCruceSecund/FeatureServer/0/query?where=1%3D1&outFields=*&resultRecordCount=1&returnGeometry=false&f=json` → HTTP `200`, JSON con `fields` (`divipola`, áreas y porcentajes de cambio de bosque, humedales, etc.) y filas.
- Observación técnica: `MapServer` antiguos como `limites/limites/MapServer/2/query` responden HTTP `400 {"message":"Pagination is not supported."}` o `Failed to execute query`. El adaptador compartido de ArcGIS REST reporta ese error explícitamente sin devolver tabla vacía ni fingir ausencia de datos.
- Node `fetch`: HTTP `200`, `application/json; charset=UTF-8`. Sin credenciales ni captcha.

### 5. DNP (TerriData) — descarte inicial, corregido en el re-sondeo

- `GET https://terridata.dnp.gov.co/` → HTTP `200`, `0.451 s`, `27.962 B`, SPA Angular.
- Escaneo de `main-KFQBWJK4.js` (`24.761 B`) y chunks precargados (`chunk-6BPTLVER.js`, `chunk-RETU7KNG.js`, `chunk-7VZIKIFP.js`, `chunk-PYOUR3ED.js`, `chunk-P6RMJ34S.js`, `chunk-MZ6OV4JU.js`, `chunk-AWMT7NPK.js`, `chunk-HN4AWBWQ.js`, `chunk-TOK65OZU.js`, `chunk-YSJNIM4T.js`, `chunk-36RDURMI.js`, `chunk-OXDFS5WV.js`, `chunk-XRMASPN7.js`, `chunk-VPIMMO7Z.js`, `chunk-3AIUZATK.js`, `chunk-4KF4IBVV.js`, `chunk-UJQYLWTS.js`): solo aparecen enlaces estáticos (`dnp.gov.co`, `geoportal.dane.gov.co`, `sispt.dnp.gov.co`, `sgr.gov.co`, `renovacionterritorio.gov.co`, `colaboracion.dnp.gov.co`), ninguna API JSON pública documentada.
- `GET https://terridata.dnp.gov.co/api/` → timeout (curl 28 tras `10.006 s`).
- `GET https://terridata.dnp.gov.co/api/v1/departamentos` → timeout (curl 28 tras `10.004 s` y `15.011 s`).
- `GET https://terridata.dnp.gov.co/index-api/v1/departamentos` → HTTP `200`, devuelve el HTML fallback de la SPA (`27.962 B`).
- `GET https://terridata.dnp.gov.co/assets/config.json` → HTTP `200`, devuelve el HTML fallback de la SPA (`27.962 B`).
- **Motivo de descarte**: sin endpoint JSON público operativo; la consulta de indicadores solo está disponible mediante descarga de archivos tabulares masivos o wrappers de terceros (fuera de alcance).

### 6. SUIT — descarte inicial, corregido en el re-sondeo

- `GET https://www.suit.gov.co/` (curl): fallo TLS (`curl (35) schannel: failed to receive handshake`, `0.313 s`), igual que el `fetch failed` del 2026-12-15.
- `fetch('https://www.suit.gov.co/')` (Node): `ECONNRESET Client network socket disconnected before secure TLS connection was established`.
- `GET https://suit.gov.co/` (curl, sin `www`): DNS no resuelve (`curl (6) Could not resolve host`, `0.108 s`).
- `GET http://www.suit.gov.co/` (curl, HTTP plano): HTTP `503`, `0.367 s`, `57.488 B`.
- `GET https://visorsuit.funcionpublica.gov.co/` (curl y Node): HTTP `200`, `0.188 s`, `5.239 B`, SPA Angular `AuthApp`.
- Escaneo de `main.3897b8dc80cb8331.js` (`1.343.365 B`) y chunk diferido `586.4d33377bd8a7c0a7.js` (`588.743 B`): `baseURL:"https://visorsuit.funcionpublica.gov.co/api"`, única ruta encontrada `${baseURL}/tramite?fi=${e}`. No hay ruta de búsqueda pública.
- `GET https://visorsuit.funcionpublica.gov.co/api/tramite?fi=1` → HTTP `500`, `{"ok":false,"msg":"Error en el proceso ","error":{}}`.
- `GET https://visorsuit.funcionpublica.gov.co/api` y `/api/v1/tramites` → HTTP `200`, devuelven el HTML fallback de la SPA (`5.239 B`).
- **Motivo de descarte**: `www.suit.gov.co` continúa inaccesible (TLS roto / 503 / DNS sin raíz) y `visorsuit.funcionpublica.gov.co` no expone búsqueda pública por palabras para cumplir `Portal<FiltroDatos, ConsultaDatos>`.

## XM y UPME (2026-12-25): PASAN

- **XM** (`servapibi.xm.com.co`): POST JSON sin credenciales. `lists` con `ListadoMetricas` da 193 combinaciones de métrica y desglose en 1,1 s; `hourly`, `daily` y `monthly` dan las filas. Más de 31 días en una métrica horaria o diaria responde 400. Los datos llegan con unos tres días de retraso.
- **UPME** (`geo.upme.gov.co/server/rest/services`): ArcGIS REST abierto, aunque `www.upme.gov.co` respondía 500 ese día. `Capas_Fondos` y `Capas_UPME_PQRS` piden clave y no se consultan. `simec.gov.co` y `siel.gov.co` no resuelven.

## Re-sondeo de TerriData y SUIT (2026-12-25): PASAN

- **TerriData:** `/api/` a secas agota el plazo, pero sus rutas responden sin credenciales. `GET /api/variables` da 2.749 variables (1,3 MB, 0,4 s) y `GET /api/entidades`, 1.141 territorios. `GET /api/comparaciones/variables/{id}/anios?tipoFiltro=4` responde 404 en las 1.061 retiradas, que el catálogo no marca. `POST /api/comparaciones/datos {idVariable, idsEntidades, tipoFiltro}` sin `anio` da la serie completa. Bogotá como departamento (11000) no trae datos en las seis variables probadas: están en 11001.
- **SUIT:** `GET /api/tramite?fi=<id>` da la ficha completa (44 KB, 0,5 s) y 500 con un número que no existe. No busca, y `buscador-v1.www.gov.co` responde 403. El inventario nacional `k7xp-z2d2` (Función Pública, 77.890 filas de 2014 a 2023, 22.120 trámites) sí: publica el nombre del trámite en la columna `fuente`.
- **SECOP I** (dominio `contratacion`): `rpmr-utcd`, 14.664.726 filas con `origen='SECOPI'`. Por NIT de entidad sin `$q` agota 25 s; con `$q`, 1,8 s.
