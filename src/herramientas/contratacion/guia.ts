/** Guía del recurso `guia://contratacion`: dos capas (base datos.gov.co y ampliada SECOP II original), modos, ejemplos y límites. */
export const GUIA = `# Guía de uso de \`contratacion\`

Busca contratos estatales **publicados** en SECOP II (Agencia Nacional de Contratación Pública - Colombia Compra Eficiente) y lee su ficha. Hay dos capas:

- **Por defecto:** la búsqueda y la ficha leen la API pública de datos.gov.co (vista «SECOP II - Contratos Electrónicos», jbjy-vk9h): rápida y superficial, con entidad, contratista, objeto, fechas, valor, estado y enlace oficial.
- **Ampliada con \`detallado:true\` (solo ficha con \`ref\`):** consulta además la fuente original SECOP II —API OCDS oficial y ficha pública de community.secop.gov.co— y devuelve planeación, proceso, adjudicación, contrato, ejecución y pagos, y los documentos del expediente con sus rutas de descarga directa.

La búsqueda siempre usa datos.gov.co: \`detallado\` no cambia sus filtros ni su semántica; la capa ampliada solo actúa en la ficha.

## Modos
- **Búsqueda** (sin \`ref\`): exige al menos uno de \`palabras\`, \`entidad\` o \`contratista\`.
  - \`palabras\`: texto libre sobre los campos del contrato (objeto, entidad, contratista…).
  - \`entidad\` y \`contratista\`: nombre o NIT. Un valor de solo dígitos (con puntos, espacios o guion) es un NIT: se buscan la base y la base con su dígito de verificación, porque SECOP guarda ambas formas. Un nombre necesita al menos 4 letras y casa cada palabra significativa, sin importar tildes ni orden («Municipio Bucaramanga» encuentra «MUNICIPIO DE BUCARAMANGA»).
  - \`desde\` y \`hasta\`: fecha de firma en formato AAAA-MM-DD.
  - \`limite\` (1-10, defecto 5) y \`pagina\` (1 o más): la respuesta dice si hay otra página y cómo pedirla.
  - \`detallado\` no aplica en búsqueda: si se pasa sin \`ref\` (incluso \`detallado:false\`), se rechaza con un error y no se consulta ningún portal. Para ampliar hay que usar \`detallado:true\` en la ficha.
- **Ficha** (\`ref\`): la ref de un resultado, tal cual. No se combina con filtros, \`limite\` ni \`pagina\`.
  - Sin \`detallado\` o con \`detallado:false\`: ficha base de datos.gov.co.
  - Con \`detallado:true\`: ficha ampliada con el expediente original de SECOP II. Si la fuente original falla, el error llega a la respuesta con su mensaje, no como una ficha vacía.

## Ejemplos
- \`{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}\`
- \`{entidad:"890.201.222-0", palabras:"interventoría"}\`
- \`{contratista:"Consorcio Vial", hasta:"2023-12-31"}\`
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>"}\` (copia la ref de un listado: el control final delata una ref editada)
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>", detallado:true}\` (ficha ampliada con expediente y documentos de SECOP II original)

## Qué devuelve
Primera línea con el modo y la fuente consultada; filtros aplicados (dice si la entidad o el contratista se filtraron por nombre o por NIT); una línea que dice resultados, vacío o fallo de SECOP; hasta \`limite\` contratos con entidad, contratista, firma, valor, estado publicado, objeto, enlace oficial y ref. La respuesta no pasa de 8.000 caracteres: si recorta, lo dice.

La ficha base trae los campos publicados por datos.gov.co y dice cuáles no publica la fuente. La ficha ampliada añade, cuando el expediente original los trae: planeación (justificación, presupuesto, CDP), proceso con sus ítems y presentación, condiciones, adjudicación, contrato (referencia, estado OCDS, fechas y valor originales), ejecución con medidas y transacciones, caracterización de la entidad y los documentos con su ruta de descarga directa. Las fechas se muestran en AAAA-MM-DD y los montos con su moneda cuando la original la indica; lo que no viene se omite, sin rellenar con ceros ni fechas supuestas.

Si la ficha original no lista documentos descargables, se indica explícitamente. Si la lista no se pudo leer (por un bloqueo HTTP o WAF del portal), el fallo se avisa en el pie como aviso de la capa ampliada y nunca se presenta como «no hay documentos»; los demás avisos del expediente también se incluyen en el pie, sin ocultarlos.

## Límites de SECOP
- Los datos los publica ANCP-CCE y, en la capa ampliada, proceden también del expediente original (API OCDS y ficha pública): pueden estar incompletos o actualizarse después de la consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato.
- Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado (SECOP I y la Tienda Virtual no están).
- El valor de la capa base sale como lo publica SECOP en datos.gov.co, sin columna de moneda; la capa ampliada puede añadir la moneda del expediente original. No se muestran cédulas, contactos ni datos personales de representantes o pagadores.
- \`detallado\` es solo de ficha: en búsqueda se rechaza (incluso \`false\`) y no cambia la semántica de la búsqueda en datos.gov.co.
- Vista canónica base: «SECOP II - Contratos Electrónicos» (jbjy-vk9h); la vista «SECOP II CONTRATACION ABIERTA» (432e-zwh4) es un subconjunto y no se consulta aparte.
`;
