# Normativa Colombia MCP: leyes, decretos y jurisprudencia de Colombia para Claude y agentes de IA

[![npm](https://img.shields.io/npm/v/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![descargas npm](https://img.shields.io/npm/dm/normativa-colombia-mcp.svg)](https://www.npmjs.com/package/normativa-colombia-mcp)
[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-servidor-black.svg)](https://modelcontextprotocol.io)

**Normativa Colombia MCP** es un servidor de código abierto del [Model Context Protocol (MCP)](https://modelcontextprotocol.io) para consultar **leyes, decretos, resoluciones, conceptos y jurisprudencia de Colombia** desde Claude, Cursor, VS Code o cualquier asistente de IA. Consulta en vivo fuentes oficiales: Gestor Normativo de la Función Pública, Corte Constitucional, Corte Suprema de Justicia, Consejo de Estado, SUIN-Juriscol, DIAN, Diario Oficial, Secretaría del Senado, normogramas sectoriales, los contratos estatales de SECOP I y II y, desde la 2.2, registros públicos de empresas y profesionales y datos abiertos (datos.gov.co, DANE, IDEAM, UPRA, IGAC, UPME, XM, TerriData, SUIT).

[Instalación](#instalación) · [Herramientas](#herramientas) · [Fuentes](docs/fuentes.md) · [Documentación](docs/README.md) · [Límites](docs/limites.md) · [Desarrollo](docs/desarrollo.md)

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

## Instalación

**Claude Desktop:** descarga `normativa-colombia.mcpb` desde [Releases](https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases), arrástralo a **Configuración → Extensiones** y confirma. No hace falta instalar Node y se actualiza sola.

**Claude Code:**

```bash
claude mcp add normativa-colombia -- npx -y normativa-colombia-mcp@latest
```

**Cursor, Windsurf, LM Studio y otros clientes MCP** (Node 18 o superior):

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

VS Code, Bun, instalación desde el código y cómo comprobar que quedó bien: [docs/instalacion.md](docs/instalacion.md). Para apagar fuentes o herramientas: [docs/configuracion.md](docs/configuracion.md).

## Herramientas

| Herramienta | Para qué |
| --- | --- |
| `norma` | Lee o lista leyes, decretos, códigos, resoluciones y conceptos, y compara dos artículos |
| `jurisprudencia` | Lista o lee providencias de las altas cortes, la SIC, la JEP, la Supersociedades y laudos de la CCB |
| `buscar_diario_oficial` | Dice en qué Diario Oficial salió una norma y qué ediciones hay entre dos fechas |
| `contratacion` | Busca contratos de SECOP I y II, multas, proponentes y planes de adquisiciones |
| `empresa` | Arma la ficha pública de una empresa por nombre o NIT |
| `persona` | Consulta registros profesionales, sanciones y cargos públicos, nunca por cédula |
| `datos` | Busca y lee datos abiertos, indicadores territoriales, trámites y el arancel de aduanas |
| `descargar` | Guarda documentos en una carpeta: el fichero original o el texto completo ([docs/descargas.md](docs/descargas.md)) |
| `comercio_exterior` | Arancel, impuestos, requisitos y sanciones para exportar a EE. UU., la UE, China, México o Brasil, o importar a Colombia |

Parámetros y ejemplos: [docs/herramientas.md](docs/herramientas.md). Cómo pedir varias cosas a la vez: [docs/llamadas-en-paralelo.md](docs/llamadas-en-paralelo.md).

## Antes de confiar en una respuesta

- **No es asesoría jurídica.** Cada respuesta trae el enlace oficial para verificar.
- **La vigencia no se deduce.** Se traslada lo que publica la fuente y, si no consta, se dice.
- **Un vacío no prueba que algo no exista.** La respuesta nombra las fuentes consultadas y las que fallaron.
- **Los datos de personas exigen una finalidad legítima** (Ley 1581 de 2012).
- **Privacidad.** Las consultas van directo a los portales oficiales. No hay telemetría ni servidores intermedios.

La lista completa está en [docs/limites.md](docs/limites.md).

## Qué puedes preguntar

- «¿Qué dice la Ley 1221 de 2008 sobre el auxilio de conectividad?»
- «¿Qué dice la Resolución CREG 174 de 2021 sobre excedentes?»
- «Muéstrame el artículo 191 del Código de Comercio.»
- «¿Qué normas hay sobre teletrabajo?»
- «¿Qué reformas tiene anotadas el artículo 6 de la Ley 1221?»
- «Búscame jurisprudencia reciente de la Corte Constitucional sobre estabilidad laboral reforzada.»
- «Búscame tutelas de la Corte Suprema sobre teletrabajo y dime qué normas citan.»
- «¿Qué arancel pagan las rosas colombianas en Alemania?»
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


## Contribuir

Las guías están en [CONTRIBUTING.md](CONTRIBUTING.md). Las cuatro reglas fijas son: el canario grita en lugar de devolver vacío, nunca se desactiva la verificación TLS, no se sube el ritmo de peticiones y ninguna respuesta afirma vigencia.

Para reportar una respuesta errónea, abre un [issue](https://github.com/Angelthebestone/Normativa-colombiana-MCP/issues/new/choose). Para reportar una vulnerabilidad, sigue [SECURITY.md](SECURITY.md) sin abrir un issue público.

## Licencia

Código bajo licencia Apache 2.0 (ver [LICENSE](LICENSE)). Sobre los contenidos consultados y el acceso automatizado, mira [NOTICE.md](NOTICE.md).
