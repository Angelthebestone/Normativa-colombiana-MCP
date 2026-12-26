# Sondeo del lote L5: empresas (2026-12-25)

Peticiones reales desde Bogotá, en serie y a no más de una por segundo por dominio, sin credenciales. Solo se anotan NIT de sociedades.

## Entran

### Estados financieros NIIF por año (`supersoc_estados`): PASA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://api.us.socrata.com/api/catalog/v1?…q=supersociedades estados financieros` | 200 | 5 conjuntos: `pfdp-zks5` (balance), `prwj-nzxa` (resultado), `ctcp-462n` (flujo), `y3gh-x5g7`, `6hqw-m3dm` (carátula, con contactos: no se lee) |
| `GET https://www.datos.gov.co/resource/pfdp-zks5.json?…nit=860005224` | 200, 0,5-3,3 s | cortes 2015-2025, separados y consolidados, en miles de pesos |
| `GET …/resource/6cat-2gcs.json?nit=860005224` | 200, 0,6 s | «10.000 empresas más grandes», 2021-2025, billones de pesos, con supervisor |

Formas del dato que obligan al adaptador:
- 2017 llama a los totales «Activos», «Pasivos» y «Patrimonio»; los demás años, «Total de activos», «Total pasivos» y «Patrimonio total».
- El conjunto publica «Ganancia (p�rdida)» con el carácter de reemplazo U+FFFD.
- El periodo del corte es «Periodo Actual» desde 2018; antes, «2015-dic-31», «2016» o «2016-S2».

`datos` ya lee estos conjuntos, pero no filtra por NIT: la ficha no lo duplica.

### Procesos de insolvencia (`supersoc_insolvencia`): PASA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `POST https://siis.ia.supersociedades.gov.co/siis_backend/api/v1/qr/siis_procesos/_search` | 200, 0,20 s | por sociedad y corte: `nombre`, `etapa_proceso`, `fecha_admision`, `fecha_cierre`, `origen_proceso` |

Es el índice que el front de SIIS consulta sin sesión. Pedir `_source` con subcampos de `procesos` omite la lista vacía, así que se pide entera.

### Directorios de importadores y exportadores (`dian_comercio`): PASA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://www.dian.gov.co/dian/cifras/Paginas/EstadisticasComEx.aspx` | 200, 0,97 s | 274.630 B; enlaza `Directorio-{Importadores,Exportadores}-AAAA.zip`, 2017-2026 |
| `GET …/DirectorioImpExpNvo/Directorio-Importadores-2026.zip` | 200, 1,33 s | 3.455.404 B, un `.xlsx` con 34.603 filas |
| `GET …/DirectorioImpExpNvo/Directorio-Exportadores-2025.zip` | 200, 0,67 s | 1.076.073 B |

- La DIAN rotula a las personas naturales sin número ni nombre; aun así solo se leen los NIT de nueve cifras que empiezan por 8 o 9.
- La columna se llama «NIT **» o «N.I.T.*» según el año.
- El encabezado del libro dice «Información pública clasificada», aunque la DIAN lo publica en su web sin acceso restringido.

### Propiedad industrial (`sipi_marcas`, `sipi_patentes`, `sipi_disenos`): PASA

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://sipi.sic.gov.co/sipi/Extra/IP/TM/Qbe.aspx` sin sesión | 302, 0,64 s | a `Extra/Default.aspx` |
| `GET https://sipi.sic.gov.co/sipi/Extra/Default.aspx` y envíos del formulario (menú → búsqueda avanzada → solicitantes por NIT → listado) | 200, 0,2-3 s cada uno | sin captcha ni inicio de sesión; marcas, patentes y diseños con el mismo recorrido |

- Por NIT son 9 peticiones (7 sin ordenar), unos 10-20 s. Un envío de patentes agotó una vez el plazo de 25 s y al repetir respondió.
- Con un solo resultado SIPI salta a `Extra/IP/Mutual/Browse.aspx`, la ficha del expediente, que también trae direcciones y apoderados: solo se leen estado y titular.
- Los conjuntos de patentes de la SIC en datos.gov.co (`9n7g-3red`, `w8hf-jz4a`, `4vvt-vbpv`) no se usan: se actualizaron por última vez el 2025-08-22 y `datos` ya los lee. No hay conjunto de marcas.

**Gaceta.** `sic_gaceta` (en `norma`) descarga ediciones completas por año o número, sin filtro por titular ni estado actual. SIPI consulta la base viva. Se complementan y `sic_gaceta` queda igual.

## Descartadas

### Baranda Virtual de Supersociedades: captcha (Turnstile)

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://superwas.supersociedades.gov.co/virtual/controlador/BarandaVirtual` | 404, 0,36 s | la dirección antigua ya no existe |
| `GET https://servicios.supersociedades.gov.co/barandaVirtual/` | 302, 0,24 s | a `https://sucursal-digital-ext.supersociedades.gov.co/BarandaVirtual/` (la actual, enlazada desde la portada) |
| `GET …/BarandaVirtual/assets/config.json` | 200 | `turnstileSiteKey` |
| `GET …/micro-baranda/parametros/consultar` | 200, 0,12 s | parámetros de pantalla (sin captcha) |
| `POST …/micro-baranda/procesos/data-proceso/consultar` `{"tipoBusqueda":"NIT","valor":"860005224"}` sin token | **400**, 0,16 s | `{"codigo":2,"mensaje":"La solicitud ha sido rechazada por motivos de seguridad."}` |

El front añade la cabecera `X-Turnstile-Token` a todas las consultas. No se resuelve ni se rodea.

### Consulta general de sociedades: captcha (reCAPTCHA)

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET …/ConsultaGeneralSOC/config.js` | 200 | `llaveCAPTCHA` |
| `GET …/micro-consulta-sociedades/consultaGeneralSociedades/consultaDatosBasicosNit?nit=860005224` | 200, 0,36 s | `{"estado":1,"mensaje":"Ha ocurrido un error, el token de google no es valido"}` |

### Otros caminos de insolvencia

- `…/web/procedimientos-de-insolvencia/informes-pbi`, `…/informes-de-procesos-de-insolvencia-en-juzgados` y `…/módulo-de-insolvencia`: 302 sin fichero.
- En datos.gov.co, «insolvencia» solo da conjuntos de Minjusticia (`msu7-rjqd`: solicitudes en centros de conciliación, de personas naturales; `7p9a-zd9k`: directorio de centros). No hay conjunto de procesos de sociedades ni de sociedades vigiladas; el grado de supervisión ya lo da `siis`.

### RNDC (empresas de transporte): captcha aritmético

| Petición | Estado y tiempo | Respuesta |
|---|---|---|
| `GET https://rndc.mintransporte.gov.co/` | 200, 0,35 s | 17.402 B |
| `GET https://rndc.mintransporte.gov.co/MenuPrincipal/tabid/204/language/es-MX/Default.aspx` | 200 | 41.486 B; «Antes de consultar cualquier información, favor responder cuánto es 13 + 7», que antecede a «Empresas de Transporte Habilitadas» |

No se responde. En datos.gov.co, `v7bz-7nq2` y `vn9u-yhwq` son agregados sin empresa; no hay registro nacional de empresas habilitadas por NIT (búsqueda del catálogo del 2026-12-25).

### RUES en línea

Ya descartado en la 2.2.0; no apareció pista nueva.
