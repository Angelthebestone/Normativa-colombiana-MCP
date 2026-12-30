import { type DocumentoTematico, tematica } from '../../fuentes/gestor/index.ts'
import { type Cascada, enCascada } from '../../fuentes/normas/cascada.ts'
import { type EntradaAnla, listarEureka, type SeccionAnla } from '../../fuentes/normas/registro.ts'
import { enLineas } from './pedido.ts'
import { type ConsultaNorma, refATexto } from '../../nucleo/norma/fuente.ts'
import { identidadDeTitulo, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'

const RESUMEN_MAXIMO = 400

// El disyuntor explica cada vez cuándo se abrió: para quien consulta basta saber que la fuente no respondió.
const sinRepetirElDisyuntor = (fallo: string): string => fallo.replace(/^([^(]+) \(.*\bdegradada\b.*\)$/s, '$1 (no responde; reintenta en unos minutos)')

/** Qué fuentes se consultaron, cuáles no tenían nada y cuáles fallaron. */
export const recorrido = (r: Cascada): string =>
  enLineas(
    r.fuente && `Fuente: ${r.fuente}`,
    r.sinResultado.length > 0 && `Consultadas sin resultado: ${r.sinResultado.join(', ')}`,
    r.fallos.length > 0 && `No se pudo consultar: ${r.fallos.map(sinRepetirElDisyuntor).join('; ')}`,
    ...r.notas,
  )

function sugerencia(c: ConsultaNorma): string {
  const pasos = [c.anio && 'con otro año', c.tipo && 'sin tipo', c.palabras && 'con otras palabras o menos', !c.institucion && 'indicando institucion'].filter(Boolean)
  if (!pasos.length) return ''
  return ` Prueba ${pasos.length > 1 ? `${pasos.slice(0, -1).join(', ')} o ${pasos.at(-1)}` : pasos[0]}.`
}

export async function escribirListado(consulta: ConsultaNorma, limite: number, aviso: string): Promise<string> {
  const r = await enCascada(consulta, limite)
  const cabecera = `${aviso && `${aviso}\n\n`}`
  if (!r.hallazgos.length) {
    return `${cabecera}No encontré normas para ${JSON.stringify(consulta)}.\n${recorrido(r)}\n\nEsto no prueba que la norma no exista.${sugerencia(consulta)}`
  }
  const lineas = r.hallazgos.map((h) => enLineas(`- ${h.titulo}`, h.resumen && `  ${recortado(h.resumen, RESUMEN_MAXIMO)}`, h.estado && `  Estado: ${h.estado}`, `  ref: ${refATexto(h.ref)}`, !refATexto(h.ref).endsWith(h.url) && `  ${h.url}`))
  return `${cabecera}${recorrido(r)}\n\n${lineas.join('\n')}\n\nPara leer una: norma con su ref.`
}

const RESUMEN_MAXIMO_TEMAS = 260

type Filtro = { readonly tipo?: string; readonly anio?: string }

const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`

const filtroDicho = ({ tipo, anio }: Filtro): string => [tipo && `tipo «${tipo}»`, anio && `año «${anio}»`].filter(Boolean).join(' y ')

function pasa(titulo: string, { tipo, anio }: Filtro): boolean {
  if (!tipo && !anio) return true
  const i = identidadDeTitulo(titulo)
  return i !== undefined && (!tipo || tipoCompatible(tipo, i.tipo)) && (!anio || i.anio === anio)
}

const grupoDe = (d: DocumentoTematico): string => `${d.tema} › ${d.subtema}`

function seccion(rotulo: string, mostrados: ReadonlyArray<DocumentoTematico>, hay: number): string {
  if (!hay) return ''
  if (!mostrados.length) return `${rotulo} (0 de ${hay})\n\nNinguno entra en el límite; sube limite para verlos.`
  const grupos = new Map<string, string[]>()
  for (const d of mostrados) grupos.set(grupoDe(d), [...(grupos.get(grupoDe(d)) ?? []), `- ${d.titulo}\n  ref: gestor:${d.id}\n  ${d.url}`])
  return [mostrados.length === hay ? rotulo : `${rotulo} (${mostrados.length} de ${hay})`, ...[...grupos].map(([titulo, lineas]) => [titulo, ...lineas].join('\n'))].join('\n\n')
}

/** Las normas y conceptos que el Gestor clasifica bajo un tema. */
export async function escribirTema({ tema, limite, ...f }: Filtro & { readonly tema: string; readonly limite: number }): Promise<string> {
  if (!activa('gestor')) return `${avisoApagada('gestor')} «tema» usa su clasificación: prueba con palabras.`
  const t = await tematica(tema)
  const todos = [...t.normas, ...t.conceptos]
  const providencias =
    t.jurisprudencia > 0 && `La misma consulta clasifica además ${plural(t.jurisprudencia, 'providencia', 'providencias')}; para leerlas usa la herramienta jurisprudencia con tema.`
  if (!t.declarados) {
    return `No encontré temas ni subtemas del Gestor que coincidan con «${tema}».\n\nEsto no prueba que no exista: el Gestor clasifica con sus propios temas y subtemas. Prueba con una palabra más general, o con palabras para buscar en títulos y resúmenes.`
  }
  if (!todos.length) {
    return enLineas(
      `El Gestor encontró ${plural(t.declarados, 'tema o subtema', 'temas y subtemas')} para «${tema}», pero ninguno tiene normas ni conceptos.`,
      providencias,
      'Prueba con otro tema o usa palabras para buscar en títulos y resúmenes.',
    )
  }
  const normas = t.normas.filter((d) => pasa(d.titulo, f))
  const conceptos = t.conceptos.filter((d) => pasa(d.titulo, f))
  const cuantas = (n: ReadonlyArray<unknown>, c: ReadonlyArray<unknown>): string => `${plural(n.length, 'norma', 'normas')} y ${plural(c.length, 'concepto', 'conceptos')}`
  const sinIdentidad = todos.filter((d) => !identidadDeTitulo(d.titulo)).length
  const filtrado = f.tipo || f.anio
  const hay = normas.length + conceptos.length
  const verNormas = normas.slice(0, limite)
  const verConceptos = conceptos.slice(0, limite - verNormas.length)
  const mostrados = verNormas.length + verConceptos.length
  const cabecera = enLineas(
    `El Gestor clasifica ${cuantas(t.normas, t.conceptos)} en ${plural(new Set(todos.map(grupoDe)).size, 'tema o subtema', 'temas y subtemas')} para «${tema}».`,
    providencias,
    filtrado && `Se filtró en local por ${filtroDicho(f)}: quedan ${cuantas(normas, conceptos)}.`,
    filtrado && sinIdentidad > 0 && `El filtro deja fuera ${plural(sinIdentidad, 'documento que no declara', 'documentos que no declaran')} tipo y año en el título.`,
    !hay
      ? 'Ninguna norma ni concepto de este tema entra en el filtro: quita tipo o anio para verlos todos.'
      : mostrados === hay
        ? hay === 1 ? 'Se muestra el único.' : `Se muestran los ${hay}.`
        : `Se muestran ${mostrados} de ${hay}: sube limite para ver los ${hay - mostrados} restantes.`,
  )
  return [cabecera, seccion('Normas', verNormas, normas.length), seccion('Conceptos', verConceptos, conceptos.length)].filter(Boolean).join('\n\n')
}

function entradaDeEureka(e: EntradaAnla): string {
  const i = identidadDeTitulo(e.cita)
  const comoPedirla = i ? `léela con norma: {tipo:"${i.tipo}", numero:"${i.numero}", anio:"${i.anio}"}` : 'léela con norma por su tipo, número y año'
  return enLineas(
    `- ${e.titulo}`,
    e.desmentida
      ? `  OJO, EL NÚMERO NO CUADRA: el título dice «${e.cita}» y el resumen de la propia ANLA cita «${e.desmentida}». Comprueba las dos con norma antes de citar ninguna.`
      : e.cita && `  Cita leída del título, sin comprobar: ${comoPedirla}`,
    e.resumen && `  ${recortado(e.resumen, RESUMEN_MAXIMO_TEMAS)}`,
    `  ${e.url}`,
  )
}

/** Una página de una clasificación temática de Eureka (ANLA). */
export async function escribirTemaAnla({ tema, clave, desde, ...f }: Filtro & { readonly tema: string; readonly clave: SeccionAnla; readonly desde: number }): Promise<string> {
  if (!activa('anla')) return avisoApagada('anla')
  const { items, siguiente } = await listarEureka(clave, desde)
  const filtradas = items.filter((e) => pasa(e.cita, f))
  const filtrado = f.tipo || f.anio
  const sinIdentidad = items.filter((e) => !identidadDeTitulo(e.cita)).length
  const repetir = `repite con institucion="anla", tema="${tema}"${f.tipo ? `, tipo="${f.tipo}"` : ''}${f.anio ? `, anio="${f.anio}"` : ''} y desde=${siguiente}.`
  const cabecera = enLineas(
    'Fuente: ANLA (Eureka)',
    `Clasificación temática «${clave}» de Eureka: ${items.length} entrada(s) en esta página. Eureka agrupa temas relacionados con el licenciamiento ambiental —normas, jurisprudencia y cartillas—, no la normativa propia de la ANLA.`,
    'Eureka pagina por su cuenta: «limite» no recorta esta lista y su salto es el único que se puede pedir.',
    filtrado && `Se filtró en local por ${filtroDicho(f)}: ${filtradas.length} de ${items.length} entrada(s) de esta página.`,
    filtrado && sinIdentidad > 0 && `El filtro deja fuera ${sinIdentidad} entrada(s) que no declaran tipo y año en el título.`,
    !filtradas.length && `Ninguna entrada de esta página entra en el filtro; Eureka no filtra por tipo ni año, así que quita el filtro${siguiente === null ? '.' : ` o ${repetir}`}`,
  )
  if (!filtradas.length) return cabecera
  return [
    cabecera,
    filtradas.map(entradaDeEureka).join('\n'),
    siguiente === null ? 'No hay más páginas en esta sección.' : `Hay más: ${repetir}`,
    'Esto es la clasificación temática de la ANLA, no su normativa propia: para el texto y la vigencia de cada norma, pídela con norma.',
  ].join('\n\n')
}
