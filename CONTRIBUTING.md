# Cómo contribuir

Gracias por el interés. Este proyecto da a Claude y a otros agentes acceso a normativa oficial colombiana, así que muchas personas tomarán decisiones laborales, administrativas o jurídicas con lo que responda. Eso condiciona cómo se contribuye.

## Empezar

```bash
git clone https://github.com/Angelthebestone/Normativa-colombiana-MCP.git
cd Normativa-colombiana-MCP
npm install
npm run check            # typecheck + lint + arquitectura + código inalcanzable
npm run typecheck:rapido  # opcional: tipos con tsrs (port en Rust de TypeScript 7, RC); ~0,5 s frente a 5-50 s de tsc. No sustituye a tsc: la puerta es `npm run check`
```

Hace falta Node 22 o superior para ejecutar los scripts en TypeScript nativo sin paso de compilación previo.

`npm run completitud` (con red) comprueba que la lectura de cada normograma trae lo que la página publica. `npm run check` corre sin red y no ejecuta pruebas. Las pruebas son los escenarios de `test/escenarios.ts` contra los portales reales y sin caché: `npm run test:red` (o `npm run verificar`, que corre ambos). Gastan peticiones a terceros: córrelas por fase, no tras cada cambio.

## Reglas que no se negocian

Son cuatro y todas nacen de errores reales:

**1. Un parseo roto grita, no devuelve vacío.** Si un parser deja de encontrar lo que espera, lanza `CanarioError`. Una lista vacía en silencio se lee como «no existe esa norma», y esa confusión es el peor fallo posible aquí.

**2. Nunca desactives la verificación TLS.** Varios portales (`funcionpublica.gov.co`, `lexis.minjusticia.gov.co`, entre otros) envían su certificado sin el intermedio o con uno equivocado, y Node no baja intermedios por su cuenta. `src/nucleo/http/autoridades.ts` los completa: ante «unable to verify» lee la URL del emisor en la extensión AIA del certificado, la descarga y la acepta solo si la firma una raíz que Node ya trae (`src/nucleo/http/cadena_aia.ts`). Si la red bloquea HTTP plano, `src/nucleo/ca.ts` y `src/nucleo/ca_letsencrypt.ts` guardan los intermedios conocidos como respaldo: añade ahí el que falte con su serial y huella SHA-256, nunca `rejectUnauthorized: false` en una petición. La única conexión con la verificación apagada es la sonda que lee el certificado hoja para extraer esa URL: no envía ni recibe datos y nada de lo que lee se acepta sin la firma de una raíz.

**3. No subas el ritmo de las peticiones.** Una petición por segundo sostenida por dominio, una sola en vuelo por sitio y respeto a `Retry-After`. Está en `src/nucleo/http/ritmo.ts`. Si necesitas más caudal, primero explica por qué en un issue.

**4. Ninguna respuesta afirma vigencia.** El servidor traslada las marcas del texto y el estado literal que publique la fuente (como SUIN-Juriscol o la CREG), y dice con claridad cuando no consta.

## Antes de abrir un PR

- `npm run check` en verde.
- Si tocas un adaptador o cambias comportamiento contra portales reales, ejecuta también `npm run test:red`.
- Si arreglas un fallo o añades un comportamiento observable, deja un escenario en `test/escenarios.ts` y su salida esperada en `test/esperado/`.
- Comprueba que tu prueba falla sin el arreglo. Una prueba que no puede fallar no prueba nada.
- Comentarios y mensajes de commit en español, como el resto del proyecto. Cada comentario cabe en una línea y explica solo el porqué o un hecho medido con su fecha.

## Cuando el portal cambia

Es el fallo más probable de este proyecto: los portales no tienen API documentada y cambian su HTML sin avisar. Si `npm run test:red` falla sin cambios en el código, es casi seguro eso. Revisa el diff. Si el cambio es del portal, ejecuta `ACTUALIZAR=1 npm run test:red`, revisa las diferencias generadas y abre un issue o un PR con el mensaje del canario.

## Añadir una fuente

Las fuentes viven en `src/fuentes/`. Antes de escribir código, comprueba dos cosas y anótalas en el issue: qué dice el `robots.txt` del sitio y si existe una API JSON aunque no esté documentada (los bundles de JavaScript del propio portal suelen revelarla, como ocurrió con la Corte Constitucional). Sondear rutas como `/api` solo encuentra APIs que ya se anunciaban solas.

## Cómo añadir una fuente sectorial

Las sectoriales viven en `src/fuentes/sectorial/`. Los portales de listado HTML con enlaces a PDF o Word usan el motor `listado.ts`, los normogramas de Avance Jurídico usan `normograma.ts` y cada regulador se define como una entrada en `src/fuentes/sectorial/tabla/`. Los portales que no encajan en esas familias conservan un adaptador propio en `src/fuentes/sectorial/`.

Cada fuente se registra en `src/fuentes/sectorial/registro.ts` y se declara en `src/nucleo/instituciones.ts` para que `buscar_normas` y `leer_norma` reconozcan el valor de `institucion`.

El constructor `regulador(f)` de `src/fuentes/sectorial.ts` construye el `Adaptador` a partir de `id`, `nombre`, `sector`, `portal`, `tiposDocumento`, `advertencia` y `buscar(opts: OpcionesSectorial)`: deriva `dominioPermitido` desde `portal` y fija `soportaTexto: false` y `soportaVigencia: false`. `registrar()` valida antes de insertar que `portal` use `https:`, que `tiposDocumento` tenga al menos un elemento y que `advertencia` no esté vacía.

## Código de conducta

Al participar aceptas el [Código de Conducta](CODE_OF_CONDUCT.md).
