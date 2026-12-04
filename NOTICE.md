# Aviso sobre los contenidos consultados

El código de este proyecto está bajo licencia Apache 2.0 (ver [LICENSE](LICENSE)). Ese permiso cubre el software, no los contenidos que consulta.

## Origen de los datos

La extensión no aloja, empaqueta ni redistribuye normativa. Consulta en vivo portales oficiales del Estado colombiano y devuelve enlaces a ellos.

- **Gestor Normativo**: Departamento Administrativo de la Función Pública (`https://www.funcionpublica.gov.co/eva/gestornormativo`).
- **Relatoría de la Corte Constitucional**: `https://www.corteconstitucional.gov.co/relatoria`.
- **SUIN-Juriscol**: Ministerio de Justicia (`https://www.suin-juriscol.gov.co` y `https://lexis.minjusticia.gov.co`).
- **Corte Suprema de Justicia**: relatoría de providencias (`https://consultajurisprudencial.ramajudicial.gov.co`).
- **Consejo de Estado**: sistema SAMAI (`https://samai.consejodeestado.gov.co`).
- **Diario Oficial**: Imprenta Nacional (`https://svrpubindc.imprenta.gov.co/diario/index.xhtml`).
- **Secretaría del Senado**: Código Civil (`http://www.secretariasenado.gov.co`).
- **Reguladores y ministerios**: normogramas de la DIAN, CREG, ANH, UPME, ANLA y entidades sectoriales.

Las normas, sentencias y conceptos pertenecen a sus entidades emisoras y son públicos por mandato de la **Ley 1712 de 2014** de transparencia y acceso a la información pública.

La extensión no empaqueta ningún índice ni dato normativo. Cada consulta parte de la red contra el portal oficial y, si la caché en disco está activa, guarda copias locales temporales en el equipo del usuario.

## Acceso automatizado

El `robots.txt` del Gestor Normativo permite el rastreo sin restricciones, y el de la Corte Constitucional permite explícitamente `/relatoria/`, que es la única ruta que se consulta. Ninguno declara `Crawl-delay`.

La extensión se limita a una petición por segundo sostenida por dominio, nunca envía dos peticiones simultáneas al mismo sitio y respeta `Retry-After` cuando un portal pide calma. Son servicios públicos financiados con impuestos y un asistente automático debe pesarles menos que una persona navegando.

## Sobre la exactitud

El Gestor Normativo y la mayoría de normogramas no publican la vigencia como dato estructurado. Cuando SUIN-Juriscol o una compilación (como la de la CREG) publican un estado, la extensión lo traslada literal. También traslada las marcas de «Derogado» y «Modificado por» que encuentra en el texto, pero **no puede garantizar que una norma o un artículo sigan vigentes**.

Esto no es asesoría jurídica. Verifica siempre en el enlace oficial antes de tomar una decisión.
