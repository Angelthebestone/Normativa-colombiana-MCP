## Why

Consultar datos públicos de una persona (registro profesional, sanciones públicas, PEP o ejercicio de un cargo público) está hoy fuera del MCP y repartido en varios portales. Es información útil para un abogado o empresario, pero también es el dominio con mayor riesgo de invadir datos personales o de presentar un vacío como «no tiene sanciones». La plataforma de 2.1 permite abrir `persona` como una herramienta única con un alcance restrictivo: solo fuentes públicas, sin credenciales ni datos sensibles, y con atribución por fuente. El sondeo previo del 2026-12-15 encontró que SIRNA respondió 504; las demás candidatas aún deben medirse.

## What Changes

- **Herramienta `persona`.** Un solo tool: búsqueda por `nombre` y/o `registro` con filtros opcionales `profesion` y `fuente`; ficha por `ref`; `limite` (1 a 10) y `pagina` solo en búsqueda. No se acepta documento de identidad como selector. Un filtro inválido o una combinación fuera de modo se rechaza con explicación.
- **Fuentes públicas candidatas con sondeo previo.** Se incorporan una por unidad en el catálogo de 2.1 solo si responden 200 sin credenciales, captcha ni sesión y publican datos personales de carácter público y profesional: registros profesionales (SIRNA, COPNIA, CPAE, CONALPE, CPNAA), sanciones públicas (JCC), PEP y cargos públicos (PEP, SIGEP II) y hojas de vida públicas de investigadores (CvLAC). SIRNA no entra sin una nueva prueba que supere el 504 medido.
- **Alcance restrictivo y exclusión explícita.** Quedan fuera los portales de identidad, antecedentes policiales o fiscales, solvencia, credenciales, datos sensibles y fuentes locales o privadas. Si una fuente bloquea el acceso, se excluye y se documenta; no se implementa un rodeo.
- **Homónimos y ausencia responsable.** Una coincidencia por nombre puede ser homónima: la lista muestra candidatos y la ficha no fusiona personas distintas por nombre. Cada sección atribuye su fuente, cobertura, limitaciones, enlace y fecha; vacío, fallo y desactivación se distinguen y nunca se afirma que una persona no tenga sanciones o antecedentes.
- **Superficie y controles.** `guia://persona` en recursos; `DOMINIOS=-persona` y `FUENTES=-<clave>` apagan el dominio o la fuente; presupuesto de 2.1 con seis herramientas. Sin cambios en las herramientas 2.1–2.2.

## Capabilities

### New Capabilities

- `persona/registros-publicos`: herramienta `persona`, búsqueda pública por nombre o registro, ficha por `ref`, fuentes públicas verificadas, límites de privacidad y tratamiento de homónimos y ausencia.

### Modified Capabilities

Ninguna.

## Impact

- **Código:** `src/fuentes/persona/` (catálogo y adaptadores que pasen el sondeo), `src/herramientas/persona/`, `src/index.ts`, `src/servidor/instrucciones.ts`, `src/servidor/recursos.ts` y catálogo de fuentes.
- **Puertas y pruebas:** `scripts/contexto.ts` (6 herramientas), `scripts/catalogo.ts`, `test/escenarios.ts` y `test/esperado/` con forma esperada por fuente, más canarios de cada portal.
- **Documentación y API:** `README.md`, `manifest.json` y `CHANGELOG.md` para 2.3.0, incluyendo el alcance permitido, las fuentes descartadas y la advertencia de homónimos.
- **Fuera de alcance:** documento de identidad, antecedentes policiales, fiscales o disciplinarios que exijan credenciales o no sean públicos, solvencia, datos sensibles, scraping con captcha o sesión, y fuentes locales o privadas.
