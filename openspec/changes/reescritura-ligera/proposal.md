## Why

El servidor creció a 28 herramientas y 19.085 líneas en `src/`. Quien lo usa paga tres cosas:

- **Lentitud.** `resolver_cita` tarda 9,2 s de mediana con solo 2 peticiones (medido el 2026-12-03). Cada petición abre una conexión TLS nueva (0,5 a 1,9 s de handshake contra funcionpublica.gov.co, medido con curl) y la caché en disco viene apagada, así que cada reinicio del cliente vuelve a descargar todo.
- **Elección de herramienta.** Ocho buscadores distintos (Gestor, SUIN, DIAN, CREG, UPME, ANH, ANLA, sectoriales) obligan al agente a adivinar dónde está una norma. «Resolución CREG 174 de 2021» no la entiende `resolver_cita`: responde sin consultar nada.
- **Lectura.** El texto sale troceado por caracteres: corta artículos a la mitad, empieza por los considerandos y, en la CREG, repite `URL: …` tras cada párrafo.

## What Changes

- **Una cascada de búsqueda** con llamado estructurado `{tipo, numero, anio, institucion}`: primero Gestor Normativo de Función Pública, luego SUIN-Juriscol, por último el normograma de la institución. **BREAKING**: `buscar_en_suin`, `buscar_normativa_tributaria`, `buscar_normativa_anh`, `buscar_normativa_upme`, `buscar_resoluciones_creg`, `listar_normativa_ambiental_anla` y `buscar_normativa_sectorial` se funden en `buscar_normas`.
- **`leer_norma`** sustituye a `resolver_cita` y `obtener_documento` para normas: epígrafe y primeros artículos primero, considerandos solo si se piden, artículos siempre enteros aunque pasen el límite, búsqueda de términos sobre el texto completo en caché, historial de reformas con `seccion="historial"`.
- **`leer_providencia`** sustituye a `obtener_documento` para sentencias (Constitucional, Suprema, Consejo de Estado).
- **Se quitan** los índices empaquetados (SUIN y temático) y las herramientas `buscar_por_tema`, `explicar_relacion_tema`, `listar_catalogos`, `buscar_unificado`, `consultar_por_jerarquia`, `analizar_conflicto`, `cambios_desde`, `comparar_articulos`, `consultar_perfil`, `expediente`, `describir_fuentes`, `consultar_vigencia` e `historial_norma`.
- **Velocidad sin subir el ritmo:** conexiones reutilizadas (keep-alive, una por sitio) y caché en disco activa por defecto.
- **Pruebas:** quedan dos capas. Salidas crudas de las herramientas sobre respuestas grabadas de los portales (deben ser idénticas byte a byte) y canarios contra los portales vivos.

## Capabilities

### New Capabilities
- `normas/cascada`: orden de fuentes, criterio de parada y forma del resultado con su `ref`.
- `normas/lectura`: documento por bloques enteros, considerandos aparte, búsqueda en caché.

### Modified Capabilities
- `http/transporte`: conexiones persistentes y caché en disco por defecto.

## Non-goals

- Subir el ritmo de peticiones (AGENTS.md §0).
- Fusionar las tres jurisprudencias en una herramienta (rechazado antes).
- Estado procesal.
