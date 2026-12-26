export const GUIA = `# Guía de uso de \`contratacion\`

Busca contratos estatales **publicados** en SECOP II (Agencia Nacional de Contratación Pública - Colombia Compra Eficiente) y lee su ficha. Hay dos capas:

- **Por defecto:** la búsqueda y la ficha leen la API pública de datos.gov.co (vista «SECOP II - Contratos Electrónicos», jbjy-vk9h): rápida y superficial, con entidad, contratista, objeto, fechas, valor, estado y enlace oficial.
- **Ampliada con \`detallado:true\` (solo ficha con \`ref\`):** consulta además la fuente original SECOP II —API OCDS oficial y ficha pública de community.secop.gov.co— y devuelve planeación, proceso, adjudicación, contrato, ejecución y pagos, y los documentos del expediente con sus rutas de descarga directa.

La búsqueda siempre usa datos.gov.co: \`detallado\` no cambia sus filtros ni su semántica; la capa ampliada solo actúa en la ficha.

## Modos
- **Búsqueda** (sin \`ref\`): exige al menos un filtro: \`palabras\`, \`entidad\`, \`contratista\` o uno de los de valor, modalidad, tipo, estado y departamento.
  - \`palabras\`: texto libre sobre los campos del contrato (objeto, entidad, contratista…).
  - \`entidad\` y \`contratista\`: nombre o NIT. Un valor de solo dígitos (con puntos, espacios o guion) es un NIT: se buscan la base y la base con su dígito de verificación, porque SECOP guarda ambas formas. Un nombre necesita al menos 4 letras y casa cada palabra significativa, sin importar tildes ni orden («Municipio Bucaramanga» encuentra «MUNICIPIO DE BUCARAMANGA»).
  - \`fuente\`: \`secop\` (SECOP II, por defecto) o \`secop_i\` (SECOP I, la plataforma anterior; muchas entidades territoriales aún publican allí); las demás son búsquedas sueltas. Se consulta una plataforma por llamada: para un contrato anterior a 2017 o de un municipio, prueba también \`secop_i\`.
  - \`desde\` y \`hasta\`: fecha de firma en formato AAAA-MM-DD.
  - \`valor_min\` y \`valor_max\`: valor del contrato en pesos, sin puntos.
  - \`modalidad\`, \`tipo\` y \`estado\`: el texto publicado, sin importar tildes; basta una parte («licitación», «obra», «suspendido»). Cada plataforma escribe los suyos (en SECOP I, «Celebrado», «Liquidado»; en SECOP II, «En ejecución», «Cerrado»).
  - \`departamento\`: el nombre completo («Santander» no trae «Norte de Santander»); «Bogotá» vale en ambas plataformas.
  - \`limite\` (1-10, defecto 5) y \`pagina\` (1 o más): la respuesta dice si hay otra página y cómo pedirla.
  - \`detallado\` no aplica en búsqueda: si se pasa sin \`ref\` (incluso \`detallado:false\`), se rechaza con un error y no se consulta ningún portal. Para ampliar hay que usar \`detallado:true\` en la ficha.
- **Ficha** (\`ref\`): la ref de un resultado, tal cual. No se combina con filtros ni \`limite\`.
  - Sin \`detallado\` o con \`detallado:false\`: ficha base de datos.gov.co.
  - Con \`detallado:true\` añade además, de datos.gov.co, los proponentes del proceso y los cambios: en SECOP II, adiciones y modificaciones y suspensiones y reanudaciones; en SECOP I, las modificaciones al proceso. Hasta 15 renglones por sección, los más recientes primero; si una sección no responde, lo avisa sin tumbar la ficha. De un proponente solo sale el NIT si es de una sociedad, y los textos salen sin cédulas, correos ni teléfonos.
  - \`pagina\` recorre los documentos del expediente cuando son muchos: con \`detallado:true\`, la primera trae la ficha y los primeros; \`pagina=2\` en adelante, solo la lista completa. Cada documento sale con su id, que va en la plantilla de descarga que encabeza la lista.
  - Con \`detallado:true\`: ficha ampliada con el expediente original de SECOP II. Si la API OCDS no tiene el proceso, sale la ficha base con un aviso; si falla de otro modo, el error llega a la respuesta con su mensaje.

## Búsquedas sueltas (\`fuente\`)
No son contratos. Admiten \`desde\` y \`hasta\` solos; un filtro que el portal no publica se dice y ese portal no se consulta. De una persona natural no se muestra ni se busca el documento.
- \`multas\`: multas y sanciones registradas en SECOP I. Filtra por entidad, contratista, palabras, fecha de publicación y valor de la sanción. El listado trae todo: no hay ficha.
- \`proponentes\`: quién presentó propuesta, en SECOP II y SECOP I. Filtra por entidad (solo SECOP II), contratista (el proponente), palabras y fecha de publicación. Sin ficha. En la respuesta, los de SECOP I salen rotulados \`proponentes_i\`.
- \`paa\`: plan anual de adquisiciones, en SECOP II y SECOP I. Filtra por entidad (SECOP II solo por nombre), palabras, departamento y año (con \`desde\`/\`hasta\`); SECOP II además por estado y presupuesto (\`valor_min\`, \`valor_max\`). Con la \`ref\` lee el plan; en SECOP I, con las adquisiciones previstas. En la respuesta, los de SECOP I salen rotulados \`paa_i\`.

## SECOP I
- Lee el conjunto «SECOP Integrado» de datos.gov.co (rpmr-utcd). Un número de proceso (15-4-4116838) puede reunir varios contratos: el listado trae una fila por contrato y la ficha, el primero y un resumen de los demás.
- Sin expediente por API: \`detallado:true\` añade solo modificaciones y proponentes; los documentos están en el enlace del proceso.
- Por número solo halla contratistas que son persona jurídica; los demás, por nombre.

## Ejemplos
- \`{departamento:"Santander", modalidad:"licitación", tipo:"obra", valor_min:1000000000}\`
- \`{entidad:"Barrancabermeja", palabras:"acueducto", fuente:"secop_i", hasta:"2015-12-31"}\`
- \`{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}\`
- \`{entidad:"890.201.222-0", palabras:"interventoría"}\`
- \`{contratista:"Consorcio Vial", hasta:"2023-12-31"}\`
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>"}\` (copia la ref de un listado: el control final delata una ref editada)
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>", detallado:true}\` (ficha ampliada con expediente y documentos de SECOP II original)

## Qué devuelve
Primera línea con el modo y la fuente consultada; filtros aplicados (dice si la entidad o el contratista se filtraron por nombre o por NIT); una línea que dice resultados, vacío o fallo de SECOP; hasta \`limite\` contratos con entidad, contratista, firma, valor, estado publicado, objeto, enlace oficial y ref. La respuesta no pasa de 8.000 caracteres: si recorta, lo dice.

La ficha base trae los campos publicados por datos.gov.co y dice cuáles no publica la fuente. La ficha ampliada añade, cuando el expediente original los trae: planeación (justificación, presupuesto, CDP), proceso con sus ítems y presentación, condiciones, adjudicación, contrato (referencia, estado OCDS, fechas y valor originales), ejecución con medidas y transacciones, caracterización de la entidad y los documentos con su ruta de descarga directa. Las fechas se muestran en AAAA-MM-DD y los montos con su moneda cuando la original la indica; lo que no viene se omite, sin rellenar con ceros ni fechas supuestas.

Una persona natural se busca por nombre: por número solo se admite el NIT de una sociedad, con su dígito de verificación si hay duda.

Si la ficha original no lista documentos descargables, se indica explícitamente. Si la lista no se pudo leer (por un bloqueo HTTP o WAF del portal), el fallo se avisa en el pie como aviso de la capa ampliada y nunca se presenta como «no hay documentos»; los demás avisos del expediente también se incluyen en el pie, sin ocultarlos.

## Límites de SECOP
- Los datos los publica ANCP-CCE y, en la capa ampliada, proceden también del expediente original (API OCDS y ficha pública): pueden estar incompletos o actualizarse después de la consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato.
- Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado (la Tienda Virtual no está, y cada llamada consulta solo SECOP II o solo SECOP I).
- Los documentos del expediente se entregan como ruta de descarga: su texto no se lee aquí, porque el cortafuegos de community.secop.gov.co rechaza la descarga de un programa (HTTP 403).
- El valor de la capa base sale como lo publica SECOP en datos.gov.co, sin columna de moneda; la capa ampliada puede añadir la moneda del expediente original. No se muestran cédulas, contactos ni datos personales de representantes o pagadores.
- \`detallado\` es solo de ficha: en búsqueda se rechaza (incluso \`false\`) y no cambia la semántica de la búsqueda en datos.gov.co.
- Vista canónica base: «SECOP II - Contratos Electrónicos» (jbjy-vk9h); la vista «SECOP II CONTRATACION ABIERTA» (432e-zwh4) es un subconjunto y no se consulta aparte.
`;
