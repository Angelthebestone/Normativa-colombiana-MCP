export const GUIA = `# Guía de uso de \`datos\`

Busca datasets públicos tabulares de Colombia y consulta sus filas por referencia (\`ref\`). Los contratos estatales van en \`contratacion\`.

## Modos

- **Búsqueda** (sin \`ref\`): exige \`palabras\`, \`tema\` o \`fuente\`. Admite \`limite\` (1-10, defecto 5) y \`pagina\` (1+). No admite \`desde\`, \`hasta\` ni \`territorio\`.
- **Consulta** (con \`ref\`): devuelve la ficha del dataset y sus filas. Admite \`palabras\`, \`desde\`, \`hasta\`, \`territorio\`, \`limite\` (1-10, defecto 5) y \`pagina\` (1+). No admite \`tema\` ni \`fuente\`.

Mezclar parámetros de ambos modos o usar una \`ref\` editada se rechaza sin consultar el portal.

## Descubrimiento y temas

- En \`datos_gov\`, \`tema\` se contrasta con las categorías oficiales de \`datos.gov.co\` (sin distinguir tildes ni mayúsculas).
- Si \`tema\` no coincide con ninguna categoría oficial, se busca como palabras y la respuesta lo advierte.
- Solo se devuelven datasets tabulares: se excluyen mapas, historias y enlaces externos.
- En IDEAM, UPRA, IGAC y UPME (\`upme_geo\`) la búsqueda mira solo el nombre del servicio; las palabras completas van antes que las parciales.
- En \`xm\` cada resultado es una métrica del mercado eléctrico con su desglose (sistema, agente, planta, embalse o río). Sin fechas trae los últimos días publicados; admite hasta 31 días por consulta.
- En \`terridata\` cada resultado es un indicador del DNP con los años que tiene. Sin \`territorio\` trae el total nacional; \`desde\` y \`hasta\` filtran años enteros.
- En \`suit\` cada resultado es un trámite del Estado; las palabras casan con su nombre, la entidad o el municipio. Con la \`ref\` trae pasos, documentos, costos, tiempo y fundamento legal, no filas.

## Filtros en consulta

- \`desde\` y \`hasta\` (\`AAAA-MM-DD\`), con el último día entero: la ficha dice por qué columna filtra o que no admite fechas. En \`datos_gov\` solo columnas de tipo fecha; en ArcGIS, una capa que solo publica el año filtra años enteros y lo dice.
- \`territorio\`: acepta código DANE (1-2 dígitos para departamento, 3-5 para municipio) o nombre oficial publicado en columnas territoriales conocidas, con o sin tildes. Si el nombre casa con varios territorios distintos (ej. «Rionegro», o «Arauca», que es municipio y departamento), la herramienta los lista y no consulta filas: repite con el código, como «Rionegro, Santander» o como «departamento Arauca».
- \`palabras\` (con \`ref\`): en \`datos_gov\`, filtra filas por texto. Si el dataset no omite columnas personales usa el índice \`$q\` de Socrata; si las omite, busca solo en las columnas de texto permitidas.
- Un filtro que el dataset no admite devuelve error enumerando los que sí acepta, sin ignorarlo en silencio.

## Paginación y recorte

- Cada página pide como máximo \`limite\` filas (o datasets) y dice si hay más (\`hay más: pide pagina=N+1\`).
- La respuesta se acota a 8.000 caracteres; si se recorta un campo largo o un elemento, la salida lo avisa explícitamente.

## Datos personales

- Las columnas de documento de identidad, correo, teléfono, dirección de una persona, fecha de nacimiento y cuenta bancaria no se piden ni se muestran; la respuesta las nombra. El NIT de una sociedad sí sale; el que puede ser la cédula de un comerciante se tapa.
- Una columna que mezcla NIT y cédulas (por ejemplo el documento del contratista) también se omite: el NIT de un contratista se lee con \`contratacion\`.

## Fidelidad estadística y atribución

- Cada cifra se atribuye al **proveedor declarado** por el dataset; \`datos.gov.co\` solo aloja el recurso.
- Las filas conservan los nombres de columna publicados. Un valor ausente se escribe \`no publicado\`, nunca \`0\`.
- No se calculan totales, promedios, porcentajes ni proyecciones, no se convierten unidades ni monedas y no se infiere territorio.
- Un vacío no prueba que no existan datos del tema. Cada fuente distingue si respondió vacío, falló o está desactivada (\`FUENTES=-datos_gov\` o \`DOMINIOS=-datos\`).
- No se aceptan consultas SoQL libres ni URLs externas: todo texto del usuario se trata como literal escapado.

## Ejemplos

- Buscar datasets de población: \`{ "palabras": "población", "limite": 5 }\`
- Buscar por categoría oficial: \`{ "tema": "Estadísticas Nacionales", "limite": 3 }\`
- Consultar TRM en un rango fijo: \`{ "ref": "datos_gov:32sa-8pi3:<control>", "desde": "2024-01-01", "hasta": "2024-01-05", "limite": 5 }\`
- Precio de bolsa por hora: \`{ "ref": "xm:PrecBolsNaci/Sistema:<control>", "desde": "2026-12-01", "hasta": "2026-12-02" }\`
- Indicador del DNP para un municipio: \`{ "ref": "terridata:338:<control>", "territorio": "68081" }\`
- Requisitos de un trámite: \`{ "palabras": "licencia de conducción", "fuente": "suit" }\` y luego su \`ref\`
- Consultar DIVIPOLA por código DANE: \`{ "ref": "datos_gov:gdxc-w37w:<control>", "territorio": "05615" }\`
`
