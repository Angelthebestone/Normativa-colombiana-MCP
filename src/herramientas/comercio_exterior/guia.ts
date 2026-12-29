export const GUIA = `# Guía de uso de \`comercio_exterior\`

Arancel, impuestos, requisitos y sanciones de un producto en fuentes oficiales. No es asesoría aduanera.

## Parámetros

- \`operacion\`: \`exportar\` (reglas del mercado) o \`importar\` (reglas de Colombia; el mercado es el origen).
- \`mercado\`: \`eeuu\`, \`ue\`, \`china\`, \`mexico\` o \`brasil\`.
- \`codigo\`: 6 a 10 dígitos. No hace falta para \`seccion: "sanciones"\`.
- \`seccion\`: \`arancel\` (defecto), \`impuestos\`, \`requisitos\` o \`sanciones\`.
- \`destino\`: obligatorio al exportar a la UE salvo en sanciones (dos letras).
- Al importar, \`arancel\` ya trae el IVA y la base legal que la DIAN publica de cada tasa; \`impuestos\` solo repite el IVA.
- \`pagina\`: líneas de la siguiente página. Seis dígitos pueden abarcar varias líneas nacionales: se listan todas o se dice cuántas faltan.
- \`ref\`: repite una consulta anterior.

## Qué cubre cada mercado

- **EE. UU.:** HTS con el recargo de Colombia y, por capítulo, sus exenciones y las medidas sectoriales (acero, aluminio, vehículos, madera, semiconductores, fármacos) sin decidir si aplican ni sumar; MPF y HMF, alertas de la FDA y 19 USC 1592.
- **UE:** arancel, IVA, especiales y requisitos de Access2Markets por Estado; art. 42 del Código Aduanero (las multas son nacionales).
- **China:** NMF, provisional y general del arancel 2027, con el texto de sus notas (tabla incluida; no rige antes del 2027-01-01; el capítulo 10 no viene en texto), sin impuestos; reglamento de sanciones en chino.
- **México:** IGI de SNICE y preferencia de la Alianza del Pacífico en LIGIE 2012; sin impuestos ni Ley Aduanera.
- **Brasil:** TEC, aplicada, excepciones, ACE 72 en NALADI/SH 96, IPI, órganos anuentes y Livro VI del Regulamento Aduaneiro; sin ICMS. Siscomex para de 01:00 a 03:00 de Brasilia y admite 10 descargas de la NCM por hora.

Los ficheros grandes se guardan reducidos en la caché de disco; con \`CACHE_DIR=off\` se vuelven a bajar en cada sesión.

## Cómo leer la respuesta

- Cada bloque declara si está \`cubierto\`, \`cubierto en parte\` o \`no cubierto\`, con el motivo y el enlace. Un bloque no cubierto no significa que no haya arancel, impuestos, requisitos o sanciones.
- Un código que no existe en la nomenclatura del mercado se informa como no encontrado, nunca como tasa cero.
- Las tasas salen por separado, con su año o vigencia, su acto y su enlace. **No se suman**, no se calcula el valor a pagar ni la multa, y no se afirma que una preferencia o un recargo aplique a un envío.
- Si la tabla es de un año distinto al actual, la respuesta lo dice.
- Las descripciones salen en el idioma de la fuente y la respuesta dice cuál es.
- En EE. UU., México y la DIAN lo que comparten varias líneas sale una vez (\`Encabezado común\`, \`Común a estas líneas\`) y cada código va en una línea.

## Ejemplos

- Rosas a Alemania: \`{ "operacion": "exportar", "mercado": "ue", "destino": "DE", "codigo": "060311" }\`
- Café a EE. UU.: \`{ "operacion": "exportar", "mercado": "eeuu", "codigo": "090111" }\`
- Importar de China: \`{ "operacion": "importar", "mercado": "china", "codigo": "0901119000" }\`
- Sanciones en la UE: \`{ "operacion": "exportar", "mercado": "ue", "seccion": "sanciones" }\`
`
