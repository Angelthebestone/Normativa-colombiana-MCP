import { mesDe, NOMBRES_DE_MES } from '../fecha.ts'
import { sinTildes } from '../parse/texto.ts'

export type CitaOficial = { readonly cita: string; readonly faltan: ReadonlyArray<string> }

type DatosDeCita = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
}

const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]+)?)\s+(\d[\d.-]*)\s+de\s+(\d{4})/i

const enTitulo = (s: string): string => {
  const t = s.trim()
  if (/[a-záéíóúñ]/.test(t)) return t
  return t.toLowerCase().replace(/(^|\s)([a-záéíóúñ])/g, (_, espacio: string, letra: string) => `${espacio}${letra.toUpperCase()}`)
}

const mesNombre = (n: number): string => (n >= 1 && n <= 12 ? NOMBRES_DE_MES[n - 1]! : '')

const diaDelMes = (mes: number, dia: number): string => {
  const nombre = mesNombre(mes)
  return nombre ? `${nombre} ${dia}` : ''
}

function fechaDeCita(valor: string): string {
  const t = valor.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t)
  if (iso) return diaDelMes(Number(iso[2]), Number(iso[3]))
  const suin = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)
  if (suin) return diaDelMes(Number(suin[2]), Number(suin[1]))
  const palabras = /^(?:[^\s,]+,\s*)?(\d{1,2})\s+de\s+([a-záéíóúñ]+)(?:\s+de\s+(\d{4}))?$/i.exec(t)
  if (!palabras) return ''
  const mes = mesDe(palabras[2] ?? '')
  return mes === undefined ? '' : diaDelMes(mes, Number(palabras[1]))
}

const CONSTITUCION = /^constituci[oó]n pol[ií]tica\b/i
const NOMBRE_CONSTITUCION = 'Constitución Política de Colombia'

// Solo la de 1991 se cita sin año: la de 1886 con ese nombre se tomaría por la actual.
export function nombreCanonico(titulo: string): string {
  if (!CONSTITUCION.test(titulo.trim())) return titulo
  const anio = /\b1[89]\d{2}\b/.exec(titulo)?.[0] ?? '1991'
  return anio === '1991' ? NOMBRE_CONSTITUCION : `Constitución Política de ${anio}`
}

export function citaNorma(datos: DatosDeCita): CitaOficial | undefined {
  const titulo = datos.titulo.replace(/\s+/g, ' ').trim()
  if (!titulo) return undefined
  if (CONSTITUCION.test(titulo)) return { cita: nombreCanonico(titulo), faltan: [] }

  const m = RE_TITULO.exec(titulo)
  const identificador = m ? `${enTitulo(m[1]!)} ${m[2]!} de ${m[3]!}` : titulo
  const faltan = ['entidad expedidora']

  // La cita lleva día y mes: si la ficha fecha otro año (Ley 4 de 1913 con «1912») se leerían como del año de la norma.
  const declarada = datos.fechas['Fecha de Expedición'] ?? ''
  const anio = /\b(?:1[89]|20)\d{2}\b/.exec(declarada)?.[0]
  const deOtroAnio = m !== null && anio !== undefined && anio !== m[3]
  const expedicion = deOtroAnio ? '' : fechaDeCita(declarada)
  if (!expedicion) faltan.push(deOtroAnio ? `fecha de expedición fiable: la ficha da «${declarada}», de otro año` : 'fecha de expedición')

  const diario = /Diario Oficial\s+(?:No\.?|N[°º]\.?|N\.)?\s*(\d[\d.]*)/i.exec(datos.fechas['Medio de Publicación'] ?? '')?.[1] ?? ''
  if (!diario) faltan.push('Diario Oficial')

  const partes = [
    `${identificador}${expedicion ? ` (${expedicion})` : ''}`,
    diario ? `Diario Oficial No. ${diario}` : '',
  ].filter(Boolean)
  return { cita: partes.join(', '), faltan }
}

type Nivel = { readonly nombre: string; readonly demostrativo: 'esta' | 'este'; readonly tipos: ReadonlyArray<string>; readonly caracter: string }

/** De mayor a menor rango, con los tipos de documento que caen en cada nivel. */
const NIVELES: ReadonlyArray<Nivel> = [
  {
    nombre: 'constitución',
    demostrativo: 'esta',
    tipos: ['constitucion', 'constitucion politica'],
    caracter: 'La Constitución es la norma de normas: de rango supremo y carácter vinculante para todas las autoridades.',
  },
  {
    nombre: 'ley',
    demostrativo: 'esta',
    tipos: ['ley', 'acto legislativo', 'decreto ley', 'decreto legislativo', 'decreto con fuerza de ley'],
    caracter: 'Las leyes, los actos legislativos y los decretos con fuerza de ley (decretos ley y legislativos) son de carácter vinculante y de rango superior a los decretos reglamentarios y las resoluciones.',
  },
  {
    nombre: 'decreto',
    demostrativo: 'este',
    tipos: ['decreto', 'reglamento'],
    caracter: 'Un decreto reglamentario está subordinado a la ley; uno con fuerza de ley (extraordinario, decreto ley o legislativo) tiene su rango. El tipo publicado no los distingue: lo dice el encabezado, en las facultades que invoca.',
  },
  {
    nombre: 'resolución',
    demostrativo: 'esta',
    tipos: ['resolucion', 'circular', 'acuerdo', 'directiva', 'estatutos'],
    caracter: 'Las resoluciones y circulares son actos administrativos de carácter vinculante para sus destinatarios, subordinados a la ley y al decreto.',
  },
  {
    nombre: 'concepto',
    demostrativo: 'este',
    tipos: ['concepto', 'documento conpes', 'criterio unificado'],
    caracter: 'Los conceptos son doctrina de la entidad que los emite: de carácter orientador, no vinculante.',
  },
  { nombre: 'jurisprudencia', demostrativo: 'esta', tipos: ['sentencia', 'auto'], caracter: 'La jurisprudencia es precedente interpretativo de los tribunales: no es una norma.' },
]

/** El nivel del tipo o de su prefijo más largo: «circular externa» es una circular. */
function nivelDe(tipo: string): Nivel | undefined {
  const palabras = sinTildes(tipo).toLowerCase().trim().split(/\s+/)
  for (let k = palabras.length; k > 0; k--) {
    const nivel = NIVELES.find((n) => n.tipos.includes(palabras.slice(0, k).join(' ')))
    if (nivel) return nivel
  }
  return undefined
}

export function lineaDeNivel(tipo: string | undefined): string {
  if (!tipo) return ''
  const nivel = nivelDe(tipo)
  return nivel
    ? `Nivel: ${nivel.nombre}. ${nivel.caracter}`
    : `Nivel: no consta para el tipo «${tipo}»: esta herramienta ubica constitución, ley, decreto, resolución, concepto y jurisprudencia. No se deduce de la vigencia.`
}

const NOTA_DE_REFORMA =
  /\([^()]*?\b(?:modificad|adicionad|sustituid|derogad|subrogad)[oa]s?\b[^()]*?\bpor\b[^()]*?\b(decreto(?:\s+(?:ley|legislativo))?|resoluci[oó]n|circular|acuerdo|ley|acto\s+legislativo)\s+(\d[\d.-]*)\s+de\s+(\d{4})/gi

// Hasta dónde puede reformar: un acto legislativo, la Constitución; un decreto, que puede tener fuerza de ley, una ley.
function rangoDeReforma(tipo: string, nivel: Nivel): number {
  if (/acto\s+legislativo/i.test(tipo)) return 0
  return nivel.nombre === 'decreto' ? 1 : NIVELES.indexOf(nivel)
}

export function avisosDeJerarquia(tipo: string | undefined, texto: string): string[] {
  const propio = tipo ? nivelDe(tipo) : undefined
  if (!propio) return []
  const avisos = new Set<string>()
  for (const [, reforma = '', numero, anio] of texto.matchAll(NOTA_DE_REFORMA)) {
    const reformante = nivelDe(reforma)
    if (!reformante || rangoDeReforma(reforma, reformante) <= NIVELES.indexOf(propio)) continue
    avisos.add(
      `OJO: una nota de la fuente atribuye a «${reforma} ${numero} de ${anio}» una reforma de ${propio.demostrativo} ${propio.nombre}; una norma de rango ${reformante.nombre} no puede reformar una de rango ${propio.nombre}. Se conserva la nota como la publica el portal: verifica en la norma citada antes de tratarla como reforma.`,
    )
  }
  return [...avisos]
}
