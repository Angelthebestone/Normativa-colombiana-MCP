# Llamadas en paralelo y lotes

Cómo pedir varias cosas a la vez sin esperar de más ni cargar los portales.

## Qué conviene

| Quieres | Haz | Por qué |
| --- | --- | --- |
| Varias normas o varias providencias | Una llamada con `normas` o `providencias` (hasta 10) | Ahorra idas y vueltas del cliente |
| Preguntar a portales distintos | Varias llamadas a la vez | Cada dominio tiene su propia cola |
| Varias consultas al mismo portal | Da igual juntas o seguidas | Salen de una en una, una por segundo |
| Volver a leer otra parte de una norma | `articulos`, `buscar` o `desde` | Sale de la caché de la sesión, sin red |

El servidor acepta llamadas simultáneas. El límite es por dominio: una petición por segundo, una sola en vuelo, y se respeta `Retry-After`. Lanzar veinte llamadas al mismo portal no va más rápido: la última espera a las diecinueve anteriores y el cliente puede agotar su plazo.

## Lotes

`norma` con `normas` y `jurisprudencia` con `providencias` piden hasta **diez** documentos de una vez. Es una lista de **objetos** y no de listas paralelas: emparejar los números con los años por posición falla en silencio en cuanto falta uno.

Cada elemento lleva su propia identificación —`tipo`+`numero`+`anio`, `ref` o el nombre de un código en `norma`; `corte` y su identificación en `jurisprudencia`— y se valida y se lee por el mismo camino que una llamada simple. **Los fallos son por elemento**: uno que no existe, cuyo portal no respondió, cuya combinación es inválida o que trae un valor que su campo no admite (`numero:"MALA"`, `sala:"Inexistente"`) sale con su error en su sitio y los demás se leen igual; nunca se cae el lote entero. Una clave desconocida dentro de un elemento sí rechaza la llamada entera, porque el esquema publicado es estricto: eso es un error de forma, no un documento que falle.

`limite` y `limite_caracteres` se aplican a **cada** elemento y no se reparten: así el texto de cada uno es exactamente el de su llamada simple con esos mismos topes.

La respuesta empieza por «Lote de N normas.» o «Lote de N providencias.», sigue con cada resultado bajo un encabezado numerado que repite qué se pidió («1. Ley 909 de 2004, arts. 5 y 6») y cierra con «N leídas, M con error». Los elementos se piden uno tras otro por la misma cola de una petición por segundo y dominio: **un lote no sube el ritmo**, y las peticiones de una norma al Gestor y su ficha a SUIN siguen saliendo a la vez porque son dominios distintos. Medido el 2026-12-05 sobre el bundle y sin caché de disco, un lote de 3 normas tardó 10,4 s con 9 peticiones, y las mismas 3 llamadas sueltas 11,3 s con las mismas 9: el lote ahorra idas y vueltas del cliente, no peticiones a los portales.

Con `normas` o `providencias` no se combinan los parámetros sueltos ni las listas (`palabras`, `tema`): mezclarlos se rechaza antes de salir a la red, con el ejemplo que funciona.

## Caché y tiempos

- **Caché en disco por defecto.** Guarda las respuestas en la carpeta de caché del sistema: `%LOCALAPPDATA%\normativa-colombia` en Windows, `~/Library/Caches/normativa-colombia` en macOS y `$XDG_CACHE_HOME/normativa-colombia` o `~/.cache/normativa-colombia` en Linux. La variable `CACHE_DIR` cambia la carpeta y `CACHE_DIR=off` la desactiva. Conserva hasta 500 ficheros o 256 MB en disco (y 64 respuestas HTTP, 32 normas segmentadas y 8 providencias en memoria por sesión).
- **Búsquedas y POST reutilizados una hora.** Tanto en memoria como en disco, las búsquedas y respuestas `POST` se reutilizan durante una hora usando URL más cuerpo como clave. Los documentos HTML se cachean según la antigüedad de la norma (desde 1 hora para el año actual hasta 30 días para la Constitución).
- **Transporte propio.** Usa un agente HTTP/HTTPS con `keepAlive` (una conexión por dominio, sin el corte de 5 s del agente global de Node) y descomprime respuestas `br` (Brotli), `gzip` y `deflate`.
- **Plazo de conexión y memoria de caídas.** Abrir la conexión TCP tiene todo el plazo de la petición (8 s para la ficha de SUIN, que tardó 4 s en aceptar la conexión el 2026-12-15). Si un portal no acepta la conexión, se reintenta una vez respetando el ritmo y, si vuelve a fallar, el disyuntor abre durante 5 minutos (`300 s`) y guarda ese estado en `sin-conexion.json` dentro de la carpeta de caché. Así, un proceso nuevo no vuelve a esperar el timeout del portal caído.

Medidas registradas el **2026-12-03** sobre el bundle real (`leer_norma`, hoy `norma`, sobre la Ley 909 de 2004, artículo 5):

| Escenario | Tiempo medido |
| --- | --- |
| Versión 1.16.2 | 9.246 ms |
| Llamada en frío (caché vacía) | 5.026 ms |
| Proceso nuevo desde caché en disco | 119 ms |
| Misma sesión (caché en memoria) | 7,6 ms |
