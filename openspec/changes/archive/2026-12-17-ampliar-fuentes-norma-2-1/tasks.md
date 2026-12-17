# Tasks

## 1. Presupuesto de contexto y recorte de descripciones

- [x] 1.1 Crear `scripts/contexto.ts`: arranca `server/index.js`, hace `initialize`, `tools/list` y `prompts/list`, e informa caracteres de `tools/list`, descripción más larga por herramienta, `instructions` y `prompts/list`. Verificar que reproduce la línea base medida: 19.743, 2.406, 3.431 y 980 caracteres.
- [x] 1.2 Recortar `DESCRIPCION` y los textos `describe()` de `norma`, `jurisprudencia` y `buscar_diario_oficial` sin cambiar parámetros ni salidas; mover la guía extensa a los recursos `guia://...`. Verificar con `npm run build` y los escenarios actuales contra el bundle.
- [x] 1.3 Registrar los recursos `guia://norma`, `guia://jurisprudencia`, `guia://buscar_diario_oficial` y `catalogo://fuentes`. Verificar con un cliente MCP que `resources/list` los muestra, `resources/read` devuelve su texto y una llamada a `norma` sin leer recursos sigue funcionando.
- [x] 1.4 Añadir `npm run build` y `node scripts/contexto.ts` a `npm run check`, con límites de 14.000 caracteres para `tools/list`, 600 por descripción y 2.000 para `instructions`. Verificar que `npm run check` pasa en verde y que superar un límite lo hace fallar.
- [x] 1.5 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con el presupuesto de contexto y las guías en recursos. Verificar que `npm run build` sincroniza el manifiesto y que `npm run check` sigue en verde.

## 2. Matriz de cobertura de las 85 áreas

- [x] 2.1 Crear el catálogo único de cobertura con las 85 áreas de la lista y su asignación a fuentes, tipos documentales o marca `sin-fuente-publica` con motivo, usando la tabla del anexo de `design.md`. Verificar que hay 85 entradas y que sus nombres coinciden con la lista del encargo.
- [x] 2.2 Implementar `scripts/cobertura.ts` y añadirlo a `npm run check`. Verificar que falla si un área no tiene asignación o motivo y si una fuente referenciada no está registrada.
- [x] 2.3 Derivar `catalogo://fuentes` del catálogo y del registro de fuentes. Verificar con `resources/read` que el recurso lista, por área, sus fuentes y las áreas `sin-fuente-publica`.
- [x] 2.4 Documentar la matriz y las áreas sin fuente pública en `README.md` y `CHANGELOG.md`. Verificar que el README menciona el catálogo y que `npm run check` sigue en verde.

## 3. Unidad de fuente: ANCP-CCE (contratación estatal)

- [x] 3.1 Sondear el portal de ANCP-CCE y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 3.2 Implementar el adaptador o lector de ANCP-CCE en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 3.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 4. Unidad de fuente: MinSalud (salud y bioderecho)

- [x] 4.1 Sondear el portal de MinSalud y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 4.2 Implementar el adaptador o lector de MinSalud en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 4.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 5. Unidad de fuente: Supersolidaria (cooperativo)

- [x] 5.1 Sondear el portal de Supersolidaria y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 5.2 Implementar el adaptador o lector de Supersolidaria en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 5.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 6. Unidad de fuente: Superservicios (servicios públicos)

- [x] 6.1 Sondear el portal de Superservicios y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 6.2 Implementar el adaptador o lector de Superservicios en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 6.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 7. Unidad de fuente: Contaduría General (fiscal y presupuestal)

- [x] 7.1 Sondear el portal de la Contaduría General y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 7.2 Implementar el adaptador o lector de la Contaduría General en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 7.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 8. Unidad de fuente: MinVivienda (urbanístico y construcción)

- [x] 8.1 Sondear el portal de MinVivienda y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 8.2 Implementar el adaptador o lector de MinVivienda en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 8.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 9. Unidad de fuente: SNR (notarial y registral)

- [x] 9.1 Sondear el portal de la SNR y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 9.2 Implementar el adaptador o lector de la SNR en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 9.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 10. Unidad de fuente: Aerocivil (aeronáutico)

- [x] 10.1 Sondear el portal de Aerocivil y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 10.2 Implementar el adaptador o lector de Aerocivil en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 10.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 11. Unidad de fuente: ICBF (infancia y adolescencia)

- [x] 11.1 Sondear el portal del ICBF y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 11.2 Implementar el adaptador o lector del ICBF en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 11.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 12. Unidad de fuente: DNDA (derecho de autor)

- [x] 12.1 Sondear el portal de la DNDA y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 12.2 Implementar el adaptador o lector de la DNDA en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 12.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 13. Unidad de fuente: CNE (electoral)

- [x] 13.1 Sondear el portal del CNE y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 13.2 Implementar el adaptador o lector del CNE en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 13.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 14. Unidad de fuente: Procuraduría (disciplinario)

- [x] 14.1 Sondear el portal de la Procuraduría y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 14.2 Implementar el adaptador o lector de la Procuraduría en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 14.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 15. Unidad de fuente: CNDJ (disciplinario)

- [x] 15.1 Sondear el portal de la CNDJ y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 15.2 Implementar el adaptador o lector de la CNDJ en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 15.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 16. Unidad de fuente: INPEC (penitenciario)

- [x] 16.1 Sondear el portal del INPEC y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 16.2 Implementar el adaptador o lector del INPEC en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 16.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 17. Unidad de fuente: MinAmbiente (ambiental)

- [x] 17.1 Sondear el portal de MinAmbiente y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 17.2 Implementar el adaptador o lector de MinAmbiente en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 17.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 18. Unidad de fuente: JEP (justicia transicional)

- [x] 18.1 Sondear el portal de la JEP y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 18.2 Implementar el adaptador o lector de la JEP en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 18.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 19. Unidad de fuente: MinDeporte (deportivo)

- [x] 19.1 Sondear el portal de MinDeporte y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 19.2 Implementar el adaptador o lector de MinDeporte en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 19.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 20. Unidad de fuente: DIMAR (marítimo)

- [x] 20.1 Sondear el portal de DIMAR y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 20.2 Implementar el adaptador o lector de DIMAR en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 20.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 21. Unidad de fuente: MinHacienda (fiscal y presupuestal)

- [x] 21.1 Sondear el portal de MinHacienda y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 21.2 Implementar el adaptador o lector de MinHacienda en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 21.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 22. Unidad de fuente: DNP (fiscal y presupuestal)

- [x] 22.1 Sondear el portal del DNP y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 22.2 Implementar el adaptador o lector del DNP en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 22.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 23. Unidad de fuente: Senado (ampliación parlamentaria)

- [x] 23.1 Sondear las secciones del Senado que se añadirán y verificar con petición real que responden 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 23.2 Ampliar la cobertura de la fuente `senado` sin crear clave nueva ni herramienta; añadir la lectura de la sección nueva y actualizarla en la matriz. Verificar con `npm run typecheck` y `norma` con `institucion="senado"` sobre una búsqueda de prueba.
- [x] 23.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 24. Unidad de fuente: SIC Gaceta de la Propiedad Industrial (propiedad industrial)

- [x] 24.1 Sondear el portal de la SIC para la Gaceta de la Propiedad Industrial y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 24.2 Implementar el adaptador o lector de SIC Gaceta de la Propiedad Industrial en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 24.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 25. Unidad de fuente: SIC Actos y Sanciones (propiedad intelectual, consumo y datos)

- [x] 25.1 Sondear el portal de la SIC para actos y sanciones y verificar con petición real que responde 200 sin credenciales, captcha ni sesión; guardar la evidencia en el CHANGELOG. Si no pasa, reemplazar la candidata por otra de la misma área.
- [x] 25.2 Implementar el adaptador o lector de SIC Actos y Sanciones en `src/fuentes/`, registrarlo y añadir su clave y nombre a `FUENTES`, `NOMBRE_FUENTE` y la matriz. Verificar con `npm run typecheck` y `norma` con `institucion` sobre una búsqueda de prueba.
- [x] 25.3 Añadir escenario a `test/escenarios.ts`, su esperado y su canario, y actualizar `README.md`, `manifest.json` y `CHANGELOG.md`. Verificar con `npm run check` y el escenario acotado de la fuente contra el portal.

## 26. Cierre de la versión 2.1

- [x] 26.1 Ejecutar `npm run check` y `npm run test:red` completo; verificar que las pruebas existentes y las nuevas quedan en verde.
- [x] 26.2 Verificar que `tools/list` está dentro del presupuesto, que `instructions` y los recursos MCP responden, y que las 85 áreas tienen fuente o marca `sin-fuente-publica` con motivo.
- [x] 26.3 Actualizar `CHANGELOG.md` con la entrada de 2.1.0 y verificar que `npm run pack` deja el `.mcpb` con las fuentes nuevas y sin `node_modules` en el paquete.
