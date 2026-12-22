## Why

Un emprendedor, abogado o ciudadano necesita una ficha empresarial que reúna registro, información financiera y sanciones públicas por NIT o razón social, pero el MCP hoy solo cubre normativa y los datos de empresa están repartidos entre portales distintos. SIIS de Supersociedades, SIMEV de Superfinanciera y RUES respondieron HTTP 200 HTML el 2026-12-15; sus endpoints públicos deben sondearse antes de codificar. La plataforma de dominios de 2.1 permite abrir `empresa` como una fachada única sobre esas fuentes sin crear una herramienta por portal.

## What Changes

- **Fase 0: refactores y optimizaciones antes de abrir `empresa`.** Las revisiones del 2026-12-16 y 2026-12-17 (tres revisores en la 2.1.1 y dos de Gemini 4 Hydrogen) midieron conocimiento duplicado, funciones fuera de los límites de AGENTS.md y trabajo repetido por petición. Se limpian antes de añadir una quinta herramienta, porque los agentes copian lo que encuentran: cada refactor va en su propio commit sin cambiar expectativas de `test/esperado/`, y cada optimización con su medida antes y después.
- **El año lo elige quien consulta, no el código.** MinDeporte, la Gaceta de la SIC y los conceptos de la Auditoría consultaban 2026 cuando no se pedía año; la CREG, la Superfinanciera y la Supertransporte, el año en curso. Ahora piden `anio` y, donde el portal lo publica, dicen qué años hay.
- **Herramienta `empresa`.** Un solo tool con modos inferidos: búsqueda por `nombre` que devuelve listado con `ref`; ficha por `nit` o `ref` que compone secciones de las fuentes activas del dominio; `fuente` opcional, `limite` y `pagina` solo en búsqueda. Un selector exclusivo o un parámetro fuera de modo se rechaza con explicación.
- **Fuentes públicas del dominio `empresa`.** Se registran una por unidad en el catálogo de 2.1: SIIS (información financiera y jurídica pública de Supersociedades), SIMEV (información pública de emisores de Superfinanciera) y RUES (registro mercantil público) solo si cada una supera el sondeo real de acceso público sin credenciales, captcha ni sesión. Si un portal falla el sondeo, no se registra y se documenta; no se implementa un rodeo.
- **Ficha por fuente, sin fusiones silenciosas.** Cada sección de la ficha nombra su fuente, cobertura, limitaciones, enlace oficial y fecha. Si dos fuentes difieren en un dato se muestran ambas; si una falla o está desactivada se dice, sin presentar vacío; no se calculan indicadores de solvencia ni riesgo.
- **Contrato y controles.** La respuesta sigue el contrato de 2.1 (cabecera de modo, listado corto con `ref`, tope de 8.000 caracteres, vacío/fallo/desactivación explícitos); `guia://empresa` en recursos; `DOMINIOS=-empresa` y `FUENTES=-<clave>` apagan el dominio o la fuente; presupuesto de 2.1 con cinco herramientas.

## Capabilities

### New Capabilities

- `empresa/ficha-empresarial`: herramienta `empresa`, búsqueda por nombre, ficha por NIT o `ref`, composición por fuentes, fuentes públicas verificadas y límites de lo que se puede afirmar sobre una empresa.

### Modified Capabilities

- `sectorial/anio-en-curso`: las fuentes que sin `anio` consultan «el año actual» usan el año en curso de Bogotá, no una constante.

## Impact

- **Código de la fase 0:** `src/herramientas/{norma,jurisprudencia,contratacion,buscar_diario_oficial}/`, `src/herramientas/lote.ts`, `src/index.ts`, `src/fuentes/sectorial/` (listado, SharePoint, enlaces PDF, redirecciones), `src/nucleo/{fecha.ts,parse/,pdf/,respuesta/}` y `scripts/`. Sin cambio de API pública.
- **Código:** `src/fuentes/empresa/` (catálogo y adaptadores SIIS, SIMEV, RUES cuando pasen el sondeo), `src/herramientas/empresa/`, `src/index.ts`, `src/servidor/instrucciones.ts`, `src/servidor/recursos.ts` y catálogo de fuentes.
- **Puertas y pruebas:** `scripts/contexto.ts` (5 herramientas), `scripts/catalogo.ts`, `test/escenarios.ts` y `test/esperado/` con forma esperada por fuente, más canarios de cada API.
- **Documentación y API:** `README.md`, `manifest.json` y `CHANGELOG.md` para 2.2.0. Herramienta nueva `empresa`; las tres existentes y `contratacion` no cambian.
- **Fuera de alcance:** datos de personas naturales fuera de lo que el portal publique como representante legal o administrador, consultas de solvencia o riesgo, registros con credenciales, captcha o datos sensibles, y fuentes locales o privadas.
