# Sondeo L3 — Economía, educación y salud

Medido el 2026-12-25/26 con `pedir` (`src/nucleo/http/index.ts`, ritmo de 1 req/s por host, verificación TLS completa con `autoridades.ts`) y `curl` cuando hubo fallo de conexión.

## Fuentes que entran

| Fuente | Petición de prueba | Estado | Tiempo | Tamaño | Notas |
| --- | --- | --- | --- | --- | --- |
| `banrep` (SUAMECA) | `GET https://suameca.banrep.gov.co/estadisticas-economicas/` | HTTP 200 | 910 ms | 10.038 B | `autoridades.ts` completó 1 eslabón de cadena TLS por AIA (`cadena_completada`). Sin captcha ni credenciales. |
| `banrep` catálogo | `GET https://suameca.banrep.gov.co/estadisticas-economicas-back/rest/estadisticaEconomicaRestService/consultaMenuXopcion?opcion=CATALOGO_DATOS` | HTTP 200 | < 1 s | 78.694 B | JSON con 6 categorías, 60 subcategorías y 254 `idSerie` únicos (requiere `Accept: application/json, text/plain, */*`; con solo `application/json` responde 406). |
| `banrep` ficha/serie | `GET .../consultaInformacionBasicaSerie?idSerie=1` y `.../consultaInformacionSerie?idSerie=15270` | HTTP 200 | < 1 s | 2.917 B / 49.077 B | `consultaInformacionSerie?idSerie=<id>` funciona en todas las periodicidades (853 anual 28.066 B, 15270 mensual 49.077 B, 15000 IPC 65.773 B, 1 TRM diaria 716.704 B). `consultaInformacionSerieXTipoDato?tipoDato=1` devuelve `[]` para mensuales y anuales. |
| `snies` (HECAA) | `GET https://hecaa.mineducacion.gov.co/consultaspublicas/programas` | HTTP 200 | 331 ms | 426.179 B | JSF/PrimeFaces sin captcha ni inicio de sesión. `POST` con `formFiltro:codigoPrograma=1` devuelve 117.690 B; `formFiltro:j_idt48=DERECHO` devuelve 200 programas. |
| `snies` detalle | `POST` del formulario de la fila → `302` → `GET https://hecaa.mineducacion.gov.co/consultaspublicas/detallePrograma` (misma cookie `JSESSIONID`) | HTTP 200 | < 1 s | 29.578 B | Ficha completa del programa (código SNIES, estado, reconocimiento, créditos, duración, título, IES, CINE, NBC y oferta). El `Location` del 302 viene en `http://`: el adaptador fuerza `https://`. |
| `arancel` (DIAN MUISCA) | `GET https://muisca.dian.gov.co/WebArancel/DefMenuConsultas.faces` → `POST` `_id6` → `POST DefConsultaNomenclaturaPorCodigo.faces` (`0901119000`) | HTTP 200 | 115 ms (menú) | 65.134 B / 23.674 B | JSF sin captcha ni credenciales (estado `com.sun.faces.VIEW` + cookie de sesión). La búsqueda por texto (`DefConsultaPorTextoDescNomenclatura.faces`, botón `type="image"`, `codAlcance=SD` y `TT`) devolvió el formulario sin resultados (67.784–67.793 B), así que solo se habilita búsqueda por código numérico (2–10 dígitos). |
| `arancel` perfil y tarifas | `POST DefResultadoConsNomenclatura.faces` (`ideNomenclatura=37368`) y `GET DefGravamenPopUp.faces` / `DefIvaPopUp.faces` (`fechaConsulta=YYYYMMDD`) | HTTP 200 | < 1 s | 69.753 B / 5.057 B | Perfil con descripción, unidad física y vigencia; popups GET directos con gravamen arancelario (`10%`) e IVA (`0 % - EXCLUIDO`). |

## Ya cubiertos por `datos` (no se duplican)

### INVIMA, ICFES y MinEducación en `datos.gov.co`

Todos responden `tabular` con `datos_gov` y se encuentran con palabras naturales:

| Grupo | ID | Filas | Actualización | Título |
| --- | --- | --- | --- | --- |
| INVIMA | `i7cb-raxc` | — | — | CÓDIGO ÚNICO DE MEDICAMENTOS VIGENTES (hallado al buscar vigentes) |
| INVIMA | `y4qt-w6tk` | 438.075 | 2026-12-16 | REGISTROS SANITARIOS DE DISPOSITIVOS MÉDICOS Y OTRAS TECNOLOGÍAS |
| INVIMA | `spzp-dfuc` | 115.534 | 2026-12-16 | CÓDIGO ÚNICO DE MEDICAMENTOS OTROS ESTADOS |
| INVIMA | `vwwf-4ftk` | 153.394 | 2026-12-16 | CÓDIGO ÚNICO DE MEDICAMENTOS VENCIDOS |
| INVIMA | `ui32-p9f2` | 1.407.850 | 2026-12-16 | INFORMACIÓN SOBRE RS Y NSO VIGENTES Y VENCIDAS |
| ICFES | `kgxf-xxbe` | 7.109.704 | 2023-08-23 | Resultados únicos Saber 11 |
| ICFES | `u37r-hjmu` | 1.217.482 | 2023-08-23 | Resultados únicos Saber Pro |
| MEN | `n5yy-8nav` | 361 | 2025-01-14 | MEN_INSTITUCIONES EDUCACIÓN SUPERIOR |
| MEN | `5wck-szir` | 390.903 | 2025-10-28 | MEN_MATRICULA_ESTADISTICA_ES |

Hueco hallado: `datos` rechazaba `palabras` junto con `ref`, así que no se podía consultar un medicamento, registro sanitario, colegio o universidad concretos dentro de un conjunto. Se cierra reutilizando `palabras` con `ref` en `datos_gov`:

- Sin columnas personales omitidas: `$q` nativo de Socrata (`i7cb-raxc` `acetaminofen`: HTTP 200, 472 ms; `2019M-0018725`: 716 ms; `y4qt-w6tk` `2020DM`: 988 ms; `5wck-szir` `DERECHO`: 1.012 ms).
- Con columnas personales omitidas (`n5yy-8nav` omite `direcci_n_domicilio`, `tel_fono_domicilio`; `kgxf-xxbe` omite `estu_fechanacimiento`): `$where` sobre columnas `text` no personales para no consultar valores omitidos (`kgxf-xxbe` 50 columnas `text`, `INEM`: HTTP 200, 859 ms).

### DANE (pobreza, IPM municipal y mercado laboral) en `terridata`

`terridata` ya publica 2.749 variables, incluidas las del DANE:

- **Pobreza (46 variables):** `1557` (Incidencia de la Pobreza Monetaria, GEIH), `1561` (Brecha), `1562` (Brecha extrema), `1554` (Metodología antigua).
- **IPM (16 variables):** `5886` (Brecha del IPM en municipios PDET, CNPV 2018), `5878`–`5882` (Contribuciones al IPM, ECV).
- **Mercado laboral / ocupación / desempleo:** `6045`–`6047` (Tasa de desocupación total/hombres/mujeres, GEIH), `1665`–`1667` (Tasa de ocupación), `5898`–`5900` (Desempleo de larga duración, ECV).
- **Otros:** `1556` (Coeficiente de Gini, GEIH), `1609` (NBI, CNPV 2005/2018).

No se duplica con un adaptador aparte.

## Descartadas

| Portal | Petición que lo probó | Resultado | Motivo |
| --- | --- | --- | --- |
| Banco de la República SDMX (`totoro.banrep.gov.co`) | `GET https://totoro.banrep.gov.co/nsi-jax-ws/rest/dataflow/ESTAT/DF_TRM_DAILY_HIST/latest` y `GET https://totoro.banrep.gov.co/` | Error (`página de mantenimiento`) en 537 ms / 877 ms | Sigue en mantenimiento; lo cubre `banrep` vía SUAMECA. |
| Repositorio del Banco de la República (`repositorio.banrep.gov.co`) | Registrado en `proposal.md` (2026-12-25) | HTTP 200 y, a la segunda petición, captcha de Radware | Captcha anti-bot: no se rodea. |
| CHIP de la Contaduría (`www.chip.gov.co`) | `pedir` sobre `https://www.chip.gov.co/schip_rt/index.jsf` (timeout 15.000 ms) y `curl.exe -I -m 10` sobre `https://` y `http://www.chip.gov.co/` | Node: `no aceptó la conexión en 15000 ms`; `curl`: `EXIT=28` (timeout 10 s) en ambos esquemas | Sin respuesta TCP ni en Node ni en `curl`. |
| VUCE consultas (`www.vuce.gov.co`) | `GET https://www.vuce.gov.co/servicios/visualizador-de-documentos/consulta-solicitudes-de-importacion-1` | HTTP 200 (36.407 B), enlaza a `https://afrodita.ica.gov.co/securityap/signin.aspx` | La consulta de solicitudes de importación exige inicio de sesión. `normatividad.vuce.gov.co/normatividad/itc_documents_list.php?q=(DOCS_TOPIC~equals~1)` responde HTTP 200 (76.879 B), pero publica normas y circulares (otro dominio), no datos tabulares. |
