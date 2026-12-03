# Normativa Colombia MCP — leyes, decretos y jurisprudencia de Colombia para Claude y agentes de IA

[![npm](https://img.shields.io/npm/v/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![descargas npm](https://img.shields.io/npm/dm/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-servidor-black.svg)](https://modelcontextprotocol.io)

**Normativa Colombia MCP** es un servidor de código abierto del [Model Context Protocol (MCP)](https://modelcontextprotocol.io) para consultar **leyes, decretos, resoluciones, conceptos y jurisprudencia de Colombia** desde Claude, Cursor, VS Code o cualquier asistente de IA, con datos de fuentes oficiales: el Gestor Normativo de la Función Pública, la Corte Constitucional, la Corte Suprema, el Consejo de Estado, SUIN-Juriscol (estado de vigencia), la DIAN y el Diario Oficial. Sin abrir el navegador ni pelear con formularios.

[Instalación](#instalación) · [Qué puedes preguntar](#qué-puedes-preguntar) · [Preguntas frecuentes](#preguntas-frecuentes) · [Lo que debes saber](#lo-que-debes-saber-antes-de-confiar-en-una-respuesta) · [Para desarrolladores](#para-desarrolladores)

## ¿Para qué sirve?

- **Buscar una ley, un decreto o una resolución colombiana** por su número y año («Ley 909 de 2004», «Decreto 1083 de 2015») y leer su texto y sus artículos.
- **Saber si una norma está vigente, derogada o modificada**, con el estado que publica SUIN-Juriscol del Ministerio de Justicia y un nivel de confianza.
- **Encontrar jurisprudencia:** sentencias y autos de la Corte Constitucional, providencias de la Corte Suprema (tutelas, civil, laboral y penal) y del Consejo de Estado.
- **Leer los códigos por su nombre:** «art. 191 del Código de Comercio», Código Civil, Penal, Sustantivo del Trabajo, General del Proceso, CPACA y Estatuto Tributario.
- **Consultar normativa tributaria, aduanera y cambiaria** del normograma de la DIAN.
- **Ver en qué Diario Oficial se publicó una norma** y qué diarios salieron en unas fechas.
- **Comparar artículos y reformas** entre normas, y reunir la evidencia de un posible conflicto entre dos de ellas.

## Fuentes oficiales que consulta

Más de 25 fuentes oficiales colombianas. Las principales:

- **Gestor Normativo** del Departamento Administrativo de la Función Pública — leyes, decretos, resoluciones, circulares y conceptos del sector público, con la consulta temática y los *restrictores* que explican por qué cada norma aplica a un tema.
- **Relatoría de la Corte Constitucional** — 44.839 providencias según su propio índice, con fallos recientes publicados el mismo año.
- **SUIN-Juriscol** del Ministerio de Justicia — **el estado de vigencia**, que ninguna otra fuente del país publica, y su buscador nuevo: unos 103.000 documentos de 1844 a 2026 (leyes, decretos, resoluciones, circulares, reglamentos técnicos y la jurisprudencia que afectó la vigencia de alguna norma), con su texto, muchos de los cuales el Gestor no tiene.
- **Corte Suprema de Justicia** — providencias de las salas de Tutelas, Civil, Laboral y Penal, cada una con las normas que cita.
- **Consejo de Estado** — providencias tituladas de lo contencioso administrativo, con el problema jurídico que la Sala se planteó, su respuesta y el texto completo. Con esta se completan las tres altas cortes, y las tres entregan texto.
- **Normograma de la DIAN** — normativa tributaria, aduanera y cambiaria.
- **Diario Oficial** (Imprenta Nacional) y **Secretaría del Senado** (el Código Civil, artículo por artículo).
- **Reguladores y ministerios sectoriales** — CREG, ANH, UPME, ANLA, SIC, Superfinanciera, Supersalud, ANT, Ministerio de Educación, Ministerio de Transporte, Unidad de Víctimas y más.

Es un servidor MCP estándar que se comunica por **stdio**, así que sirve en Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Zed, Continue, LM Studio, agentes propios hechos con los SDK de MCP y cualquier cliente que aparezca después.

---

## Instalación

### Opción A — Claude Desktop, con un clic

La más sencilla si usas Claude Desktop: no requiere Node ni tocar archivos de configuración.

1. Descarga `normativa-colombia.mcpb` desde [Releases](https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases).
2. Abre Claude Desktop → **Configuración → Extensiones**.
3. Arrastra el archivo a esa ventana y confirma.
4. *(Opcional: instalar sin ciertas fuentes)* En Claude Desktop, abre la configuración de la extensión **Normativa Colombia**. En el campo **Fuentes** puedes indicar qué fuentes desactivar (p. ej. `-creg,-anh,-upme,-anla,-sectorial` para instalar sin fuentes sectoriales y ahorrar contexto) o cuáles conservar (`corte,suin`). Si lo dejas vacío, incluye todas.

Claude Desktop trae su propio Node, así que no hace falta instalar nada más.

**Actualizaciones:** una extensión `.mcpb` no se actualiza sola. Cuando npm tenga una versión más nueva que la instalada, la primera respuesta de la sesión lo avisa una vez, con el enlace al último release; descárgalo y arrástralo igual que la primera vez. Si prefieres no volver a hacerlo, usa la Opción B: con `@latest` se actualiza sola.

### Opción B — cualquier otro cliente MCP, desde npm (recomendada)

La forma más sencilla y la que evita errores de rutas: no hay que clonar nada ni apuntar a archivos locales. Requiere **Node 18 o superior**.

```bash
# sin instalar nada, la forma habitual en clientes MCP
npx -y normativa-colombia-mcp@latest

# o instalado en el proyecto
npm install normativa-colombia-mcp

# o disponible en todo el sistema
npm install -g normativa-colombia-mcp
```

El sufijo `@latest` importa: sin él, `npx` reutiliza la copia que ya tiene en su caché y no vuelve a mirar el registro, así que te quedas con la versión del primer día. Con `@latest` consulta npm en cada arranque y trae la versión más reciente. Si ya tenías configurado el servidor sin `@latest`, añádelo al argumento. Además, el servidor avisa una vez por sesión cuando hay una versión más nueva que la que corre.

Casi todos los clientes comparten este formato:

```json
{
  "mcpServers": {
    "normativa-colombia": {
      "command": "npx",
      "args": ["-y", "normativa-colombia-mcp@latest"]
    }
  }
}
```

Para instalar **sin ciertas fuentes** (por ejemplo, sin los reguladores sectoriales para reducir consumo de contexto), añade la variable `FUENTES` en `env`:

```json
{
  "mcpServers": {
    "normativa-colombia": {
      "command": "npx",
      "args": ["-y", "normativa-colombia-mcp@latest"],
      "env": {
        "FUENTES": "-creg,-anh,-upme,-anla,-sectorial"
      }
    }
  }
}
```

| Cliente | Dónde va esa configuración |
| --- | --- |
| **Claude Desktop** (manual) | `claude_desktop_config.json` — en Configuración → Desarrollador → Editar configuración |
| **Cursor** | `.cursor/mcp.json` en el proyecto, o `~/.cursor/mcp.json` para todos |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` |
| **Continue** | El bloque `mcpServers` de su configuración |
| **LM Studio** | Program → Install → Edit mcp.json |
| **Agente propio** | Como `StdioServerParameters` del SDK de MCP, en Python o TypeScript |

**Claude Code** no usa archivo; se registra por línea de comandos:

```bash
# con todas las fuentes
claude mcp add normativa-colombia -- npx -y normativa-colombia-mcp@latest

# o sin fuentes sectoriales
claude mcp add normativa-colombia -e FUENTES="-creg,-anh,-upme,-anla,-sectorial" -- npx -y normativa-colombia-mcp@latest
```

**VS Code** usa la clave `servers` en vez de `mcpServers`, en `.mcp.json` del proyecto o en la configuración de usuario:

```json
{
  "servers": {
    "normativa-colombia": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "normativa-colombia-mcp@latest"],
      "env": {
        "FUENTES": "-creg,-anh,-upme,-anla,-sectorial"
      }
    }
  }
}
```

Si lo instalaste con `npm install -g`, el comando es `normativa-colombia-mcp` a secas, sin argumentos.

Si tu cliente no está en la lista, busca dónde declara servidores MCP por stdio: el comando y los argumentos son siempre los mismos.

#### Comprobar que quedó bien

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"prueba","version":"1"}}}' \
  | npx -y normativa-colombia-mcp@latest
```

Debe responder un JSON con `"name":"normativa-colombia"` y un campo `instructions`.

### Opción C — desde el código

Para desarrollar o para fijar una versión propia. Requiere **Node 22 o superior**:

```bash
git clone https://github.com/Angelthebestone/Normativa-colombiana-MCP.git
cd Normativa-colombiana-MCP
npm install
npm run generar-indice   # índice temático, ~20 MB de descarga, una sola vez
npm run build            # genera server/: el lanzador index.js, el bundle servidor.js y el trozo de unpdf que se carga al leer un PDF
```

Después se apunta el cliente a `node /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js`, con el mismo formato de arriba. Funciona desde cualquier directorio de trabajo.

> Carpeta sin espacios: si la ruta local contiene espacios (p. ej. `C:\Users\…\normativa mcp\server\index.js`), algunos clientes lanzan el comando sin comillas y Node solo ve la primera parte (`C:\Users\…\normativa`) y sale con código 1. Para instalación local, clona en una carpeta sin espacios o usa la Opción B (`npx`), que no tiene este problema.

### Opción D — con Bun (alternativa opcional)

Node sigue siendo el runtime de referencia: es el de las pruebas (`npm run check`) y el del `.mcpb`. El servidor construido en la Opción C también arranca con [Bun](https://bun.sh), y se ha probado **a mano con Bun 1.4.2**: mismo `tools/list`, mismas respuestas y TLS íntegro (Bun respeta la cadena de certificados propia del servidor). Arranca unos 40 ms antes y ocupa unos 19 MB menos de memoria; la latencia de cada consulta es la misma, porque la marca el portal. No se prueba en cada versión: si algo falla solo con Bun, reprodúcelo antes con Node.

El cliente se apunta a `bun /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js` (misma nota de la carpeta sin espacios). Construir sigue requiriendo Node.

### Qué recibe el cliente

Al conectarse, el servidor entrega **8 herramientas**, **5 prompts** y sus **propias instrucciones de uso**: a qué tipo de pregunta corresponde cada herramienta, que debe citarse siempre la fuente y que nunca debe afirmarse por cuenta propia que una norma está vigente.

| Herramienta | Para qué |
| --- | --- |
| `buscar_normas` | Una norma por `tipo`, `numero`, `anio` e `institucion`, o por `palabras`. Pregunta en orden al Gestor Normativo, a SUIN-Juriscol y, con `institucion`, a su normograma; para en la primera fuente que la tenga y dice cuál respondió y cuáles no. Cada resultado trae una `ref` |
| `leer_norma` | El texto, por `ref`, por `cita` libre ("art. 5 de la Ley 1221 de 2008") o por identidad: epígrafe y artículos enteros. `articulo`, `buscar` (artículos que contienen todas las palabras), `seccion="considerandos"` o `"historial"`, `desde` y `limite_caracteres` |
| `buscar_jurisprudencia` | Relatoría de la Corte Constitucional (`tipos` acepta «tutela», «auto»…) |
| `buscar_jurisprudencia_suprema` | Corte Suprema, por sala |
| `buscar_jurisprudencia_consejo_estado` | Consejo de Estado. Con `radicado` (23 dígitos, con o sin guiones) va directo a las providencias TITULADAS de ese proceso, sin `texto` |
| `linea_jurisprudencial` | Qué providencias citan una sentencia de la Corte Constitucional |
| `leer_providencia` | El texto de una providencia de las tres cortes, por partes enteras y nunca cortadas a la mitad: `corte` + `cita` o `ruta` (constitucional), `ruta` y `sala` (suprema), `token` (consejo_estado); `seccion`, `buscar`, `desde` y `limite_caracteres` |
| `buscar_diario_oficial` | En qué diario salió una norma o qué diarios salieron en unas fechas |

Las instituciones de `institucion` son `creg`, `dian`, `upme`, `anh`, `anla`, `minagricultura`, `ica`, `anm`, `ant`, `supersociedades`, `sic`, `invima`, `superfinanciera`, `supersalud`, `mintrabajo`, `mineducacion`, `supertransporte`, `mintransporte`, `unidadvictimas` y `parques`.

### Elegir las fuentes al instalar

Si no necesitas algunas fuentes, apágalas con la variable de entorno `FUENTES` (en Claude Desktop, el campo **Fuentes** de la extensión): las herramientas que son solo suyas desaparecen y las compartidas las saltan diciéndolo (con una corte apagada, `leer_providencia` responde que está desactivada y no consulta nada).

Dos formas, sin mezclar: la lista de las que quieres (`corte,suin`) o la de las que quitas (`-creg,-anh`). Claves: `corte`, `suprema`, `consejo`, `dian`, `suin`, `senado`, `diario`, `creg`, `anh`, `upme`, `anla`, `sectorial`. El Gestor Normativo va siempre. Una clave mal escrita **impide arrancar** con el motivo en el log.

## Qué puedes preguntar

- «¿Qué dice la Ley 1221 de 2008 sobre el auxilio de conectividad?»
- «¿Qué dice la Resolución CREG 174 de 2021 sobre excedentes?»
- «Muéstrame el artículo 191 del Código de Comercio.»
- «¿Qué normas hay sobre teletrabajo?»
- «¿Qué reformas tiene anotadas el artículo 6 de la Ley 1221?»
- «Búscame jurisprudencia reciente de la Corte Constitucional sobre estabilidad laboral reforzada.»
- «Búscame tutelas de la Corte Suprema sobre teletrabajo y dime qué normas citan.»

El servidor incluye además cinco prompts listos: *¿Qué normas aplican sobre un tema?*, *¿Esta norma sigue vigente?*, *Explícame esta norma en lenguaje sencillo*, *Compara dos normas* y *Aclarar una consulta ambigua*.

## Preguntas frecuentes

### ¿Cómo consulto una ley o un decreto colombiano desde Claude?

Instala el servidor ([Instalación](#instalación)) y pregunta por la norma con su número y año: «¿Qué dice la Ley 1221 de 2008?». `leer_norma` la encuentra y devuelve su texto con el enlace a la fuente oficial. También entiende los códigos por su nombre («art. 83 del Código Penal») y las resoluciones con su entidad («Resolución CREG 174 de 2021»).

### ¿Cómo sé si una ley colombiana sigue vigente?

`leer_norma` traslada las marcas del texto oficial y, para leyes y decretos del Gestor, el estado que publica la ficha de SUIN-Juriscol («Vigente», «Derogado», «Vigencia en Estudio»…) con su enlace. El servidor nunca afirma por su cuenta que una norma esté vigente: si no consta o SUIN no responde, lo dice.

### ¿Puedo buscar jurisprudencia de la Corte Constitucional, la Corte Suprema y el Consejo de Estado?

Sí. `buscar_jurisprudencia`, `buscar_jurisprudencia_suprema` y `buscar_jurisprudencia_consejo_estado` (la del Consejo también por radicado); `leer_providencia` trae el texto, y `linea_jurisprudencial` lista las providencias que citan una sentencia de la Corte Constitucional.

### ¿Con qué asistentes y editores funciona?

Con cualquier cliente MCP que lance servidores por stdio: Claude Desktop (con un clic, vía `.mcpb`), Claude Code, Cursor, VS Code, Windsurf, Zed, Continue, LM Studio y agentes propios hechos con los SDK de MCP en Python o TypeScript.

### ¿Es asesoría jurídica?

No. Es un buscador que le da a un asistente de IA acceso a fuentes oficiales colombianas. Cada respuesta lleva el enlace a la fuente para que verifiques antes de decidir. Ver [Lo que debes saber antes de confiar en una respuesta](#lo-que-debes-saber-antes-de-confiar-en-una-respuesta).

### ¿Es gratis y de código abierto?

Sí. El código es de código abierto (ver [Licencia](#licencia)) y las fuentes que consulta son portales públicos del Estado colombiano. No hay cuentas, claves de API ni analítica.

## Lo que debes saber antes de confiar en una respuesta

**Esto no es asesoría jurídica.** Verifica siempre en el enlace que acompaña cada respuesta.

**La vigencia no se deduce.** Ni el Gestor ni los normogramas tienen un campo que diga «esta norma está derogada»: las derogatorias van escritas en el texto y el servidor avisa cuando las ve. El estado como dato lo publica SUIN-Juriscol (y la CREG, en sus compilaciones); se entrega literal, nunca traducido a un sí o un no.

**El buscador del Gestor no busca en el texto completo**, solo en los resúmenes temáticos, y une los términos con OR. Para saber qué dice una norma sobre algo, `leer_norma` con `buscar`.

**SUIN puede no responder.** Cuando pasa, la cascada espera 8 segundos, lo declara y sigue con la fuente siguiente.

**Los códigos se citan por su nombre.** `leer_norma` entiende "art. 191 del Código de Comercio" y dice contra qué norma resolvió. El **Código Civil** (Ley 84 de 1873) sale de la Secretaría del Senado, artículo por artículo y **por HTTP sin cifrar** (su puerto 443 no abre): el texto no se puede autenticar en tránsito, y cada respuesta lo dice; quien no lo quiera la apaga con `FUENTES=-senado`. Los apartes tachados salen entre `~~ ~~`, y las notas de vigencia de cada artículo no se reproducen: son del editor del portal.

**El Diario Oficial** (`buscar_diario_oficial`) dice en qué diario salió una norma o qué diarios salieron en unas fechas. No da el texto.

**Línea jurisprudencial.** `linea_jurisprudencial` lista las providencias que, según la relatoría, citan una sentencia. Que una cite a otra **no** es que la reitere, y la lista puede estar incompleta.

**Ritmo de consulta.** Como máximo una petición por segundo sostenida a cada portal, con ráfagas de hasta cinco, nunca dos a la vez al mismo sitio, y respetando `Retry-After`.

**Caché.** Cada proceso recuerda las 32 últimas normas leídas: buscar dentro de ellas no vuelve a salir a la red. Las copias se guardan además en disco (`%LOCALAPPDATA%
ormativa-colombia` en Windows, `~/Library/Caches/normativa-colombia` en macOS, `~/.cache/normativa-colombia` en Linux) y sobreviven a los reinicios: los documentos según la antigüedad de la norma, las búsquedas una hora. `CACHE_DIR` cambia la carpeta y `CACHE_DIR=off` la apaga.

**Privacidad.** Cada consulta viaja a servidores del Estado colombiano, que registran las peticiones y tu dirección IP. No se envía nada a ningún otro servidor y no hay analítica.

**Reguladores sectoriales.** Casi todos publican PDF o Word: el texto se extrae cuando el archivo no es un escaneo. No publican estado de vigencia.

**La primera consulta a la DIAN tarda unos 20 segundos**: su portal devuelve el resultado completo y no admite límite.

**El enlace del Consejo de Estado caduca; el radicado no.** El token de `buscar_jurisprudencia_consejo_estado` **vive una hora**: sirve para leer, no para citar.

**El texto de la Corte Suprema se pide con su ruta y su sala**, las mismas con las que apareció.

**La relatoría no indexa frases largas.** `buscar_jurisprudencia` reintenta con la palabra más distintiva y lo anuncia.

## Para desarrolladores

```bash
npm install
npm run check              # typecheck + lint + pruebas de biblioteca + de extremo a extremo
npm run medir              # métricas: bundle, arranque, índices y una fila por herramienta (p50/p95/peticiones/bytes)
npm run generar-indice     # regenera datos/indice-tematico.json (~20 MB de descarga)
npm run generar-indice-suin # regenera datos/indice-suin.json (unos segundos: pagina el índice del portal de SUIN)
npm run pack               # produce normativa-colombia.mcpb
npm run salud              # healthcheck interno: sondea en paralelo los portales que consulta el servidor (OK / LENTO / CAÍDO, con latencia)
```

`datos/` **sí está versionado**: sin él un clon limpio no pasa las pruebas. Regenéralo solo cuando quieras actualizarlo.

Las pruebas consultan los portales oficiales. `SIN_RED=1 npm test` corre solo la lógica pura, útil para iterar rápido o sin conexión.

No hay integración continua: `npm run check` se corre a mano antes de publicar. Conviene ejecutarlo cada tanto aunque no se haya tocado el código, porque es lo que detecta que un portal cambió su HTML.

El fichero `glama.json` de la raíz declara los metadatos del servidor en el [registro de Glama](https://glama.ai/mcp/servers/Angelthebestone/Normativa-colombiana-MCP) (schema oficial con `maintainers`); se empaqueta en el `.mcpb` y viaja en el paquete npm. El checklist de calidad y el diagnóstico de las descripciones de las herramientas viven en `CALIDAD_HERRAMIENTAS_GLAMA.md` (nota de trabajo, no se publica en npm).

Estructura:

| Archivo | Responsabilidad |
| --- | --- |
| `src/index.ts` | Herramientas y prompts MCP |
| `src/nucleo/` | Núcleo compartido: `parse.ts` (extracción y limpieza de HTML, troceado, canario anti-rotura), `citas.ts` (parser de citas), `codigos.ts` (los códigos por su nombre y su cobertura), `http.ts` (cliente HTTP con la cadena TLS completa), `ca.ts` (intermedios TLS), `evidencia.ts`, `compiladas.ts`, `alternativas.ts`, `entidades.ts`, `jerarquia.ts`, `perfiles.ts`, `indice.ts`, `expediente.ts`, `actualizacion.ts`, `deduplicar.ts`, `portal-roto.ts`, `snapshot.ts` |
| `src/herramientas/` | Una herramienta por fichero; `leer_norma/` y `leer_providencia/` en carpeta |
| `src/fuentes/normas/` | Tabla de fuentes de `buscar_normas` y `leer_norma`, y la cascada |
| `src/fuentes/gestor/` | Gestor Normativo (HTML raspado, con canarios) |
| `src/fuentes/suin/` | SUIN-Juriscol: ficha, vigencia, búsqueda y texto |
| `src/fuentes/normograma.ts` | Normograma de la DIAN (JSON) |
| `src/fuentes/jurisprudencia/` | Tres tribunales: `corte.ts` (relatoría Constitucional, JSON), `cortesuprema.ts` (GraphQL), `consejoestado.ts` (WebForms, sin API) |
| `src/fuentes/sectorial/` | Reguladores sectoriales |
| `scripts/medir.ts` | Banco de métricas, para que optimizar no sea a ojo |
| `scripts/verificar.ts` | `npm run verificar`: comando único de salud (build → typecheck → lint → unit → cobertura tool→caso → red → barridos) |
| `scripts/barrido-terminos.ts` | `npm run barrido-terminos`: detecta "término que antes rendía y ahora vacío" por fuente (regresión de portal) |
| `test/smoke.ts` | Pruebas de biblioteca contra las fuentes reales |
| `test/e2e.ts` | Arranca el servidor y le habla por stdio, como cualquier cliente MCP |
| `test/red*.ts` | Red de regresión: casos por dominio leyendo `content[0].text` crudo e `isError` |

Las instrucciones de uso que recibe el modelo están en `INSTRUCCIONES`, en `src/index.ts`: son el único mecanismo que orienta *qué* herramienta se elige, cosa que ninguna prueba puede verificar.

Dos notas para quien vaya a tocar esto:

- **Cuatro portales envían la cadena TLS incompleta.** `funcionpublica.gov.co` presenta un certificado de «Sectigo RSA Organization Validation» pero manda el intermedio de Domain Validation; `suin-juriscol.gov.co`, `sic.gov.co` y `www.corteconstitucional.gov.co` (intermedio «Go Daddy Secure Certificate Authority - G2») omiten directamente el suyo. `curl` lo tolera porque su bundle ya los trae; Node no. `src/nucleo/ca.ts` incluye los cuatro intermedios para completar la cadena **sin desactivar la verificación**: las raíces que los firman sí vienen con Node. No lo cambies por `rejectUnauthorized: false`.
- **Los códigos HTTP mienten en dos fuentes.** El backend de la Corte Suprema responde 200 con una página de mantenimiento ante rutas inventadas, y la relatoría de la Constitucional devuelve el armazón de su SPA en vez de un 404. Por eso los canarios validan la forma de la respuesta y nunca el código de estado.
- **El canario.** Si el HTML del portal cambia, los parsers lanzan `CanarioError` en vez de devolver listas vacías. Es deliberado: una lista vacía silenciosa se lee como «no existe esa norma», y en materia legal esa confusión es el peor fallo posible.
- **Un fallo de red nunca se presenta como un vacío.** `buscar_unificado` distingue "respondió sin nada" de "no se pudo consultar: <mensaje>" por fuente; una fuente caída no autoriza a concluir que no hay resultados ahí.
- **La SIC vive en la sede electrónica.** El repositorio viejo (`www.sic.gov.co/repositorio-de-normatividad`) responde 301 a `sedeelectronica.sic.gov.co/transparencia/normativa/busqueda-de-normas/entidad`; el adaptador apunta directo a la sede porque `pedir` no sigue redirecciones.

## Contribuir

Las guías están en [CONTRIBUTING.md](CONTRIBUTING.md), y hay cuatro reglas que no se negocian: el canario nunca devuelve vacío en silencio, no se desactiva la verificación TLS, no se sube el ritmo de peticiones a los portales y ninguna respuesta afirma vigencia.

Si el servidor te dio una respuesta incorrecta, ese es el reporte más valioso: hay una [plantilla de issue](https://github.com/Angelthebestone/Normativa-colombiana-MCP/issues/new/choose) para eso.

Para reportar una vulnerabilidad, mira [SECURITY.md](SECURITY.md); no abras un issue público.

## Licencia

Código bajo licencia Apache 2.0 (ver [LICENSE](LICENSE)). Sobre los contenidos normativos y el acceso automatizado a los portales, mira [NOTICE.md](NOTICE.md).
