# Tasks

## 1. Sondeo y fuente SIIS

- [ ] 1.1 Sondear con petición real el front `siis.ia.supersociedades.gov.co` y las rutas del backend halladas en su bundle; comprobar HTTP 200, respuesta JSON utilizable, ausencia de credenciales/captcha/sesión y campos de identidad, NIT y estados financieros; registrar la evidencia con fecha en `CHANGELOG.md`. Si no pasa, documentar el bloqueo y no implementar el adaptador.
- [ ] 1.2 Si el sondeo pasa, implementar `src/fuentes/empresa/siis/` con consulta por NIT y nombre, mapeo de identidad y cifras con período/unidad/moneda, canario de esquema y `DescriptorFuente` público; registrar `siis` en `src/fuentes/empresa/catalogo.ts` y verificar con `npm run typecheck`, `node scripts/catalogo.ts` y una consulta real.
- [ ] 1.3 Añadir a `test/escenarios.ts` un caso de búsqueda/ficha de SIIS con una empresa estable y salida esperada por forma; verificar con `npm run test:red` acotado y que la consulta no descarga el listado completo del portal.

## 2. Sondeo y fuentes SIMEV y RUES

- [ ] 2.1 Sondear el front `www.superfinanciera.gov.co/SIMEV2/` y los servicios REST hallados en su bundle; comprobar HTTP 200 sin credenciales, captcha ni sesión y localizar el endpoint público de consulta por NIT o emisor; registrar la medida con fecha y si no pasa, omitir la fuente con su motivo.
- [ ] 2.2 Si SIMEV pasa, implementar `src/fuentes/empresa/simev/` con consulta acotada, canario, descriptor público y registro en el catálogo; añadir su escenario de forma a `test/escenarios.ts` y verificar con `npm run check` y `npm run test:red` acotado.
- [ ] 2.3 Sondear `www.rues.org.co` y sus rutas de consulta pública por NIT o razón social; comprobar si responde 200 sin sesión, captcha ni credenciales. Si se bloquea, no implementar un rodeo: documentar el descarte en `CHANGELOG.md` y en las limitaciones de `empresa`. Si pasa, implementar `src/fuentes/empresa/rues/` con canario y descriptor y verificar su escenario vivo de forma.

## 3. Herramienta `empresa`

- [ ] 3.1 Crear `src/herramientas/empresa/` con contrato v2, modos búsqueda por `nombre` y ficha por `nit` o `ref`, rechazo de selectores mezclados y parámetros fuera de modo, NIT normalizado con marca y `guia://empresa`; verificar con llamadas de cliente que un NIT con puntuación se normaliza, uno inválido da error con formato y una combinación inválida no consulta portales.
- [ ] 3.2 Implementar la búsqueda por nombre con paginación `limite`/`pagina`, `fuente` opcional y salida acotada a 8.000 caracteres con aviso de recorte; verificar contra una fuente real que el listado muestra NIT, razón social, fuente, enlace y `ref`, y que un nombre con sintaxis de consulta se trata como literal.
- [ ] 3.3 Implementar la ficha por NIT o `ref` componiendo secciones por fuente activa, con cobertura, limitaciones, enlace y fecha en cada sección, discrepancias visibles y sin calcular indicadores; verificar con dos fuentes activas que ambas secciones aparecen y que una discrepancia se muestra con las dos fuentes.
- [ ] 3.4 Implementar la lectura por `ref` usando la referencia opaca de 2.2 y sin estado; verificar que la `ref` del listado compone la ficha de la misma empresa, que una fuente desactivada se informa sin borrar las demás secciones y que una `ref` de otro dominio o manipulada da error con ejemplo sin red.

## 4. Registro, controles, recursos y documentación

- [ ] 4.1 Registrar `empresa` en `src/index.ts`, añadir el dominio a `DOMINIOS`/`FUENTES` y a `instructions`, y añadir `guia://empresa` y las fuentes al catálogo; verificar con el bundle que `tools/list` tiene cinco herramientas dentro de 20.000 caracteres y que `DOMINIOS=-empresa` o todas sus fuentes apagadas la omiten y lo declaran.
- [ ] 4.2 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con la herramienta, las fuentes que pasaron el sondeo, las descartadas con motivo y los ejemplos de uso; verificar que `npm run build` sincroniza el manifiesto y `npm run check` está en verde.

## 5. Pruebas, canario y cierre de 2.3

- [ ] 5.1 Añadir escenarios de error de argumentos, vacío y fuente caída si son alcanzables sin datos volátiles; verificar con `npm run test:red` acotado que las salidas cumplen la forma y que las discrepancias entre fuentes no se fusionan en un valor único.
- [ ] 5.2 Verificar el canario de cada fuente registrada perturbando temporalmente una columna o ruta esperada y comprobando que lanza `CanarioError` nombrando la fuente y el campo; revertir y dejar la puerta en verde.
- [ ] 5.3 Ejecutar `npm run check` y la fase de red completa (`npm run test:red`); verificar que los escenarios de 2.1–2.2 conservan su salida, que las fuentes descartadas no hacen peticiones y registrar la fecha y cualquier fallo de red ajeno al cambio antes de cerrar 2.3.0.

## Workflow follow-up

- Archivar el cambio cuando la puerta y los escenarios vivos de las fuentes registradas estén en verde.
- Publicar 2.3.0 como versión menor y dejar constancia en `CHANGELOG.md` de la cobertura real y de las fuentes excluidas.
