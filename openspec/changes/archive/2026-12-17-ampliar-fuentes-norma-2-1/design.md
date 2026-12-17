# Design

## Context

Ver `proposal.md - Why`. El diseño parte de este estado observado en el repositorio:

- El servidor registra tres herramientas en `src/index.ts`: `norma`, `jurisprudencia` y `buscar_diario_oficial`. `norma` consulta la cascada de fuentes de `src/fuentes/normas/` y los adaptadores de `src/fuentes/sectorial/`.
- La puerta actual es `npm run check` (`typecheck`, `lint`, `arquitectura`, `inalcanzables`). Las pruebas de comportamiento son las de `npm run test:red` sobre portales vivos; no hay pruebas de funciones privadas.
- El catálogo de fuentes apagables está en `src/nucleo/respuesta/alcance.ts`. Las fuentes declaradas en `FUENTES` se apagan y quedan fuera de `Alcance`; el Gestor no se puede apagar.
- El presupuesto de contexto se midió sobre `server/index.js` con `initialize`, `tools/list` y `prompts/list`: `tools/list` pesa 19.743 caracteres JSON (≈4.936 tokens), con descripciones de 5.842 caracteres y esquemas de 12.983; `instructions` pesa 3.431. Por herramienta: `norma` 7.941 caracteres, `jurisprudencia` 9.649 y `buscar_diario_oficial` 2.149.

## Goals / Non-Goals

**Goals:**

- Dejar la superficie pública dentro de un presupuesto medido y comprobado en `npm run check`.
- Recortar descripciones y esquemas sin cambiar nombres de herramientas, parámetros, salidas ni la primera línea de respuesta.
- Incorporar fuentes públicas nuevas a `norma` de una en una, con su canario y su escenario, y mantener una matriz de cobertura que sostenga las 85 áreas jurídicas del alcance.

**Non-Goals:**

- Crear las herramientas de dominio `empresa`, `contratacion`, `persona` o `datos`.
- Integrar SECOP o datos operativos en `norma`; esos datos no son actos normativos.
- Aceptar fuentes con credenciales, sesión, captcha, acceso local o privado.
- Tocar la verificación TLS, el límite de una petición por segundo, la prohibición de escribir en stdout o la regla de no afirmar vigencia.
- Reemplazar las pruebas vivas por grabaciones ni añadir pruebas de funciones privadas.

## Decisions

**D1. Medir el presupuesto sobre el bundle real y meterlo en `npm run check`.**
`scripts/contexto.ts` arranca `server/index.js` como el cliente MCP, hace `initialize`, `tools/list` y `prompts/list` y publica:
- caracteres de `instructions`;
- caracteres del JSON de `tools/list` (`JSON.stringify(result.tools).length`);
- descripción más larga por herramienta;
- caracteres de `prompts/list`.
El script falla con salida distinta de cero si `tools/list` supera 14.000, si una descripción supera 600 o si `instructions` supera 2.000. La puerta ejecuta la construcción antes de este chequeo para no medir un bundle viejo. Es la medición que exige el spec `herramientas/definicion-herramientas`; se versiona como script de proyecto, no como script desechable.

*Alternativas descartadas:* confiar en la opción de descripciones bajo demanda del cliente (no todos los clientes la tienen); añadir una herramienta `ayuda` de documentación (añade un esquema más y consume contexto). Los recursos MCP cuestan en la lista solo la URI y el título corto.

**D2. Las descripciones cortas remiten a recursos MCP.**
La descripción de cada herramienta conserva solo el enrutado y lo que un agente necesita antes de abrir el esquema: qué hace, cuándo no usarla, la herramienta hermana y las combinaciones que el esquema no expresa. El resto se mueve a recursos: `guia://norma`, `guia://jurisprudencia`, `guia://buscar_diario_oficial` y `catalogo://fuentes`. `catalogo://fuentes` se deriva del registro de fuentes y de la matriz de cobertura; no se escribe a mano otra lista. `src/servidor/` expone el registro de recursos sin importar fuentes; `src/index.ts` compone y pasa el texto. Si un cliente no soporta recursos, las herramientas y los errores de validación siguen siendo autosuficientes; ningún error de validación pierde la lista de alternativas válidas ni el ejemplo.

**D3. Una fuente nueva entra por el registro de fuentes, no por `index.ts`.**
Según el tipo de portal:
- si es un normograma o listado HTML, se implementa con `adaptadorNormograma` o `deListado` en `src/fuentes/sectorial/tabla/` y se registra en `src/fuentes/sectorial/registro.ts`;
- si necesita lectura propia, va en `src/fuentes/sectorial/propios/` y, si tiene lector no genérico, se declara en `src/fuentes/normas/registro.ts` como fuente propia;
- si es un `normograma.info` o un portal con lector propio, se reutiliza el lector existente antes de escribir otro.
Cada alta añade su metadato al adaptador o a la fuente: `acceso` (siempre `publico`), `portal`, `cobertura`, `limitaciones` (la advertencia de lo que no cubre), `tiposDocumento`, `áreas` y un canario con su ejemplo verificado. `FUENTES` gana la clave nueva de la fuente; la clave histórica `sectorial` sigue apagando el conjunto sectorial. La fuente se consulta con `institucion="<clave>"` y no añade una herramienta a `tools/list`. Una ampliación de cobertura de una fuente existente, como Senado, cuenta como una unidad y no crea clave nueva.

*Alternativa descartada:* una herramienta por fuente. Ya está descartada en la arquitectura del repositorio y en la medición de D1: multiplica `tools/list` y obliga al modelo a elegir entre portales hermanos. Otra alternativa descartada: copiar el portal en un índice empaquetado; el repositorio exige lectura en vivo y avisa cuando un portal cambia.

**D4. La matriz de cobertura es un dato único y una comprobación.**
La lista de las 85 áreas vive en un módulo de datos de dominio (`src/nucleo/norma/cobertura.ts` o el que establezca la implementación con el mismo servicio) y asocia cada área con sus fuentes registradas y tipos documentales. Las áreas sin portal público se marcan `sin-fuente-publica` con su motivo. `scripts/cobertura.ts` (también en `npm run check`) falla si falta un área, si la referencia no está en el registro de fuentes, o si dos fuentes nuevas se registran en el mismo incremento. La matriz es también la fuente de `catalogo://fuentes` y de la decisión de cuál es la siguiente fuente.

**D5. Orden de ataque: primero puerta y recorte, luego una fuente por unidad.**
La secuencia de implementación de unidades es:
1. recorte de descripciones y guías en recursos; presupuesto de contexto y compuertas;
2. matriz de cobertura con las 85 áreas y su comprobación;
3. una fuente candidata por unidad, empezando por la que cubre más áreas sin fuente y responde pública. Para cada candidata, primero se prueba con petición real que responde 200 sin credenciales, sin captcha y sin sesión; se guarda la medida en la bitácora del incremento y, si falla, se pasa a la siguiente candidata de la misma área;
4. cada unidad incluye el escenario y el canario, actualiza README, `manifest.json`/`NOMBRE_FUENTE` y CHANGELOG, y termina con la comprobación acotada en verde.

*Alternativa descartada:* implementar varias fuentes en un mismo commit. Si una rompe, no se puede aislar el fallo ni revertirla sola; además el usuario pidió una sola cosa a la vez.

**D6. La cobertura no se confunde con la existencia de la norma.**
Como el resto del MCP, una fuente nueva no afirma vigencia. Si un portal responde vacío, la respuesta dice que esa fuente respondió vacío y sigue consultando las demás; si falla, lo dice y no concluye que la norma no exista. El canario sube cuando cambia la estructura esperada y la respuesta grita con `CanarioError`.

**D7. Pruebas y evidencia.**
La comprobación acotada de cada unidad es `npx tsc --noEmit`, `npx oxlint src scripts test` y los escenarios nuevos/pasados de esa fuente. La puerta completa es `npm run check`; los portales vivos se tocan en fase con `npm run test:red`, no en cada unidad. Cada fuente nueva añade su caso a `test/escenarios.ts`; el escenario de listado se compara por forma (primera línea, campos y URLs normalizadas) y no por datos que cambian.

## Risks / Trade-offs

- [Recortar texto puede hacer que el modelo elija peor la herramienta] → Se conserva en la descripción el enrutado y la herramienta hermana; las combinaciones y ejemplos quedan en recursos y en errores de validación; se revisan los escenarios y se comprueba el presupuesto tras cada recorte.
- [Un cliente no soporta recursos MCP] → Las herramientas siguen respondiendo y los errores enseñan; los recursos son una mejora de progresión, no un requisito de funcionamiento.
- [El portal candidato está bloqueado por captcha, WAF o exige sesión] → Prueba real antes de codificar; si no responde 200 sin credenciales se descarta y se elige otra candidata de la matriz antes de escribirse ningún adaptador.
- [La matriz se vuelve una lista que hay que editar a mano en dos sitios] → El catálogo es la única lista; las claves se validan contra el registro de fuentes y un gate falla si no coinciden.
- [La matriz se confunde con una promesa de cobertura total] → Cada fila declara la fuente y el tipo documental; un área sin portal público queda `sin-fuente-publica` con motivo, sin inventar una fuente.

## Migration Plan

Sin migración de datos. Se publica como versión menor 2.1.0: primero el recorte y la puerta de contexto, después cada fuente como unidad separada. Para revertir se vuelve a la versión anterior del paquete o se apaga la fuente nueva con `FUENTES`; no hay estado persistido. Las fuentes nuevas se documentan en `README.md`, `manifest.json` y `CHANGELOG.md` en el mismo commit.

## Anexo: matriz de cobertura inicial

La tabla es la asignación inicial; el catálogo de implementación tendrá las 85 áreas como entradas nombradas y será la fuente de verdad. Un área puede cubrirse con varias fuentes; las candidatas nuevas se marcan `nueva`.

| Áreas jurídicas | Fuentes existentes | Fuentes nuevas 2.1 |
| --- | --- | --- |
| Derecho Constitucional, Derecho Procesal Constitucional | Gestor, SUIN, Corte Constitucional | - |
| Derecho Administrativo, Derecho Procesal Administrativo, Derecho de la Función Pública | Gestor, SUIN, Consejo de Estado | - |
| Derecho de la Contratación Estatal | Gestor, SUIN, Consejo de Estado | ANCP-CCE (nueva) |
| Derecho Disciplinario | Gestor, SUIN, Consejo de Estado | Procuraduría (nueva), CNDJ (nueva) |
| Derecho Penal, Derecho Penal Económico, Derecho Penal Militar, Derecho Penitenciario y Carcelario, Derecho Procesal Penal, Derecho Probatorio | Gestor, SUIN, Corte Suprema (Penal), Corte Constitucional | INPEC (nueva) |
| Derecho Tributario, Derecho Aduanero, Derecho Cambiario | DIAN, Gestor, SUIN, Consejo de Estado | - |
| Derecho Fiscal y Presupuestal | Gestor, SUIN | Contaduría General (nueva), MinHacienda (nueva), DNP (nueva) |
| Derecho Electoral | Gestor, SUIN, Corte Constitucional | CNE (nueva) |
| Derecho Parlamentario, Derecho Policivo | Gestor, SUIN, Corte Constitucional | Senado (ampliación de cobertura) |
| Derecho Urbanístico | Gestor, SUIN | MinVivienda (nueva) |
| Derecho Internacional Público, Derecho Internacional Humanitario (DIH), Derecho de los Derechos Humanos, Derecho Migratorio y de Extranjería, Derecho de la Justicia Transicional | Cancillería, Gestor, SUIN, Corte Constitucional, Consejo de Estado, Unidad para las Víctimas | JEP (nueva) |
| Derecho Económico y de Regulación Económica | Gestor, SIC, CREG, Superfinanciera, MinEnergía | - |
| Derecho de los Servicios Públicos Domiciliarios | Gestor, CREG, MinEnergía, Superfinanciera | Superservicios (nueva) |
| Derecho Propio y Jurisdicción Especial Indígena | Gestor, SUIN, Corte Constitucional, Consejo de Estado | - |
| Derecho Civil, Derecho de Personas, Derecho de Bienes, Derecho de Obligaciones, Derecho de Contratos, Derecho de Sucesiones, Derecho de Responsabilidad Civil, Derecho de Familia, Derecho de Infancia y Adolescencia | Senado (Código Civil), Gestor, SUIN, Corte Suprema (Civil), Corte Constitucional | ICBF (nueva) |
| Derecho Comercial o Mercantil, Derecho Societario, Derecho Concursal y de Insolvencia | Supersociedades, Gestor, SUIN, SIC | - |
| Derecho Financiero, Derecho Bancario, Derecho Bursátil y del Mercado de Valores, Derecho de Seguros | Superfinanciera, Gestor, SUIN, DIAN | - |
| Derecho de la Competencia, Derecho del Consumo, Derecho de Propiedad Intelectual, Derecho de Autor, Derecho de Propiedad Industrial | SIC, SIC Relatoría, Gestor, MinCIT | DNDA (nueva), SIC Actos y Sanciones (nueva), SIC Gaceta de la Propiedad Industrial (nueva) |
| Derecho Notarial y Registral, Derecho Inmobiliario, Derecho de la Construcción | Gestor, SUIN | SNR (nueva), MinVivienda (nueva) |
| Derecho de Transporte, Derecho Marítimo, Derecho Aeronáutico | Mintransporte, Supertransporte, ANSV | Aerocivil (nueva), DIMAR (nueva) |
| Derecho Internacional Privado | Cancillería, Gestor, SUIN, Corte Suprema | - |
| Derecho Laboral Individual, Derecho Laboral Colectivo, Derecho de la Seguridad Social, Derecho Pensional, Derecho de Riesgos Laborales, Derecho Procesal Laboral y de la Seguridad Social | Mintrabajo, Gestor, SUIN, Corte Suprema (Laboral), Corte Constitucional | - |
| Derecho Agrario y Rural, Derecho de Tierras y Restitución | MinAgricultura, ICA, ANT, Gestor, SUIN | - |
| Derecho Ambiental | ANLA, Parques Nacionales, Gestor, SUIN | MinAmbiente (nueva) |
| Derecho Minero, Derecho Energético y de Hidrocarburos | ANM, UPME, ANH, CREG, MinEnergía, Gestor | - |
| Derecho Cooperativo y de Economía Solidaria | Gestor, SUIN | Supersolidaria (nueva) |
| Derecho Procesal Civil, Derecho Procesal Penal, Derecho Procesal Administrativo, Derecho Procesal Laboral y de la Seguridad Social, Derecho Procesal Constitucional, Derecho Probatorio, Derecho Arbitral y Mecanismos Alternativos de Solución de Conflictos (MASC) | Gestor, SUIN, Corte Constitucional, Corte Suprema, Consejo de Estado | - |
| Derecho Informático y de las TIC, Derecho Digital y de Internet, Derecho de Protección de Datos Personales (Habeas Data), Derecho de Ciberseguridad, Derecho de la Inteligencia Artificial, Derecho de Telecomunicaciones | MinTIC, SIC, Gestor, SUIN, Corte Constitucional | - |
| Derecho Médico y Sanitario, Bioderecho y Bioética | INVIMA, Supersalud, Gestor, SUIN | MinSalud (nueva) |
| Derecho Deportivo | Gestor, SUIN | MinDeporte (nueva) |
| Derecho del Entretenimiento y Medios, Derecho de la Moda (Fashion Law) | MinTIC, SIC, DIAN, MinCIT, Gestor | - |
| Derecho Animal, Derecho Espacial, Derecho Canónico y Eclesiástico | Gestor, SUIN, Corte Constitucional, Cancillería | - |
