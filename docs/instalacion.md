# Instalación

Cuatro formas de instalar el servidor, según el cliente. Para apagar fuentes o herramientas, mira [Configuración](configuracion.md).

## Opción A: Claude Desktop, con un clic

La más sencilla si usas Claude Desktop: no requiere instalar Node ni editar archivos de configuración.

1. Descarga `normativa-colombia.mcpb` desde [Releases](https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases).
2. Abre Claude Desktop, ve a **Configuración → Extensiones**, arrastra el archivo a la ventana y confirma.
3. *(Opcional)* En la configuración de la extensión **Normativa Colombia**, el campo **Fuentes** permite apagar fuentes (por ejemplo `-creg,-anh,-upme,-anla,-sectorial`) o dejar solo algunas (`corte,suin`). Si queda vacío, activa todas.

**Actualizaciones:** desde la 2.1.2, la extensión se actualiza sola. Al abrirse mira npm; si hay una versión más nueva, la descarga, comprueba su huella SHA-512 y la usa en el siguiente inicio del cliente. Si la versión descargada no arranca, vuelve a la instalada. Para impedirlo, apaga el campo **Actualización automática** de la extensión: solo avisará, con el enlace al último release. Con `CACHE_DIR=off` tampoco descarga nada. Quien tenga la 2.1.1 o anterior instala la 2.1.2 a mano una vez.

Fuera del `.mcpb` está apagada: con `npx` ya basta `@latest`. Se enciende con la variable `ACTUALIZACION_AUTOMATICA=true`.

## Opción B: cualquier otro cliente MCP, desde npm (recomendada)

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

### Comprobar que quedó bien

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"prueba","version":"1"}}}' \
  | npx -y normativa-colombia-mcp@latest
```

Debe responder un JSON con `"name":"normativa-colombia"` y el campo `instructions`.

## Opción C: desde el código

Para desarrollo local o para fijar una versión propia. Requiere **Node 22 o superior**:

```bash
git clone https://github.com/Angelthebestone/Normativa-colombiana-MCP.git
cd Normativa-colombiana-MCP
npm install
npm run build            # genera server/: index.js (lanzador) y servidor.js (bundle)
```

Apunta el cliente a `node /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js`.

> Carpeta sin espacios: si la ruta local contiene espacios (como `C:\Users\...\normativa mcp\server\index.js`), algunos clientes lanzan el comando sin comillas y Node falla al leer la ruta truncada. Para instalación local, clona en una ruta sin espacios o usa la Opción B (`npx`).

## Opción D: con Bun (alternativa opcional)

Node es el runtime de referencia para las pruebas (`npm run check`) y para el `.mcpb`. El bundle de `server/index.js` también arranca con [Bun](https://bun.sh) (probado a mano con Bun 1.4.2): mismo `tools/list`, mismas respuestas y verificación TLS completa. Apunta el cliente a `bun /ruta/absoluta/a/Normativa-colombiana-MCP/server/index.js`. Construir el proyecto sigue requiriendo Node.
