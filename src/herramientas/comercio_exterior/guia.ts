export const GUIA = `# Guía de uso de \`comercio_exterior\`

Arancel, impuestos, requisitos y sanciones de un producto en fuentes oficiales. No es asesoría aduanera.

## Parámetros

- \`operacion\`: \`exportar\` (reglas del mercado) o \`importar\` (reglas de Colombia; el mercado es el origen).
- \`mercado\`: \`eeuu\`, \`ue\`, \`china\`, \`mexico\` o \`brasil\`.
- \`codigo\`: 6 a 10 dígitos. No hace falta para \`seccion: "sanciones"\`.
- \`seccion\`: \`arancel\` (defecto), \`impuestos\`, \`requisitos\` o \`sanciones\`.
- \`destino\`: obligatorio al exportar a la UE salvo en sanciones (dos letras).
- \`pagina\`: líneas de la siguiente página. Seis dígitos pueden abarcar varias líneas nacionales: se listan todas o se dice cuántas faltan.
- \`ref\`: repite una consulta anterior.

## Cómo leer la respuesta

- Cada bloque declara si está \`cubierto\`, \`cubierto en parte\` o \`no cubierto\`, con el motivo y el enlace. Un bloque no cubierto no significa que no haya arancel, impuestos, requisitos o sanciones.
- Un código que no existe en la nomenclatura del mercado se informa como no encontrado, nunca como tasa cero.
- Las tasas salen por separado, con su año o vigencia, su acto y su enlace. **No se suman**, no se calcula el valor a pagar ni la multa, y no se afirma que una preferencia o un recargo aplique a un envío.
- Si la tabla es de un año distinto al actual, la respuesta lo dice.
- Las descripciones salen en el idioma de la fuente y la respuesta dice cuál es.

## Ejemplos

- Rosas a Alemania: \`{ "operacion": "exportar", "mercado": "ue", "destino": "DE", "codigo": "060311" }\`
- Café a EE. UU.: \`{ "operacion": "exportar", "mercado": "eeuu", "codigo": "090111" }\`
- Importar de China: \`{ "operacion": "importar", "mercado": "china", "codigo": "0901119000" }\`
- Sanciones en la UE: \`{ "operacion": "exportar", "mercado": "ue", "seccion": "sanciones" }\`
`
