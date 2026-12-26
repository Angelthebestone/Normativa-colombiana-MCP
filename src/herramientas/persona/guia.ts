export const GUIA = `# Guía de uso de \`persona\`

## Modos
- **Búsqueda** (\`nombre\` o \`registro\`): admite \`profesion\`, \`fuente\`, \`limite\` (1-10) y \`pagina\`.
- **Ficha** (\`ref\`): la ref de un resultado, sola.

## Selectores
- \`registro\`: el número de la tarjeta o matrícula profesional, tal como está impreso. Nunca la cédula: este dominio no consulta documentos de identidad. Un número que parece cédula no siempre se distingue de un registro; no lo mandes.
- \`profesion\`: \`jcc\`, \`sirna\`, \`copnia\` y \`conalpe\` no se consultan para otra profesión; \`pep\`, \`sigep\` y \`cvlac\` no filtran por ella y lo dicen.
- \`nombre\`: nombre o apellidos, en cualquier orden y con o sin tildes; deben aparecer todas las palabras. La fuente que no busca por nombre lo dice y no responde vacío.

## Qué busca cada fuente
- \`jcc\` (contadores sancionados): por nombre. Tabla vigente desde 2021: sanción, duración y fechas, sin el relato de la conducta; la sanción puede estar cumplida.
- \`pep\` (personas expuestas políticamente): por nombre. Corte trimestral; sus ref dejan de servir cuando recargan el conjunto.
- \`sigep\` (directorio de servidores y contratistas): por nombre.
- \`cvlac\` (investigadores): por nombre, o por \`registro\` con su código RH de 10 cifras tal como lo publica.
- \`sirna\` (abogados), \`copnia\` (ingeniería) y \`conalpe\` (economistas): solo por \`registro\`.

## Formato del registro
- Abogado (\`sirna\`): solo las cifras de la tarjeta, hasta 6 (ej. 123456).
- Investigador (\`cvlac\`): el código RH (10 cifras que empiezan en 000), no una tarjeta.
- Ingeniería y afines (\`copnia\`): la matrícula con guion (ej. 25202-100000); las siglas finales del departamento sobran.
- Economista (\`conalpe\`): solo las cifras de la matrícula, hasta 6 (ej. 10000).

## Alcance
Solo información pública y profesional. No hay antecedentes, procesos, solvencia, datos de contacto ni documentos de identidad.

## Homónimos y ausencia
- Dos registros con el mismo nombre no prueban que sean la misma persona: compara los datos en el enlace oficial de cada uno. El mismo número en registros de profesiones distintas tampoco es la misma persona.
- Un vacío no prueba que la persona no exista, que no esté registrada ni que no tenga sanciones. Ninguna respuesta evalúa idoneidad.
- Vacío, fallo y fuente desactivada o no consultada son cosas distintas y se dicen por separado.

## Fuera
Consejos profesionales de administración (CPAE: su consulta solo admite la cédula) y de arquitectura (CPNAA: el servidor exige reCAPTCHA). Un profesional de esas áreas no se puede consultar aquí.
`
