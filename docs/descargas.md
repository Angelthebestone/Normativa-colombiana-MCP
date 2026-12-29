# Descargar documentos

La herramienta `descargar` guarda en una carpeta del equipo lo que las demás herramientas leen. Devuelve la ruta, los bytes, el formato y la URL de origen de cada fichero, nunca su texto. Es la única que escribe en disco; `DOMINIOS=-descargar` la quita.

```
descargar({documentos: [{tipo: "ley", numero: "909", anio: "2004"}, {ref: "constitucional:C-337/11"}]})
descargar({documentos: [{ref: "gestor:14861"}], carpeta: "/home/ana/caso"})
```

- De 1 a 10 documentos por llamada, un fichero por cada uno. El que falla dice por qué y los demás se guardan, en el orden pedido.
- Sin `carpeta` se usa `CARPETA_DESCARGAS` o, sin ella, `Descargas/normativa-colombia` del usuario. La carpeta indicada tiene que ser una ruta absoluta y se crea si falta. Si es relativa o no se puede escribir, no se consulta ningún portal.

## Cómo pedir cada documento

| Qué | Forma |
| --- | --- |
| Norma | la `ref` de `norma` o `{tipo, numero, anio, institucion}`. Con varias coincidencias falla y lista las `ref` |
| Proyecto | la `ref` que da `norma` con `proyectos: true`; con `:memoria`, la memoria justificativa de SUCOP, y con `:2`, `:3`…, los demás documentos de su lista |
| Código por nombre | `{tipo: "código de comercio"}` |
| Corte Constitucional | `constitucional:C-337/11` o `constitucional:<ruta o URL de la lista>` |
| Corte Suprema | `suprema:<sala>:<ruta de la lista>` |
| Consejo de Estado | `consejo_estado:<id>` o `consejo_estado:<radicado>` si solo tiene una providencia |
| SIC | `sic:<id>` |
| JEP, laudos CCB, Supersociedades | `jep:<ruta>`, `ccb:<id>`, `supersociedades:<id>` |
| Contratación, empresa, persona, datos, comercio exterior | la `ref` del listado (`dian_comercio` pide además `anio`) |
| Diario Oficial | `{tipo: "diario oficial", numero: "53160"}` |

Multas y proponentes no dan `ref`: su listado ya es todo lo que publican.

## Qué se guarda

| Fuente | Fichero |
| --- | --- |
| Gestor Normativo, reguladores con PDF o Word, Consejo de Estado, Gaceta del Congreso, Gaceta de la SIC (`.xlsx`), Diario Oficial | El original |
| Proyectos de ley, decreto o resolución | El original que enlaza la fuente; si no lo enlaza, la ficha en `.md` |
| SUIN, Senado, normogramas, páginas web, Corte Constitucional, Corte Suprema | Texto completo en `.md`, con título, enlace, fecha de consulta y, en las normas, lo que la fuente publica sobre su vigencia |
| SIC, JEP, Supersociedades, laudos CCB, actos de la SIC, avisos de la ANM | Texto en `.md` con las cédulas ocultas: **no** se guarda el original |
| Contratación, empresa, persona, datos, comercio exterior | La ficha que escribe su herramienta, con sus omisiones y advertencias (10 filas en un dataset; en comercio exterior, hasta 5 páginas) |

Un código del Senado se baja parte por parte, a una petición por segundo: el Código Civil son 84 páginas.

## Nombres y repetición

El nombre lo pone el servidor, sin caracteres problemáticos en Windows, macOS ni Linux. Nunca se sobrescribe: un fichero con el mismo contenido se reutiliza y la respuesta lo dice; si el contenido difiere, el nuevo lleva `_1`, `_2`… La fecha de consulta y los sellos de hora del PDF no cuentan como diferencia.

Un fichero guardado no prueba que la norma esté vigente.
