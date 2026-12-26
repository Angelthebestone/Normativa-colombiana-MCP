# Sondeo L4: normas y jurisprudencia

Medido el 2026-12-25 desde una red en Colombia, con `curl`, `urllib` y el propio bundle. Una petición por segundo por dominio. Los tiempos son de una sola muestra salvo donde se dice otra cosa.

## Entran

| Clave de `FUENTES` | Dónde | Petición que lo prueba | Estado, tiempo, tamaño |
| --- | --- | --- | --- |
| `jep_relatoria` | `jurisprudencia` `corte="jep"` | `GET gestionrelatoria.jep.gov.co/api/searchdoc?text=amnistia&field=texto_providencia&page=1&per_page=3` sin cabeceras | 200, 5,1 s, 162 KB (12.696 resultados) |
| | | `GET relatoria.jep.gov.co/documentos/providencias/3/3/<nombre>.pdf` | 200, 0,3 s, 1,2 MB |
| `ccb_laudos` | `jurisprudencia` `corte="ccb"` | `GET bibliotecadigital.ccb.org.co/server/api/discover/search/objects?scope=3beaa692-…&dsoType=item&query=arrendamiento` | 200, 0,4 s, 39 KB (623 resultados) |
| | | `GET …/core/items/{uuid}?embed=bundles/bitstreams` y el fichero del bundle `TEXT` | 200, 0,8 s, 101 KB |
| `supersociedades_relatoria` | `jurisprudencia` `corte="supersociedades"` | `GET admin.es.prod.ssociedades.nuvu.cc/index_thesaurus/_search?source=…`, lo que hace la página pública del tesauro sin cabeceras | 200, 1,4 s, 19 KB (14.753 documentos) |
| `sidn` | `norma` `institucion="sidn"` | `POST sidn.ramajudicial.gov.co/Legislacion/BusquedaExtendidaFuenteNormativa` (`NumeroNorma=909&Anno=2004`) | 200, 9,5 s y 0,8 s, 62-75 KB |
| | | `GET …/SIDN/NORMATIVA/TEXTOS_COMPLETOS/7_LEYES/LEYES 2004/Ley 909 de 2004.pdf` | 200, 0,8 s, 280 KB |
| `gaceta_congreso` | `norma` `institucion="gaceta_congreso"` | `GET svrpubindc.imprenta.gov.co/senado/index.xhtml`, `POST` del filtro por número y del botón de descarga | 200; la primera página tardó 13, 30, 27, 20 y 6 s en mediciones separadas; PDF de 0,25 a 51 MB |
| `anm_avisos` | `norma` `institucion="anm_avisos"` | `GET www.anm.gov.co/notificaciones-por-avisos?field_pla_tit_min_value=FI6-144&page=0` | 200, 1,8 s, 171 KB |

## Lo que se midió y condiciona el adaptador

- **JEP.** `searchdoc` sin `text` y `field` responde 422. `getlistdoc` y `getanalisis` responden 401 «No existe Bearer token.»: no se usan, ni ninguna credencial. La ficha trae nombres de comparecientes, que la lista no muestra. El PDF trae cédulas sin rótulo en la tabla inicial: se omiten las cifras sueltas con su forma.
- **Supersociedades.** El índice tiene el campo `partes` (con identificación): nunca se pide. Las sentencias orales no traen documento único y se componen con los apartados de `metadatos`. El bundle nombra además funciones en AWS para subir, publicar e iniciar sesión: no se llaman.
- **SIDN.** El detalle `BusquedaNormatividades?Novedad=True&MaterialId=94118` responde 500, así que la ficha se toma de la búsqueda. El PDF es la página del Diario Oficial y puede empezar con el final de otra norma.
- **Gaceta del Congreso.** El filtro por número es exacto (la 173: 26 gacetas, una por año). Tras paginar, el botón de descarga devuelve HTML: para leer se filtra por número y fecha. La 173 de 2003 devuelve la tabla en vez del PDF; las de 2008, 2014, 2023 y 2026 bajan. Algunas fuentes de sus PDF no traen mapa de caracteres y la lectura lo dice.
- **ANM.** `/avisos` responde 404. El formulario de filtros lleva el módulo `antibot` de Drupal para su envío con JavaScript; la URL filtrada responde 200 sin reto, como la que ya usa la fuente `anm`. Los PDF se toman por escaneo aunque traen texto, así que la fuente lo extrae ella y omite los datos personales.

## No entran

| Fuente | Prueba | Motivo |
| --- | --- | --- |
| Relatoría de la Procuraduría (fallos y conceptos) | `GET apps.procuraduria.gov.co/relatoria/index.jsp?option=…PirelTipoDocumentoPageFactory`: 200, 2,6 s, 47 KB, con `<div class='g-recaptcha' data-sitekey=…>` y un `submitHandler` que no envía sin respuesta | captcha. La fuente `procuraduria` cubre directivas, circulares y resoluciones por SharePoint, no fallos ni conceptos |
| Comisión de la Verdad | `POST api.archivo.comisiondelaverdad.co/api/search` con `{"user":1,"source":"museo","q":…,"from":0,"size":10}`: 200, 0,35 s (17.071 resultados) | responde, pero no es norma ni jurisprudencia y mezcla casos y entrevistas a víctimas; las páginas del Informe Final revisadas no publican su texto como documento. **Decisión pendiente del usuario** |
| SIC: sentencias de propiedad industrial | `jurisprudencia` `{corte:"sic", tipo_proceso:"propiedad_industrial", palabras:"marca"}`: 341 providencias | ya cubierto por `sic_relatoria` |
| SIC: sanciones | `norma` `{institucion:"sic_actos", palabras:"sanción protección de datos"}`: responde con resultados | ya cubierto por `sic_actos` |
| JEP: acuerdos | escenario `jep-acuerdos-2024` | ya cubierto por `jep` |
