# Tasks

## 1. Sondeo de fuentes públicas de personas

- [x] 1.1 Re-sondear SIRNA con petición real y registrar HTTP, tiempo y si exige sesión/captcha; comparar con el 504 del 2026-12-15. Si no responde 200 con datos públicos, documentar el descarte y no implementar adaptador; si pasa, implementar `src/fuentes/persona/sirna/` con descriptor público, canario y escenario de forma.
- [x] 1.2 Sondear por separado COPNIA, CPAE, CONALPE y CPNAA como registros profesionales públicos; para cada una comprobar 200 sin credenciales, captcha ni sesión y campos mínimos de registro. Implementar una unidad por fuente que pase, con descriptor, canario y escenario en `test/escenarios.ts`; documentar las que no pasen y verificar con `npm run check` y `npm run test:red` acotado.
- [x] 1.3 Sondear el portal público de sanciones de contadores (JCC) y comprobar que publica sanciones personales de carácter público sin exigir documento de identidad ni datos sensibles; si pasa, implementar la fuente con lista de campos permitidos, canario y escenario; si no, documentar el descarte con fecha.
- [x] 1.4 Sondear las fuentes públicas de PEP y de cargos públicos (PEP y SIGEP II) y verificar que la consulta no requiere credenciales ni amplía datos personales; implementar cada fuente que pase como unidad separada con canario y escenario, y documentar las que no pasen.
- [x] 1.5 Sondear CvLAC para hojas de vida públicas de investigadores y comprobar que la respuesta es pública y profesional; si pasa, implementar la fuente con escenario de forma y canario. Si ninguna fuente de este grupo pasa el sondeo, verificar que no se registra la herramienta `persona` y documentar que el dominio quedó sin fuente pública validada.

## 2. Herramienta `persona`

- [x] 2.1 Crear `src/herramientas/persona/` con contrato v2, `nombre`, `registro`, `profesion`, `fuente`, `limite` (1–10), `pagina` y `ref`, sin `documento` ni parámetros de antecedentes/solvencia; verificar con llamadas de cliente que un documento intentado o una búsqueda sin selectores devuelve error explicando el alcance y los selectores válidos.
- [x] 2.2 Implementar búsqueda por nombre o registro con texto escapado, `fuente`/`profesion` opcionales, listado con registro, entidad, fuente, enlace y `ref`, paginación y advertencia de homónimos cuando hay varios candidatos; verificar contra una fuente que pasa el sondeo que no fusiona candidatos por nombre y que respeta el tope de 8.000 caracteres.
- [x] 2.3 Implementar ficha por `ref` sin estado con secciones por fuente, cobertura, limitaciones, enlace y fecha, discrepancia visible y agrupación solo por identificador público común; verificar que una `ref` del listado devuelve la sección correcta, que una `ref` de otro dominio da error con ejemplo y que una fuente desactivada se declara sin consultar su portal.
- [x] 2.4 Implementar la lista de campos permitidos por adaptador: descarta documento, teléfono privado, dirección, salud, datos de menores y cualquier dato fuera del alcance; verificar con una respuesta de ejemplo o real que solo salen los campos permitidos y que la respuesta no contiene HTML crudo ni JSON interno.
- [x] 2.5 Implementar los textos de ausencia responsable y la distinción vacío/fallo/desactivación por fuente, más el tope de 8.000 caracteres y recorte explicado; verificar con una consulta vacía y una consulta con una fuente caída que nunca se afirma que la persona no tenga sanciones ni que sea idónea.

## 3. Registro, controles, recursos y documentación

- [x] 3.1 Registrar `persona` en `src/index.ts` solo si el catálogo tiene al menos una fuente pública validada; añadir su dominio a `DOMINIOS`/`FUENTES` e `instructions`; verificar con el bundle que `tools/list` tiene seis herramientas solo cuando hay fuente activa y que `DOMINIOS=-persona` o todas las fuentes apagadas omiten la herramienta y lo declaran.
- [x] 3.2 Añadir `guia://persona` a `src/servidor/recursos.ts` y actualizar `catalogo://fuentes`; verificar con `resources/list` y `resources/read` que la guía muestra alcance, selectores, advertencia de homónimos y límites, y que el catálogo no incluye fuentes descartadas.
- [x] 3.3 Actualizar `README.md`, `manifest.json` y `CHANGELOG.md` con la herramienta, las fuentes que pasaron el sondeo, los descartes (incluido SIRNA si sigue fallando) y la advertencia legal; verificar que `npm run build` sincroniza el manifiesto y `npm run check` queda en verde.

## 4. Pruebas, privacidad y cierre de 2.3

- [x] 4.1 Añadir escenarios de búsqueda con homónimos, error de argumentos, vacío y fuente caída con datos estables; verificar con `npm run test:red` acotado que las salidas cumplen la forma y que la advertencia de homónimos aparece cuando corresponde.
- [x] 4.2 Revisar que la `ref`, los logs de la herramienta y los mensajes de error no contienen nombre ni documento de identidad enviados por el cliente; verificar con una llamada de prueba y la salida de `stderr` del proceso del servidor.
- [x] 4.3 Verificar el canario de cada fuente registrada perturbando temporalmente una ruta o columna esperada y comprobando `CanarioError` con la fuente y el campo; revertir y dejar la puerta verde.
- [x] 4.4 Ejecutar `npm run check` y la fase de red completa (`npm run test:red`); verificar que los escenarios de 2.1–2.2 conservan su salida y que no hay peticiones a fuentes descartadas antes de cerrar 2.3.0.

## Workflow follow-up

- Archivar el cambio cuando la puerta y los escenarios vivos de las fuentes registradas estén en verde.
- Publicar 2.3.0 como versión menor y dejar constancia en `CHANGELOG.md` del alcance, las fuentes registradas y las excluidas.
