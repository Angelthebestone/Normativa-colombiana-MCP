# Sondeo de `datos.gov.co` (Socrata Discovery API y recursos)

Fecha de medición: **2026-12-24** (red actual, Windows + Node y curl). Verificación sin credenciales, sin app token, sin captcha y sin sesión.

## Endpoints verificados

| URL | Método | Cliente | Estado | Tiempo | Tamaño | Forma / Notas | Veredicto |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=poblacion&limit=5` | GET | curl | 200 | 0,58 s | 26.313 B | JSON `{results, resultSetSize: 1436}`. Incluye `type: "story"` (`54xs-35s4`): hay que filtrar con `only=datasets`. | PASA |
| `https://api.us.socrata.com/api/catalog/v1/domains/www.datos.gov.co/categories` | GET | curl | 404 | 0,36 s | 21 B | `{"error":"not found"}`. Ruta incorrecta. | DESCARTADA |
| `https://api.us.socrata.com/api/catalog/v1/domain_categories?domains=www.datos.gov.co` | GET | curl | 200 | 0,38 s | 2.234 B | JSON `{results: [{domain_category, count}]}`. 29 categorías oficiales; duplicado de mayúsculas: `"Participación ciudadana"` (97) y `"Participación Ciudadana"` (82). | PASA |
| `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&only=datasets&categories=Estad%C3%ADsticas+Nacionales&limit=3` | GET | curl | 200 | 0,37 s | 129 B | `resultSetSize: 0`. Sin `search_context`, `categories` consulta la taxonomía global de Socrata. | DESCARTADA (usar `search_context`) |
| `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&search_context=www.datos.gov.co&only=datasets&categories=Estad%C3%ADsticas+Nacionales&limit=3` | GET | Node fetch | 200 | 0,55 s | 52.447 B | `resultSetSize: 166`, todos `domain_category: "Estadísticas Nacionales"`. | PASA |
| `https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&only=datasets&q=municipios&limit=5` | GET | curl | 200 | 0,43 s | 27.851 B | `resultSetSize: 8500`, todos `type: "dataset"`. | PASA |
| `https://www.datos.gov.co/api/views/gdxc-w37w.json` | GET | curl | 200 | 0,53 s | 14.686 B | DIVIPOLA (DANE): `assetType: "dataset"`, `viewType: "tabular"`, `displayType: "table"`, `attribution: "Departamento Administrativo Nacional de Estadística - DANE"`, `category: "Mapas Nacionales"`, `columns[0].cachedContents.count: "1122"`, `metadata.custom_fields["Información de Datos"]` con `Cobertura Geográfica: "Departamental"` y `Frecuencia de Actualización: "Semestral"`. | PASA |
| `https://www.datos.gov.co/resource/gdxc-w37w.json?$limit=3` | GET | Node fetch | 200 | 0,62 s | 461 B | Lista JSON de filas con claves `cod_dpto`, `dpto`, `cod_mpio`, `nom_mpio`, `tipo_municipio`, `longitud`, `latitud`. | PASA |
| `https://www.datos.gov.co/resource/gdxc-w37w.json?$where=upper(nom_mpio)='RIONEGRO'&$limit=5` | GET | Node fetch | 200 | 0,20 s | 307 B | 2 municipios distintos: `05615` (ANTIOQUIA) y `68615` (SANTANDER). Sirve para probar territorio ambiguo. | PASA |
| `https://www.datos.gov.co/api/views/32sa-8pi3.json` | GET | Node fetch | 200 | 0,55 s | 11.633 B | TRM (Superfinanciera): `valor` (`number`), `unidad` (`text`), `vigenciadesde` (`calendar_date`), `vigenciahasta` (`calendar_date`), 8.412 filas. | PASA |
| `https://www.datos.gov.co/resource/32sa-8pi3.json?$where=vigenciadesde>='2024-01-01T00:00:00' AND vigenciadesde<='2024-01-05T23:59:59.999'&$order=vigenciadesde ASC&$limit=6` | GET | Node fetch | 200 | 0,18 s | 360 B | 3 filas (`2024-01-03` a `2024-01-05`) con `unidad: "COP"`. | PASA |
| `https://www.datos.gov.co/api/views/ji8i-4anb.json` | GET | Node fetch | 200 | 0,16 s | 78.384 B | MEN Educación por departamento: `ano` (`number`), `c_digo_departamento` (`number`), `departamento` (`text`), 37 columnas, 462 filas. | PASA |
| `https://www.datos.gov.co/api/views/54xs-35s4.json` | GET | Node fetch | 200 | 0,13 s | 3.223 B | `assetType: "story"`, `viewType: "story"`, `displayType: "story"`. No consultable como tabla. | Rechazada en `leer` |
| `https://www.datos.gov.co/api/views/p57x-7s28.json` | GET | Node fetch | 200 | 0,22 s | 5.978 B | `assetType: "map"`, `viewType: "tabular"`, `displayType: "visualization_canvas_map"`. Exige validar `assetType === "dataset"` además de `viewType === "tabular"`. | Rechazada en `leer` |
| `https://www.datos.gov.co/api/views/gtwv-4pxq.json` | GET | Node fetch | 200 | 0,12 s | 3.781 B | `assetType: "href"`, `viewType: "href"`, `displayType: "href"`. | Rechazada en `leer` |
| `https://www.datos.gov.co/api/views/zzzz-9999.json` | GET | Node fetch | 404 | 0,10 s | 113 B | `{"code":"not_found","error":true,"message":"Not found"}`. | `leer` devuelve `undefined` |

## Pruebas de seguridad, tildes y escape literal SoQL

| Prueba | Host | Estado | Tiempo | Resultado |
| --- | --- | --- | --- | --- |
| `q=') OR 1=1` | `api.us.socrata.com` | 403 | 0,57 s | WAF de Socrata bloquea la petición (`<html><title>403 Forbidden</title></html>`). |
| `q=https://evil.example/x` | `api.us.socrata.com` | 200 | 0,11 s | `resultSetSize: 0` (tratado como literal). |
| `q=%` | `api.us.socrata.com` | 200 | 0,20 s | 26.974 B (el catálogo devuelve coincidencias amplias; no lanza error). |
| `$where=upper(nom_mpio) = ''''` | `www.datos.gov.co` | 200 | 0,49 s | `[]`. Escape `''` funciona. |
| `$where=upper(nom_mpio) = ''') OR 1=1--'` | `www.datos.gov.co` | 403 | 1,10 s | WAF de Socrata bloquea `') OR 1=1` (HTML 403). |
| `$where=upper(nom_mpio) = ''') OR 1=1'` | `www.datos.gov.co` | 403 | 0,08 s | Mismo bloqueo WAF sin `--`. |
| `$q=') OR 1=1` | `www.datos.gov.co` | 403 | 0,13 s | Mismo bloqueo WAF en `$q`. |
| `$where=upper(nom_mpio) = '%'` | `www.datos.gov.co` | 200 | 0,19 s | `[]`. Literal `%` seguro con `=`. |
| `$where=upper(nom_mpio) like '%\%%'` | `www.datos.gov.co` | 200 | 0,16 s | `[]`. Escape `\%` seguro con `like`. |
| `$where=upper(nom_mpio) = 'HTTPS://EVIL.EXAMPLE'` | `www.datos.gov.co` | 200 | 0,17 s | `[]`. URL tratada como literal. |
| `$where=upper(nom_mpio) = 'MEDELLIN'` | `www.datos.gov.co` | 200 | 0,37 s | `[]`: igualdad `=` es sensible a tildes (`MEDELLÍN` ≠ `MEDELLIN`). |
| `$where=upper(nom_mpio) = 'MEDELLÍN'` | `www.datos.gov.co` | 200 | 0,19 s | 1 fila (`05001`). |
| `$where=upper(nom_mpio) like 'M_D_LL_N'` | `www.datos.gov.co` | 200 | 0,59 s | 1 fila (`05001`, `MEDELLÍN`). Con filtrado local `paraComparar` se evita falso positivo. |
| `$select=cod_mpio,nom_mpio,dpto&$where=upper(nom_mpio) like 'R__N_GR_'` | `www.datos.gov.co` | 200 | 0,15 s | 2 filas distintas (`05615` Antioquia, `68615` Santander). |
| `$select=c_digo_departamento,departamento&$where=upper(departamento) like '_NT__Q___'&$group=c_digo_departamento,departamento` | `www.datos.gov.co` | 200 | 0,21 s | 1 fila (`5`, `Antioquia`). `$group` colapsa los múltiples años en un solo territorio. |
| `$where=ano = 2022 AND c_digo_departamento = 5` en `ji8i-4anb` | `www.datos.gov.co` | 200 | 0,24 s | 1 fila (`Antioquia`, 2022). Código numérico sin cero a la izquierda. |

## Decisión sobre fechas de texto y años numéricos

- **`calendar_date` y `floating_timestamp`**: **sí se filtran** con `desde`/`hasta` (`AAAA-MM-DD`). Comprobado en `32sa-8pi3` (`vigenciadesde`).
- **Año numérico** (ej. `ano: number` en `ji8i-4anb`): **no se acepta** como filtro `desde`/`hasta` `AAAA-MM-DD`, porque truncar `2024-03-15` a `2024` devolvería filas de meses anteriores o posteriores sin base. La ficha y el error lo declaran explícitamente.
- **Fechas en columnas `text`**: **no se filtran** por formato ambiguo (`DD/MM/YYYY` vs `MM/DD/YYYY` vs texto libre); la ficha y el error lo declaran.
