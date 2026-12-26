# Sondeo de fuentes del dominio `empresa` (hilo t1-empresa, 2026-12-24)

Peticiones reales desde Bogotá, en serie y a no más de una por segundo por dominio, con `curl` y con `fetch` de Node. No se anotan claves, direcciones ni datos de personas.

## SIIS (Supersociedades): PASA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://siis.ia.supersociedades.gov.co/` | 200, 0,53 s | SPA, 2.070 B; bundle `/assets/index-_21R26sI.js` (1,4 MB) |
| `POST …/siis_backend/api/v1/qr/siis_empresas/_search` | 200, 0,33-0,53 s | Elasticsearch: `infoEmpresa`, `NIT`, `nombreEmpresa`, `fechaCorte`, `estado`, `ciudad`, `departamento`, `financieros` |
| `POST …/qr/siis_financieros/_search` | 200, 0,35 s | además `situacionFinanciera`, `resultadoIntegral`, `indicadores`, `procesos` |

- Sin credenciales, cookie, token ni captcha: es la consulta que el front hace sin sesión.
- Admite `match`, `term`, `collapse`, `sort`, `from`/`size`, `_source` y `aggs`. Un `sort` sobre un campo que no existe responde 400 con la página HTML de error de SIIS.
- `estado` toma INSPECCION, VIGILANCIA, CONTROL, CANCELADA, EXENTA o vacío: es el grado ante la entidad, no el estado de la matrícula.
- El front rotula «*Cifras en Miles de Pesos Colombianos (M)».
- Unos 279.500 documentos en `siis_financieros`; 31.432 con corte 2025-12-31.

## SIMEV (Superfinanciera): DESCARTADA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://www.superfinanciera.gov.co/SIMEV2/` | 200, 0,42 s | SPA Angular; `main-es2015.*.js` (8,1 MB) declara la base `https://www.superfinanciera.gov.co/sfcservices/SIMEV2` |
| `GET …/sfcservices/SIMEV2/emisores-inscritos-vigentes` (sin cabecera de clave) | **401** | `{"message":"No API key found in request"}` |
| `GET …/sfcservices/SIMEV2/emisores-sector-real` (sin cabecera de clave) | **401** | ídem |

Motivo: cada servicio exige una cabecera `api-key` cuyo valor va incrustado en el bundle. Es una credencial de la SPA y no se usa.

## RUES (Confecámaras, portal): DESCARTADO

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://www.rues.org.co/` | 200, 0,25 s | SPA, 4.304 B; carga `main.*.js` desde `d1ubo22jqmjd7v.cloudfront.net` |
| `GET` de ese `.js` y de sus trozos con `curl`, con `fetch` de Node o con el User-Agent del servidor | 200 `text/html` | el `index.html`, `X-Cache: Error from cloudfront`: no se entrega el JavaScript |
| El mismo `.js` con un User-Agent de navegador | 200 `application/javascript` | solo el cargador (12,9 kB) |
| `GET https://ruesapi.rues.org.co/` | 200 JSON | `{"Title":"RUES API","Version":"v.2.0.3",…}` |
| `GET …/swagger/index.html`, `…/swagger/docs/v1`, `…/Help` | 404, 404, 502 | sin documentación pública |

Motivo: las rutas de la API solo salen de los trozos de la SPA, y el CDN no los entrega a un cliente que se identifica como lo que es. Haría falta hacerse pasar por un navegador. Se hizo **una** petición así (la del cargador) al diagnosticar; al ver que era un filtro, no se siguió.

## Confecámaras en datos.gov.co: PASA (fuente sustituta de RUES)

Desviación de la spec: en lugar del portal RUES se registra `confecamaras`, el conjunto `c82u-588k` «Personas Naturales, Personas Jurídicas y Entidades Sin Ánimo de Lucro» (atribuido a Confecámaras, CC BY-SA 4.0, filas actualizadas el 2026-12-11), que su descripción define como la extracción del registro mercantil sincronizado en el RUES.

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=confecamaras` | 200 | `c82u-588k` y `nb3d-v3n7` (establecimientos) |
| `GET https://www.datos.gov.co/api/views/c82u-588k.json` | 200, 0,77 s | 36 columnas |
| `GET …/resource/c82u-588k.json` por NIT | 200, 0,17-0,46 s | filas JSON |
| ídem, `upper(razon_social) like` sobre el total | 200, 0,35-1,2 s | filas JSON |

- Sin credenciales ni token de aplicación.
- Mezcla personas naturales (su `numero_identificacion` es la cédula). El adaptador exige `clase_identificacion='NIT'` y `categoria_matricula like 'SOCIEDAD%'` (2.268.940 filas) y no pide las columnas de nombres de persona ni de representante legal.
- `numero_identificacion` está en 2.268.874 de esas filas y `nit` solo en 1.784.047: se consulta por el primero.
- No trae domicilio ni municipio, solo la cámara de comercio.
- `$q` se descarta: busca en todas las columnas, también en las de personas.

## Canarios comprobados (perturbando el adaptador y revirtiendo)

- SIIS con un campo de la respuesta renombrado: `CanarioError`, «índice siis_financieros: ya no trae situacionFinancieraX».
- SIIS con el campo consultado renombrado (daría vacío): `CanarioError`, «ningún documento de siis_financieros trae ya "NITX.keyword"».
- Confecámaras con una columna renombrada: `CanarioError`, «ya no existe la columna "estado_matriculaX"».
