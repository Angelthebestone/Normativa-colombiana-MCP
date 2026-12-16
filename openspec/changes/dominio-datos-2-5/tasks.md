# Tasks

## 1. Fuente `datos.gov.co`

- [ ] 1.1 Sondear con peticiones reales el catálogo Socrata de `www.datos.gov.co` y un dataset público estable (por ejemplo de población o territorio) con `$limit=1`; registrar HTTP, columnas, tipos, permalink y proveedor con la fecha 2026-12-15 y comprobar que no se requiere credencial ni token.
- [ ] 1.2 Implementar `src/fuentes/datos/datos_gov/` con búsqueda de catálogo, ficha de dataset por id, lectura de esquema/columnas, consulta acotada por `$limit`/`$offset`, canario de catálogo y recurso, y `DescriptorFuente` con dominio `datos`, acceso público, cobertura y limitaciones; registrar `datos_gov` en `src/fuentes/datos/catalogo.ts` y verificar con `npm run typecheck`, `node scripts/catalogo.ts` y una consulta real.
- [ ] 1.3 Definir la tabla fija de columnas reconocibles para fechas y territorio y la traducción de filtros comunes a parámetros Socrata escapados; verificar con una consulta realque `limite` acota la petición y que un filtro no soportado devuelve error con las dimensiones disponibles sin descargar el dataset.

## 2. Candidatos directos con sondeo

- [ ] 2.1 Sondear DANE, IGAC, UPRA, IDEAM y DNP uno por uno con petición real y documentar HTTP, ausencia de credenciales/captcha/sesión y endpoint público de datos; implementar cada uno que pase como fuente separada con descriptor, canario y escenario de forma, y documentar los que no pasen.
- [ ] 2.2 Re-sondear SUIT y comparar con el `fetch failed` del 2026-12-15; si no responde 200 con datos públicos, documentar el descarte y no registrar fuente. Si pasa, implementar su unidad con las mismas verificaciones que las demás.
- [ ] 2.3 Verificar que cada fuente directa registrada conserva la atribución de su proveedor, aparece en `catalogo://fuentes` bajo el dominio `datos` y puede apagarse con su clave en `FUENTES`; verificar con `resources/read` y con el bundle arrancado con la fuente negada.

## 3. Herramienta `datos`

- [ ] 3.1 Crear `src/herramientas/datos/` con contrato v2, parámetros `palabras`, `tema`, `fuente`, `ref`, `desde`, `hasta`, `territorio`, `limite` (1–10) y `pagina`, modos búsqueda/consulta, rechazo de argumentos fuera de modo y `guia://datos`; verificar con llamadas de cliente que las combinaciones inválidas devuelven error explicativo y no consultan el portal.
- [ ] 3.2 Implementar la búsqueda de datasets con `palabras`/`tema`/`fuente`, paginación, proveedor, cobertura, actualización, enlace oficial y `ref`; verificar contra `datos_gov` que un tema sin taxonomía oficial se trata como palabras y lo dice, y que un vacío se distingue de un fallo.
- [ ] 3.3 Implementar la consulta por `ref` con ficha, filas o valores hasta `limite`, filtros `desde`/`hasta`/`territorio` soportados y aviso de más páginas; verificar con un dataset real que las columnas, unidades y período se conservan, que un valor ausente no se rellena y que la respuesta respeta 8.000 caracteres.
- [ ] 3.4 Implementar territorio y fechas sin inferencia: rechazo de nombre ambiguo con petición de código oficial, validación `AAAA-MM-DD` y error al usar una dimensión no publicada; verificar con llamadas de cliente que no se deduce departamento ni se completa un valor faltante.
- [ ] 3.5 Implementar la composición con `src/nucleo/respuesta/dominio.ts`: cabecera de modo/fuentes, atribución de proveedor, advertencia estadística, distinción vacío/fallo/desactivación por fuente y recorte explicado; verificar con una búsqueda vacía y una fuente caída que no se afirma ausencia de datos ni se calculan totales.

## 4. Registro, controles, recursos y documentación

- [ ] 4.1 Registrar `datos` en `src/index.ts`, añadir el dominio a `DOMINIOS`/`FUENTES` e `instructions`, y añadir `guia://datos` y las fuentes al catálogo; verificar con el bundle que `tools/list` tiene siete herramientas como máximo dentro de los 20.000 caracteres y que `DOMINIOS=-datos` o las fuentes apagadas omiten la herramienta y lo declaran.
- [ ] 4.2 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con la herramienta, la fuente `datos_gov`, los candidatos directos que pasaron o se descartaron y los ejemplos de búsqueda y consulta; verificar que `npm run build` sincroniza el manifiesto y `npm run check` queda en verde.

## 5. Pruebas, canario y cierre de 2.5

- [ ] 5.1 Añadir escenarios a `test/escenarios.ts` para búsqueda de catálogo, consulta de un dataset estable, filtro no soportado y error de argumentos; verificar con `npm run test:red` acotado que comparan forma y URLs normalizadas y no valores estadísticos volátiles.
- [ ] 5.2 Verificar el canario de `datos_gov` y de cada fuente directa perturbando temporalmente una columna o el recurso esperado y comprobando que lanza `CanarioError` con la fuente y el campo/dataset; revertir y dejar la puerta verde.
- [ ] 5.3 Ejecutar `npm run check` y la fase de red completa (`npm run test:red`); verificar que los escenarios de 2.1–2.4 conservan su salida, que el techo de siete herramientas se cumple y que no hay peticiones a fuentes descartadas antes de cerrar 2.5.0.

## Workflow follow-up

- Archivar el cambio cuando la puerta y los escenarios vivos de las fuentes registradas estén en verde.
- Publicar 2.5.0 como versión menor; comprobar en el registro que la versión quedó publicada y documentar en `CHANGELOG.md` la cobertura efectiva de `datos`.
