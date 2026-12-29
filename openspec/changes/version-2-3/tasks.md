# Tasks

Cada tarea cierra con `npx tsc --noEmit` y `npx oxlint src scripts test`; cada grupo, con `npm run verificar`.

## 1. Reorganización sin cambio de comportamiento

- [x] 1.1 Subir el límite a 500 en `AGENTS.md` y comprobarlo en `scripts/arquitectura.ts`, en un commit sin código; verificar que un fichero de 501 líneas hace fallar `npm run arquitectura`.
- [x] 1.2 Guardar la salida cruda de la 2.2.0 para los escenarios existentes como referencia; verificar que dos pasadas seguidas de la 2.2.0 dan la misma forma.
- [x] 1.3 Fusionar los portales de `empresa` (`sipi`, `siis`, `estados`, `comercio`), `contratacion` (`secop`, `secop_i`, `paa`, `proponentes`) y `datos` (`arcgis`, `datos_gov`); verificar con `npm run arquitectura` y la comparación contra 1.2.
- [x] 1.4 Fusionar `gestor`, `diario_oficial` y lo que proceda de `normas` y `sectorial`; verificar igual que 1.3.
- [x] 1.5 Fusionar las herramientas pequeñas (`datos`, `empresa`, `persona`, `buscar_diario_oficial`, `contratacion`) y agrupar `norma` y `jurisprudencia` por modo; verificar que `tools/list` es byte a byte el mismo.
- [x] 1.6 Fusionar lo que proceda en `nucleo` (`parse`, `pdf`, `respuesta`, `dominios`, `http`) sin mezclar conceptos; verificar con 1.2 y `scripts/diferencial-pdf.ts`.
- [x] 1.7 Resolver los 8 pares de `scripts/duplicados.ts 0.65` y los bloques repetidos que sean lógica; verificar el antes y el después con el script y anotar los que se dejan.
- [x] 1.8 Compartir descriptor entre `Portal` y `Adaptador` (D2); verificar con la comparación contra 1.2. Resultado: ya se compartía (`deAdaptador` en `normas/catalogo.ts`). La envoltura de errores no se une: la cascada se detiene en la primera fuente con resultados y los dominios las consultan todas.
- [x] 1.9 Medir ficheros, líneas, tamaño del bundle, arranque y RAM antes y después; verificar que no empeoran. Medido el 2026-12-29: 264 → 157 ficheros, bundle 909.765 → 908.919 B, arranque igual dentro del ruido (525 y 606 ms → 522 y 533 ms) y 87 MB de RAM en ambas.

## 2. Documentación

- [x] 2.1 Generar `docs/fuentes.md` desde el catálogo y comprobarlo en `npm run check`; verificar que cambiar un descriptor sin regenerar hace fallar la puerta.
- [x] 2.2 Escribir `docs/` (instalación, herramientas, llamadas en paralelo y lotes, configuración, límites) y reducir el README a resumen y enlaces; verificar que cada comando y ejemplo se ejecuta tal como está escrito y que no hay enlaces rotos.
- [x] 2.3 Añadir `docs/internal/` a `.gitignore` y `docs/` a `.mcpbignore`; verificar con `git check-ignore` y con el listado del `.mcpb`.
- [x] 2.4 Escribir en local una ficha por portal en `docs/internal/` (método, URL, parámetros, sesión, rarezas, fecha de medida); verificar que hay una por cada clave del catálogo.

## 3. Proyectos en `norma`

- [x] 3.1 Definir los tipos de proyecto y la `ref`, y el adaptador de la Cámara; verificar en vivo búsqueda por palabras, `001/2026`, sin resultados y lectura de la ficha.
- [x] 3.2 Adaptador del Senado (ley y acto legislativo) con el vacío separado del error; verificar en vivo ambos casos y que nunca se envía `/`.
- [x] 3.3 Adaptador de SUCOP con lista blanca de borrador y memoria; verificar que un expediente con comentarios no los nombra.
- [x] 3.4 Añadir `proyectos` a `norma`, su guía, su descriptor y sus documentos en `docs/`; verificar con escenarios nuevos y con los antiguos sin cambios.
- [x] 3.5 Corregir el lector de PDF para el radicado 300/26 del Senado (`FlateDecode no descifra el flujo`) o declararlo ilegible con enlace; verificar con ese fichero. Resultado: el flujo no estaba dañado (ventana zlib declarada menor que la usada) y se corrigió `inflar`.

## 4. `descargar`

- [x] 4.1 Subir el presupuesto de `scripts/contexto.ts` a 9 herramientas, 26.000 y 2.400 caracteres en su propio commit; verificar que la décima falla.
- [x] 4.2 Escribir en disco con nombre saneado, temporal y renombrado, reutilización del idéntico y sufijo si difiere; verificar con carpeta relativa, sin permiso, repetida y nombre con `..`.
- [x] 4.3 Herramienta `descargar` por `ref` o identificación, con fallos por elemento, original o texto, censura de la SIC y todas las fuentes del catálogo; verificar sobre el bundle una `ref` por dominio en la misma llamada, una inexistente y que `scripts/catalogo.ts` rechaza una fuente sin descarga.
- [x] 4.4 Anotaciones, `DOMINIOS=-descargar`, `CARPETA_DESCARGAS`, guía, `docs/` y campo en `manifest.json`; verificar `tools/list` con y sin la herramienta y la extensión instalada en un directorio limpio.

## 5. `comercio_exterior`

- [x] 5.1 Tipos por bloque y estado, dominio nuevo, esquema y guía, con `importar` sobre el arancel de la DIAN; verificar que coincide con `datos` para `0901119000`.
- [x] 5.2 Confirmar en `norma` cuál es el régimen sancionatorio aduanero colombiano que rige y enlazarlo al importar; verificar leyendo la norma y sus marcas de vigencia.
- [x] 5.3 UE con Access2Markets y CAU art. 42; verificar en vivo `060311` a DE, `2709009000` a ES y un código inexistente.
- [x] 5.4 EE. UU. con índice del HTS por revisión, recargo del capítulo 99, MPF, HMF y 19 USC 1592; verificar en vivo café, rosas y petróleo, y medir la RAM.
- [x] 5.5 Brasil con NCM, Gecex, TIPI, tratamiento administrativo, ACE 72 y Decreto 6.759; verificar en vivo los tres códigos y la parada diaria del portal como fallo.
- [x] 5.6 México con SNICE (lector `.xlsb` propio), preferencia de 2016 y SENASICA; verificar en vivo los tres códigos y que las sanciones salen como no cubiertas.
- [x] 5.7 China con el script que genera la tabla del MOF, y los textos de GACC y del Ministerio de Justicia; verificar 30 códigos al azar contra el PDF y el peso añadido al `.mcpb`.
- [x] 5.8 Escenarios de los cinco mercados, instrucciones, `docs/` y fichas internas; verificar con `npm run test:red`. (El 2026-12-29 solo corrieron los escenarios de comercio; la pasada completa queda para 6.2.)

## 6. Integración

- [ ] 6.1 Repetir en enero de 2027 las medidas de los cinco mercados; verificar que cada tasa declara su año.
- [ ] 6.2 `npm run verificar` completo, comparación final contra la 2.2.0 y prueba del `.mcpb` en un directorio limpio; verificar que toda diferencia está explicada en `CHANGELOG.md`. (El 2026-12-29: `check` en verde, 393 pruebas en vivo con 383 en verde; Brasil pasó al reabrirse su cupo horario y las 9 de la Corte Constitucional fallan porque su portal responde 500, también a la 2.2.0. Comparación y `.mcpb`, hechas. Falta repetir las `constitucional-*`, `c-337-11-*` y `t-099-24-*`.)

## Workflow follow-up

- Publicar la 2.3.0 en npm y GitHub solo con el visto bueno de Angel, y comprobar que llegó.
- Archivar este cambio y los de empresa, persona y datos, ya publicados en la 2.2.0.
