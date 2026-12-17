## Why

Estadísticas, territorio y datos abiertos son el último dominio del plan de transformación: hoy no hay forma de consultar datasets de DANE, IGAC, UPRA, IDEAM, DNP o SUIT a través del MCP, pero `datos.gov.co` ya expone el catálogo Socrata y recursos JSON que respondieron HTTP 200 el 2026-12-15. La plataforma de 2.1 permite abrir `datos` como una sola herramienta de consulta de datasets, acotada al host público, sin un esquema distinto por dataset y sin convertir un vacío en un hecho estadístico.

## What Changes

- **Herramienta `datos`.** Un solo tool con dos modos: búsqueda de datasets por `palabras` o `tema` y `fuente` opcional, con listado y `ref`; y consulta de un dataset con `ref` más filtros comunes opcionales `desde`, `hasta`, `territorio`, `limite` (1 a 10) y `pagina`. La primera línea declara modo y fuentes; una combinación fuera de modo se rechaza.
- **Fuente abierta verificada.** Se registra `datos.gov.co` como fuente pública del dominio usando la API de catálogo y recursos Socrata, con host permitido, parámetros escapados y sin consultas libres. Los candidatos directos DANE, IGAC, UPRA, IDEAM, DNP y SUIT se añaden una vez cada uno solo si un sondeo real 200 sin credenciales, captcha ni sesión demuestra un endpoint público; SUIT falló el sondeo del 2026-12-15 (`fetch failed`) y queda fuera hasta que una nueva prueba pase.
- **Datos como se publican.** La ficha del dataset incluye fuente/proveedor, cobertura, período, territorio, unidades, fecha de actualización si existe, limitaciones y enlace oficial. La consulta devuelve filas o valores con sus columnas, unidades y período, avisa cuántos se muestran y cómo paginar, y no imputa valores, no calcula totales ni estimaciones y no infiere territorio.
- **Contrato y controles.** Respuesta por defecto de 8.000 caracteres o menos con recorte explicado; vacío, fallo y desactivación por fuente distinguidos; `guia://datos` en recursos; `DOMINIOS=-datos` y `FUENTES=-<clave>` apagan el dominio o la fuente; presupuesto de 2.1 con siete herramientas como máximo.

## Capabilities

### New Capabilities

- `datos/consulta-datos-abiertos`: herramienta `datos`, búsqueda de datasets, consulta por `ref`, filtros comunes, fuente Socrata pública verificada, conservación de unidades/territorio y límites de interpretación estadística.

### Modified Capabilities

Ninguna.

## Impact

- **Código:** `src/fuentes/datos/` (catálogo y adaptador de `datos.gov.co`; candidatos directos si pasan el sondeo), `src/herramientas/datos/`, `src/index.ts`, `src/servidor/instrucciones.ts`, `src/servidor/recursos.ts` y catálogo de fuentes.
- **Puertas y pruebas:** `scripts/contexto.ts` con el techo de 7 herramientas, `scripts/catalogo.ts`, `test/escenarios.ts` y `test/esperado/` por forma para búsqueda y consulta, más canario de la API Socrata.
- **Documentación y API:** `README.md`, `manifest.json` y `CHANGELOG.md` para 2.4.0, con la fuente registrada, candidatos descartados y ejemplos de uso.
- **Fuera de alcance:** SQL o SoQL libre, cálculo de indicadores, interpolación geográfica, predicciones, datos personales o sensibles, datasets privados o con credenciales, y fuentes locales o con captcha.
