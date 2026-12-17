## Why

La versión 2.1 necesita cerrar dos brechas. Primera: la superficie pública ya pesa 19.743 caracteres de JSON en `tools/list` (≈4.936 tokens) con solo tres herramientas, más 3.431 caracteres en `instructions`. Añadir fuentes sin recortar las descripciones repetidas encarece cada conversación. Segunda: el corpus normativo actual cubre varias ramas (Gestor, SUIN, altas cortes, DIAN, CREG, Superfinanciera, SIC y normogramas sectoriales), pero no garantiza al menos una fuente pública registrada para cada una de las 85 áreas jurídicas de la lista del usuario.

## What Changes

- **Recorte de descripciones para 2.1.** Se recortan `DESCRIPCION` y los textos `describe()` de `norma`, `jurisprudencia` y `buscar_diario_oficial` sin cambiar parámetros ni salidas. Se elimina de `tools/list` lo que el esquema o los errores ya enseñan. La información extensa queda en recursos MCP o en los errores de validación.
- **Presupuesto de contexto comprobado.** Se añade `scripts/contexto.ts` a `npm run check`. El bundle real debe quedar en `tools/list` con 14.000 caracteres JSON o menos, con una descripción de 600 caracteres o menos por herramienta y con `instructions` de 2.000 caracteres o menos. Se mide antes y después con `initialize`, `tools/list` y `prompts/list`.
- **Alta incremental de fuentes en `norma`.** Cada unidad añade exactamente una fuente pública nacional al registro y a la cascada de `norma`. Ninguna herramienta nueva por fuente. La fuente declara cobertura, áreas jurídicas, acceso, tipos documentales, límites, canario, rutas y advertencias. Entra por `src/fuentes/sectorial` o por el lector propio correspondiente y es apagable con `FUENTES`.
- **Matriz de cobertura de las 85 áreas jurídicas.** Un catálogo único asigna cada área de la lista a al menos una fuente registrada y a un tipo de documento. Si un área no tiene portal público que la respalde, se marca `sin-fuente-publica` con su motivo. El catálogo guía la siguiente fuente y prueba que no falta cobertura de 2.1.
- **Una fuente por unidad, verificada antes.** Antes de codificar una fuente candidata se comprueba que responde 200 sin credenciales, sin captcha ni sesión, que es nacional y que su contenido es documental. Las fuentes privadas, locales, con credenciales o captcha quedan descartadas. Cada unidad incluye adaptador, metadatos, canario, escenario de prueba, `FUENTES`/`NOMBRE_FUENTE`, README y CHANGELOG.
- **Cola inicial de candidatas**, sujeta a la verificación previa. Para cubrir los huecos de las 85 áreas: ANCP-CCE (contratación estatal), MinSalud (salud y bioderecho), Supersolidaria (cooperativo), Superservicios (servicios públicos), Contaduría General (fiscal y presupuestal), MinVivienda (urbanístico y construcción), SNR (notarial y registral), Aerocivil (aeronáutico), ICBF (infancia y adolescencia), DNDA (derecho de autor), CNE (electoral), Procuraduría (disciplinario), CNDJ (disciplinario), INPEC (penitenciario), MinAmbiente (ambiental), JEP (justicia transicional), MinDeporte (deportivo), DIMAR (marítimo), MinHacienda (fiscal y presupuestal), DNP (fiscal y presupuestal), Senado (ampliación parlamentaria), SIC Gaceta de la Propiedad Industrial (propiedad industrial) y SIC Actos y Sanciones (propiedad intelectual, consumo y datos). Las que no pasen la validación se reemplazan por otra candidata de la misma área.

## Capabilities

### New Capabilities

- `normas/cobertura-fuentes`: alta incremental de fuentes en `norma`, contrato de fuente pública sin credenciales, matriz de cobertura de las 85 áreas jurídicas y regla de una fuente por unidad.

### Modified Capabilities

- `herramientas/definicion-herramientas`: presupuesto de contexto comprobado y descripciones y esquemas compactos sin cambiar el comportamiento de las herramientas.

## Impact

- **Código:** `src/herramientas/norma/`, `src/herramientas/jurisprudencia/`, `src/herramientas/buscar_diario_oficial/`, `src/fuentes/sectorial/`, lectores propios nuevos, `src/nucleo/respuesta/alcance.ts`, `src/index.ts` y `scripts/contexto.ts` nuevo.
- **Pruebas:** `test/escenarios.ts` y `test/esperado/` para cada fuente nueva, más una comprobación de presupuesto de `tools/list`. La puerta `npm run check` incluye el nuevo script.
- **Documentación y API:** `README.md`, `manifest.json` y `CHANGELOG.md` acompañan cada fuente. No cambian herramientas, parámetros ni formatos de respuesta. Las descripciones de 2.1 son más cortas y la fuente nueva se elige con `institucion`.
- **Fuera de alcance:** herramientas de dominio nuevas (`empresa`, `contratacion`, `persona`, `datos`), datos operativos como SECOP fuera de normativa, fuentes con credenciales o locales, diagnóstico de personas y cambios de ritmo, TLS o reglas de vigencia.
