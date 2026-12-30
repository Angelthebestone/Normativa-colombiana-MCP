# Diseño: versión 2.3

## Context

Motivación en `proposal.md`. Medidas del 2026-12-29:

- 264 ficheros en `src/`, 21.113 líneas, ninguno por encima de 300; 23 carpetas tienen varios ficheros que suman 500 líneas o menos.
- `scripts/duplicados.ts`: 3 pares con umbral 0,8 y 8 con 0,65, entre 1.055 funciones; 380 líneas en bloques repetidos de 60 tokens, muchas de ellas tablas de datos.
- `esbuild` empaqueta todo en `server/servidor.js` (910 KB, minificado).
- `tools/list` mide 19.312 de 20.000 caracteres e `instructions` 1.872 de 2.000.
- Todas las herramientas comparten `readOnlyHint: true`.
- Sondeos de los portales: `.sonda/comercio/` y `.sonda/proyectos/` (locales). Lo que sostiene el diseño está copiado aquí.

## Goals / Non-Goals

**Goals:** que la reorganización no cambie ninguna respuesta; que cada capacidad nueva se pueda publicar o retirar sin tocar las otras.

**Non-Goals:** acelerar el servidor fusionando ficheros (el bundle ya es uno); unificar jurisprudencias en un contrato con parámetros condicionales.

## Decisions

### D1. Fusionar por concepto, no por tamaño
Una carpeta de un solo portal pasa a un fichero si cabe en 500 líneas. Quedan separados `catalogo.ts` y `tipos.ts` de un dominio, porque un portal que importara el catálogo cerraría un ciclo, y las herramientas grandes (`norma`, `jurisprudencia`), que se agrupan por modo. Las funciones siguen en 50 líneas. `scripts/arquitectura.ts` comprobará el límite de 500.
*Alternativa:* fusionar todo hasta 500 líneas. Se descarta: mezclaría portales sin relación y cada cambio tocaría más conceptos.

### D2. Un contrato común solo donde hay repetición
`Portal` (dominios) y `Adaptador` (sectorial) comparten metadatos, `buscar` y `leer`, pero devuelven cosas distintas: registros y normas. Se comparte el descriptor. La envoltura de errores no: la cascada de `norma` se detiene en la primera fuente con resultados y los dominios consultan todas. Se tratan los 8 pares de 0,65 uno a uno; si dos funciones solo se parecen en la forma, se dejan y se anota.

### D3. `descargar` es una herramienta aparte
Entrada: `{documentos: [{ref} | {tipo, numero, anio, institucion}], carpeta?}`.

Une las dos ideas de partida: sin `carpeta` se guarda en la carpeta por defecto (`Descargas/normativa-colombia`, o `CARPETA_DESCARGAS`), y con ella, en la indicada. Con varias normas hay una carpeta y una lista; el nombre lo pone el servidor.

*Alternativa:* un parámetro `descargar` en `norma`. Se descarta por tres razones:
- Un solo parámetro que escribe obliga a declarar toda `norma` como no de solo lectura, y un cliente puede pedir permiso en cada consulta.
- Habría que repetirlo en `jurisprudencia` y en proyectos.
- El agente pagaría el texto en contexto aunque solo quiera el fichero.

Compatible con todas las fuentes: cada dominio aporta una función que convierte su `ref` en `{nombre, contenido}`, con la ficha como texto cuando no hay fichero original. Un mapa exhaustivo por dominio hace que el compilador rechace uno sin descarga, y `scripts/catalogo.ts` comprueba las fuentes. El Diario Oficial no da `ref` hoy: sus ediciones se identificarán por número.

Reglas: ruta absoluta (el servidor no conoce la carpeta del agente), escritura a un temporal y renombrado, tope de tamaño por fichero, y origen validado con `exigirOrigen`. Lo que se lee censurado (cédulas de la SIC) se guarda como texto censurado: el original anularía esa decisión.

### D4. Proyectos como fuentes propias dentro de `norma`
Una unión discriminada: `ley | acto_legislativo` (números por cámara, legislatura, autores, estado) y `decreto | resolucion` (código, entidad, apertura, cierre). La `ref` es `proyecto:<fuente>:<id>`. No pasan por la cascada, así que una consulta normal no puede devolver un proyecto.

| Fuente | Acceso medido | Cuidado |
|---|---|---|
| Cámara | `POST /wp-admin/admin-ajax.php`, `action=get_proyectos_ley_page`; 6.832 proyectos, 100 por página | Su campo `vigencia` es la legislatura |
| Senado | `POST /api/search_pdly.php` y `search_pal.php`; detalle por id | Error y vacío llegan con `success:false`; un `/` en la búsqueda activa el cortafuegos |
| SUCOP | REST de SharePoint, lista `Procesos SUCOP` | `$select` obligatorio; texto y entidad se filtran en local; lista blanca de ficheros |

`datos.gov.co` queda fuera: 302 proyectos de 2026-2027 frente a 526 en la web de la Cámara.

### D5. `comercio_exterior`: ficheros oficiales antes que buscadores
Un portal por mercado con el contrato común `bloques: arancel | impuestos | requisitos | sanciones`, y un estado por bloque: `cubierto`, `parcial` (motivo) o `no_cubierto` (motivo y enlace). Así el tipo obliga a declarar los huecos.

| Mercado | Arancel | Impuestos | Requisitos | Sanciones |
|---|---|---|---|---|
| EE. UU. | HTS en JSON (12,6 MB) y recargo del capítulo 99, sin exenciones | MPF y HMF | Parcial: alertas de la FDA y enlaces | 19 USC 1592 (govinfo) |
| UE | Access2Markets, por Estado | Access2Markets | Access2Markets | CAU art. 42; la cuantía es nacional |
| México | SNICE; preferencia de 2016 con aviso | No cubierto | Banderas de SNICE; SENASICA parcial | No cubierto: solo enlace |
| Brasil | Gecex y NCM; ACE 72 con aviso | IPI; sin ICMS | Tratamiento administrativo | Decreto 6.759 |
| China | Tabla del MOF | No cubierto | Parcial: Decreto GACC 280 | Reglamento de sanciones en chino |

- **Validar el código primero.** Access2Markets devuelve `[]` para un código inexistente y también para uno demasiado corto; se comprueba contra su nomenclatura.
- **Recargo de EE. UU.** El HTS trae `9903.05.32` (+12,5 % para Colombia), pero no qué códigos están exentos. Se muestra aparte, sin sumarlo.
- **Preferencias en códigos viejos.** México usa la LIGIE de 2012 y Brasil, NALADI 96. Se muestran las líneas del mismo código de 6 dígitos con su nomenclatura; no se convierten.
- **China se empaqueta.** El PDF oficial pesa 57 MB y no se puede leer en cada llamada. Un script genera una tabla compacta que viaja con el servidor, con año, enlace y huella del original. Si el año no es el actual, la respuesta lo dice.
- **Importar a Colombia.** Usa el adaptador `arancel` a través del catálogo de `datos`, sin duplicarlo.

*Descartadas:* `hts.usitc.gov/reststop` (respondió una vez y luego agotó el plazo repetidamente), TARIC `dds2`, `flk.npc.gov.cn` y `api/versioner/v1/full` de eCFR (`robots.txt`), CROSS, MOFCOM y TTCE (antibot o captcha), CIFER (respuesta cifrada).

### D6. Ficheros grandes fuera de la memoria
HTS, SNICE, Gecex y TIPI se descargan al primer uso, se reducen a un índice de código a fila y se guarda solo el índice en la caché de disco, atado a la revisión o fecha del fichero. Con `CACHE_DIR=off` se vuelven a bajar en cada sesión y la guía lo dice. Búsqueda por prefijo O(log n) sobre códigos ordenados.

### D7. User-Agent en planalto.gov.br
Corta la conexión si el User-Agent no empieza por `Mozilla`. Se usa `Mozilla/5.0 (compatible; normativa-colombia-mcp/<versión>)`, que sigue diciendo quién consulta, y solo en ese dominio.

### D8. Documentación
`docs/fuentes.md` se genera del catálogo y `npm run check` falla si está atrasado. El README se queda con qué es, instalación rápida y enlaces. `docs/internal/` entra en `.gitignore` y `.mcpbignore`; `docs/`, en `.mcpbignore`. Las fichas internas parten de los sondeos y del código.

## Risks / Trade-offs

- [Una fusión cambia una respuesta] → commits que solo mueven código y comparación de la salida cruda contra la 2.2.0.
- [Tasas de 2026 presentadas como de 2027] → año en cada tasa, y repetir la medición de los cinco mercados en enero antes de publicar.
- [Access2Markets, la Cámara y el Senado no documentan su API] → canario por campo esperado y cada fuente apagable.
- [Más memoria por los ficheros grandes] → medir con `npm run medir` antes y después; si el índice de un mercado no cabe en el presupuesto, ese mercado sale con enlaces.
- [Una descarga escribe donde no debe] → ruta absoluta, nombres saneados, sin sobrescribir y `DOMINIOS=-descargar`.
- [`docs/internal/` no tiene copia] → es lo pedido; se pierde si se borra la carpeta y no llega a otros worktrees.

## Migration Plan

Orden: reorganización, docs, proyectos, `descargar`, `comercio_exterior`; un PR por bloque. Nada existente se quita ni se renombra. Si un mercado no pasa su prueba en vivo, se publica como no cubierto sin retrasar los demás.
