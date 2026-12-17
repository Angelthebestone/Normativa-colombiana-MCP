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
- Cambiar el comportamiento de las herramientas existentes o el ritmo/TLS del transporte. La fase 0 reorganiza su código sin cambiar sus respuestas; la única excepción es el año en curso (`sectorial/anio-en-curso`).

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
