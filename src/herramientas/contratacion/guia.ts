/** Guía extensa del recurso `guia://contratacion`: modos, filtros, paginación, ejemplos y límites de SECOP. */
export const GUIA = `# Guía de uso de \`contratacion\`

Busca contratos estatales **publicados** en SECOP II (Agencia Nacional de Contratación Pública - Colombia Compra Eficiente) a través de la API pública de datos.gov.co, y lee la ficha de cada uno. No consulta el proceso contractual en curso, pagos ni ejecución.

## Modos
- **Búsqueda** (sin \`ref\`): exige al menos uno de \`palabras\`, \`entidad\` o \`contratista\`.
  - \`palabras\`: texto libre sobre los campos del contrato (objeto, entidad, contratista…).
  - \`entidad\` y \`contratista\`: nombre o NIT. Un valor de solo dígitos (con puntos, espacios o guion) es un NIT: se buscan la base y la base con su dígito de verificación, porque SECOP guarda ambas formas. Un nombre necesita al menos 4 letras y casa cada palabra significativa, sin importar tildes ni orden («Municipio Bucaramanga» encuentra «MUNICIPIO DE BUCARAMANGA»).
  - \`desde\` y \`hasta\`: fecha de firma en formato AAAA-MM-DD.
  - \`limite\` (1-10, defecto 5) y \`pagina\` (1 o más): la respuesta dice si hay otra página y cómo pedirla.
  - \`fuente\`: clave de una fuente del dominio (hoy solo \`secop\`); sin ella se consultan todas las activas.
- **Ficha** (\`ref\`): la ref de un resultado, tal cual. No se combina con filtros, \`limite\` ni \`pagina\`.

## Ejemplos
- \`{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}\`
- \`{entidad:"890.201.222-0", palabras:"interventoría"}\`
- \`{contratista:"Consorcio Vial", hasta:"2023-12-31"}\`
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>"}\` (copia la ref de un listado: el control final delata una ref editada)

## Qué devuelve
Primera línea con el modo y las fuentes; filtros aplicados (dice si la entidad o el contratista se filtraron por nombre o por NIT); una línea por fuente que distingue resultados, vacío, fallo y desactivación; hasta \`limite\` contratos con entidad, contratista, firma, valor, estado publicado, objeto, enlace oficial y ref. La respuesta no pasa de 8.000 caracteres: si recorta, lo dice. La ficha trae todos los campos publicados y dice cuáles no publica la fuente.

## Límites de SECOP
- Los datos los publica ANCP-CCE: pueden estar incompletos o actualizarse después de la consulta.
- No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución de un contrato.
- Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado (SECOP I y la Tienda Virtual no están).
- El valor sale como lo publica SECOP, sin columna de moneda. No se muestran cédulas ni datos personales de representantes.
- Vista canónica: «SECOP II - Contratos Electrónicos» (jbjy-vk9h); la vista «SECOP II CONTRATACION ABIERTA» (432e-zwh4) es un subconjunto y no se consulta aparte.
`
