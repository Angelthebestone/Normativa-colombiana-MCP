# Sondeo de fuentes — L2 (territorio y ciudades)

Medido el **2026-12-25** desde Windows / Node (sin desactivar TLS, sin credenciales, máximo 1 petición por segundo por dominio).

## Resumen

| Fuente | Estado | Decisión |
|---|---|---|
| Ranking de TerriData (`POST /api/comparaciones/ranking`) | 200 JSON | **Entra** en `terridata/` (sin parámetro nuevo) |
| ArcGIS TransMilenio (`Troncal`, `Zonal`, `BRT`) | 200 JSON / sitemap | **Entra** en `arcgis/` (`transmilenio`, vía `?f=sitemap` en 1 petición) |
| ArcGIS Catastro de Bogotá (12 carpetas) | 200 JSON | **Entra** en `arcgis/` (`catastro_bogota`, 12 carpetas) |
| CKAN de Bogotá (`package_search`, `package_show`, `datastore_search`) | 200 JSON | **Entra** en `ckan_bogota/` |
| SIATA (`fastgeoapi/geodata/geodataJson/`) | 200 JSON / GeoJSON | **Entra** en `siata/` |
| Precio de la tierra rural (UPRA) | 200 JSON | **Ya cubierto** por `upra` (`mercado_tierras_rurales/rango_precios_*`) |
| Estaciones y observaciones del IDEAM | 200 JSON | **Ya cubierto** por `datos_gov` (Socrata); DHIME sigue sin API abierta |
| Predios del IGAC sin propietario | 200 JSON (parcial) | **Ya cubierto** por `igac` (`TerrenosPreRec`) y `datos_gov` (`uu6s-r6u3`); `pre_reconocimiento` pide token |
| Metro de Bogotá | TLS incompleto / web | **Ya cubierto** vía `catastro_bogota` (`movilidad/metrobogota/MapServer`) y `ckan_bogota` |
| ArcGIS Medellín (`www.medellin.gov.co/mapas/rest/services`) | 200 sin capas | **Descartado** |
| IDIGER / SAB (`www.sire.gov.co/web/sab`) | 403 en encargo; 200 HTML aquí | **Descartado** (sin API pública) |

## Fuentes que entran

### 1. Ranking de TerriData (DNP)
- `POST https://terridata.dnp.gov.co/api/comparaciones/ranking` con `{"idVariable":338,"anio":2017,"tipoFiltro":4}` (municipios): **200**, 337 ms, 184.390 B, JSON `{variable, datos}` con 1.116 elementos (`posicion`, `nombreDepartamento`, `nombreEntidad`, `codigoDepartamento`, `codigoMunicipio`, `anio`, `mes`, `valor`).
- `POST https://terridata.dnp.gov.co/api/comparaciones/ranking` con `{"idVariable":338,"anio":2017,"tipoFiltro":3}` (departamentos): **200**, 66 ms, 5.886 B, JSON con la misma forma.
- Año sin datos (`{"idVariable":338,"anio":2099,"tipoFiltro":4}`): **200**, 232 ms, 702 B, `{"variable":...,"datos":[]}`.
- Variable inexistente (`{"idVariable":999999,"anio":2017,"tipoFiltro":4}`): **404**, 27 ms, 284 B, `Recurso no encontrado`.
- `GET /api/comparaciones/variables/338/anios?tipoFiltro=3` y `?tipoFiltro=4`: **200**, 36–42 ms, 91 B (`[2025..2008]`).

### 2. ArcGIS TransMilenio
- `GET https://gis.transmilenio.gov.co/arcgis/rest/services?f=json`: **200**, 286 ms, 684 B; carpetas `BRT`, `Troncal`, `Zonal` (además de carpetas de edición, capacitación, desarrollo y prueba que se excluyen).
- `GET https://gis.transmilenio.gov.co/arcgis/rest/services?f=sitemap`: **200**, 277 ms, 9.692 B; 76 servicios en total, **36** bajo `Troncal/`, `Zonal/` y `BRT/` (una sola petición en lugar de 3).
- `GET .../Troncal?f=json`: **200**, 235 ms, 1.008 B (7 servicios con par `FeatureServer`/`MapServer`).
- `GET .../Zonal?f=json`: **200**, 89 ms, 850 B.
- `GET .../BRT?f=json`: **200**, 91 ms, 674 B.
- `GET .../Troncal/consulta_conexiones_troncales/FeatureServer/0?f=json`: **200**, 84 ms, 6.381 B; campos tabulares abiertos sin datos personales (incluye auditoría estándar que `arcgis/rest.ts` ya omite).

### 3. ArcGIS Catastro de Bogotá
- `GET https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services?f=json`: **200**, 360 ms, 353 B; versión 11.5.
- Carpetas consultadas (todas **200**):
  - `catastro`: 13 servicios (402 ms, 756 B) — incluye `lote`, `manzana`, `medianaavaluocatastral`, `usopredominante`, `valorreferencia`.
  - `movilidad`: 5 servicios (167 ms, 332 B) — incluye `metrobogota` (7 capas: estaciones, trazados y viaducto L1/L2).
  - `ordenamientoterritorial`: 21 servicios (257 ms, 1.538 B).
  - `desarrolloeconomico`: 20 servicios (231 ms, 1.469 B).
  - `educacion`: 15 servicios (217 ms, 908 B).
  - `salud`: 6 servicios (175 ms, 368 B).
  - `social`: 12 servicios (196 ms, 714 B).
  - `espaciopublico`: 4 servicios (179 ms, 290 B).
  - `gestionpublica`: 11 servicios (200 ms, 726 B).
  - `ambiente`: 4 servicios (177 ms, 285 B).
  - `emergencias`: 2 servicios (165 ms, 157 B).
  - `serviciospublicos`: 5 servicios (219 ms, 373 B).
- **Costo de listado en frío:** las 10 últimas carpetas tardaron **13.058 ms** (1 petición/s por dominio); con `catastro` y `movilidad` son ~15 s la primera vez. Con `CACHE_DIR` activo (`TTL_BUSQUEDA_MS` = 1 h en `src/nucleo/cache/memoria.ts`), las siguientes búsquedas responden desde caché.
- **Listado único descartado:**
  - `GET ...?f=sitemap`: **200**, 1.403 ms, 110 B (`<urlset>` vacío).
  - `GET ...?f=json&option=footprints` (raíz): **200**, 1.696 ms, 9.461 B, pero `layers[0].featureSet.features` llega vacío (`0`). Solo devuelve elementos al pedirlo por subcarpeta (`catastro?f=json&option=footprints` devuelve los 13 servicios con `summary`).
  - Nota: en `datosabiertos.bogota.gov.co` existen **316** conjuntos con `fq=res_format:"Esri REST"` que enlazan a capas de `serviciosgis.catastrobogota.gov.co` en ~450 ms, pero no se acopla `arcgis/` a `ckan_bogota/` para respetar el límite entre portales.
- Muestra sin propietarios: `GET .../catastro/lote/MapServer/0?f=json`: **200**, 306 ms, 6.336 B; campos `LOTCODIGO`, `LOTDISPERS`, `LOTILDISPE`, `LOTUPREDIA`, `MANZCODIGO`, `LOTDISTRIT` (sin propietario ni cédula).

### 4. CKAN de Bogotá (`datosabiertos.bogota.gov.co`)
- `GET https://datosabiertos.bogota.gov.co/api/3/action/package_search?rows=1`: **200**, 289 ms, 10.120 B; `count: 1710`.
- `GET .../package_search?q=transmilenio&rows=3`: **200**, 397 ms, 23.512 B; `count: 37`.
- `GET .../package_show?id=9be8b6fb-8059-492f-a866-4a1ac031c502`: **200**, metadatos completos y array `resources` (`id`, `name`, `format`, `datastore_active`, `url`).
- `GET .../package_search?fq=datastore_active:true&rows=3`: **200**, 304 ms, 227 B, **`count: 0`** (el índice Solr no expone ese filtro).
- `GET .../package_search?fq=res_format:CSV&rows=5`: **200**, sí devuelve recursos con `datastore_active: true`.
- `GET .../datastore_search?resource_id=30d65a8b-d0ed-4e95-977e-0d7cc2ea89ef&limit=2`: **200**, 764 ms, 1.454 B; `total: 1133744`, campos `_id, ID, ANIO, MES, TIPO_INCIDENTE, TIPO_DETALLE, COD_LOCALIDAD, LOCALIDAD, COD_UPZ, UPZ, CANT_INCIDENTES`.
- `GET .../datastore_search?resource_id=30d65a8b-d0ed-4e95-977e-0d7cc2ea89ef&q=KENNEDY&limit=2`: **200**, 9.702 ms, 1.559 B; `total: 117023`.
- `GET .../datastore_search?resource_id=30d65a8b-d0ed-4e95-977e-0d7cc2ea89ef&filters={"ANIO":"2026"}&limit=2`: **200**, 1.523 ms, 1.557 B; `total: 89412`.
- Recurso sin DataStore (`a4cbb86e-8c15-4324-8333-fe1fbc20a756`): **404**, 295 ms, 244 B (`Not Found Error`).

### 5. SIATA (`geoportal.siata.gov.co`)
- `GET https://geoportal.siata.gov.co/fastgeoapi/openapi.json`: **200**, 504 ms, 13.625 B (FastAPI abierta, sin credenciales ni captcha).
- `GET https://geoportal.siata.gov.co/fastgeoapi/geodata/geodataJson/`: **200**, 1.216 ms, 20.385 B; 123 entradas (122 activas `.json`/`.geojson`).
- `GET https://geoportal.siata.gov.co/fastgeoapi/geodata/teams/`: **200**, 5 equipos (`calidad_aire`, `hidrologia`, `meteorologia`, `movimientos_masa`, `ingenieria_sismica`).
- `GET .../geodataJson/2/niveles`: **200**, 479 ms, 65.723 B; `FeatureCollection` con 168 estaciones (`nombreEstacion`, `codigo`, `municipio`, `nivel_maximo_alcanzado`, `fechaUltimoDato`, `nivelActual`, `nivelSeguro`, `nivelPrecaucion`, `inundacionMenor`, `inundacionMayor`, `color`).
- `GET .../geodataJson/3/pluvios_v2`: **200**, 429 ms, 60.589 B; `FeatureCollection` con 182 pluviómetros (`tipo`, `codigo`, `nombre`, `ubicacion`, `fecha_ultima_actualizacion`, `acumulado_15min`, `flag_precipitacion`, `color_icono`, `icono`).
- `GET .../geodataJson/1/pm25_minio`: **200**, 94 ms, 15.910 B; `FeatureCollection` con 23 estaciones (`nombreEstacion`, `estacion`, `Municipio`, `ubicacion`, `codigo`, `PM25_24H_prom`, `ICA_24H_prom`, `fechaInicio`, `fechaFin`, `Icono`, `color`, `Figura_24h/48h/72h`).

## Ya cubiertos (no se duplican)

### 6. Precio de la tierra rural (UPRA)
- `GET https://sig.upra.gov.co/server/rest/services/mercado_tierras_rurales?f=json`: **200**, 229 ms, 2.485 B. Esta carpeta **ya está** en `SERVIDORES` de `upra`.
- Contiene `rango_precios_nacional` y más de 20 rangos departamentales (`avaluos_catastrales_*`, `dinamica_mercado_transacciones`, `distribucion_predial_may2023`, `mercado_tierras_rurales_agropecuarias`, `rango_precios_*`).
- `GET .../rango_precios_nacional/MapServer/0?f=json`: **200**, 115 ms, 23.570 B; campos `departamen`, `municipio`, `cod_depart`, `cod_dane_mpio`, `area_ha`, `rango_precios`, `cod_precios`, `categoria_mtv11`, `vigencia`.

### 7. Estaciones y observaciones del IDEAM
- Catálogo Socrata en `datos.gov.co` (ya leído por `datos_gov`):
  - `hp9r-jxuu`: *Catálogo Nacional de Estaciones del IDEAM* (200, 398 ms, 693 B/fila).
  - `sbwg-7ju4`: *Temperatura Ambiente del Aire* (200, 168 ms, 358 B/fila).
  - `s54a-sgyg`: *Precipitación*.
  - `57sv-p2fu`: *Datos de Estaciones de IDEAM y de Terceros*.
  - `62tk-nxj5`: *Presión Atmosférica*.
- `GET https://dhime.ideam.gov.co/atencionciudadano/`: **200**, 111 ms, 4.544 B, HTML de redirección (`Redireccionando - Portal Atención al Ciudadano`), sin API pública abierta.

### 8. Predios del IGAC (sin propietario)
- `GET https://mapas2.igac.gov.co/server/rest/services?f=json`: **200**, 140 ms, 613 B.
- En la raíz (`''`, ya incluida en `igac`), `TerrenosPreRec/MapServer/0` está abierto: **200**, 168 ms, 6.083 B, `supportsPagination: true`, sin nombre ni documento de propietario (`npn`, `de_destino`, `construcciones`, `alfanumerico`, `juridico_snr`, `informalidad`, `zona`, `divipola`, `mpio`, `depto`, `dt`, `cp`, `tpr`). La consulta de 1 fila respondió **200** en 4.486 ms (3.376 B).
- `GET .../catastro?f=json`: **200**, 135 ms, 117 B; solo `catastro/direccionesterritorialesigac`.
- `GET .../pre_reconocimiento?f=json`: **200**, 38 ms, 62 B, `{"error":{"code":499,"message":"Token Required","details":[]}}` (requiere credenciales: descartada esa carpeta).
- En `datos.gov.co` (ya leído por `datos_gov`), `uu6s-r6u3` (*Información catastral R1 - Gestor Catastral Departamento del Valle del Cauca*) respondió **200**, 5.093 ms, 326 B/fila, sin nombre ni documento de propietario.
- `GET https://www.colombiaenmapas.gov.co/`: **200**, 725 ms, 175.826 B, aplicación web (sin API abierta adicional verificada).

### 9. Metro de Bogotá
- `GET https://www.metrodebogota.gov.co/`: **error TLS** (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`, 279 ms). La sonda TLS muestra certificado `*.metrodebogota.gov.co` emitido por `Sectigo Public Server Authentication CA OV R36` con AIA `http://crt.sectigo.com/SectigoPublicServerAuthenticationCAOVR36.crt` (cadena incompleta en el servidor; no se añade a `respaldo.pem` porque el portal es solo web).
- Los trazados y estaciones de las líneas 1 y 2 **sí** están abiertos vía:
  - `catastro_bogota`: `movilidad/metrobogota/MapServer` (**200**, 316 ms, 4.822 B; 7 capas: estaciones, trazados, viaducto, límite de intervención y edificio de acceso L1/L2).
  - `ckan_bogota`: 5+ conjuntos (`red-metro-bogota-d-c`, `trazado-primera-linea-del-metro-de-bogota`, `trazado-segunda-linea-metro-bogota`, `estaciones-segunda-linea-metro-bogota`, `edificio-de-acceso-metro1`).

## Descartes

### 10. ArcGIS Medellín
- `GET https://www.medellin.gov.co/mapas/rest/services?f=json`: **200**, 134 ms, 100 B; `services: []`, carpetas `ServiciosCatastro`, `ServiciosCiudad`, `Utilities`.
- `GET .../ServiciosCatastro?f=json`: **200**, 184 ms, 109 B; solo `ServiciosCatastro/ImagenFicha` (`GPServer`, no `MapServer`/`FeatureServer`).
- `GET .../ServiciosCiudad?f=json`: **200**, 1.152 ms, 51 B; `services: []`.
- `GET .../Utilities?f=json`: **200**, solo `GeometryServer` y `GPServer`.
- Resultado: no publica capas `MapServer` ni `FeatureServer` abiertas.

### 11. IDIGER / Sistema de Alerta de Bogotá (SAB)
- Según el encargo, `https://www.sire.gov.co/web/sab` respondió **403** y se descarta.
- Medido desde esta red: `GET https://www.sire.gov.co/web/sab` respondió **200**, 712 ms, 187.358 B, HTML de portal Liferay sin API JSON identificada; `GET https://www.sire.gov.co/web/sab/estaciones` respondió **404**, 536 ms, 131.895 B.
- Resultado: descartado (no hay endpoint público de datos confirmado).
