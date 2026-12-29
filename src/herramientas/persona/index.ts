import { z } from 'zod'
import { type FiltroPersona, PORTALES_PERSONA } from '../../fuentes/persona/catalogo.ts'
import { buscarEnDominio, leerDeDominio, type SiFalta } from '../../nucleo/dominios/consulta.ts'
import { abrirRef, exigirModo, LIMITE_MAXIMO, paginacionDe, portalesDe } from '../../nucleo/dominios/pedido.ts'
import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/contenido.ts'

export const TITULO = 'Consultar registros públicos de personas'

export const DESCRIPCION =
  'Busca a una persona en registros públicos profesionales, sanciones públicas, cargos públicos y hojas de vida académicas de Colombia. Exige nombre o registro (número de tarjeta o matrícula); profesion y fuente acotan. Cada resultado trae ref, que lee su ficha. Advierte de homónimos y no une personas por el nombre. No admite cédula ni consulta antecedentes, solvencia o idoneidad, y un vacío no prueba que no haya sanciones. Más en guia://persona.'

export const schema = estricto({
  nombre: textoNoVacio('nombre').optional().describe('Nombre o apellidos; deben aparecer todas las palabras'),
  registro: textoNoVacio('registro').optional().describe('Número de tarjeta o matrícula profesional, o código RH de CvLAC; nunca la cédula'),
  profesion: textoNoVacio('profesion').optional().describe('Profesión: "abogado", "ingeniero", "arquitecto"…'),
  fuente: textoNoVacio('fuente').optional().describe('Clave de una sola fuente; sin ella, todas'),
  limite: z.coerce.number().int().optional().describe('Registros por página (1-10, defecto 10). Solo búsqueda'),
  pagina: z.coerce.number().int().optional().describe('Página (1 o más, defecto 1). Solo búsqueda'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha. No se combina con filtros'),
}, ' Este dominio no consulta identidad (documento, cédula), antecedentes ni solvencia: los selectores son nombre o registro (número de tarjeta o matrícula profesional).')

export type Parametros = z.infer<typeof schema>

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

const MODOS = 'Búsqueda: nombre o registro, con profesion, fuente, limite y pagina. Ficha: solo ref. Este dominio no consulta documentos de identidad, antecedentes ni solvencia.'
const ADVERTENCIA =
  'Pueden ser homónimos: dos registros con el mismo nombre no prueban que sean la misma persona; compara los datos en el enlace oficial de cada uno. Una fuente cubre solo su ámbito y no encontrar nada no prueba ausencia de sanciones, procesos o antecedentes. No se evalúa idoneidad ni solvencia.'
const SOBRE_VACIO = 'Un vacío no prueba que la persona no exista, que no esté registrada ni que no tenga sanciones.'

const REF_INVALIDA = 'La ref no es válida en persona: usa una tal como la devuelve un listado de persona, sin editarla (fuente:identificador:control, ej. sirna:100000:204395). No se consultó ningún portal.'

// El rechazo común cita la ref, y aquí puede venir escrito un nombre o una cédula.
function abrir(ref: string): ReturnType<typeof abrirRef<FiltroPersona, undefined>> {
  try {
    return abrirRef(ref, 'persona', PORTALES_PERSONA)
  } catch (e) {
    throw e instanceof ArgumentoInvalidoError ? new ArgumentoInvalidoError(REF_INVALIDA) : e
  }
}

export async function escribir(p: Parametros, siFalta: SiFalta = 'avisar'): Promise<string> {
  if (p.ref !== undefined) {
    exigirModo(p, ['nombre', 'registro', 'profesion', 'fuente', 'limite', 'pagina'], 'ficha', MODOS)
    const { portal, id } = abrir(p.ref)
    return leerDeDominio({ portales: [portal], id, extra: undefined, titulo: 'Registro público de una persona', sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA, siFalta })
  }
  const { nombre, registro, profesion } = p
  exigir(nombre || registro, `Falta nombre o registro. ${MODOS} No se consultó ningún portal.`)
  exigir(nombre === undefined || /\p{L}{2}/u.test(nombre), `"nombre" necesita al menos dos letras seguidas y llegó «${nombre}». No se consultó ningún portal.`)
  const paginacion = paginacionDe(p, LIMITE_MAXIMO)
  const filtros = [nombre && `nombre «${nombre}»`, registro && `registro «${registro}»`, profesion && `profesión «${profesion}»`, `limite ${paginacion.limite}`].filter(Boolean).join('; ')
  return buscarEnDominio({ ...paginacion, portales: portalesDe(PORTALES_PERSONA, p.fuente), filtro: { nombre, registro, profesion }, filtros, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
}
