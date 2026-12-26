export const GUIA = `# Guía de uso de \`empresa\`

## Modos
- **Búsqueda** (\`nombre\`): lista empresas con NIT, fuente, enlace y \`ref\`. Admite \`fuente\`, \`limite\` (1-10, defecto 5, se reparte entre las fuentes) y \`pagina\`.
- **Ficha** (\`nit\` o \`ref\`): una sección por fuente. Admite \`fuente\`. Las fuentes que se leen solo por NIT exigen el de una persona jurídica.
- \`nombre\`, \`nit\` y \`ref\` se excluyen. \`limite\` y \`pagina\` solo valen en búsqueda.

## NIT
Con o sin puntos, espacios y dígito de verificación (\`"860.005.224-6"\` o \`"860005224"\`). Los portales se consultan sin el dígito; si el escrito no coincide con el calculado, la ficha lo avisa.

## Fuentes
- \`confecamaras\`: registro mercantil (RUES) publicado en datos.gov.co: razón social, estado de la matrícula, cámara de comercio, organización jurídica, CIIU y fechas. No publica domicilio. Es una copia periódica, no el certificado de la cámara.
- \`siis\`: Supersociedades: domicilio, estado ante la entidad (inspección, vigilancia, control, cancelada…) y activo, pasivo, patrimonio, ingresos y ganancia del último corte, en miles de pesos, con el año anterior.
- \`supersoc_estados\`: activo, pasivo, patrimonio, ingresos y ganancia de cada corte reportado a Supersociedades desde 2015 (datos.gov.co), en miles de pesos; si no reporta NIIF, las 10.000 empresas más grandes. Solo por NIT de sociedad. Si la ficha general recorta la serie, \`fuente="supersoc_estados"\` la trae entera.
- \`supersoc_insolvencia\`: reorganizaciones, liquidaciones y otros procesos que SIIS asocia a la sociedad, con etapa y fechas. No es el estado del expediente; la Baranda Virtual, que trae los autos, exige captcha y no se consulta. Solo por NIT.
- \`dian_comercio\`: importaciones y exportaciones de cada sociedad en el año pedido (valor, peso, declaraciones y subpartidas). Solo con \`fuente="dian_comercio"\` y \`anio\`; admite \`nombre\` o \`nit\`. Sin \`anio\`, el error dice los años que publica la DIAN.
- \`sipi_marcas\`, \`sipi_patentes\`, \`sipi_disenos\`: propiedad industrial de la SIC, solo si se nombran en \`fuente\`. Con \`nit\`, lo del titular (total y los 25 primeros, lo más reciente antes); con \`nombre\`, lo que lleva esas palabras en la denominación o el título. Los titulares que pueden ser personas naturales no se muestran.
- No están: la consulta en línea de rues.org.co (no entrega su aplicación a un cliente que no sea navegador) ni SIMEV de la Superfinanciera (exige una clave de acceso). Emisores y entidades vigiladas pueden no salir en \`siis\`.

## Cómo leer la ficha
- Las dos fuentes van en secciones separadas; si difieren en la razón social, el estado o el domicilio se avisa sin decidir cuál vale.
- «Estado» del registro mercantil y «Estado ante Supersociedades» son cosas distintas.
- Una fuente vacía, caída o apagada se dice por su nombre; un vacío no prueba que la empresa no exista.
- No calcula indicadores ni opina sobre solvencia, riesgo o cumplimiento; que no salgan procesos no significa que no los haya.
- No consulta personas naturales, representantes ni socios.

## Ejemplos
- \`{"nombre":"Bavaria","limite":4}\`
- \`{"nit":"860.005.224-6"}\`
- \`{"nit":"860005224","fuente":"siis"}\`
- \`{"ref":"siis:860005224:<control>"}\` tal como la devuelve la búsqueda

Contratos estatales: herramienta \`contratacion\` con \`contratista\` y el NIT.
`
