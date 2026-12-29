# Propuesta: versión 2.3

## Why

El servidor responde qué dice la norma colombiana, pero no qué paga o qué exige un producto que entra o sale del país, ni qué proyectos están en trámite, y no deja guardar los documentos que lee. Además, el código está repartido en 264 ficheros, 95 de ellos de menos de 50 líneas, y la documentación pública vive entera en un README de 384 líneas.

## What Changes

- **Ficheros más grandes.** El límite pasa de 300 a 500 líneas y una comprobación lo mide (hoy ninguna lo hace). Se fusionan los ficheros pequeños del mismo concepto y se quita la duplicación, sin cambiar ninguna salida. No se espera más velocidad: el bundle ya es un solo fichero.
- **Documentación.** `docs/` público: instalación, herramientas, llamadas en paralelo, fuentes, descargas y límites. La lista de fuentes se genera del catálogo. `docs/internal/` solo existe en el equipo: ni git ni el `.mcpb` lo llevan.
- **Proyectos en `norma`.** `proyectos: true` busca y lee proyectos de ley y de acto legislativo (Cámara y Senado) y de decreto y resolución (SUCOP), siempre rotulados como proyecto.
- **Herramienta `descargar`.** Guarda hasta 10 documentos por llamada en una carpeta y devuelve rutas, no texto.
- **Herramienta `comercio_exterior`.** Arancel, impuestos, requisitos y régimen sancionatorio de EE. UU., la UE, China, México y Brasil, y el arancel colombiano, que sigue también en `datos`.
- **Presupuesto de contexto.** De 7 a 9 herramientas; `tools/list` de 20.000 a 26.000 caracteres e `instructions` de 2.000 a 2.400.

## Capabilities

### New Capabilities

- `comercio/consulta-comercio-exterior`: consulta por mercado y código arancelario, con cobertura declarada por bloque y sin sumar tasas.
- `normas/proyectos-normativos`: búsqueda y lectura de proyectos, separados de las normas expedidas.

### Modified Capabilities

- `descargas/descarga-ruta`: pasa a varios documentos por llamada con carpeta opcional; se retira la exportación de expedientes, herramienta que ya no existe.
- `herramientas/contrato-dominios`: presupuesto para nueve herramientas.
- `herramientas/definicion-herramientas`: presupuesto coherente con el anterior y escritura a disco solo en `descargar`.
- `arquitectura/dominios`: cómo se apaga una herramienta que no es de un dominio.

## Impact

- **Código:** `src/fuentes/comercio_exterior/`, `src/fuentes/proyectos/`, `src/herramientas/{comercio_exterior,descargar,norma}/`, `src/nucleo/dominios/`, `src/index.ts`, `src/servidor/instrucciones.ts`, y fusiones en casi todas las carpetas de `src/`.
- **Puerta:** `AGENTS.md`, `scripts/arquitectura.ts`, `scripts/contexto.ts` y `test/`, cada uno en su propio commit.
- **Publicación:** `README.md`, `manifest.json`, `CHANGELOG.md`, `.gitignore`, `.mcpbignore`.
- **Sin dependencias nuevas.**
- **Fuera de alcance:** calcular el total a pagar o la multa, ICMS de Brasil, sanciones nacionales de cada Estado de la UE, antidumping, texto vigente de la Ley Aduanera mexicana, portales con captcha y proyectos de otros reguladores.
