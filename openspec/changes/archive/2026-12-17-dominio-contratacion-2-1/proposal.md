## Why

La 2.1 ya recortó la superficie pública y añadió fuentes dentro de `norma`, pero el servidor sigue sin una capa común para abrir dominios nuevos sin crear una herramienta por portal ni hacer crecer los esquemas con cada fuente. El primer dominio que necesita esa capa es contratación estatal: hoy `norma` cubre la normativa de ANCP-CCE, pero no los contratos publicados en SECOP. La API pública de Socrata de `datos.gov.co` respondió HTTP 200 JSON el 2026-12-15 para los recursos `jbjy-vk9h` y `432e-zwh4`. La 2.1 construye la plataforma de dominios y la usa para entregar la primera herramienta nueva, `contratacion`; `empresa`, `persona` y `datos` quedan para 2.2, 2.3 y 2.4.

## What Changes

- **Fachadas por dominio y catálogo de fuentes.** Los dominios nuevos exponen una herramienta cada uno con modos inferidos (listar y leer ficha con `ref`). Una fuente nueva solo añade su adaptador y su entrada en el catálogo, con `clave`, `nombre`, `dominio`, `acceso`, `portal`, `cobertura`, `limitaciones` y `capacidades`. Solo se admiten fuentes con `acceso: "publico"`; `catalogo://fuentes` se deriva del catálogo único.
- **Controles y referencias comunes.** `DOMINIOS` y `FUENTES` comparten sintaxis positiva/negada; un dominio sin fuentes activas o desactivado se omite de `tools/list` y las instrucciones lo declaran. Los identificadores tienen normalización en la frontera y los listados devuelven una `ref` opaca y recuperable sin estado persistente.
- **Presupuesto y contrato de superficie.** `tools/list` sube a un techo de 20.000 caracteres JSON con un máximo de 7 herramientas; se conservan 600 caracteres por descripción y 2.000 en `instructions`. Las guías extensas viven en recursos MCP (`guia://<dominio>`); las respuestas de dominio siguen un contrato de modo y fuentes, listado corto con `ref`, tope de 8.000 caracteres, distinción vacío/fallo/desactivación y canario ante cambios de portal.
- **Herramienta `contratacion`.** Un tool con búsqueda por `palabras`, `entidad`, `contratista`, rango `desde`/`hasta`, `fuente`, `limite` y `pagina`, y ficha por `ref`; los argumentos fuera de modo se rechazan. La fuente pública `secop` consulta los recursos Socrata verificados de SECOP II, elige una vista canónica y deduplica si hay solapamiento, con consulta acotada a columnas y host permitidos.
- **Límites de SECOP.** Cada respuesta atribuye los datos a SECOP/ANCP-CCE, incluye cobertura, limitaciones, enlace oficial y fecha, distingue vacío de fallo y desactivación, y no se presenta como certificado ni como estado procesal o de ejecución.
- **Salida compacta que ahorra tokens.** Las lecturas de `norma` y `jurisprudencia` separan párrafos con un solo salto de línea, unen saltos duros de la relatoría, agrupan las notas `(Ver …)` en una línea `Ver:` con el formato `Leyes 1436, 1438, 1448 y 1474 de 2011` y `Sentencias C-221/92, C-478/92, C-1187/00`, eliminan la lista duplicada `Este texto menciona:` y omiten por defecto la cabecera extensa (con `cabecera: true` bajo pedido y una línea compacta de procedencia). `notas` admite `resumen`, `completas` y `ninguna`. Las advertencias fijas, el alcance de fuentes y el cierre del Diario Oficial aparecen una sola vez y en formato compacto; `limite_caracteres` se respeta frente a notas y artículos que lo exceden.
- **Lectura y búsqueda corregidas.** Se conserva el numeral 1 del artículo 40 del Gestor; se marcan con «OJO» las notas donde una norma inferior modifica una superior; se encuentran los actos legislativos; se detectan las secciones de relatorías antiguas (T-719/2003) y los antecedentes del Consejo de Estado; se avisa cuando hay tablas, imágenes o fórmulas no reproducidas; se corrigen el nivel de los decretos ley, la cita de la Constitución, los ceros de las resoluciones CREG y la comparación sin notas; las búsquedas dejan de reducirse a una palabra o a subcadenas, y SUIN usa un plazo de conexión compatible con su petición y un reintento antes de bloquear la sesión.
- **Rutas siguientes.** 2.2 añade `empresa`; 2.3 `persona` con alcance público restringido; 2.4 `datos` con `datos.gov.co` como fuente verificada. Cada una tiene su propio cambio OpenSpec.

## Capabilities

### New Capabilities

- `arquitectura/dominios`: fachadas por dominio, catálogo único de fuentes con descriptor público, controles `DOMINIOS`/`FUENTES` y referencias opacas.
- `herramientas/contrato-dominios`: presupuesto de la superficie pública, guías en recursos MCP, contrato de respuesta de dominio y distinción de vacío, fallo y desactivación.
- `contratacion/consulta-contratos`: herramienta `contratacion`, búsqueda y ficha por `ref`, fuente SECOP pública y límites de lo que se puede afirmar sobre un contrato.
- `herramientas/salida-compacta`: párrafos compactos, notas `Ver:` agrupadas, control de notas, sin menciones duplicadas, cabecera compacta y opcional, avisos únicos, cierre compacto del Diario Oficial y presupuesto de caracteres respetado.
- `herramientas/lectura-corregida`: integridad del articulado con incisos intercalados, aviso de jerarquía incompatible, actos legislativos, secciones antiguas, tablas y fórmulas omitidas, nivel de decretos ley, cita constitucional, ceros CREG, comparación sin notas y coherencia de advertencias.
- `busqueda/relevancia`: `palabras` en Gestor y Corte Constitucional con todos los términos significativos y `buscar` con palabras vacías ignoradas, palabras completas y frase exacta.
- `vigencia/conexion-suin`: plazo de conexión compatible con la petición, reintento acotado antes de abrir la pausa larga y vigencia que no se inventa.

### Modified Capabilities

Ninguna.

## Impact

- **Código:** `src/nucleo/dominios/` (tipos, validación y referencias), `src/nucleo/respuesta/dominio.ts`, `src/nucleo/respuesta/alcance.ts`, `src/nucleo/respuesta/compacta.ts` (formato compacto y `Ver:`), `src/fuentes/contratacion/` y `src/fuentes/` (catálogo y descriptores), `src/herramientas/contratacion/`, `src/herramientas/norma/` y `src/herramientas/jurisprudencia/` (formato y correcciones), `src/herramientas/buscar_diario_oficial/`, `src/nucleo/parse/` (secciones, búsqueda y artículos), `src/nucleo/norma/` (jerarquía y comparación), `src/nucleo/http/transporte.ts` y `src/nucleo/http/disyuntor.ts`, `src/index.ts`, `src/servidor/instrucciones.ts` y `src/servidor/recursos.ts`.
- **Puertas y pruebas:** `scripts/contexto.ts` actualizado a 20.000 caracteres y máximo 7 herramientas, `scripts/catalogo.ts` nuevo en `npm run check`, `scripts/arquitectura.ts`, `test/escenarios.ts` y `test/esperado/` nuevos para SECOP y para los cambios de salida y correcciones, más canario de SECOP.
- **Documentación y API:** `README.md`, `manifest.json` y `CHANGELOG.md` para 2.1.1. Nueva herramienta `contratacion`; `norma` y `jurisprudencia` añaden `notas`, `cabecera` y `exacto` (donde aplica) y cambian su salida por defecto a formato compacto; `buscar_diario_oficial` compacta su cierre.
- **Fuera de alcance:** implementar `empresa`, `persona` o `datos` (2.2–2.4), estado procesal o ejecución contractual, contratos privados, fuentes con credenciales/captcha/locales, y cambios al ritmo HTTP/TLS o a la regla de vigencia.
