# Desarrollo

Las reglas del repositorio están en [AGENTS.md](../AGENTS.md) y cómo proponer un cambio, en [CONTRIBUTING.md](../CONTRIBUTING.md).

```bash
npm install
npm run check            # typecheck + lint + arquitectura + inalcanzables + build + presupuesto de contexto (sin red)
npm run verificar        # check + test:red (contra portales vivos)
npm run medir            # latencias frío / disco / memoria por escenario
node scripts/catalogo.ts --escribir   # regenera docs/fuentes.md
node scripts/contraste.ts gestor:7533 originales/   # norma contra la página del Gestor, guardada antes como originales/7533.html
npm run pack             # empaqueta normativa-colombia.mcpb
```

Estructura del repositorio:

| Ruta | Responsabilidad |
| --- | --- |
| `src/index.ts` | Registro de herramientas, recursos y prompts MCP |
| `src/catalogo.ts` | Todas las fuentes registradas y qué herramientas quedan activas |
| `src/lanzador.ts`, `src/arranque.ts` | Qué versión se carga y cierre limpio del proceso |
| `src/servidor/` | Instrucciones y prompts, aviso de versión y actualización automática |
| `src/herramientas/` | Una carpeta por herramienta. Las grandes se parten por modo (`norma/`) o por corte (`jurisprudencia/`) |
| `src/fuentes/<dominio>/<portal>/` | Un fichero por portal con el contrato común `Portal`: `contratacion`, `empresa`, `persona` y `datos` |
| `src/fuentes/{gestor,suin,senado,dian,creg,diario_oficial}/` | Adaptadores de los corpus de normas |
| `src/fuentes/normas/` | Orden de consulta de las fuentes de `norma` y su registro |
| `src/fuentes/sectorial/` | Reguladores y ministerios: el contrato `Adaptador` y un fichero por sector en `portales/` |
| `src/fuentes/jurisprudencia/` | Un adaptador por corte o relatoría |
| `src/nucleo/http/` | Transporte, certificados, ritmo, disyuntor y formularios con sesión |
| `src/nucleo/dominios/` | Contrato `Portal`, búsqueda entre fuentes, `ref` y controles `FUENTES` y `DOMINIOS` |
| `src/nucleo/socrata.ts` | Cliente único de `datos.gov.co` |
| `src/nucleo/cache/` | Caché en memoria y en disco |
| `src/nucleo/{norma,citas,parse,html}/` | Forma del documento normativo, citas y lectura de HTML |
| `src/nucleo/{pdf,documento}/` | Lector de PDF propio, Word y Excel |
| `src/nucleo/respuesta/` | Cómo se escribe lo que recibe el agente |
| `scripts/` | Construcción, comprobaciones de la puerta y mediciones |
| `test/` | Escenarios contra los portales vivos y su salida esperada |

Un fichero guarda un concepto y llega a 500 líneas como mucho; lo comprueba `npm run arquitectura`.

Notas técnicas para quien modifique el código:

- **Cadenas TLS incompletas.** Varios portales envían su certificado sin el intermedio. `src/nucleo/http/autoridades.ts` descarga el intermedio declarado en la extensión AIA del certificado y lo acepta solo si lo firma una raíz de Node (`cadena_aia.ts`). Los intermedios conocidos que trae el propio binario (`respaldo.pem`, junto a `autoridades.ts`) son el respaldo. Nunca se usa `rejectUnauthorized: false` en peticiones de datos.
- **Códigos HTTP que engañan.** La Corte Suprema responde HTTP 200 con página de mantenimiento ante rutas inexistentes y la Corte Constitucional devuelve el armazón de su SPA en lugar de 404. Los parsers validan la estructura esperada y lanzan `CanarioError` cuando cambia el portal.
- **Fallo de red distinto de vacío.** `norma` separa las fuentes sin resultados de las fuentes que fallaron, evitando concluir que una norma no existe cuando un portal está caído.
- **SIC en sede electrónica.** El adaptador de la SIC apunta directo a `sedeelectronica.sic.gov.co`, evitando la redirección desde `www.sic.gov.co`.

## Pruebas

La suite del repositorio es una sola capa sobre el bundle real (`server/index.js`): los escenarios de `test/escenarios.ts` contra los portales vivos. No hay pruebas unitarias de funciones internas ni respuestas grabadas, porque una salida grabada no cambia nunca y no avisa de que un portal cambió.

- **`npm run test:red`**: compila `server/` y ejecuta `test/red-portales.ts`: cada escenario contra los portales vivos y sin caché, comparado con `test/esperado/` (byte a byte un documento fijo; por forma un listado, un lote o una ficha). Detecta cambios en los sitios oficiales. `ACTUALIZAR=1 npm run test:red` reescribe lo esperado cuando se acepta un cambio del portal; `SIN_RED=1` la omite.
- **`npm run medir`**: ejecuta `scripts/medir.ts` sobre el bundle y los portales vivos, aislando cada escenario en su propia carpeta temporal de caché para medir frío, disco y memoria.
