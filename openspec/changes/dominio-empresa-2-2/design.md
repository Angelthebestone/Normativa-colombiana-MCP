# Design

## Context

Ver `proposal.md - Why`. Estado observado el 2026-12-15 y límites que condicionan el diseño:

- `empresa` es el segundo dominio sobre la plataforma de 2.1; la superficie ya tiene cuatro herramientas (`norma`, `jurisprudencia`, `buscar_diario_oficial`, `contratacion`).
- El sondeo del transcript previo registró: `https://siis.ia.supersociedades.gov.co/` HTTP 200 HTML (2.059 bytes, SPA) y en su bundle apareció la ruta de backend `https://siis.ia.supersociedades.gov.co/siis_backend/api/v1` (y un host alterno `https://api.supersociedades.htsoft.co/siis_backend/api/v1`); `https://www.superfinanciera.gov.co/SIMEV2/` HTTP 200 HTML (3.320 bytes) con servicios REST de SIMEV mencionados en sus JS; `https://www.rues.org.co/` HTTP 200 HTML (4.304 bytes, SPA). **Las respuestas de los endpoints concretos de SIIS, SIMEV y RUES todavía no están medidas**; el primer paso de cada unidad es sondearlas con petición real.
- La app ya tiene un cliente JSON (`jsonDe`), transporte HTTP con TLS, ritmo, plazo, caché y `AbortSignal`; no se añade una librería para descargar ni parsear JSON.

## Goals / Non-Goals

**Goals:**

- Dar una ficha empresarial útil por NIT con secciones atribuidas a fuentes, y un listado por nombre para descubrir empresas y obtener `ref`.
- Incorporar fuentes de empresa una por una, con sondeo previo, adaptador aislado, canario y escenario vivo.
- Mantener la ficha honesta: sin conclusiones de solvencia, sin elegir en silencio entre fuentes que difieren y sin convertir un vacío o fallo en inexistencia.

**Non-Goals:**

- Consultar datos personales de socios, representantes o empleados fuera de lo que el portal publique en su calidad pública; consultar identidad, antecedentes o solvencia de personas.
- Inferir indicadores financieros, riesgo crediticio, cumplimiento tributario ni estado de sociedades por datos ausentes.
- Integrar un portal que requiera credenciales, captcha, sesión o un rodeo de WAF; en ese caso la fuente se descarta y se documenta.
- Cambiar el comportamiento de las herramientas existentes o el ritmo/TLS del transporte. La fase 0 reorganiza su código sin cambiar sus respuestas; las únicas excepciones son las tareas de comportamiento de la sección 0b: el año en curso (`sectorial/anio-en-curso`, 0.1) y lo que 0.15 llegue a corregir en la CREG y el Auto 004/09, cada una en su commit y con su escenario.

## Decisions

**D0. Fase 0 de refactores antes de `empresa`.** Una quinta herramienta copiaría los patrones duplicados que hoy existen, así que se limpian primero, por orden de rendimiento:
- *Plantillas de fuentes:* un constructor SharePoint OData para JEP, MinSalud y Procuraduría (unas 115 líneas); `deListado` ampliado (POST, guarda de estado, filas omitidas) para MinTrabajo, DIMAR y Transporte; un extractor declarativo de enlaces PDF para los 9 bloques con `identidadDeTitulo` y una expresión de respaldo propia; `identidadDeTitulo` admite `No.`/`N°`; el selector de tipo `pedidosPorTipo` para los 7 adaptadores que lo copian.
- *Herramientas:* la lógica de lotes compartida entre `norma` y `jurisprudencia`; `ELEMENTO_PUBLICADO`, `FUERA_DEL_LOTE`, `DE_BUSQUEDA` y `CAMPOS_DE_LECTURA` derivados del esquema; una guarda única de «palabras/tema con identificación»; avisos de ignorados con un solo constructor; paginación de bloques común; `src/index.ts` sin parchear `server.registerTool` ni sus cuatro `as never`, con una sola lista de herramientas y guías.
- *Núcleo:* un hecho, un sitio para fechas (`rangoDeFechas`, conversión DMY y «15 de enero de 2026» a ISO; las copias de `fecha_portal.ts` y `vacancia.ts` usan `esFechaIso`), años, recortes con «…», guardas JSON, primitivas léxicas del PDF (`esBlanco` está en 5 ficheros), seguimiento de redirecciones y registro a stderr; `cargar` en vez de `cheerio.load` directo; SUIN `ficha.ts` sobre `identidad.ts` sin tragarse `CanarioError`.
- *Optimizaciones medidas:* las secciones y los bloques de una providencia se calculan una vez por caché y no en cada página; `buscar` en `norma` compacta solo la página devuelta; el Diario, SUIN y el Senado no vuelven a cargar el mismo HTML; `pdfEsEscaneo` busca en bytes y no copia hasta 64 MB a texto (2,6 veces más rápido sobre 15 MB, medida sintética del 2026-12-17); expresiones regulares fijas compiladas una vez; `identidadDeTitulo`, `parsearCita` y `categoriasDe` una vez por elemento.
- *Límites de AGENTS.md:* las funciones de más de 50 líneas (`crearPedir` 127, `pedirUna` 88 y 13 más), las 37 de más de 3 parámetros, los booleanos de comportamiento, los 106 `!`, los 4 `catch` vacíos, los comentarios de varias líneas y `constitucional.ts` en 299 líneas se parten.
Cada unidad es un commit de refactor que no toca `test/esperado/`; si una salida cambia, no es refactor y va aparte. *Alternativa descartada:* refactorizar mientras se implementa `empresa` mezclaría refactor y comportamiento en los mismos commits (AGENTS.md §2).

**D1. Una herramienta `empresa`, modos por selector.**
El esquema tiene `nombre`, `nit`, `ref`, `fuente`, `limite` (1–10), `pagina` (1+):

- `nombre` (sin `nit`/`ref`) → búsqueda; exige `nombre` no vacío; admite `fuente`, `limite`, `pagina`; devuelve listado con NIT, razón social, estado/domicilio si existen, enlace oficial y `ref`.
- `nit` → ficha de la empresa con ese NIT; admite `fuente` opcional para limitar las secciones a una fuente activa (si se omite, consulta todas las fuentes activas del dominio).
- `ref` → ficha de la empresa referenciada; decodifica la referencia común de 2.1, valida la fuente y usa el NIT/identificador canónico para componer la ficha de las fuentes activas.
- `nit`/`nombre`/`ref` son excluyentes; `limite` y `pagina` solo valen en búsqueda. Cualquier combinación fuera de modo se rechaza con un error que explica el modo, no se ignora.

`src/nucleo/respuesta/dominio.ts` (2.1) compone la cabecera de modo, fuentes, conteos y el recorte a 8.000 caracteres. La guía extensa vive en `guia://empresa`.

**D2. Catálogo de dominio y una fuente por unidad.**
Las fuentes viven en `src/fuentes/empresa/<portal>/` y el catálogo en `src/fuentes/empresa/catalogo.ts`. Cada una exporta su `DescriptorFuente` y su adaptador; la herramienta importa solo el catálogo, nunca el cliente HTTP de un portal. Orden de unidades:

1. **SIIS (Supersociedades):** información financiera y jurídica pública de sociedades que reportan; es la primera fuente porque aporta la ficha financiera que motiva el dominio.
2. **SIMEV (Superfinanciera):** información pública de emisores y valores; se suma después si el sondeo encuentra endpoint público estable.
3. **RUES:** registro mercantil público; es candidata, pero su SPA puede requerir flujo de sesión o captcha. Solo entra si una petición real 200 sin credenciales, captcha ni sesión devuelve datos por NIT/nombre.

Antes de escribir cada adaptador se prueba con un cliente HTTP real el endpoint que el bundle declara, se guarda la medida (URL, estado, campos y fecha) en `CHANGELOG.md` o en la bitácora del cambio, y se comprueba que la respuesta no exige cookies de sesión ni captcha. Si falla, la fuente no se registra; el dominio puede salir con las fuentes que sí pasaron y cada ficha dice qué fuentes consultó y qué no cubre.

**D3. Cliente de cada portal aislado y consulta acotada.**
Cada adaptador busca en el portal solo por los campos que el portal permite: NIT normalizado y razón social. El host permitido se fija por fuente (`siis.ia.supersociedades.gov.co`, `www.superfinanciera.gov.co`, `www.rues.org.co`), las rutas se toman del bundle medido y no se interpolan URLs del usuario. Los parámetros se escapan; `leer` por NIT/ref hace una petición por fuente activa como máximo; no se descarga un listado entero del portal. Se reutilizan `jsonDe`, el transporte HTTP de `src/nucleo/http/`, su caché y la limitación de una petición por segundo por dominio.

Los valores financieros conservan el período, la unidad y la moneda que publica la fuente; no se convierten monedas ni se suman períodos. Los campos que la fuente no publica se omiten y la sección lo dice. Los datos de representantes legales o administradores solo se muestran si la fuente pública los expone como parte del registro de la empresa; no se consultan portales de identidad ni se amplía esa información.

**D4. Ficha por secciones y discrepancias visibles.**
La ficha tiene secciones por fuente: identidad/registro, información financiera y sanciones/procesos solo si la fuente los ofrece. Cada sección lleva fuente, cobertura, limitaciones, enlace oficial y fecha. Si dos fuentes dan valores distintos para un mismo dato (domicilio, estado, NIT normalizado), se muestran ambos con su fuente y una nota de discrepancia; no se elige uno ni se promedia. Si una fuente falla, devuelve vacío o está apagada en `FUENTES`, su sección dice cuál de los tres ocurrió y las demás se conservan. Si todas fallan, la cabecera lo dice y nombra cada fallo; si todas responden vacío, se dice que no hubo coincidencias en esas fuentes, no que la empresa no exista.

**D5. `ref` sin estado y composición por NIT.**
La `ref` se codifica con la referencia opaca de 2.1 como fuente + NIT normalizado (o identificador nativo estable). Al leer una `ref`, el dominio valida la forma, comprueba que la fuente sea de `empresa` y usa el NIT para componer la ficha con las fuentes activas; no guarda estado de la búsqueda. Si la fuente que originó la `ref` se desactivó, las demás fuentes activas siguen aportando secciones y la respuesta dice que la fuente original está desactivada. Una `ref` de otro dominio o malformada devuelve error con ejemplo, sin peticiones.

**D6. Canario, pruebas y puertas.**
Cada adaptador de portal tiene un canario que verifica que el endpoint existe y devuelve la estructura mínima esperada (campos de identidad, período financiero o registro); si el bundle cambia la ruta, el endpoint responde otra forma o faltan columnas esperadas, lanza `CanarioError` nombrando fuente y campo. Un JSON/HTML válido sin datos de la empresa no es canario. Los escenarios de `test/escenarios.ts` usan una empresa y un NIT estables, validan forma con `test/forma.ts` y un caso de error de argumentos; no comparan cifras que cambian por ejercicio. La puerta por unidad: `npx tsc --noEmit`, `npx oxlint src scripts test`, `npm run check` (catálogo y contexto); los portales vivos se miden en fase con `npm run test:red`.

## Risks / Trade-offs

- [Los endpoints hallados en bundles SPA son internos y pueden cambiar o requerir cabeceras] → Sondeo previo con petición real; rutas en un solo adaptador; canario de esquema; si el portal bloquea, la fuente se omite y se documenta.
- [RUES o SIMEV exigen sesión, captcha o CSRF y no son viables] → No se rodea el bloqueo; se excluye la fuente y el dominio informa su cobertura parcial; se puede sustituir por otra fuente pública de empresa en una unidad posterior.
- [Un NIT puede tener formatos y dígito de verificación variable] → Normalizar puntuación y conservar dígitos; validar longitud y carácter numérico; mostrar el NIT tal como lo publica la fuente; no recalcular el dígito.
- [Fuentes distintas reportan estados financieros o domicilios diferentes] → Secciones separadas por fuente y nota de discrepancia; no se resuelve ni se calcula un valor único.
- [La ficha podría exponer datos personales de representantes] → Solo datos públicos del registro mercantil, con enlace oficial y fuente; sin consultas de identidad ni ampliación de datos.
- [Más fuentes pueden superar el presupuesto o duplicar respuestas] → Una herramienta fija, esquema sin campos por portal, techo de 7 herramientas y 20.000 caracteres en `scripts/contexto.ts`; guías en recursos.

## Migration Plan

Sin migración de datos ni estado persistente. Se publica como versión menor `2.2.0` después de 2.1.1. Se puede revertir al paquete anterior o desactivar el dominio con `DOMINIOS=-empresa` y cada fuente con `FUENTES=-<clave>`. `README.md`, `manifest.json` y `CHANGELOG.md` se actualizan con cada unidad y en el cierre.

## Open Questions

Ninguna que cambie el diseño: la viabilidad concreta de SIIS, SIMEV y RUES se resuelve con el sondeo obligatorio del primer paso de cada unidad; una fuente que no pase queda fuera y documentada, sin alterar el contrato del dominio.

## Anexo: inventario de hallazgos de la fase 0

Este anexo reúne lo que midieron las revisiones del 2026-12-16 y del 2026-12-17:
- Tres revisores sobre la 2.1.1.
- Dos Gemini 4 Hydrogen: uno sobre `src/fuentes` y `src/nucleo`, otro sobre `src/herramientas` y `scripts`.
- Capy, el bot del PR #32.

Cada línea dice dónde está el hallazgo, qué se midió, qué se hace, cuánto ahorra y qué escenario de `test/escenarios.ts` comprueba que la salida no cambia. Las afirmaciones marcadas como verificadas se comprobaron a mano el 2026-12-17; las demás son del revisor y se comprueban al empezar su tarea.

### Comportamiento (no son refactores; cada uno lleva su escenario)

- **A1. Año 2026 fijo** (tarea 0.1, verificado). Dónde:
  - `deporte.ts:16,48,95,99`: `['2026', '2025']`, el canario y la nota.
  - `sic_gaceta.ts:164-165,184`: `01/01/2026` a `31/12/2026`.
  - `auditoria.ts:15`: `CARPETA_CONCEPTOS_2026 = '3809705'`.
  - Por qué importa: desde el 2027-01-01, una consulta sin año pide el año viejo sin avisar.
  - Modelo a seguir: `creg.ts:38`, `superfinanciera.ts:93` y `transporte.ts:45` ya usan `anioBogota()`.
  - Escenarios: `mindeporte-deporte`, los de la Gaceta de la SIC y los de Auditoría.
- **A2. CREG «101-072» frente a «101-72»** (tarea 0.15). El CHANGELOG de la 2.1 dice que las resoluciones CREG conservan los ceros significativos (`101-072`). Sin embargo, `normalizarNumero` devuelve `101-72` tanto en `parsearCita('Resolución CREG 101 072 de 2025')` como en `identidadDeTitulo` (medido el 2026-12-16). Hay que ver qué camino conserva el cero y cuál no, y unificarlos.
  - **Resuelto el 2026-12-24:** el listado y la lectura por tipo y número daban «101-072»; la lectura por `ref` (sola, en lote y al comparar) daba «101-72» porque `leer` no aplicaba `conCeros`. `normalizarNumero` sigue quitando ceros: es la clave de comparación, no lo que se muestra.
- **A3. Sección «decision» del Auto 004/09** (tarea 0.15). `seccion="resuelve"` devuelve 2.913 bloques y 536.723 de los 652.737 caracteres (medido el 2026-12-16). La sección parece tragarse los anexos del auto. Hay que medir dónde acaba el resuelve en el HTML y si hace falta un corte por anexos.
  - **Resuelto el 2026-12-24:** el resuelve acaba en la firma «Secretaria General» (6.887 caracteres) y siguen 535.684 de anexo sin rótulo «ANEXO». Lo mismo en A-005/09, T-025/04, T-760/08, T-388/13, SU-122/22, SU-039/97 y C-543/92 (en las dos últimas, salvamentos sin encabezado en mayúsculas). Queda en la sección `anexos`, solo para la Constitucional.
  - **Sin tocar:** en SU-039/97 y C-543/92 esos salvamentos no se rotulan como `salvamentos`.

### Plantillas de fuentes (`src/fuentes`)

- **F1. SharePoint OData repetido** (0.2). `jep.ts:13-107`, `minsalud.ts:13-122` y `procuraduria.ts:13-126` repiten:
  - `TOPE_ODATA = 300` y el tipo `SpRespuesta`.
  - La petición con `odata=verbose`, las dos guardas `CanarioError`, `porAnio`/`porTexto` y la nota sin año.
  - Solución: `adaptadorSharePoint(cfg)`. Ahorra unas 115 líneas.
  - Riesgo: MinSalud filtra el tipo en local y Procuraduría exige `$filter`.
  - Escenarios de JEP, MinSalud y Procuraduría.
- **F2. Esqueleto de `deListado` reescrito a mano** (0.3). En `mintrabajo.ts:57-88`, `dimar.ts:31-80` y `transporte.ts:44-65`, y además en el posproceso de `minciencias.ts:106-123`.
  - Solución: `listado.ts` admite POST y cabeceras, una guarda de estado HTTP (302 y 404) y cuenta las filas omitidas.
  - Ahorra 70-90 líneas.
  - Riesgo: DIMAR conserva el orden del portal.
- **F3. Extracción de enlaces PDF en 9 bloques** (0.4). Dónde: `ambiente.ts:115-149`, `fiscal.ts:13-67` y `fiscal.ts:107-139`, `penitenciario.ts:32-85`, `deporte.ts:30-81`, `electoral.ts:28-56`, `cooperativo.ts:29-58`, `disciplinario.ts:12-59` y `dimar.ts:13-75`.
  - Todos hacen lo mismo: un `Set` para deduplicar, `new URL`, `identidadDeTitulo` y una expresión propia de respaldo.
  - Las expresiones propias son `RE_MADS`, `RE_ACT_FISCAL`, `RE_DOC_MD`, `RE_CNDJ`, `RE_RES_DIMAR` y `numMatch`. Existen porque `RE_TITULO` no admite `No.`/`N°`.
  - Solución: `enlacesDePagina(p, { selector, base, canario, extraerTexto })`. Ahorra 120-150 líneas.
- **F4. Selector de tipo copiado en 7 adaptadores sectoriales** (0.5). Solución: `pedidosPorTipo` con `tipoCompatible`.
- **F5. `lecturaPdf` reescrito** (0.6). Pasa en `mincit.ts:31-40`, `gestor.ts:98-102` (`leerAnexo`), `actos.ts:73-78` y `minenergia.ts:241-243`. CNDJ, CNE, ICBF e INPEC ya delegan en `lecturaPdf`. Ahorra 20-25 líneas.
- **F6. Redirecciones seguidas a mano** (0.6). Pasa en `superfinanciera.ts:16-27`, `mincit.ts:12-27` y `sic_gaceta.ts:15-60`; además, `urlDelPortal` duplica `exigirOrigen`.
  - Solución: `pedirSiguiendo(origen, url, { listo?, cabeceras? })`. Ahorra 25-30 líneas.
  - Riesgo: las cookies de la Gaceta de la SIC y el corte por PDF de MinCIT.
- **F7. SUIN `ficha.ts`** (0.7). Duplica `identidad.ts` y se traga `CanarioError`.

### Núcleo (`src/nucleo`): un hecho, un sitio

Todo esto es la tarea 0.7.
- **N1. Fechas.**
  - «¿Existe esta fecha?» se copia en `fecha_portal.ts` y `vacancia.ts`; ya existe `esFechaIso`.
  - La conversión DMY → ISO está en 5 sitios: `aerocivil.ts:55`, `vivienda.ts:42`, `mintransporte-catalogo.ts:43-53` y otros.
  - «15 de enero de 2026» → ISO está en 4 sitios: `mincit-filas.ts:14-51`, `sic_gaceta.ts:88-93`, `comercio.ts:27-32` y `cita_oficial.ts:32-38`.
  - Jurisprudencia, contratación y el Diario repiten la validación desde/hasta y el rango invertido.
  - Solución: `rangoDeFechas`, `fechaDmyAIso` y `fechaTextoAIso` en `fecha.ts`. Ahorra 60-70 líneas.
  - Riesgo: los mensajes de error se comparan byte a byte (`error-contratacion-fecha-inexistente`, `error-jurisprudencia-fecha-inexistente`).
- **N2. Año.** La validación del año se repite en unos 7 sitios; se reutiliza `exigirAnio`.
- **N3. Recortar con «…».** Hay 7 copias: `norma/vista.ts:45`, `listado.ts:19`, `tema_anla.ts:18`, `constitucional.ts:172`, `citada_por.ts:75,111`, `contratacion/vista.ts:28-30` (corta por palabra) y `scripts/sonda-normogramas.ts:25`.
  - Solución: `recortar` y `recortarPalabra` en `parse/texto.ts`, sin booleano.
- **N4. Guardas JSON.** `detalle_ocds.ts:24-28`, `sic/lectura.ts:3-20` y `minciencias.ts:25-29` las repiten. Van a `parse/json.ts`. Ahorra 20-25 líneas.
- **N5. Lexer del PDF.** `esBlanco` está en 5 ficheros de `src/nucleo/pdf` (verificado); además `esRegular` y la comprobación de hexadecimal están duplicadas.
- **N6. Utilidades locales.**
  - `jerarquia.ts:24-29` normaliza con NFD en vez de `paraComparar`.
  - `escapar` está en `codigos.ts:121` y `documento.ts:129`.
  - Hay 4 emisores de `process.stderr.write(JSON.stringify(...))`: `autoridades.ts:43` (sin `ts`), `disco.ts:16`, `veredictos.ts:13` y `gestor/busqueda.ts:185`. Solución: `registrarEvento`.
- **N7. `cheerio.load` directo en lugar de `cargar`** (verificado). Pasa en `upme.ts:27`, `consejoestado/listado.ts:10` y `parse/gestor.ts:185`, que se saltan el saneado y la NFC.
- **N8. Lexer del PDF y caché.** `pdfEsEscaneo` copia hasta 64 MB a texto `latin1`. Va con las optimizaciones, en O4.

### Herramientas (`src/herramientas`)

- **H1. Lotes duplicados entre `norma` y `jurisprudencia`** (0.8).
  - `ELEMENTO_PUBLICADO` se reescribe campo a campo: 9 en `norma/esquema.ts:121-131` y 11 en `jurisprudencia/esquema.ts:148-160`.
  - `FUERA_DEL_LOTE` (12 y 19 claves), `DE_BUSQUEDA` (7), `CAMPOS_DE_LECTURA` y `pedidosDeLectura` están escritos a mano.
  - La lista ya se desvía del esquema: `comparar` falta en `FUERA_DEL_LOTE`.
  - Solución: derivar de `Object.keys(schema.shape)` y `elementoPublicadoDe(shape, excepciones)` en `lote.ts`. Ahorra unas 50 líneas.
  - Escenarios: `error-lote-con-palabras`, `error-lote-providencias-con-palabras`, `lote-limite-por-elemento`, `lote-elemento-invalido` y `lote-providencia-sin-corte`.
- **H2. «palabras/tema con identificación»** (0.9). El rechazo está en 5 sitios, con 9 listas literales de `sobrantes`: `norma/combinacion.ts:186-191`, `constitucional.ts:112-166`, `suprema.ts:17-101`, `consejo.ts:22-74`, `sic.ts:52-181` y `citada_por.ts:27-35`.
  - Solución: un descriptor por modo y una guarda común. Ahorra unas 70 líneas.
  - Escenarios: `error-palabras-con-numero`, `error-palabras-con-ref`, `error-tema-con-numero`, `error-palabras-con-identificacion` y `error-citada-por-fuera`.
- **H3. Avisos «Se ignoró…»** (0.9). Se arman a mano en 8 sitios. `sic_listado.ts:83-85` nombra `limite_caracteres` aunque solo se pasara `seccion`.
  - Solución: `avisoIgnorados(campos, motivo)` junto a `avisoExactoSinBuscar`. Ahorra unas 25 líneas.
- **H4. Prefijo de `p.avisos`** (0.9). Está repetido en `listado.ts:45`, `constitucional.ts:217`, `suprema.ts:143`, `consejo.ts:240` y `jurisprudencia/lectura.ts:35`.
- **H5. `limite` y `pagina`** (0.9). `limiteDeResultados` solo se usa en el Diario; `norma/esquema.ts:103-109`, `jurisprudencia/comun.ts:170-185` y `contratacion/pedido.ts:31-36` lo reescriben.
  - Solución: `enteroEnRango`.
- **H6. Paginación de bloques** (0.9).
  - `paginaPerezosa` (`norma/vista.ts:135-152`) reimplementa `paginar` de `documento.ts:115-125`.
  - El mensaje de «desde fuera de rango», «Trozo siguiente» y «0 coincidencias» está en las dos herramientas.
  - Ahorra unas 45 líneas.
- **H7. `src/index.ts`** (0.10, verificado). Las líneas 51-97 parchean `server.registerTool` con cuatro `as never`, y las herramientas se enumeran dos veces (registro y `GUIAS`). Ahorra unas 30 líneas.
- **H8. Anidamiento y errores genéricos** (0.10 y 0.12).
  - En `jurisprudencia/index.ts:25-51` hay un `switch` dentro de otro.
  - Lanzan `new Error` sin tipo `cargada.ts:182`, `lectura.ts:20`, `contratacion/index.ts:33` y `senado.ts:28`.
  - Tienen tres niveles de anidamiento `sic.ts:199-223`, `jurisprudencia/vista.ts:44-64` y `vacancia.ts:142-176`.
- **H9. `constitucional.ts` en 299 líneas** (0.12, verificado). Se parte en `pedido.ts` y `lista.ts`.

### Optimizaciones (tarea 0.11, cada una con medida antes y después)

- **O1. Providencias.** `deCorte`, `deSuprema` y `deConsejo` no precalculan `tramos`. Por eso `vista` repite `mapaDeSecciones` (5 regex globales sobre hasta unos 400.000 caracteres) y `bloquesDe` (compactar y partir todos los párrafos) en cada página.
  - Solución: memoizar en `cargada.ts` por modo de `notas`.
  - Escenarios: `c-337-11-decision`, `t-719-2003-consideraciones`, `t-099-24-buscar` y `constitucional-seccion-resuelve`.
- **O2. `buscar` en `norma`.** `norma/vista.ts:31,192-203` compacta todos los bloques antes de `buscarBloques`. Hay que compactar solo la página y retrasar `lineaVer`.
  - Escenarios: `creg-174-buscar-en-texto` y `constitucion-buscar-elegir`.
- **O3. HTML cargado más de una vez.**
  - Diario: `busqueda.ts:47,52` llama a `viewStateDe` aunque no se pagine.
  - SUIN: `documento.ts:41,77`.
  - Senado: `index.ts:68,97,155,170-180`, con 2-3 DOM por código de varios MB.
- **O4. `pdfEsEscaneo` sobre bytes.** Medida sintética del revisor: 60,9 ms frente a 23,0 ms sobre 15 MB.
- **O5. Expresiones regulares que se compilan en cada llamada.**
  - Senado: `OPCION`, `ANCLA` y `ANCLA_ARTICULO`.
  - Consejo: `HypRadicado`, en `busqueda.ts:42,118` y `listado.ts:13`.
  - `mapaDeSecciones`.
  - Ojo con `lastIndex` en las que llevan la marca `g`.
- **O6. Cálculos repetidos por elemento.**
  - `identidadDeTitulo` se llama hasta 3 veces en `tema_anla.ts` y 2 en `tematica.ts`.
  - `numeralesQueFaltan` se llama 2 veces en `completar.ts:20-27`, y `menciona` 2 veces en `constitucional.ts:286-295`.
  - `leerItemVictimas` se llama 3 veces en `victimas.ts`, y `parsearCita` 3 veces en `verificacion.ts`.
  - `actoDeEureka` se llama 2 veces en ANLA.
  - `quitarStopwords` se llama 2 veces en `gestor/busqueda.ts:121,130`.
- **O7. `conAlternativas`** hace peticiones extra cuando el filtro de tipo deja la lista vacía.

### Límites de AGENTS.md (tarea 0.12)

- **L1. Funciones de más de 50 líneas.**
  - `crearPedir` (127) y `pedirUna` (88).
  - `consejoestado/busqueda.ts` `buscar` (92), `crearDisco` (78), Diario `buscar` (77), Suprema `buscar` (75), `crearDisyuntor` (69), `crearRitmo` (66), ANLA `listar` (66), `pedirUnaVez` (61), SUIN `documentoDe` (61), DIAN `buscar` (60), Consejo `parsear` (53), `buscarTabla` (53) y `parsearCita` (51).
- **L2. Más de 3 parámetros.** Son 37 funciones; pasan a un objeto de opciones.
- **L3. Booleanos de comportamiento.** Están en `consejoestado/busqueda.ts:12`, `ancp.ts:21`, `auditoria.ts:17,36`, `compacta.ts:9`, `lexico.ts:142,156,171`, `xref.ts:159` y `estandar.ts:107`. Pasan a uniones o a funciones separadas.
- **L4. Otros.**
  - 106 `!`.
  - 4 `catch` vacíos.
  - Comentarios de varias líneas, que deben ser de una línea.

### Scripts (tarea 0.13)

- **S1. `construir.ts`.** Las líneas 57-95 reimplementan el cliente MCP de `test/cliente.ts`, y las líneas 17 y 109 usan `console.log` (verificado).
- **S2. Escaneo de `.ts` repetido.** `arquitectura.ts`, `duplicados.ts`, `exportaciones-muertas.ts` e `inalcanzables.ts` repiten el recorrido de ficheros. Solución: `ficherosTs()`.
- **S3. Sondas duplicadas.** `sonda-normogramas.ts` y `completitud.ts` comparten la guarda `--red`, la caché apagada y los mismos 4 casos.

### Fuera de la fase 0

- **Capy en el PR #32.** Corregido en la rama `fix/hallazgos-capy-pr32`, que saldrá como 2.1.2: parágrafos `"2-3"`, el id ilegible de SECOP y el año de ANLA.
  - Capy anuncia un cuarto hallazgo, visible solo en capy.ai. Se revisa allí antes de cerrar la fase.
- **npm.** La etiqueta `next` sigue apuntando a 2.1.0. Al publicar se mueve o se borra, para que `@next` no instale una versión anterior a `latest`.
