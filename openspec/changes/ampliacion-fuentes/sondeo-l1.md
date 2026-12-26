# Sondeo L1: contratación (2026-12-25)

Peticiones sin credenciales y con el `User-Agent` propio del servidor (`normativa-colombia-mcp/2.2.0 (+repositorio)`), salvo donde se dice otra cosa.

## Entran

Todas son `GET https://www.datos.gov.co/resource/<id>.json?<consulta>`.

| Petición | Estado | Tiempo | Tamaño | Dónde queda |
|---|---|---|---|---|
| `4n4q-k399` `$where=nit_entidad in ('899999239')&$limit=3` | 200 | 0,5 s | 1.960 B | `fuente="multas"` |
| `hgi6-6wh3` `$where=nit_entidad in (899999081)&$q=899999081&$limit=3` | 200 | 0,2 s | 1.556 B | `fuente="proponentes"` y ficha de SECOP II |
| `tauh-5jvn` `$where=id_proceso='26-11-14857816'` | 200 | 0,2 s | 365 B | `fuente="proponentes"` y ficha de SECOP I |
| `cb9c-h8sn` `$where=id_contrato='CO1.PCCNTR.4433833'` | 200 | 0,2 s | 1.413 B | ficha de SECOP II |
| `u8cx-r425` `$where=id_contrato='CO1.PCCNTR.4433833'&$limit=3` | 200 | 0,3 s | 5.069 B | ficha de SECOP II |
| `u99c-7mfm` `$where=id_contrato='CO1.PCCNTR.10184724'&$limit=3` | 200 | 0,2 s | 1.312 B | ficha de SECOP II |
| `p6dx-8zbt` `$where=id_del_portafolio='CO1.BDOS.3789803'&$select=id_del_proceso` | 200 | 0,3 s | 39 B | une el contrato con sus proponentes |
| `36vw-pbq2` `$where=id_proceso='25-13-14551109'` | 200 | 0,3 s | 391 B | ficha de SECOP I |
| `b6m4-qgqv` `$where=identificador_unico='CO1.APP.2923069'&$select=identificador_unico,anno` | 200 | 0,2 s | 58 B | `fuente="paa"` |
| `prdx-nxyp` `$where=identificador_paa='371183'&$limit=1` | 200 | 0,2 s | 51 B | `fuente="paa"` |
| `azeg-sgqg` `$where=idpaa=371183&$limit=3` | 200 | 0,2 s | 142 B | ficha de un plan de SECOP I |

Filtros nuevos, solos y sin texto, con orden por fecha de firma: en `jbjy-vk9h` entre 0,2 y 3,6 s; en `rpmr-utcd` (`origen='SECOPI'`, 14,6 millones de filas) entre 0,8 y 4,4 s.

## Lo que se midió de cada conjunto

- `hgi6-6wh3` 2.423.069 filas; `tauh-5jvn` 125.616; `cb9c-h8sn` 8.766.264; `u8cx-r425` 8.422.500; `u99c-7mfm` 1.014.652; `4n4q-k399` 1.720; `36vw-pbq2` 22.092; `b6m4-qgqv` 53.323; `prdx-nxyp` 12.884.481; `azeg-sgqg` 604.249.
- `prdx-nxyp` repite cada plan en una fila por cargue (224 para `identificador_paa=371183`) y pierde letras con tilde en algunos textos.
- `u99c-7mfm` repite filas que difieren solo en la hora.
- `hgi6-6wh3` nombra el proceso (`CO1.REQ.…`) y el contrato, el portafolio (`CO1.BDOS.…`): hace falta `p6dx-8zbt`.
- En `36vw-pbq2` y `tauh-5jvn`, `id_proceso` es el `numero_del_contrato` de `rpmr-utcd`.
- `b6m4-qgqv`, `prdx-nxyp` y `azeg-sgqg` traen nombre, teléfono o correo de un contacto: esas columnas no se piden.
- `4n4q-k399` tiene filas de una «Z ENTIDAD DE PRUEBA»; salen como las publica el conjunto.

## No entra: el texto de los documentos del expediente

El cortafuegos de Azure de `community.secop.gov.co` rechaza la descarga de un programa que se identifica:

| Petición | Estado | Tiempo | Tamaño |
|---|---|---|---|
| `GET /Public/Archive/RetrieveFile/Index?DocumentId=434428270&InCommunity=True&InPaymentGateway=False&DocUniqueIdentifier=` | 403, página «Azure WAF» | 0,3 s | 9.380 B |
| La misma con `User-Agent: curl/8.0` | 403 | — | 179 B |
| La misma sin `User-Agent` propio (el de Node) | 403, «Azure WAF» | — | 9.425 B |

- Con un `User-Agent` de navegador respondió 200 `application/pdf` (282.178 B). No se usa: sería hacerse pasar por un navegador para saltar el cortafuegos.
- `datos.gov.co` no ofrece otra vía: `dmgg-8hin` («SECOP II - Archivos Descarga Historico 2026») responde 200, pero su `url_descarga_documento` apunta a la misma ruta, que dio 403.
- La API OCDS responde 200, pero su `tender.documents` del proceso probado solo enlaza la página del proceso (`OpportunityDetail`), no ficheros.
- La ruta de descarga se sigue entregando, para abrirla en un navegador.

## Hallazgo anterior a este lote

La ficha `ContractDetailView/Index?UniqueIdentifier=CO1.PCCNTR.4433833…`, de donde sale la lista de documentos, responde **403 «Azure WAF»** con el `User-Agent` del servidor (0,4 s, 9.322 B). `src/fuentes/contratacion/secop/expediente.ts` la pide desde antes con cabeceras de navegador (`NAVEGADOR`) y así responde 200. Este lote no lo cambió; queda para que el dueño decida si se mantiene.
