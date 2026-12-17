# Design

## Context

Ver `proposal.md - Why`. `persona` es el dominio de mayor riesgo y se implementa sobre la plataforma de 2.1 después de `contratacion` y `empresa`.

Decisiones de alcance que se fijan aquí (la conversación previa las dejó abiertas y esta spec adopta la opción restrictiva):

- **Sí:** registros profesionales públicos, sanciones públicas de contadores, PEP, cargos públicos y hojas de vida públicas de investigadores.
- **No:** documento de identidad, antecedentes policiales, fiscales o disciplinarios que exijan credenciales o que no sean públicos, solvencia, datos sensibles, fuentes locales o privadas.

Estado medido el 2026-12-15 en el transcript previo:

- SIRNA (consulta de abogados) devolvió **504** en el sondeo. No hay una respuesta pública estable medida; no se puede registrar sin una nueva prueba que pase.
- COPNIA, CPAE, CONALPE, CPNAA, sanciones de contadores (JCC), PEP, SIGEP II y CvLAC **no tienen medición registrada todavía**; son candidatas a sondear una por una antes de escribir código.
- La intersección de fuentes previa descartó los portales de identidad/antecedentes con credenciales o datos personales (Registraduría, Registro Civil, Policía/RNMC, Procuraduría, Contraloría, Contaduría, REDAM, SICAAC, RUAF, ADRES, Sisbén/RUI, ReTHUS, DASCD, entre otros) como fuentes no documentales o fuera de alcance. Este dominio no los incorpora.

## Goals / Non-Goals

**Goals:**

- Buscar registros públicos por nombre o número de registro y devolver fichas separadas por fuente, con enlaces oficiales y advertencia de homónimos.
- Garantizar que solo entran fuentes públicas, sin credenciales ni captcha, con una prueba real y un canario por unidad.
- Nunca convertir un vacío o fallo en «no tiene sanciones/antecedentes» ni en un juicio de idoneidad.

**Non-Goals:**

- Verificación de identidad, antecedentes penales/policiales/disciplinarios, solvencia, idoneidad o datos sensibles.
- Fusionar personas por nombre, usar documento de identidad como selector o hacer scraping de portales con sesión/captcha.
- Cambiar las reglas de transporte, ritmo, TLS o las versiones 2.1–2.2.

## Decisions

**D1. Esquema sin documento de identidad y con selectores públicos.**
`persona` expone `nombre`, `registro`, `profesion`, `fuente`, `limite` (1–10), `pagina` (1+) y `ref`:

- `ref` → ficha; exclusivo con filtros de búsqueda; `limite`/`pagina` solo en búsqueda.
- sin `ref` → búsqueda; requiere al menos `nombre` o `registro`; `profesion` y `fuente` opcionales restringen la búsqueda. No existe `documento` en el esquema; si un cliente envía un parámetro desconocido o intenta usar un documento, el error responde que el dominio no consulta identidad y enumera los selectores válidos.
- `registro` es un identificador público de registro profesional (no una cédula); se normaliza como texto alfanumérico y se valida contra el formato de la fuente cuando se elige una fuente concreta. `nombre` se busca como texto literal escapado, sin comodines ni sintaxis libre.

La guía extensa va en `guia://persona`; la descripción publicada no lleva listas de fuentes ni ejemplos largos.

**D2. `ref` sin estado y sin datos sensibles.**
La `ref` usa la referencia opaca de 2.1 con `clave de fuente + identificador público` (registro profesional o id público del cargo/registro). No contiene documento de identidad, nombre completo ni datos sensibles. Al leerla, el dominio valida formato y fuente, recupera la ficha de esa fuente y, si el identificador es público y compartido, puede consultar otras fuentes activas que ofrezcan búsqueda por el mismo registro; si no hay identificador común, no busca por nombre automáticamente para evitar homónimos. Una `ref` malformada o de otro dominio devuelve error con ejemplo sin peticiones.

Los logs de `src/index.ts` ya registran nombre de herramienta, duración, estado y error; el error de una fuente no incluye el nombre ni el documento del cliente. Los errores de validación muestran el formato de `registro` sin repetir el valor personal en el log.

**D3. Catálogo de dominio y una fuente por unidad de sondeo.**
Las fuentes viven en `src/fuentes/persona/<portal>/` y el catálogo en `src/fuentes/persona/catalogo.ts`. Cada candidata sigue el mismo ritual de 2.1/2.2:

1. Petición real al portal con `curl` y con Node; comprobar HTTP 200, ausencia de captcha/credenciales/sesión, nacionalidad y que los datos sean públicos y profesionales.
2. Identificar los campos mínimos y verificar que no haya un formulario que exija documento de identidad o datos sensibles.
3. Registrar la evidencia con fecha y, si pasa, implementar adaptador, canario, escenario de forma y descriptor público.
4. Si falla, se documenta el motivo, no se rodea el bloqueo y se pasa a otra candidata de la misma categoría.

Si ninguna fuente pasa el sondeo, la versión no registra `persona`; el cambio se cierra documentando que el dominio no tiene fuente pública validada. SIRNA no se registra con el 504 medido el 2026-12-15.

**D4. Búsqueda, homónimos y ficha por secciones.**
La búsqueda devuelve candidatos con nombre publicado, registro/profesión, estado si existe, entidad o período, fuente, enlace oficial y `ref`. Si el nombre produce más de un candidato o candidatos de más de una fuente sin registro común, la respuesta antepone una advertencia de homónimos y pide verificar el registro y el enlace oficial; no presenta una identidad única. Cada fuente se muestra en una sección independiente; solo se agrupan datos con un identificador público único común y se declara la clave usada.

La ficha lleva por sección fuente, cobertura, limitaciones, enlace oficial y fecha; si dos fuentes discrepan en un estado, se muestran ambos con su fuente. Si una fuente falla, responde vacío o está desactivada por `FUENTES`, la sección dice cuál de las tres cosas ocurrió; el resto de secciones se conserva. Si todas las fuentes fallan, la respuesta lo dice y nombra cada fallo; si todas responden vacío, dice que no hubo coincidencias en las fuentes consultadas, no que la persona no exista ni que no tenga sanciones.

**D5. Límites de lo que se puede afirmar y campo permitido.**
Cada respuesta incluye la advertencia de que una fuente puede cubrir solo un ámbito, que la ausencia de coincidencias no prueba ausencia de sanciones, procesos o antecedentes, y que el MCP no evalúa idoneidad ni solvencia. El adaptador de cada fuente tiene una lista de campos permitidos y descarta cualquier dato fuera de registro profesional, cargo público, sanción pública, PEP o producción académica pública (por ejemplo teléfono privado, dirección, salud, documento de identidad, datos de menores). El texto se escapa y no se devuelve HTML crudo.

**D6. Canario, pruebas y puertas.**
Cada adaptador lanza `CanarioError` si el portal cambia la estructura o desaparece la ruta esperada; una búsqueda válida sin coincidencias no es canario. Los escenarios de `test/escenarios.ts` usan un registro o nombre público estable, comparan forma con `test/forma.ts`, incluyen un caso de error de argumentos y no comparan datos que el portal actualice. La comprobación acotada es `npx tsc --noEmit`, `npx oxlint src scripts test` y `npm run check` (catálogo y contexto con seis herramientas); los portales vivos se miden en fase con `npm run test:red`.

## Risks / Trade-offs

- [Riesgo legal y de privacidad por datos personales] → Alcance restrictivo, lista de campos permitidos, fuentes públicas sin credenciales y ausencia de documento de identidad; cualquier ampliación sería un cambio de spec posterior.
- [Homónimos presentados como una misma persona] → Advertencia explícita, secciones por fuente y agrupación solo con identificador público común; prueba con dos candidatos de mismo nombre.
- [Un vacío se lee como «no tiene sanciones»] → Texto de ausencia responsable, cobertura y limitaciones por sección y escenarios de vacío/fallo/desactivación.
- [SIRNA u otro portal bloqueado por 504/captcha] → Sondeo previo obligatorio; se excluye y documenta, sin bypass; el dominio puede salir con las fuentes que pasen o no registrarse.
- [El nombre o registro del cliente queda en logs] → Los logs de la herramienta solo guardan metadatos de ejecución y errores de fuente sin el valor personal; la `ref` no contiene documento.

## Migration Plan

Sin migración de datos ni estado persistente. Se publica como versión menor `2.3.0` después de 2.2.0. El rollback es volver al paquete anterior o apagar el dominio con `DOMINIOS=-persona` y cada fuente con `FUENTES=-<clave>`. `README.md`, `manifest.json` y `CHANGELOG.md` documentan alcance, fuentes registradas y descartes con fecha.

## Open Questions

Ninguna que cambie el contrato: la viabilidad de cada candidata se resuelve con el sondeo real obligatorio y una candidata que no pase queda fuera; si ninguna pasa, 2.3 no registra la herramienta y el hecho queda documentado.
