# Normativa Colombia MCP: leyes, decretos y jurisprudencia de Colombia para Claude y agentes de IA

[![npm](https://img.shields.io/npm/v/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![descargas npm](https://img.shields.io/npm/dm/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-servidor-black.svg)](https://modelcontextprotocol.io)

**Normativa Colombia MCP** es un servidor de código abierto del [Model Context Protocol (MCP)](https://modelcontextprotocol.io) para consultar **leyes, decretos, resoluciones, conceptos y jurisprudencia de Colombia** desde Claude, Cursor, VS Code o cualquier asistente de IA. Consulta en vivo fuentes oficiales: Gestor Normativo de la Función Pública, Corte Constitucional, Corte Suprema de Justicia, Consejo de Estado, SUIN-Juriscol, DIAN, Diario Oficial, Secretaría del Senado, normogramas sectoriales, los contratos estatales de SECOP I y II y, desde la 2.2, registros públicos de empresas y profesionales y datos abiertos (datos.gov.co, DANE, IDEAM, UPRA, IGAC, UPME, XM, TerriData, SUIT).

[Instalación](#instalación) · [Herramientas](#qué-recibe-el-cliente) · [Velocidad](#velocidad) · [Pruebas](#pruebas) · [Lo que debes saber](#lo-que-debes-saber-antes-de-confiar-en-una-respuesta) · [Para desarrolladores](#para-desarrolladores)

## ¿Para qué sirve?

- **Buscar leyes, decretos, resoluciones, circulares, acuerdos y conceptos** por número, año e institución, o por palabras en resúmenes y epígrafes.
- **Leer una norma completa o por artículos**, buscar dentro de su articulado, consultar sus considerandos o revisar las reformas anotadas en el Gestor Normativo.
- **Consultar el estado que publican las fuentes oficiales.** Traslada las marcas de derogatoria o modificación del texto y el estado que publica SUIN-Juriscol o la compilación correspondiente, sin afirmar vigencia por su cuenta.
- **Encontrar y leer jurisprudencia** de las tres altas cortes y de la SIC con una sola herramienta, `jurisprudencia` y su `corte`: Corte Constitucional (sentencias, autos y quién cita una sentencia), Corte Suprema de Justicia (salas de Tutelas, Civil, Laboral y Penal, exige `sala`), Consejo de Estado (búsqueda por texto, por radicado de 23 dígitos o por el `id` de una providencia) y SIC en su sede jurisdiccional (protección al consumidor, competencia desleal y propiedad industrial, con tesauro y expediente).
- **Leer los códigos por su nombre**: Código Civil (desde la Secretaría del Senado), Código de Comercio, Código Penal, Código Sustantivo del Trabajo, Código General del Proceso, CPACA y Estatuto Tributario.
- **Ver en qué Diario Oficial se publicó una norma** y qué diarios salieron entre dos fechas.
- **Buscar contratos estatales publicados en SECOP II y SECOP I** por palabras, entidad o contratista (por nombre o NIT) y leer la ficha de cada uno, sin presentarlos como certificado ni como prueba de su ejecución.
- **Ver la ficha pública de una empresa** por nombre o NIT: matrícula mercantil y cifras reportadas a Supersociedades.
- **Comprobar un registro profesional o un cargo público:** abogados, ingenieros, economistas, contadores sancionados, personas expuestas políticamente, directorio de servidores e investigadores.
- **Encontrar y leer datos abiertos:** conjuntos y estadísticas oficiales, filtrados por fecha y territorio, con las cifras tal como las publica el proveedor.

## Fuentes oficiales que consulta

El servidor consulta portales públicos del Estado colombiano:

- **Gestor Normativo** (Departamento Administrativo de la Función Pública): leyes, decretos, resoluciones, circulares y conceptos del sector público.
- **Relatoría de la Corte Constitucional**: sentencias y autos (44.839 providencias en su índice) y bloque de citaciones de cada ficha.
- **SUIN-Juriscol** (Ministerio de Justicia): normas, reglamentos técnicos y estado de vigencia publicado en ficha.
- **Corte Suprema de Justicia**: providencias de las salas de Tutelas, Civil, Laboral y Penal, con las normas que citan.
- **Consejo de Estado** (SAMAI): providencias tituladas de lo contencioso administrativo, con problema jurídico, respuesta y acceso directo por radicado de 23 dígitos.
- **Relatoría de la SIC** (sede jurisdiccional): los fallos que la Superintendencia dicta como juez en protección al consumidor, competencia desleal y propiedad industrial (1.820 providencias, 2009–2026). Sus resoluciones y actos administrativos van por los normogramas.
- **Diario Oficial** (Imprenta Nacional) y **Secretaría del Senado** (Código Civil artículo por artículo).
- **SECOP II** (Agencia Nacional de Contratación Pública - Colombia Compra Eficiente) por la API pública de `datos.gov.co`: la vista «SECOP II - Contratos Electrónicos» (`jbjy-vk9h`), sondeada el 2026-12-15. La vista «SECOP II CONTRATACION ABIERTA» (`432e-zwh4`) es un subconjunto de la anterior y no se consulta aparte. **SECOP I** (`fuente="secop_i"`) sale del conjunto «SECOP Integrado» (`rpmr-utcd`), sondeado el 2026-12-25.
- **Reguladores y ministerios**: DIAN, CREG, UPME, ANH, ANLA, ANCP-CCE, MinSalud, Supersolidaria, Superservicios, Auditoría General, MinVivienda, SNR, Aerocivil, ICBF, DNDA, CNE, Procuraduría, CNDJ, INPEC, MinAmbiente, JEP, MinDeporte, DIMAR, Fogafín, DNP, SIC Actos y Sanciones, SIC Gaceta PI, MinAgricultura, ICA, ANM, ANT, MinCIT, Supersociedades, SIC, INVIMA, Superfinanciera, Supersalud, Mintrabajo, MinEducación, MinTIC, Cancillería, Minciencias, ANSV, Supertransporte, Mintransporte, Unidad de Víctimas y Parques Nacionales.
- **Matriz de cobertura de 85 áreas jurídicas (`catalogo://fuentes`)**: el recurso MCP `catalogo://fuentes` se deriva del catálogo único (`src/nucleo/norma/cobertura.ts`) y del registro de fuentes, asignando las 85 áreas a sus fuentes y tipos documentales (o marcando `sin-fuente-publica` con motivo; actualmente las 85 tienen fuente pública registrada). `scripts/cobertura.ts` lo verifica en `npm run check`.

Se comunica por **stdio**, por lo que funciona en Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Zed, Continue, LM Studio y clientes hechos con los SDK de MCP.

---
- **Empresas:** registro mercantil de las cámaras de comercio que Confecámaras publica en datos.gov.co (`confecamaras`); SIIS (`siis`), estados financieros por año (`supersoc_estados`) y procesos de insolvencia (`supersoc_insolvencia`) de Supersociedades. Aparte, con `fuente`: marcas, patentes y diseños de la SIC (`sipi_marcas`, `sipi_patentes`, `sipi_disenos`) e importadores y exportadores de la DIAN (`dian_comercio`, con `anio`).
- **Personas:** SIRNA (abogados), COPNIA (ingeniería), CONALPE (economistas), sanciones de la Junta Central de Contadores (`jcc`), personas expuestas políticamente (`pep`), directorio de SIGEP y CvLAC de Minciencias.
- **Datos abiertos:** catálogo de datos.gov.co, estadísticas del DANE y servicios geográficos del IDEAM, la UPRA, el IGAC y la UPME, el mercado eléctrico de XM, los indicadores territoriales de TerriData (DNP) y los trámites del SUIT.

## Instalación

### Opción A: Claude Desktop, con un clic

La más sencilla si usas Claude Desktop: no requiere instalar Node ni editar archivos de configuración.

1. Descarga `normativa-colombia.mcpb` desde [Releases](https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases).
2. Abre Claude Desktop, ve a **Configuración → Extensiones**, arrastra el archivo a la ventana y confirma.
3. *(Opcional)* En la configuración de la extensión **Normativa Colombia**, el campo **Fuentes** permite apagar fuentes (por ejemplo `-creg,-anh,-upme,-anla,-sectorial`) o dejar solo algunas (`corte,suin`). Si queda vacío, activa todas.

**Actualizaciones:** desde la 2.1.2, la extensión se actualiza sola. Al abrirse mira npm; si hay una versión más nueva, la descarga, comprueba su huella SHA-512 y la usa en el siguiente inicio del cliente. Si la versión descargada no arranca, vuelve a la instalada. Para impedirlo, apaga el campo **Actualización automática** de la extensión: solo avisará, con el enlace al último release. Con `CACHE_DIR=off` tampoco descarga nada. Quien tenga la 2.1.1 o anterior instala la 2.1.2 a mano una vez.

Fuera del `.mcpb` está apagada: con `npx` ya basta `@latest`. Se enciende con la variable `ACTUALIZACION_AUTOMATICA=true`.

### Opción B: cualquier otro cliente MCP, desde npm (recomendada)

Requiere **Node 18 o superior**.

```bash
# sin instalar nada, la forma habitual en clientes MCP
npx -y normativa-colombia-mcp@latest

# o instalado en el proyecto
npm install normativa-colombia-mcp

# o disponible en todo el sistema
npm install -g normativa-colombia-mcp
```

El sufijo `@latest` evita que `npx` reutilice una copia vieja de su caché local. Además, el servidor avisa una vez por sesión si hay una versión nueva en npm.

Configuración estándar para clientes MCP:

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

Para apagar fuentes (por ejemplo, sin reguladores sectoriales), añade `FUENTES` en `env`:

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
| **Claude Desktop** (manual) | `claude_desktop_config.json` (Configuración → Desarrollador → Editar configuración) |
| **Cursor** | `.cursor/mcp.json` en el proyecto, o `~/.cursor/mcp.json` para todos |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` |
| **Continue** | El bloque `mcpServers` de su configuración |
| **LM Studio** | Program → Install → Edit mcp.json |
| **Agente propio** | Como `StdioServerParameters` del SDK de MCP |

**Claude Code** se registra por línea de comandos:

```bash
# con todas las fuentes
claude mcp add normativa-colombia -- npx -y normativa-colombia-mcp@latest

# o sin fuentes sectoriales
claude mcp add normativa-colombia -e FUENTES="-creg,-anh,-upme,-anla,-sectorial" -- npx -y normativa-colombia-mcp@latest
```

**VS Code** usa la clave `servers` en `.mcp.json` del proyecto o en la configuración de usuario:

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

Si instalaste con `npm install -g`, el comando es `normativa-colombia-mcp` sin argumentos.

#### Comprobar que quedó bien

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"prueba","version":"1"}}}' \
  | npx -y normativa-colombia-mcp@latest
```

Debe responder un JSON con `"name":"normativa-colombia"` y el campo `instructions`.

### Opción C: desde el código

Para desarrollo local o para fijar una versión propia. Requiere **Node 22 o superior**:

```bash
git clone https://github.com/Angelthebestone/Normativa-colombiana-MCP.git
cd Normativa-colombiana-MCP
npm install
npm run build            # genera server/: index.js (lanzador) y servidor.js (bundle)
```

Apunta el cliente a `node /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js`.

> Carpeta sin espacios: si la ruta local contiene espacios (como `C:\Users\...\normativa mcp\server\index.js`), algunos clientes lanzan el comando sin comillas y Node falla al leer la ruta truncada. Para instalación local, clona en una ruta sin espacios o usa la Opción B (`npx`).

### Opción D: con Bun (alternativa opcional)

Node es el runtime de referencia para las pruebas (`npm run check`) y para el `.mcpb`. El bundle de `server/index.js` también arranca con [Bun](https://bun.sh) (probado a mano con Bun 1.4.2): mismo `tools/list`, mismas respuestas y verificación TLS completa. Apunta el cliente a `bun /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js`. Construir el proyecto sigue requiriendo Node.

### Qué recibe el cliente

Al conectarse, el servidor entrega **7 herramientas**, **8 recursos** (una guía por herramienta, como `guia://norma` o `guia://persona`, y `catalogo://fuentes`), **5 prompts** y sus **instrucciones de uso** en `initialize`. La superficie pública está acotada y verificada por `npm run check` (`tools/list` ≤ 20.000 caracteres JSON y como mucho 7 herramientas, descripciones ≤ 600 e `instructions` ≤ 2.000; medido el 2026-12-25 sobre el bundle: 18.633, 7, 585 y 1.732); las guías extensas y el catálogo de fuentes se consultan bajo demanda en los recursos sin recargar el arranque. Una herramienta apagada con `DOMINIOS` o `FUENTES` no se registra y su guía no se anuncia.

| Herramienta | Parámetros principales | Para qué |
| --- | --- | --- |
| `norma` | `tipo`, `numero`, `anio`, `institucion`, `ref`, `palabras`, `tema`, `articulos`, `buscar`, `exacto`, `seccion`, `historial_desde`, `desde`, `limite_caracteres`, `notas`, `cabecera`, `paragrafos`, `limite`, `normas`, `comparar` | Lee una norma o lista normas en formato compacto (con `cabecera:true`, la cita oficial de la norma al inicio); un PDF **escaneado** vuelve como imágenes de sus páginas (5 por llamada) y en ese caso `desde` es la página. Con identificación (`tipo`+`numero`+`anio` o `ref`) y una sola coincidencia la lee —epígrafe y artículos enteros, `articulos`, `buscar`, `seccion="considerandos"` o `"historial"`—; con varias las lista y no elige. Con `palabras`, con `tema`, o con `tipo` o `institucion` sin `numero`, solo lista y devuelve una `ref` por resultado. Con `normas`, hasta diez normas en una llamada, cada una con su identificación y sus artículos. Con `comparar:true` y exactamente dos `normas`, cada una con UN artículo, marca lo que cambia entre los dos textos por párrafo y por palabra (`[-sale-] {+entra+}`): es una diferencia literal que no dice cuál norma prima ni cuál rige |
| `jurisprudencia` | `corte` (obligatorio salvo con `providencias`), `tipo`, `numero`, `anio`, `ruta`, `sala`, `radicado`, `id`, `expediente`, `palabras`, `tema`, `tipo_proceso`, `magistrado`, `exacto`, `seccion`, `buscar`, `desde`, `hasta`, `pagina`, `limite`, `limite_caracteres`, `notas`, `cabecera`, `providencias` | Lista o lee providencias de `constitucional`, `suprema`, `consejo_estado` o `sic`. Con identificación estructurada lee una (Constitucional `tipo`+`numero`+`anio` o `ruta`; Suprema `ruta`+`sala`; Consejo `id` o `radicado`; SIC `id` o `expediente`); con varias coincidencias lista y no elige. Con `palabras` o `tema` solo lista (`tema` es el tesauro de la SIC; en las demás busca palabras y lo dice). `seccion` acota la lectura y `seccion="citada_por"` (solo Constitucional) lista quién cita; `buscar` busca dentro y `desde`/`limite_caracteres` avanzan y acotan. En una lista, `pagina`, `desde`/`hasta`, `sala` y `tipo_proceso` filtran según la corte. Con `providencias`, hasta diez providencias en una llamada, cada una con su corte y su identificación. La primera línea dice si es una lectura o una lista |
| `buscar_diario_oficial` | `tipo`, `numero`, `anio`, `diario`, `desde`, `hasta`, `limite` | Lista Diarios Oficiales publicados por la Imprenta Nacional por `diario`, rango de fechas o por `tipo`, `numero` y `anio` de la norma; cierra con una sola línea y deja la explicación extensa en `guia://buscar_diario_oficial` |
| `contratacion` | `palabras`, `entidad`, `contratista`, `fuente`, `valor_min`, `valor_max`, `modalidad`, `tipo`, `estado`, `departamento`, `desde`, `hasta`, `limite`, `pagina`, `ref`, `detallado` | Busca contratos publicados en SECOP II, o en SECOP I con `fuente="secop_i"`, y lee su ficha. Sin `ref` busca (exige `palabras`, `entidad` o `contratista`); `entidad` y `contratista` aceptan nombre o NIT, con o sin puntos y dígito de verificación; `desde`/`hasta` filtran por fecha de firma; `limite` (1-10, defecto 5) y `pagina` paginan sin descargar el conjunto. Con la `ref` de un resultado lee la ficha completa; con `detallado:true` la amplía con el expediente original de SECOP II (API OCDS de ANCP-CCE y ficha pública: planeación, proceso, adjudicación, ejecución, pagos y documentos con ruta de descarga). Una `ref` combinada con filtros o editada, o `detallado` en una búsqueda, se rechaza sin consultar el portal. La respuesta no pasa de 8.000 caracteres y distingue resultados, vacío, fallo y fuente desactivada |
| `empresa` | `nombre`, `nit`, `ref`, `fuente`, `limite`, `pagina` | Busca empresas por nombre (exige dos letras seguidas) y lee su ficha por NIT o `ref`, con una sección por fuente. Si las fuentes difieren en razón social, estado o domicilio, lo dice sin elegir una. No calcula solvencia ni certifica existencia. |
| `persona` | `nombre`, `registro`, `profesion`, `fuente`, `limite`, `pagina`, `ref` | Busca en registros profesionales, sanciones, cargos públicos y hojas de vida académicas. Exige `nombre` o `registro` (tarjeta o matrícula, nunca la cédula) y advierte de homónimos. No consulta antecedentes. |
| `datos` | `palabras`, `tema`, `fuente`, `ref`, `desde`, `hasta`, `territorio`, `limite`, `pagina` | Lista conjuntos de datos con su proveedor y `ref`; con la `ref` muestra la ficha y las filas, filtradas por fecha y territorio cuando el conjunto los trae. No suma ni promedia, y omite las columnas con datos personales diciendo cuáles. |

Los valores aceptados en `institucion` son: `sidn`, `gaceta_congreso`, `anm_avisos`, `creg`, `upme`, `anh`, `anla`, `dian`, `ancp`, `minsalud`, `supersolidaria`, `superservicios`, `auditoria`, `minvivienda`, `snr`, `aerocivil`, `icbf`, `dnda`, `cne`, `procuraduria`, `cndj`, `inpec`, `minambiente`, `jep`, `mindeporte`, `dimar`, `fogafin`, `dnp`, `senado`, `sic_actos`, `sic_gaceta`, `minagricultura`, `minenergia`, `ica`, `anm`, `ant`, `supersociedades`, `sic`, `invima`, `superfinanciera`, `supersalud`, `mintrabajo`, `mineducacion`, `mintic`, `cancilleria`, `minciencias`, `ansv`, `supertransporte`, `mintransporte`, `unidadvictimas` y `parques`.

Con `cancilleria`, `norma` con `palabras` devuelve los resultados de su normograma, pero `norma` con la `ref` no descarga el documento: el portal responde 403 con el desafío de Cloudflare y el error da el enlace oficial y la alternativa de buscar la norma por tipo, número y año sin institución.

Con `minenergia`, `norma` lista el Sistema de Información Normativa del Ministerio (desde 1995) y lee el PDF enlazado en la ficha del acto. Es la única fuente sectorial que publica el `Estado` de la norma (`Vigente`, `Derogada`…): la lectura lo traslada literal desde la ficha, sin deducirlo. El listado pagina de 10 en 10 sin decir el total y, si se combinan `palabras` y `tipo`, el tipo se filtra en local porque el buscador del portal mezcla tipos (medido el 2026-12-04).

### Cómo busca y lee normas

- **Una sola forma de pedir cada cosa.** `norma` recibe la identificación (`tipo`, `numero`, `anio`, `institucion`), la `ref` que devolvió una lista o las `palabras` que buscan en los portales; no hay cita en texto libre. `buscar_diario_oficial` usa también `tipo` y `numero` de la norma publicada y deja el número de edición en `diario`.
- **Tema oficial, palabras y buscar no son lo mismo.** `tema` lista lo que el Gestor Normativo clasifica en ese tema o subtema oficial (sin tildes ni mayúsculas, consultado en vivo y cacheado una hora): las normas y los conceptos de Función Pública de las columnas «Normas» y «Conceptos», en dos secciones agrupadas por TEMA › SUBTEMA, cada una con su `ref` `gestor:<id>` para leerla con `norma`. Las providencias de la misma consulta solo se cuentan y la respuesta remite a `jurisprudencia`. `limite` es un tope del listado entero y la cabecera dice cuántas normas y cuántos conceptos hay y cuántos quedan fuera. `palabras` busca texto libre en títulos y resúmenes de los portales, y `buscar` recorre el texto de una norma identificada. `tema` no identifica una norma: no se combina con `palabras`, `numero`, `ref` ni códigos por nombre. `tipo` y `anio` filtran la lista en local y la respuesta lo dice. Con una institución sectorial —que no tiene la clasificación temática del Gestor— `tema` se busca como palabras y la primera línea lo advierte. La excepción es la ANLA: en Eureka su `tema` elige una de sus secciones temáticas (`licencia-ambiental`, `biodiversidad`, `cambio-climatico`, `consulta-previa`, `impacto-ambiental`, `participacion-ciudadana` y `leyes`), que agrupan normas, jurisprudencia y cartillas, no la normativa propia de la ANLA; un tema que no es ninguna de ellas se busca como palabras y la respuesta lista las que hay.
- **La primera línea dice qué es.** Toda respuesta empieza con «Lectura de una norma.» o «Lista de normas.» —y un lote, con «Lote de N normas.» y el modo de cada elemento—: un listado de candidatas no se puede confundir con el texto de la norma.
- **Cascada de fuentes.** `norma` consulta en secuencia el **Gestor Normativo de Función Pública**, **SUIN-Juriscol** y, si se indica `institucion`, el **normograma de la institución**. Se detiene en la primera fuente que devuelve resultados —salvo con `institucion` y `palabras`, que suma siempre el portal de la institución— y declara qué fuentes consultó, cuáles respondieron vacío y cuáles fallaron.
- **La institución manda.** Con `institucion` y sin `numero`, el Gestor se restringe a la entidad de esa institución en su catálogo (o a sus varias entidades, como las dos del Ministerio de Trabajo) y no devuelve normas de otra; si no la tiene, lo dice y sigue con las demás fuentes. Sin `palabras` ni `numero` se listan las normas de la institución: empieza su normograma, del año más reciente al más antiguo, y `tipo` filtra por ley, decreto, circular… Los normogramas de la DIAN, el INVIMA, el MinEducación, el MinTIC, la Supersalud y la Cancillería no permiten ese listado: exigen `palabras` o `numero` y lo dicen con un error de argumento en vez de devolver normas de otra consulta.
- **Los normogramas traen sus notas.** En la DIAN, la CREG, la Supersalud, el INVIMA y el MinEducación, la lectura incluye el resumen de notas de vigencia y las notas del editor en la cabecera y, junto a cada artículo, sus notas de vigencia, concordancias, doctrina concordante, legislación anterior y jurisprudencia, copiadas tal cual: el servidor no afirma la vigencia. Con `notas` en `resumen` (defecto) o `ninguna`, cada nota de vigencia queda sin el título citado de la norma que reforma y la legislación anterior se cuenta; `notas: "completas"` las copia enteras.
- **`tipo` filtra en los normogramas.** En la DIAN y en las fuentes sectoriales, `tipo` descarta los actos de otro tipo, aunque el portal los rotule en plural («Leyes», «Circulares», «Informes»).
- **Epígrafe, artículos enteros y secciones.** `norma` muestra el epígrafe y los artículos enteros desde `desde`; `articulos` devuelve los que pidas, enteros y en ese orden, y uno que no exista se dice sin tumbar los demás. Omite los considerandos por defecto y, cuando superan 600 caracteres, avisa que pueden pedirse con `seccion="considerandos"`. Las reformas anotadas del Gestor se piden con `seccion="historial"`, y `historial_desde` (un año) deja solo las anotadas desde ese año: las notas sin año no se pueden situar y se cuentan aparte en vez de descartarse en silencio. `historial_desde` con otra sección se rechaza con el ejemplo que funciona, y no es el índice de bloque `desde`.
- **Salida compacta.** La lectura de `norma` y `jurisprudencia` separa los párrafos con un solo salto, une los saltos duros de la relatoría (salvo numerales y literales) y agrupa las remisiones `(Ver …)` del editor en una línea `Ver:` por artículo: «Ver: Leyes 1436, 1438 y 1474 de 2011; Sentencias C-221/92, C-478/92». `notas:"completas"` las deja literales donde las puso la fuente y `notas:"ninguna"` las quita; las marcas de modificación, derogatoria o adición del texto se conservan siempre. Por defecto el texto va primero y cierra una línea de procedencia con el enlace oficial y la fecha de consulta; los avisos fijos (el de SUIN, el alcance de fuentes) salen una sola vez por respuesta.
- **La cabecera, bajo pedido, trae la cita oficial.** Con `cabecera:true`, `norma` compone «Cita oficial: Ley 909 de 2004 (septiembre 23), Diario Oficial No. 45.680» con lo que publica la ficha —el identificador del título, la fecha de expedición y el número del Diario Oficial— y declara lo que no consta, empezando por la entidad expedidora: solo consta en la prosa del encabezado y su forma cambia demasiado. La cita se pega tal cual; el modelo no tiene que armarla.
- **El nivel en la pirámide sale del tipo.** La cabecera (con `cabecera:true`) dice «Nivel: decreto. Los decretos reglamentan la ley: son vinculantes, pero están subordinados a ella.», derivado solo del tipo que declara el título (constitución, ley, decreto, resolución, concepto), nunca de la vigencia: una ley derogada sigue siendo una ley. Un tipo que no está en la tabla se declara («no consta para el tipo…») en vez de asignarle un nivel que no consta. Un decreto ley o un decreto legislativo tiene nivel de ley. Cuando una nota de la fuente atribuye la reforma a una norma de rango inferior al de la reformada (un decreto que «modifica» la Constitución), la lectura añade un «OJO» y conserva la nota original.
- **Nunca corta un artículo.** El parámetro `limite_caracteres` (por defecto `8000`) es orientativo y mide solo el texto normativo, no las notas, la cabecera ni los avisos: el último artículo que empieza dentro del límite se entrega completo aunque lo sobrepase, y un artículo que por sí solo supera el límite se entrega entero con el aviso «El artículo mide N caracteres; supera limite_caracteres=M». Un artículo con tablas, fórmulas o gráficos que el portal publica como imagen lo avisa y da el enlace al PDF.
- **Búsqueda interna sin red.** El parámetro `buscar` recorre el texto completo de la norma segmentada y guardada en la caché de la sesión (las 32 últimas normas leídas), sin volver a consultar el portal. Ignora las palabras vacías («de», «la», «y»…) y compara palabras completas, así que «ser elegido» no casa dentro de «elegidos»; `exacto:true` busca la frase literal.
- **Las providencias que SUIN registra sobre una norma.** `seccion="jurisprudencia"` lee la lista de afectaciones por jurisprudencia de la ficha de SUIN-Juriscol —qué providencia, qué artículo y qué efecto anota— en vez de buscar palabras en su índice, que traería providencias que solo la mencionan. Solo se consulta para normas de numeración nacional (ley, decreto, acto legislativo): SUIN indexa por tipo, número y año. Si SUIN no responde lo dice, y un vacío de la ficha no prueba que ninguna providencia la haya afectado.
- **Los códigos van por nombre.** `tipo: "código de comercio"`, `"código civil"` o `"estatuto tributario"` identifican la norma contenedora sin número; el Código Civil se lee del Senado, artículo por artículo (`articulos`).

### Varios documentos en una llamada

`norma` con `normas` y `jurisprudencia` con `providencias` piden hasta **diez** documentos de una vez. Es una lista de **objetos** y no de listas paralelas: emparejar los números con los años por posición falla en silencio en cuanto falta uno.

Cada elemento lleva su propia identificación —`tipo`+`numero`+`anio`, `ref` o el nombre de un código en `norma`; `corte` y su identificación en `jurisprudencia`— y se valida y se lee por el mismo camino que una llamada simple. **Los fallos son por elemento**: uno que no existe, cuyo portal no respondió, cuya combinación es inválida o que trae un valor que su campo no admite (`numero:"MALA"`, `sala:"Inexistente"`) sale con su error en su sitio y los demás se leen igual; nunca se cae el lote entero. Una clave desconocida dentro de un elemento sí rechaza la llamada entera, porque el esquema publicado es estricto: eso es un error de forma, no un documento que falle.

`limite` y `limite_caracteres` se aplican a **cada** elemento y no se reparten: así el texto de cada uno es exactamente el de su llamada simple con esos mismos topes.

La respuesta empieza por «Lote de N normas.» o «Lote de N providencias.», sigue con cada resultado bajo un encabezado numerado que repite qué se pidió («1. Ley 909 de 2004, arts. 5 y 6») y cierra con «N leídas, M con error». Los elementos se piden uno tras otro por la misma cola de una petición por segundo y dominio: **un lote no sube el ritmo**, y las peticiones de una norma al Gestor y su ficha a SUIN siguen saliendo a la vez porque son dominios distintos. Medido el 2026-12-05 sobre el bundle y sin caché de disco, un lote de 3 normas tardó 10,4 s con 9 peticiones, y las mismas 3 llamadas sueltas 11,3 s con las mismas 9: el lote ahorra idas y vueltas del cliente, no peticiones a los portales.

Con `normas` o `providencias` no se combinan los parámetros sueltos ni las listas (`palabras`, `tema`): mezclarlos se rechaza antes de salir a la red, con el ejemplo que funciona.

### Elegir las fuentes al instalar

Si no necesitas ciertas fuentes, apágalas con la variable de entorno `FUENTES` (en Claude Desktop, campo **Fuentes**). Las herramientas exclusivas de una fuente apagada no se publican y las compartidas la omiten avisándolo.

Cada fuente tiene su clave y se apaga por separado. Hay dos formas, que no se mezclan:

- **Todas menos estas:** `-mintrabajo,-creg`.
- **Solo estas:** `corte,suin`. El Gestor Normativo sigue activo aunque no se nombre, porque es el corpus principal; se quita con `-gestor`.

Claves: `gestor`, `corte`, `suprema`, `consejo`, `sic_relatoria`, `jep_relatoria`, `ccb_laudos`, `supersociedades_relatoria`, `dian`, `suin`, `senado`, `diario`, `sidn`, `gaceta_congreso`, `anm_avisos`, `creg`, `anh`, `upme`, `anla`, `secop`, `secop_i`, `multas`, `proponentes`, `proponentes_i`, `paa`, `paa_i`, `dane`, `ideam`, `upra`, `igac`, `upme_geo`, `xm`, `terridata`, `suit`, `transmilenio`, `catastro_bogota`, `ckan_bogota`, `siata`, `banrep`, `snies`, `arancel`, `confecamaras`, `siis`, `supersoc_estados`, `supersoc_insolvencia`, `dian_comercio`, `sipi_marcas`, `sipi_patentes`, `sipi_disenos`, `sirna`, `copnia`, `conalpe`, `jcc`, `pep`, `sigep`, `cvlac`, `datos_gov`, `minagricultura`, `minenergia`, `ica`, `anm`, `ant`, `supersociedades`, `sic`, `invima`, `superfinanciera`, `supersalud`, `mintrabajo`, `mineducacion`, `mintic`, `cancilleria`, `minciencias`, `mincit`, `ansv`, `supertransporte`, `mintransporte`, `unidadvictimas`, `parques`, `ancp`, `minsalud`, `supersolidaria`, `superservicios`, `auditoria`, `minvivienda`, `snr`, `aerocivil`, `icbf`, `dnda`, `cne`, `procuraduria`, `cndj`, `inpec`, `minambiente`, `jep`, `mindeporte`, `dimar`, `fogafin`, `dnp`, `sic_actos`, `sic_gaceta`. En los portales de instituciones es la misma que usa el parámetro `institucion`. `sectorial` es un atajo para el grupo que va de `minagricultura` a `sic_gaceta`. `sic` son las resoluciones de la SIC y `sic_relatoria`, los fallos que dicta como juez.

Para quitar herramientas enteras usa `DOMINIOS` (en Claude Desktop, campo **Herramientas**) con la misma sintaxis: `-contratacion` quita `contratacion` y `jurisprudencia,contratacion` deja esas dos y `norma`, que solo se quita con `-norma`. Claves: `norma`, `jurisprudencia`, `diario` (`buscar_diario_oficial`), `contratacion`, `empresa`, `persona` y `datos`. Todas se pueden apagar.

Las dos variables se combinan: una herramienta cuyas fuentes están todas apagadas tampoco se registra (`FUENTES=-secop` quita las dos plataformas, multas, proponentes y planes, y con ellos `contratacion`; `-secop_i`, solo SECOP I) y las instrucciones de `initialize` dicen cuál falta y por qué. Quitar herramientas ahorra contexto; quitar fuentes de una herramienta que sigue activa, no.

Una clave desconocida se ignora, y el servidor lo avisa en `stderr` y en sus instrucciones con las claves parecidas. Solo impide arrancar una configuración que no se puede aplicar: mezclar las dos formas o una lista «solo estas» sin ninguna clave válida.

---

## Velocidad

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

---

## Qué puedes preguntar

- «¿Qué dice la Ley 1221 de 2008 sobre el auxilio de conectividad?»
- «¿Qué dice la Resolución CREG 174 de 2021 sobre excedentes?»
- «Muéstrame el artículo 191 del Código de Comercio.»
- «¿Qué normas hay sobre teletrabajo?»
- «¿Qué reformas tiene anotadas el artículo 6 de la Ley 1221?»
- «Búscame jurisprudencia reciente de la Corte Constitucional sobre estabilidad laboral reforzada.»
- «Búscame tutelas de la Corte Suprema sobre teletrabajo y dime qué normas citan.»
- «¿Qué contratos de interventoría publicó en SECOP II el Municipio de Bucaramanga desde 2024?»

El servidor incluye además cinco prompts: *¿Qué normas aplican sobre un tema?*, *¿Esta norma sigue vigente?*, *Explícame esta norma en lenguaje sencillo*, *Compara dos normas* y *Aclarar una consulta ambigua*.

## Preguntas frecuentes

### ¿Cómo consulto una ley o un decreto colombiano desde Claude?

Instala el servidor ([Instalación](#instalación)) y pregunta por la norma con su número y año: «¿Qué dice la Ley 1221 de 2008?». `norma` la resuelve y devuelve su texto con el enlace oficial. También entiende los códigos por su nombre («tipo: "código penal"» con `articulos: ["83"]`) y resoluciones con su institución («tipo: "resolución", numero: "174", anio: "2021", institucion: "creg"»).

### ¿Cómo sé si una ley colombiana sigue vigente?

`norma` traslada las marcas del texto oficial y el estado que publica la ficha de SUIN-Juriscol («Vigente», «Derogado», «Vigencia en Estudio»...) con su enlace. También avisa «AÚN NO RIGE» o «PARTE DE ESTA NORMA AÚN NO RIGE» cuando la cláusula de entrada en vigor fija una fecha futura respecto al día de Bogotá. El servidor nunca afirma por su cuenta que una norma esté vigente: si no consta o SUIN no responde, lo declara.

### ¿Puedo buscar jurisprudencia de la Corte Constitucional, la Corte Suprema, el Consejo de Estado y la SIC?

Sí. `jurisprudencia` con `corte="constitucional"`, `"suprema"`, `"consejo_estado"` o `"sic"`. Con identificación estructurada lee una providencia (en la Constitucional `tipo`+`numero`+`anio` o la `ruta`; en la Suprema `ruta`+`sala`; en el Consejo el `id` de una lista o el `radicado` del proceso; en la SIC el `id` o el `expediente`) y con `palabras` o `tema` lista. La primera línea dice si es una lectura o una lista, y ninguna afirma vigencia. `seccion="citada_por"` (solo Constitucional) lista las providencias que citan una sentencia.

La SIC tiene dos caras y no se mezclan: `jurisprudencia` con `corte="sic"` trae los fallos que dicta como juez (protección al consumidor, competencia desleal y propiedad industrial) y `norma` con `institucion: "sic"` trae sus resoluciones y actos administrativos.

### ¿Con qué asistentes y editores funciona?

Con cualquier cliente MCP que ejecute servidores por stdio: Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Zed, Continue, LM Studio y clientes propios construidos con los SDK de MCP.

### ¿Es asesoría jurídica?

No. Es un conector hacia fuentes oficiales colombianas. Cada respuesta incluye el enlace a la fuente para verificar antes de decidir.

---

## Lo que debes saber antes de confiar en una respuesta

- **Esto no es asesoría jurídica.** Verifica siempre en el enlace que acompaña cada respuesta.
- **La vigencia no se deduce.** Ni el Gestor ni la mayoría de normogramas publican la vigencia como dato estructurado. El servidor muestra literal el estado que publica SUIN-Juriscol o una compilación como la de la CREG, además de las marcas del texto.
- **El buscador de normas busca en resúmenes y epígrafes.** `norma` con `palabras` no busca dentro del articulado. Para buscar dentro del texto de una norma concreta, usa `norma` con su `ref` y `buscar`.
- **SUIN puede no responder.** Si SUIN-Juriscol no acepta la conexión tras un reintento o falla, la cascada sigue con la siguiente fuente, declara el estado y no afirma vigencia.
- **SECOP no es un certificado.** `contratacion` muestra lo que ANCP-CCE publica en SECOP, que puede estar incompleto o actualizarse después de la consulta. Un contrato publicado no prueba su estado procesal, su vigencia ni su ejecución, y un vacío no prueba que no exista (la Tienda Virtual no está y cada búsqueda mira una sola plataforma). El valor sale sin columna de moneda y no se muestran cédulas ni datos personales de representantes.
- **Datos de personas: úsalos con una finalidad legítima.** `persona` solo lee lo que las entidades ya publican sobre la actividad profesional o el cargo, y nunca pide ni muestra cédula, correo, teléfono o dirección. Que un dato sea público no autoriza cualquier uso: la Ley 1581 de 2012 sigue exigiendo una finalidad. No sirve para perfilar a nadie ni para decidir sobre una persona sin comprobar el dato en el enlace oficial. Un nombre igual no prueba que sea la misma persona, y un vacío no prueba que no haya sanciones. Las correcciones se piden a la entidad que publica el registro; este servidor no guarda una base propia, solo la caché temporal de tu equipo (`CACHE_DIR=off` la quita del disco). Para no ofrecerla: `DOMINIOS=-persona`.
- **Una ficha de empresa no es un certificado.** El registro mercantil es una copia periódica en datos.gov.co, no el certificado de la cámara, y las cifras son las que la empresa reportó a Supersociedades.
- **Las cifras de `datos` son del proveedor.** El servidor no las recalcula ni completa. La fecha de actualización de un conjunto no es la fecha de la medida.
- **Código Civil por HTTP sin cifrar.** La Secretaría del Senado solo responde por HTTP plano (su puerto 443 no abre), por lo que el texto no se autentica en tránsito y cada respuesta lo advierte. Puede apagarse con `FUENTES=-senado`.
- **Diario Oficial sin articulado.** `buscar_diario_oficial` informa el número de edición, tipo y fecha de publicación. No lista todas las normas de cada diario ni descarga su PDF.
- **Línea jurisprudencial.** `jurisprudencia` con `seccion="citada_por"` y la sentencia (`tipo`+`numero`+`anio`) muestra las providencias citantes registradas en la ficha de la relatoría. Citar una sentencia no implica reiterarla, y el portal limita el bloque a 100 entradas.
- **Ritmo de consulta.** Máximo una petición por segundo por dominio, sin peticiones simultáneas al mismo sitio y respetando `Retry-After`.
- **Privacidad.** Las consultas salen directo hacia los portales públicos del Estado colombiano, que registran las peticiones y tu dirección IP. No hay telemetría ni servidores intermedios.
- **Reguladores sectoriales.** Varios publican PDF o Word. El texto se extrae del fichero; si es un PDF **escaneado**, `norma` devuelve sus páginas como imágenes para que las lea el modelo (no hay OCR: la transcripción no es de este servidor y no se afirma su contenido). La lectura de un escaneo cuesta una petición de más al portal y unos ~1.560 tokens por página en el cliente. Casi ninguno publica estado de vigencia; cuando la ficha lo trae (Minenergia), se traslada literal y se dice de dónde sale.
- **DIAN.** La primera consulta al normograma de la DIAN puede tardar alrededor de 20 segundos porque el portal entrega la respuesta completa sin límite en servidor.
- **Consejo de Estado.** El `id` de una lista (`<radicado>:<guid>`) no caduca: `jurisprudencia` pide a SAMAI un token nuevo cada vez. Para citar se usa el radicado.
- **Corte Suprema.** `jurisprudencia` exige `ruta` y la misma `sala` con la que apareció en la lista; sin `sala` no se busca ni se lee.
- **Corte Constitucional.** La relatoría no indexa frases largas: `jurisprudencia` reintenta con el término más distintivo y lo anuncia en la respuesta. `pagina` recorre bloques de 100 y cada salto puede perder el documento del índice 100: la respuesta lo declara.

---

## Pruebas

La suite del repositorio es una sola capa sobre el bundle real (`server/index.js`): los escenarios de `test/escenarios.ts` contra los portales vivos. No hay pruebas unitarias de funciones internas ni respuestas grabadas, porque una salida grabada no cambia nunca y no avisa de que un portal cambió.

- **`npm run test:red`**: compila `server/` y ejecuta `test/red-portales.ts`: cada escenario contra los portales vivos y sin caché, comparado con `test/esperado/` (byte a byte un documento fijo; por forma un listado, un lote o una ficha). Detecta cambios en los sitios oficiales. `ACTUALIZAR=1 npm run test:red` reescribe lo esperado cuando se acepta un cambio del portal; `SIN_RED=1` la omite.
- **`npm run medir`**: ejecuta `scripts/medir.ts` sobre el bundle y los portales vivos, aislando cada escenario en su propia carpeta temporal de caché para medir frío, disco y memoria.

## Para desarrolladores

```bash
npm install
npm run check            # typecheck + lint + arquitectura + inalcanzables + build + presupuesto de contexto (sin red)
npm run verificar        # check + test:red (contra portales vivos)
npm run medir            # latencias frío / disco / memoria por escenario
npm run pack             # empaqueta normativa-colombia.mcpb
```

Estructura del repositorio:

| Ruta | Responsabilidad |
| --- | --- |
| `src/index.ts` | Registro de las 7 herramientas, 8 recursos y 5 prompts MCP |
| `src/arranque.ts` | Arranque stdio y cierre limpio del proceso |
| `src/servidor/` | `instrucciones.ts` (texto de `initialize`), `prompts.ts`, `recursos.ts` (guías y catálogo) y `aviso_version.ts` |
| `src/herramientas/` | Una carpeta por herramienta con `index.ts` de entrada (`norma/`, `jurisprudencia/`, `buscar_diario_oficial/`, `contratacion/`, `empresa/`, `persona/`, `datos/`); `jurisprudencia/` tiene un módulo por corte y la lectura compartida |
| `src/fuentes/normas/` | Tabla de fuentes, adaptadores de actos y lógica de cascada |
| `src/fuentes/gestor/` | Adaptador del Gestor Normativo de Función Pública |
| `src/fuentes/suin/` | Adaptador de SUIN-Juriscol (búsqueda, ficha y documento) |
| `src/fuentes/diario_oficial/` | Adaptador del Diario Oficial (Imprenta Nacional) |
| `src/fuentes/senado/` | Actos publicados por el Senado |
| `src/fuentes/contratacion/` | Catálogo del dominio `contratacion` y adaptadores `secop/` y `secop_i/` (consulta Socrata acotada, mapeo de campos y canario de esquema) |
| `src/fuentes/empresa/`, `persona/`, `datos/` | Un adaptador por portal con el contrato común `Portal` (`src/nucleo/dominios/portal.ts`) |
| `src/nucleo/socrata.ts` | Cliente único de `datos.gov.co` para los conjuntos que leen las fuentes |
| `src/fuentes/jurisprudencia/` | `corte/` (Corte Constitucional), `suprema/` (Corte Suprema), `consejoestado/` (SAMAI) y `sic/` (relatoría jurisdiccional de la SIC) |
| `src/fuentes/sectorial/` | `adaptador.ts` y `registro.ts` del registro sectorial; `listado.ts` y `normograma.ts` (motores); `deduplicar.ts`; `actos_personal.ts`; `documentos/` (PDF, Word y ZIP); `propios/` (adaptadores de entidad) y las definiciones de `tabla/` |
| `src/nucleo/http/` | Transporte HTTP/HTTPS (`keepAlive`, Brotli, plazo de conexión igual al de la petición), ritmo, reintentos, disyuntor, autoridades AIA |
| `src/nucleo/dominios/` | Tipos de dominio y descriptor de fuente, marca `Nit`, controles `DOMINIOS`/`FUENTES` y `ref` opaca sin estado |
| `src/nucleo/cache/` | Caché en memoria, disco por defecto, TTL por norma, copias HTTP y `veredictos.ts` (`sin-conexion.json`) |
| `src/nucleo/citas/` | Parser de citas, menciones y radicados de 23 dígitos |
| `src/nucleo/norma/` | La forma del documento normativo: `consulta.ts`, `documento.ts`, `identidad.ts`, `instituciones.ts`, `codigos.ts` y `cobertura.ts` (matriz de 85 áreas) |
| `src/nucleo/pdf/` | Lector de PDF propio, sin dependencias: estructura y xref, filtros (Flate, LZW, ASCII, RunLength, predictor), cifrado, CCITT G3/G4, extracción de texto y páginas escaneadas como imágenes |
| `src/nucleo/parse/` | Segmentación de artículos y secciones, limpieza HTML, historial, vigencia, detección de PDF escaneado, `normalizar.ts`, `stopwords.ts` y `CanarioError` |
| `src/nucleo/respuesta/` | Lo que se le contesta al agente: `alcance.ts` (fuentes apagadas), `vacio.ts` (cero resultados), `portal_roto.ts`, `contenido.ts` (texto + imágenes de un escaneo), `compacta.ts` (salida compacta y línea `Ver:`) y `dominio.ts` (contrato de respuesta de los dominios nuevos) |
| `src/nucleo/fecha.ts` | Fecha de Bogotá; se queda suelto porque lo usan fuentes, herramientas y núcleo |
| `scripts/` | `construir.ts`, `contexto.ts`, `catalogo.ts`, `llamar.ts`, `cobertura.ts`, `medir.ts`, `sondear.ts`, `arquitectura.ts`, `inalcanzables.ts`, `exportaciones-muertas.ts`, `duplicados.ts`, `diferencial-pdf.ts` |
| `test/` | `red-portales.ts` (`npm run test:red`), `escenarios.ts`, `cliente.ts`, `comparacion.ts`, `forma.ts`, `esperado/` |

Notas técnicas para quien modifique el código:

- **Cadenas TLS incompletas.** Varios portales envían su certificado sin el intermedio. `src/nucleo/http/autoridades.ts` descarga el intermedio declarado en la extensión AIA del certificado y lo acepta solo si lo firma una raíz de Node (`cadena_aia.ts`). Los intermedios conocidos que trae el propio binario (`respaldo.pem`, junto a `autoridades.ts`) son el respaldo. Nunca se usa `rejectUnauthorized: false` en peticiones de datos.
- **Códigos HTTP que engañan.** La Corte Suprema responde HTTP 200 con página de mantenimiento ante rutas inexistentes y la Corte Constitucional devuelve el armazón de su SPA en lugar de 404. Los parsers validan la estructura esperada y lanzan `CanarioError` cuando cambia el portal.
- **Fallo de red distinto de vacío.** `norma` separa las fuentes sin resultados de las fuentes que fallaron, evitando concluir que una norma no existe cuando un portal está caído.
- **SIC en sede electrónica.** El adaptador de la SIC apunta directo a `sedeelectronica.sic.gov.co`, evitando la redirección desde `www.sic.gov.co`.

## Contribuir

Las guías están en [CONTRIBUTING.md](CONTRIBUTING.md). Las cuatro reglas fijas son: el canario grita en lugar de devolver vacío, nunca se desactiva la verificación TLS, no se sube el ritmo de peticiones y ninguna respuesta afirma vigencia.

Para reportar una respuesta errónea, abre un [issue](https://github.com/Angelthebestone/Normativa-colombiana-MCP/issues/new/choose). Para reportar una vulnerabilidad, sigue [SECURITY.md](SECURITY.md) sin abrir un issue público.

## Licencia

Código bajo licencia Apache 2.0 (ver [LICENSE](LICENSE)). Sobre los contenidos consultados y el acceso automatizado, mira [NOTICE.md](NOTICE.md).
